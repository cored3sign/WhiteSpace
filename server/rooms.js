import { randomBytes, randomInt } from "node:crypto";

// Room state for WhiteSpace. Pure logic, no networking, so it can be unit tested.
//
// A room holds the drawing (a list of 3D strokes) and the latest head pose of the
// Quest player, so a phone that joins late gets the full picture at once.

export const LIMITS = {
  maxStrokes: 2000,
  maxPointsPerStroke: 20000,
  maxViewers: 16,
  roomIdleMs: 2 * 60 * 60 * 1000, // drop rooms idle for 2 hours
};

const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const isNumArray = (a, len) =>
  Array.isArray(a) && (len === undefined || a.length === len) && a.every(isNum);

export class Room {
  constructor(code, now = Date.now()) {
    this.code = code;
    this.strokes = new Map(); // id -> { id, points: number[] (x,y,z,...) }
    this.order = []; // stroke ids in drawing order, for undo
    this.pose = null; // { p: [x,y,z], q: [x,y,z,w] }
    this.touched = now;
  }

  snapshot() {
    return {
      t: "snapshot",
      strokes: this.order.map((id) => ({ id, p: this.strokes.get(id).points })),
      pose: this.pose,
    };
  }

  // Applies a message from the Quest player. Returns the message to relay to
  // viewers, or null if it was invalid and should be dropped.
  apply(msg, now = Date.now()) {
    if (!msg || typeof msg !== "object") return null;
    this.touched = now;
    switch (msg.t) {
      case "begin": {
        if (!isNum(msg.id) || this.strokes.has(msg.id)) return null;
        if (this.order.length >= LIMITS.maxStrokes) return null;
        this.strokes.set(msg.id, { id: msg.id, points: [] });
        this.order.push(msg.id);
        return { t: "begin", id: msg.id };
      }
      case "pts": {
        const s = this.strokes.get(msg.id);
        if (!s || !isNumArray(msg.p) || msg.p.length % 3 !== 0) return null;
        if (s.points.length + msg.p.length > LIMITS.maxPointsPerStroke * 3) return null;
        s.points.push(...msg.p);
        return { t: "pts", id: msg.id, p: msg.p };
      }
      case "end": {
        if (!this.strokes.has(msg.id)) return null;
        return { t: "end", id: msg.id };
      }
      case "pose": {
        if (!isNumArray(msg.p, 3) || !isNumArray(msg.q, 4)) return null;
        this.pose = { p: msg.p, q: msg.q };
        return { t: "pose", p: msg.p, q: msg.q };
      }
      case "undo": {
        const id = this.order.pop();
        if (id === undefined) return null;
        this.strokes.delete(id);
        return { t: "remove", id };
      }
      case "clear": {
        this.strokes.clear();
        this.order = [];
        return { t: "clear" };
      }
      default:
        return null;
    }
  }
}

// 4-digit numeric codes, typed on the Quest's floating keypad. They only pair
// the headset; phones get a separate long random link (makeToken).
export function makeCode(existing, rand = () => randomInt(0, 10000)) {
  for (let i = 0; i < 1000; i++) {
    const code = String(rand()).padStart(4, "0");
    if (!existing.has(code)) return code;
  }
  throw new Error("no free room codes");
}

// Unguessable ids for links that are never typed (viewer QR link, lobby polling).
export function makeToken() {
  return randomBytes(16).toString("base64url");
}

export const TOKEN_RE = /^[A-Za-z0-9_-]{22}$/;

export function cleanName(name) {
  const s = String(name ?? "").replace(/[^\p{L}\p{N} _.-]/gu, "").trim().slice(0, 20);
  return s || "Guest";
}
