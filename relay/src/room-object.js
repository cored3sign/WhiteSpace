import { DurableObject } from "cloudflare:workers";
import { LIMITS, Room } from "../../server/rooms.js";
import { refuse } from "./index.js";

const MAX_ROOM_AGE_MS = 24 * 60 * 60 * 1000;
const MAX_FRAMES_PER_SECOND = 60; // the headset sends 15

// One per room. It uses hibernating WebSockets, so a quiet room costs nothing while
// its phones stay connected. Finished strokes are saved, because hibernating clears memory.
export class RoomObject extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.room = new Room();
    this.meta = null; // { code, viewerId, resumeKey, at }; null if the room doesn't exist
    this.second = 0;
    this.frames = 0;
    ctx.blockConcurrencyWhile(async () => {
      this.meta = (await ctx.storage.get("meta")) ?? null;
      if (!this.meta) return;
      for (const row of this.sql.exec("SELECT id, g, points FROM strokes ORDER BY n")) {
        this.room.restore({ id: row.id, g: row.g, points: JSON.parse(row.points) });
      }
      this.room.round = (await ctx.storage.get("round")) ?? null;
      this.room.pose = this.#sockets("quest")[0]?.deserializeAttachment()?.pose ?? null;
    });
  }

  async init({ code, viewerId, resumeKey }) {
    this.sql.exec("CREATE TABLE IF NOT EXISTS strokes (n INTEGER PRIMARY KEY AUTOINCREMENT, id INTEGER UNIQUE NOT NULL, g INTEGER NOT NULL, points TEXT NOT NULL)");
    this.meta = { code, viewerId, resumeKey, at: Date.now() };
    await this.ctx.storage.put("meta", this.meta);
    await this.ctx.storage.setAlarm(Date.now() + LIMITS.roomIdleMs);
  }

  #sockets(role, except) {
    return this.ctx.getWebSockets(role).filter((ws) => ws !== except && ws.readyState === WebSocket.OPEN);
  }

  #info(except) {
    return {
      t: "room",
      quest: this.#sockets("quest", except).length > 0,
      viewers: this.#sockets("viewer", except).map((ws) => ws.deserializeAttachment().name),
    };
  }

  #send(sockets, msg) {
    const data = JSON.stringify(msg);
    for (const ws of sockets) {
      try { ws.send(data); } catch { /* it's closing; webSocketClose follows */ }
    }
  }

  #announce(except) {
    this.#send(this.#sockets(undefined, except), this.#info(except));
  }

  async fetch(request) {
    const role = request.headers.get("x-role");
    if (!this.meta) return refuse("This room has ended. Ask the host for a new QR code.");
    if (role === "viewer" && this.#sockets("viewer").length >= LIMITS.maxViewers) return refuse("This room is full.");
    if (role === "host" && this.#sockets("host").length >= LIMITS.maxHosts) return refuse("This room is open in too many tabs.");
    if (role === "quest") {
      const current = this.#sockets("quest");
      // Only the headset that already holds the room may replace its own dropped connection.
      if (current.length && request.headers.get("x-resume") !== this.meta.resumeKey) {
        return refuse("A headset is already drawing in this room.");
      }
      for (const ws of current) ws.close(4001, "replaced");
    }

    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server, [role]);
    server.serializeAttachment({ role, name: decodeURIComponent(request.headers.get("x-name") ?? "") });
    if (role === "quest") this.#send([server], { t: "joined", resume: this.meta.resumeKey });
    if (role !== "host") for (const part of this.room.snapshot()) this.#send([server], part);
    this.#announce();
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, data) {
    if (ws.readyState !== WebSocket.OPEN || ws.deserializeAttachment()?.role !== "quest") return;
    if (typeof data !== "string" || data.length > LIMITS.maxFrameBytes) return;
    const second = Math.floor(Date.now() / 1000);
    if (second !== this.second) { this.second = second; this.frames = 0; }
    if (++this.frames > MAX_FRAMES_PER_SECOND) return;
    let frame;
    try { frame = JSON.parse(data); } catch { return; }
    const out = this.room.applyFrame(frame);
    if (out.length === 0) return;
    this.#send(this.#sockets("viewer"), out);
    for (const m of out) this.#save(m, ws);
  }

  #save(m, ws) {
    if (m.t === "end") {
      const s = this.room.strokes.get(m.id);
      if (s) this.sql.exec("INSERT OR REPLACE INTO strokes (id, g, points) VALUES (?, ?, ?)", s.id, s.g, JSON.stringify(s.points));
    } else if (m.t === "remove") {
      for (const id of m.ids) this.sql.exec("DELETE FROM strokes WHERE id = ?", id);
    } else if (m.t === "clear") {
      this.sql.exec("DELETE FROM strokes");
    } else if (m.t === "round") {
      this.ctx.storage.put("round", this.room.round);
    } else if (m.t === "pose") {
      ws.serializeAttachment({ role: "quest", pose: this.room.pose });
    }
  }

  async webSocketClose(ws, code) {
    try { ws.close(code === 1005 || code === 1006 ? 1000 : code); } catch { /* already closed */ }
    if (!this.meta) return;
    this.#announce(ws);
    if (this.#sockets("quest", ws).length + this.#sockets("viewer", ws).length === 0) {
      await this.ctx.storage.setAlarm(Date.now() + LIMITS.roomIdleMs);
    }
  }

  webSocketError(ws) {
    return this.webSocketClose(ws, 1011);
  }

  // Ends the room once everyone has been gone for a while, or after a day.
  async alarm() {
    if (!this.meta) return;
    const playing = this.#sockets("quest").length + this.#sockets("viewer").length > 0;
    if (playing && Date.now() - this.meta.at < MAX_ROOM_AGE_MS) {
      await this.ctx.storage.setAlarm(Date.now() + LIMITS.roomIdleMs);
      return;
    }
    const { code, viewerId } = this.meta;
    await this.env.DIRECTORY.get(this.env.DIRECTORY.idFromName("directory")).release(code, viewerId);
    this.meta = null;
    this.#send(this.#sockets(), { t: "error", msg: "This room has ended." });
    for (const ws of this.#sockets()) ws.close(4000, "room ended");
    await this.ctx.storage.deleteAll();
    this.room = new Room();
  }
}
