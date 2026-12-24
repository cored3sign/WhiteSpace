import { DurableObject } from "cloudflare:workers";
import { LIMITS, PING, PONG, PROTOCOL, Room, secureInt } from "../../server/rooms.js";
import { Game } from "../../server/game.js";
import { refuse } from "./refuse.js";

const MAX_ROOM_AGE_MS = 24 * 60 * 60 * 1000;
const MAX_FRAMES_PER_SECOND = 60; // the headset sends 15
const MAX_ASKS_PER_SECOND = 10; // messages from one watcher
const ENDED = "This room has ended. Ask the host for a new QR code.";

// One per room. It uses hibernating WebSockets, so a quiet room costs nothing while
// its phones stay connected. Hibernating clears memory, so everything that matters is
// saved: finished strokes, the game, who may be let in, and where the room is listed.
export class RoomObject extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG)); // answered without waking the room
    this.seconds = Number(env.ROUND_SECONDS) || undefined; // set only by the tests
    this.meta = null; // { code, viewerId, resumeKey, hostKey, at, idleAt }; null if the room doesn't exist
    this.counts = new WeakMap(); // socket -> messages in this second
    this.guessedAt = new WeakMap();
    ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.get(["meta", "place", "game", "knocks", "listed"]);
      this.room = new Room({ seconds: this.seconds });
      this.knocks = saved.get("knocks") ?? {}; // id -> { number, porch }
      this.listed = saved.get("listed") ?? {}; // porch -> the name shown there
      this.meta = saved.get("meta") ?? null;
      if (!this.meta) return;
      for (const row of this.sql.exec("SELECT id, g, c, points FROM strokes ORDER BY n")) {
        this.room.restore({ id: row.id, g: row.g, c: row.c, points: JSON.parse(row.points) });
      }
      Object.assign(this.room, saved.get("place")); // scene, look and tint
      this.room.game = Game.load(saved.get("game"), { seconds: this.seconds });
      this.logged = this.room.game.rounds.length;
      this.room.pose = this.#sockets("quest")[0]?.deserializeAttachment()?.pose ?? null;
    });
  }

  async init({ code, viewerId, resumeKey, hostKey, level }) {
    this.sql.exec("CREATE TABLE IF NOT EXISTS strokes (n INTEGER PRIMARY KEY AUTOINCREMENT, id INTEGER UNIQUE NOT NULL, g INTEGER NOT NULL, c TEXT, points TEXT NOT NULL)");
    const now = Date.now();
    this.room = new Room({ level, seconds: this.seconds });
    this.logged = 0;
    this.meta = { code, viewerId, resumeKey, hostKey, at: now, idleAt: now + LIMITS.roomIdleMs };
    this.ctx.storage.put({ meta: this.meta, game: this.room.game.save() });
    await this.#schedule();
  }

  // ---------------------------------------------------------------- telling people

  #sockets(role, except) {
    return this.ctx.getWebSockets(role).filter((ws) => ws !== except && ws.readyState === WebSocket.OPEN);
  }

  #hosts(except) {
    return this.#sockets("viewer", except).filter((ws) => ws.deserializeAttachment().host);
  }

  #send(sockets, msg) {
    const data = JSON.stringify(msg);
    for (const ws of sockets) {
      try { ws.send(data); } catch { /* it's closing; webSocketClose follows */ }
    }
  }

  #announce(except) {
    this.#send(this.#sockets(undefined, except), {
      t: "room",
      quest: this.#sockets("quest", except).length > 0,
      viewers: this.#sockets("viewer", except).map((ws) => ws.deserializeAttachment().name),
    });
  }

  // Saves the game, and tells everyone how it stands. Only the headset is sent the word early.
  async #shareGame() {
    const { game } = this.room;
    this.ctx.storage.put("game", game.save());
    this.#send(this.#sockets("quest"), { t: "round", round: game.view(true) });
    this.#send(this.#sockets("viewer"), { t: "round", round: game.view(false) });
    if (game.rounds.length > this.logged) this.#send(this.#sockets("viewer"), { t: "log", log: game.log() });
    this.logged = game.rounds.length;
    await this.#schedule();
  }

  // ---------------------------------------------------------------- coming in

  async fetch(request) {
    const role = request.headers.get("x-role");
    if (!this.meta) return refuse("ended", ENDED);
    const viewers = this.#sockets("viewer");
    if (role === "viewer" && viewers.length >= LIMITS.maxViewers) return refuse("full-room", "This room is full.");
    if (role === "quest") {
      const current = this.#sockets("quest");
      const known = request.headers.get("x-resume") === this.meta.resumeKey;
      // A headset that was let in has no code, and comes back with the room's key.
      if (request.headers.get("x-let-in") && !known) return refuse("ended", "This room has ended. Join it again from the lobby.");
      // Only the headset that already holds the room may replace its own dropped connection.
      if (current.length && !known) return refuse("taken", "A headset is already drawing in this room.");
      for (const ws of current) ws.close(4001, "replaced");
    }

    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server, [role]);
    server.serializeAttachment(role === "quest" ? {} : { name: decodeURIComponent(request.headers.get("x-name") ?? ""), porch: request.headers.get("x-porch") });
    if (role === "quest") this.#send([server], { t: "joined", v: PROTOCOL, resume: this.meta.resumeKey, room: this.meta.viewerId });
    for (const part of this.room.snapshot(Date.now(), role === "quest")) this.#send([server], part);
    this.#announce();
    if (role === "quest") {
      for (const id of Object.keys(this.knocks)) await this.#endKnock(id, false, false);
      await this.#listOnPorches();
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, data) {
    if (!this.meta || ws.readyState !== WebSocket.OPEN) return;
    if (typeof data !== "string" || data.length > LIMITS.maxFrameBytes) return;
    const isQuest = this.ctx.getTags(ws).includes("quest");
    if (this.#tooMany(ws, isQuest ? MAX_FRAMES_PER_SECOND : MAX_ASKS_PER_SECOND)) return;
    let frame;
    try { frame = JSON.parse(data); } catch { return; }
    if (!isQuest) {
      for (const m of [frame].flat().slice(0, 8)) if (m && typeof m === "object") await this.#fromViewer(ws, m);
      return;
    }
    const out = this.room.applyFrame(frame);
    if (out.length) this.#send(this.#sockets("viewer"), out);
    for (const m of out) this.#save(m, ws);
    if (this.room.takeNews()) await this.#shareGame();
  }

  #tooMany(ws, most) {
    const second = Math.floor(Date.now() / 1000);
    const c = this.counts.get(ws);
    const n = c?.second === second ? c.n + 1 : 1;
    this.counts.set(ws, { second, n });
    return n > most;
  }

  #save(m, ws) {
    if (m.t === "end") {
      const s = this.room.strokes.get(m.id);
      if (s) this.sql.exec("INSERT OR REPLACE INTO strokes (id, g, c, points) VALUES (?, ?, ?, ?)", s.id, s.g, s.c ?? null, JSON.stringify(s.points));
    } else if (m.t === "remove") {
      for (const id of m.ids) this.sql.exec("DELETE FROM strokes WHERE id = ?", id);
    } else if (m.t === "clear") {
      this.sql.exec("DELETE FROM strokes");
    } else if (m.t === "move") {
      for (const id of m.ids) {
        const s = this.room.strokes.get(id);
        if (s) this.sql.exec("UPDATE strokes SET points = ? WHERE id = ?", JSON.stringify(s.points), id);
      }
    } else if (m.t === "scene" || m.t === "tint") {
      const { scene, look, tint } = this.room;
      this.ctx.storage.put("place", { scene, look, tint });
    } else if (m.t === "pose") {
      ws.serializeAttachment({ pose: this.room.pose });
    }
  }

  // Watchers can guess. The room's creator can also let a headset in.
  async #fromViewer(ws, m) {
    if (m.t === "guess") {
      const now = Date.now();
      if (now - (this.guessedAt.get(ws) ?? 0) < LIMITS.guessEveryMs) return this.#send([ws], { t: "verdict", verdict: "wait" });
      this.guessedAt.set(ws, now);
      const verdict = this.room.guess(m.text, ws.deserializeAttachment().name, now);
      if (verdict) this.#send([ws], { t: "verdict", verdict });
      if (this.room.takeNews()) await this.#shareGame();
    } else if (m.t === "host" && m.key === this.meta.hostKey && !ws.deserializeAttachment().host) {
      ws.serializeAttachment({ ...ws.deserializeAttachment(), host: true });
      this.#send([ws], { t: "hosting" });
      for (const [id, { number }] of Object.entries(this.knocks)) this.#send([ws], { t: "knock", id, number });
      await this.#listOnPorches();
    } else if (m.t === "admit" && ws.deserializeAttachment().host && typeof m.id === "string") {
      await this.#endKnock(m.id, m.ok === true, true);
    }
  }

  async webSocketClose(ws, code) {
    try { ws.close(code === 1005 || code === 1006 ? 1000 : code); } catch { /* already closed */ }
    if (!this.meta) return;
    this.#announce(ws);
    if (!this.#hosts(ws).length) for (const id of Object.keys(this.knocks)) await this.#endKnock(id, false, false); // nobody is left to answer
    await this.#listOnPorches(ws);
    if (!this.#sockets(undefined, ws).length) await this.#stayUntil(Date.now() + LIMITS.roomIdleMs);
  }

  webSocketError(ws) {
    return this.webSocketClose(ws, 1011);
  }

  // ---------------------------------------------------------------- letting a headset in
  // A headset without a code waits on the porch of its internet address (porch.js). The
  // creator checks the number on both screens, then lets it in.

  // Lists this room where its creator is, while it has no headset.
  async #listOnPorches(except) {
    const want = {};
    if (this.meta && !this.#sockets("quest", except).length) {
      for (const ws of this.#hosts(except)) {
        const { porch, name } = ws.deserializeAttachment();
        want[porch] ??= name;
      }
    }
    const before = this.listed;
    this.listed = want;
    this.ctx.storage.put("listed", want);
    const calls = [];
    for (const porch in want) if (before[porch] !== want[porch]) calls.push(this.#porch(porch).open(this.meta.viewerId, want[porch]));
    for (const porch in before) if (!(porch in want)) calls.push(this.#porch(porch).close(this.ownId));
    await Promise.all(calls);
  }

  get ownId() {
    return this.meta?.viewerId ?? this.endedId;
  }

  #porch(id) {
    return this.env.PORCHES.get(this.env.PORCHES.idFromString(id));
  }

  // Returns the number to show on both screens, or null for no.
  knock(id, porch) {
    const hosts = this.#hosts();
    const taken = Object.values(this.knocks).map((k) => k.number);
    if (!this.meta || !hosts.length || this.#sockets("quest").length || taken.length >= LIMITS.maxKnocks) return null;
    let number;
    do number = 10 + secureInt(90); while (taken.includes(number));
    this.knocks[id] = { number, porch };
    this.ctx.storage.put("knocks", this.knocks);
    this.#send(hosts, { t: "knock", id, number });
    return number;
  }

  knockGone(id) {
    if (!Object.hasOwn(this.knocks, id)) return;
    delete this.knocks[id];
    this.ctx.storage.put("knocks", this.knocks);
    this.#send(this.#hosts(), { t: "knock-over", id });
  }

  async #endKnock(id, ok, wait) {
    if (!Object.hasOwn(this.knocks, id)) return;
    const { porch } = this.knocks[id];
    this.knockGone(id);
    const free = !this.#sockets("quest").length;
    const pass = ok && free ? { room: this.meta.viewerId, resume: this.meta.resumeKey } : null;
    await this.#porch(porch).answer(id, this.meta.viewerId, pass, wait && free);
    if (pass) for (const other of Object.keys(this.knocks)) await this.#endKnock(other, false, false); // there's room for one
  }

  // ---------------------------------------------------------------- time

  // A room has only one alarm: the end of the round, or the time to tidy up.
  async #schedule() {
    await this.ctx.storage.setAlarm(Math.min(this.room.game.deadline ?? Infinity, this.meta.idleAt));
  }

  async #stayUntil(idleAt) {
    this.meta.idleAt = idleAt;
    this.ctx.storage.put("meta", this.meta);
    await this.#schedule();
  }

  async alarm() {
    if (!this.meta) return;
    const now = Date.now();
    if (this.room.game.tick(now)) await this.#shareGame();
    if (now < this.meta.idleAt) return this.#schedule();
    // Everyone has been gone for a while, or it has been a day.
    if (this.#sockets().length && now - this.meta.at < MAX_ROOM_AGE_MS) return this.#stayUntil(now + LIMITS.roomIdleMs);
    await this.#end();
  }

  async #end() {
    const { code, viewerId } = this.meta;
    for (const id of Object.keys(this.knocks)) await this.#endKnock(id, false, false);
    await this.env.DIRECTORY.get(this.env.DIRECTORY.idFromName("directory")).release(code, viewerId);
    this.endedId = viewerId;
    this.meta = null;
    await this.#listOnPorches();
    this.#send(this.#sockets(), { t: "error", why: "ended", msg: "This room has ended." });
    for (const ws of this.#sockets()) ws.close(4000, "ended: This room has ended.");
    await this.ctx.storage.deleteAll();
    this.room = new Room({ seconds: this.seconds });
  }
}
