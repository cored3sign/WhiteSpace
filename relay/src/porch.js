import { DurableObject } from "cloudflare:workers";
import { LIMITS, PING, PONG, PROTOCOL, makeToken } from "../../server/rooms.js";
import { refuse } from "./refuse.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const MOST_ROOMS = 20;
const MOST_HEADSETS = 20;

// One per internet address: the headsets there that are looking for a room, and the
// rooms they may ask to join, which are those whose creator is at the same address.
// Headsets are shown throwaway ids, never a room's real keys.
export class Porch extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
    this.sql.exec("CREATE TABLE IF NOT EXISTS rooms (viewer_id TEXT PRIMARY KEY, id TEXT NOT NULL, name TEXT NOT NULL, at INTEGER NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS refused (viewer_id TEXT PRIMARY KEY, until INTEGER NOT NULL)");
  }

  #list() {
    const rooms = this.sql.exec("SELECT id, name FROM rooms ORDER BY at LIMIT ?", MOST_ROOMS).toArray();
    return JSON.stringify({ t: "nearby", v: PROTOCOL, rooms });
  }

  #tellAll() {
    const list = this.#list();
    for (const ws of this.ctx.getWebSockets()) trySend(ws, list);
  }

  // ---- from rooms

  async open(viewerId, name) {
    this.sql.exec("INSERT INTO rooms (viewer_id, id, name, at) VALUES (?, ?, ?, ?) ON CONFLICT (viewer_id) DO UPDATE SET name = excluded.name, at = excluded.at", viewerId, makeToken(), name, Date.now());
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + DAY_MS);
    this.#tellAll();
  }

  close(viewerId) {
    this.sql.exec("DELETE FROM rooms WHERE viewer_id = ?", viewerId);
    this.#tellAll();
  }

  // The answer to a headset's knock. `pass` is the room's key, or null for no. After a
  // real no, this address must wait before it asks that room again.
  answer(knockId, viewerId, pass, wait) {
    const ws = this.ctx.getWebSockets().find((s) => s.deserializeAttachment()?.id === knockId);
    ws?.serializeAttachment(null);
    if (!pass && wait) this.sql.exec("INSERT OR REPLACE INTO refused (viewer_id, until) VALUES (?, ?)", viewerId, Date.now() + LIMITS.refusedMs);
    if (ws) trySend(ws, JSON.stringify(pass ? { t: "admitted", ...pass } : { t: "refused", why: wait ? "no" : "gone" }));
  }

  // ---- from headsets

  async fetch() {
    if (this.ctx.getWebSockets().length >= MOST_HEADSETS) return refuse("other", "Too many headsets are looking for a room here.");
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.send(this.#list());
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, data) {
    if (typeof data !== "string" || data.length > 2000) return;
    let list;
    try { list = [JSON.parse(data)].flat(); } catch { return; }
    const m = list.slice(0, 8).find((x) => x?.t === "knock" && typeof x.id === "string");
    const viewerId = m && this.sql.exec("SELECT viewer_id FROM rooms WHERE id = ?", m.id).toArray()[0]?.viewer_id;
    if (!viewerId) return;
    await this.#giveUp(ws);
    const until = this.sql.exec("SELECT until FROM refused WHERE viewer_id = ?", viewerId).toArray()[0]?.until ?? 0;
    const id = makeToken();
    ws.serializeAttachment({ id, viewerId });
    const wait = Date.now() < until;
    const number = wait ? null : await this.#room(viewerId).knock(id, this.ctx.id.toString());
    if (number === null) ws.serializeAttachment(null);
    trySend(ws, JSON.stringify(number === null ? { t: "refused", why: wait ? "no" : "gone" } : { t: "knocking", number }));
  }

  async webSocketClose(ws, code) {
    try { ws.close(code === 1005 || code === 1006 ? 1000 : code); } catch { /* already closed */ }
    await this.#giveUp(ws);
  }

  webSocketError(ws) {
    return this.webSocketClose(ws, 1011);
  }

  #room(viewerId) {
    return this.env.ROOMS.get(this.env.ROOMS.idFromName(viewerId));
  }

  // The headset asked someone else, or went away.
  async #giveUp(ws) {
    const knock = ws.deserializeAttachment();
    if (!knock) return;
    ws.serializeAttachment(null);
    await this.#room(knock.viewerId).knockGone(knock.id);
  }

  // Once a day, forgets rooms that failed to say they had closed.
  async alarm() {
    const now = Date.now();
    this.sql.exec("DELETE FROM rooms WHERE at < ?", now - DAY_MS);
    this.sql.exec("DELETE FROM refused WHERE until < ?", now);
    if (this.sql.exec("SELECT COUNT(*) AS n FROM rooms").one().n > 0) await this.ctx.storage.setAlarm(now + DAY_MS);
  }
}

function trySend(ws, data) {
  try { ws.send(data); } catch { /* it's closing; webSocketClose follows */ }
}
