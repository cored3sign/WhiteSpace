import { DurableObject } from "cloudflare:workers";
import { CODE_GUESSES, ROOM_CREATES as CREATES, countEvent, isLocked, makeCode, makeToken } from "../../server/rooms.js";

const DAY_MS = 24 * 60 * 60 * 1000;

// One per deployment. Maps headset codes to rooms, and counts wrong codes and new
// rooms per address. It's only used when creating or joining a room; drawing never
// touches it.
export class Directory extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS codes (code TEXT PRIMARY KEY, viewer_id TEXT NOT NULL, at INTEGER NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS events (k TEXT PRIMARY KEY, count INTEGER NOT NULL, first INTEGER NOT NULL, until INTEGER NOT NULL)");
  }

  // The tests create many rooms from one address, and set a higher limit.
  get #creates() {
    return { ...CREATES, max: Number(this.env.ROOM_CREATES_MAX) || CREATES.max };
  }

  #event(k) {
    return this.sql.exec("SELECT count, first, until FROM events WHERE k = ?", k).toArray()[0];
  }

  #count(k, rule) {
    const r = countEvent(this.#event(k), rule);
    this.sql.exec("INSERT OR REPLACE INTO events (k, count, first, until) VALUES (?, ?, ?, ?)", k, r.count, r.first, r.until);
  }

  #viewerIdOf(code) {
    return this.sql.exec("SELECT viewer_id FROM codes WHERE code = ?", code).toArray()[0]?.viewer_id;
  }

  async create(address) {
    const k = `create ${address}`;
    if (isLocked(this.#event(k))) return null;
    this.#count(k, this.#creates);
    const code = makeCode((c) => this.#viewerIdOf(c) !== undefined);
    const viewerId = makeToken();
    this.sql.exec("INSERT INTO codes (code, viewer_id, at) VALUES (?, ?, ?)", code, viewerId, Date.now());
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + DAY_MS / 2);
    return { code, viewerId, resumeKey: makeToken(), hostKey: makeToken() };
  }

  find(address, code) {
    const k = `guess ${address}`;
    if (isLocked(this.#event(k))) return { why: "locked", msg: "Too many wrong codes. Wait a few minutes and try again." };
    const viewerId = this.#viewerIdOf(code);
    if (viewerId) return { viewerId };
    this.#count(k, CODE_GUESSES);
    return { why: "no-room", msg: "No room with that code. Create one in the lobby first." };
  }

  release(code, viewerId) {
    this.sql.exec("DELETE FROM codes WHERE code = ? AND viewer_id = ?", code, viewerId);
  }

  // Twice a day, forget old addresses, and any codes whose room failed to release them.
  async alarm() {
    const now = Date.now();
    this.sql.exec("DELETE FROM events WHERE first < ? AND until < ?", now - CREATES.windowMs, now);
    this.sql.exec("DELETE FROM codes WHERE at < ?", now - 2 * DAY_MS);
    const left = this.sql.exec("SELECT (SELECT COUNT(*) FROM codes) + (SELECT COUNT(*) FROM events) AS n").one().n;
    if (left > 0) await this.ctx.storage.setAlarm(now + DAY_MS / 2);
  }
}
