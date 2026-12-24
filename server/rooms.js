// Room state for WhiteSpace. Pure logic with no networking, shared by the local
// Node server (server/server.js) and the Cloudflare relay (relay/src).
//
// A room holds the drawing (3D strokes), the headset's latest head pose and the
// game, so a phone that joins late gets the full picture at once.
//
// Points are integers, four per point: x, y, z in tenths of a millimetre and
// line width as a percentage (1-100) of the widest line.

import { moveWire } from "../web/ink.js";
import { Game } from "./game.js";

export const LIMITS = {
  maxStrokes: 2000,
  maxPointsPerStroke: 10000,
  maxPointsPerRoom: 200000,
  maxViewers: 16,
  maxBatch: 64, // messages in one frame from the headset
  maxFrameBytes: 256 * 1024,
  guessEveryMs: 700, // the page waits a little longer than this
  maxKnocks: 4, // headsets waiting to be let in to one room
  refusedMs: 30_000,
  snapshotPartNumbers: 40000, // split big snapshots so no frame gets near 1 MiB
  roomIdleMs: 2 * 60 * 60 * 1000, // drop rooms idle for 2 hours
};

export const STRIDE = 4;
export const SCENES = ["blank", "park", "city", "office", "home", "room"]; // "room" is the artist's own; watchers see a blank one
export const LOOKS = 5; // versions of each scene, numbered from 1; see tools/make-scenes.mjs
export const TINTS = ["white", "butter", "blush", "mint", "sky", "lilac", "night"];
export const STROKES = ["red", "orange", "gold", "green", "blue", "purple", "pink"]; // or none: the ink of the space
export const PROTOCOL = 5; // for the headset app and the server; see AGENTS.md

// Asked by phones and headsets to find out whether a quiet connection still works.
export const PING = '{"t":"ping"}';
export const PONG = '{"t":"pong"}';
export const HELLO = { app: "whitespace", v: PROTOCOL };
const MAX_COORD = 1_000_000; // 100 m, in tenths of a millimetre

const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const isNumArray = (a, len) => Array.isArray(a) && a.length === len && a.every(isNum);
const isId = (v) => Number.isSafeInteger(v) && v >= 0;

function validPoints(p) {
  if (!Array.isArray(p) || p.length === 0 || p.length % STRIDE !== 0) return false;
  for (let i = 0; i < p.length; i++) {
    if (!Number.isInteger(p[i])) return false;
    if (i % STRIDE === 3 ? p[i] < 1 || p[i] > 100 : Math.abs(p[i]) > MAX_COORD) return false;
  }
  return true;
}

// Both hands, left first: null, or a position and a turn in one list.
const validHands = (h) => Array.isArray(h) && h.length === 2 && h.every((v) => v === null || isNumArray(v, 7));

// A move: turn by the quaternion q, then shift by p (metres).
function validMove({ p, q }) {
  return isNumArray(p, 3) && p.every((v) => Math.abs(v) <= 100) && isNumArray(q, 4) && Math.abs(Math.hypot(...q) - 1) < 0.01;
}

export class Room {
  constructor({ level, seconds, now = Date.now() } = {}) {
    this.strokes = new Map(); // id -> { id, g, points, c? }, in drawing order
    this.total = 0; // points in the room
    this.pose = null; // { p: [x,y,z], q: [x,y,z,w], h: hands }
    this.game = new Game({ level, seconds });
    this.news = false; // the game has changed since takeNews()
    this.scene = "blank";
    this.look = 1;
    this.tint = "white";
    this.touched = now;
  }

  // Puts back a stroke that was saved earlier.
  restore({ id, g, points, c }) {
    this.strokes.set(id, { id, g, points, ...(c && { c }) });
    this.total += points.length / STRIDE;
  }

  // Everything someone needs on arrival, as one or more messages. Only the artist
  // gets the word.
  snapshot(now = Date.now(), forArtist = false) {
    const parts = [[]];
    let size = 0;
    for (const s of this.strokes.values()) {
      if (size > 0 && size + s.points.length > LIMITS.snapshotPartNumbers) {
        parts.push([]);
        size = 0;
      }
      parts.at(-1).push({ id: s.id, g: s.g, p: s.points, ...(s.c && { c: s.c }) });
      size += s.points.length;
    }
    return parts.map((strokes, part) => {
      const msg = { t: "snapshot", part, of: parts.length, strokes };
      if (part === 0) Object.assign(msg, {
        pose: this.pose, scene: this.scene, look: this.look, tint: this.tint, round: this.game.view(forArtist, now), log: this.game.log(),
      });
      return msg;
    });
  }

  // True if everyone should be told about the game again.
  // A watcher's guess. Returns the verdict, or null if no round is on.
  guess(text, name, now = Date.now()) {
    const before = this.game.state;
    const verdict = this.game.guess(text, name, now);
    if (this.game.state !== before) this.news = true; // right, or the time was already up
    return verdict;
  }

  takeNews() {
    const news = this.news;
    this.news = false;
    return news;
  }

  idsOf(g) {
    return [...this.strokes.values()].filter((s) => s.g === g).map((s) => s.id);
  }

  // Applies one frame from the headset: a message or a list of them. Returns the
  // messages to pass on to viewers; invalid ones are dropped.
  applyFrame(frame, now = Date.now()) {
    const list = Array.isArray(frame) ? frame.slice(0, LIMITS.maxBatch) : [frame];
    return list.map((m) => this.apply(m, now)).filter(Boolean);
  }

  apply(msg, now = Date.now()) {
    if (!msg || typeof msg !== "object") return null;
    this.touched = now;
    switch (msg.t) {
      case "begin": {
        // g groups strokes that undo together, such as the lines of a clue shape.
        const g = msg.g ?? msg.id;
        if (!isId(msg.id) || !isId(g) || this.strokes.has(msg.id)) return null;
        if (this.strokes.size >= LIMITS.maxStrokes) return null;
        const color = STROKES.includes(msg.c) && { c: msg.c };
        this.strokes.set(msg.id, { id: msg.id, g, points: [], ...color });
        return { t: "begin", id: msg.id, g, ...color };
      }
      case "pts": {
        const s = this.strokes.get(msg.id);
        if (!s || !validPoints(msg.p)) return null;
        const n = msg.p.length / STRIDE;
        if (s.points.length / STRIDE + n > LIMITS.maxPointsPerStroke) return null;
        if (this.total + n > LIMITS.maxPointsPerRoom) return null;
        for (const v of msg.p) s.points.push(v);
        this.total += n;
        return { t: "pts", id: msg.id, p: msg.p };
      }
      case "end":
        return this.strokes.has(msg.id) ? { t: "end", id: msg.id } : null;
      case "pose": {
        if (!isNumArray(msg.p, 3) || !isNumArray(msg.q, 4)) return null;
        this.pose = { p: msg.p, q: msg.q, ...(validHands(msg.h) && { h: msg.h }) };
        return { t: "pose", ...this.pose };
      }
      // The headset keeps the undo history and sends plain edits. g is a stroke group.
      case "remove": {
        const ids = this.idsOf(msg.g);
        if (ids.length === 0) return null;
        for (const id of ids) {
          this.total -= this.strokes.get(id).points.length / STRIDE;
          this.strokes.delete(id);
        }
        return { t: "remove", ids };
      }
      case "drag": // while it's being moved: shown, but not kept
      case "move": {
        const ids = this.idsOf(msg.g);
        if (ids.length === 0 || !validMove(msg)) return null;
        if (msg.t === "move") {
          const moved = ids.map((id) => moveWire(this.strokes.get(id).points, msg.p, msg.q));
          if (moved.some((points) => points.some((v) => Math.abs(v) > MAX_COORD))) return null;
          ids.forEach((id, i) => { this.strokes.get(id).points = moved[i]; });
        }
        return { t: msg.t, ids, p: msg.p, q: msg.q };
      }
      case "scene": {
        if (!SCENES.includes(msg.name)) return null;
        this.scene = msg.name;
        this.look = Number.isInteger(msg.look) && msg.look >= 1 && msg.look <= LOOKS ? msg.look : 1;
        return { t: "scene", name: this.scene, look: this.look };
      }
      case "tint": {
        if (!TINTS.includes(msg.name)) return null;
        this.tint = msg.name;
        return { t: "tint", name: msg.name };
      }
      case "clear":
        return this.clear();
      case "game": {
        const turn = this.game.turn;
        if (!this.game.command(msg.do, now)) return null;
        this.news = true;
        return this.game.turn > turn ? this.clear() : null; // a new round gets a clean page
      }
      default:
        return null;
    }
  }

  clear() {
    this.strokes.clear();
    this.total = 0;
    return { t: "clear" };
  }
}

// ---------------------------------------------------------------- keys
// Each room has separate keys, so knowing one doesn't grant another role:
//   code       6 digits, typed on the headset; pairs a headset
//   viewerId   long random id in the phones' QR link; watching only
//   resumeKey  long random id given to the headset, to reclaim its place after a drop
//   hostKey    long random id kept by the creator's browser, to let a headset in

export const CODE_RE = /^\d{6}$/;
export const TOKEN_RE = /^[A-Za-z0-9_-]{22}$/;

// An unbiased random integer from 0 to max - 1.
export function secureInt(max) {
  const limit = Math.floor(2 ** 32 / max) * max;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf); while (buf[0] >= limit);
  return buf[0] % max;
}

export function makeCode(isTaken, rand = () => secureInt(1_000_000)) {
  for (let i = 0; i < 1000; i++) {
    const code = String(rand()).padStart(6, "0");
    if (!isTaken(code)) return code;
  }
  throw new Error("no free room codes");
}

export function makeToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

// ---------------------------------------------------------------- limits per address

// Counts events per address in a time window, then blocks the address for a while.
export const CODE_GUESSES = { max: 5, windowMs: 60_000, lockMs: 5 * 60_000 };
export const ROOM_CREATES = { max: 10, windowMs: 10 * 60_000, lockMs: 10 * 60_000 };

export const isLocked = (rec, now = Date.now()) => !!rec && now < rec.until;

// Returns the record after one more event.
export function countEvent(rec, rule, now = Date.now()) {
  const next = !rec || now - rec.first > rule.windowMs ? { count: 0, first: now, until: 0 } : { ...rec };
  next.count += 1;
  if (next.count >= rule.max) next.until = now + rule.lockMs;
  return next;
}

// ---------------------------------------------------------------- nicknames

// A short list for a family-friendly game. It catches the obvious cases only.
const BLOCKED = ["fuck", "shit", "cunt", "bitch", "nigg", "fagg", "whore", "slut", "rapist", "hitler", "penis", "vagina", "pussy", "asshole"];
const LEET = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t" };

export function cleanName(name) {
  const s = String(name ?? "").replace(/[^\p{L}\p{N} _.-]/gu, "").trim().slice(0, 20);
  const plain = s.normalize("NFKD").toLowerCase().replace(/[013457]/g, (d) => LEET[d]).replace(/[^\p{L}]/gu, "");
  return !s || BLOCKED.some((w) => plain.includes(w)) ? "Guest" : s;
}
