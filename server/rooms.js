// Room state for WhiteSpace. Pure logic with no networking, shared by the local
// Node server (server/server.js) and the Cloudflare relay (relay/src).
//
// A room holds the drawing (3D strokes), the headset's latest head pose and the
// current round, so a phone that joins late gets the full picture at once.
//
// Points are integers, four per point: x, y, z in tenths of a millimetre and
// line width as a percentage (1-100) of the widest line.

export const LIMITS = {
  maxStrokes: 2000,
  maxPointsPerStroke: 10000,
  maxPointsPerRoom: 200000,
  maxViewers: 16,
  maxHosts: 4, // lobby tabs
  maxBatch: 64, // messages in one frame from the headset
  maxFrameBytes: 256 * 1024,
  maxRoundSeconds: 600,
  snapshotPartNumbers: 40000, // split big snapshots so no frame gets near 1 MiB
  roomIdleMs: 2 * 60 * 60 * 1000, // drop rooms idle for 2 hours
};

export const STRIDE = 4;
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

export class Room {
  constructor(now = Date.now()) {
    this.strokes = new Map(); // id -> { id, g, points }, in drawing order
    this.total = 0; // points in the room
    this.pose = null; // { p: [x,y,z], q: [x,y,z,w] }
    this.round = null; // { state: "on", endsAt } | { state: "won" | "over" }
    this.touched = now;
  }

  // Puts back a stroke that was saved earlier.
  restore({ id, g, points }) {
    this.strokes.set(id, { id, g, points });
    this.total += points.length / STRIDE;
  }

  // Everything a new viewer needs, as one or more messages.
  snapshot(now = Date.now()) {
    const parts = [[]];
    let size = 0;
    for (const s of this.strokes.values()) {
      if (size > 0 && size + s.points.length > LIMITS.snapshotPartNumbers) {
        parts.push([]);
        size = 0;
      }
      parts.at(-1).push({ id: s.id, g: s.g, p: s.points });
      size += s.points.length;
    }
    return parts.map((strokes, part) => {
      const msg = { t: "snapshot", part, of: parts.length, strokes };
      if (part === 0) Object.assign(msg, { pose: this.pose, round: this.roundInfo(now) });
      return msg;
    });
  }

  roundInfo(now = Date.now()) {
    if (!this.round) return null;
    if (this.round.state !== "on") return { state: this.round.state };
    const left = Math.ceil((this.round.endsAt - now) / 1000);
    return left > 0 ? { state: "on", left } : { state: "over" };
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
        this.strokes.set(msg.id, { id: msg.id, g, points: [] });
        return { t: "begin", id: msg.id, g };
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
        this.pose = { p: msg.p, q: msg.q };
        return { t: "pose", p: msg.p, q: msg.q };
      }
      case "undo": {
        const all = [...this.strokes.values()];
        if (all.length === 0) return null;
        const ids = all.filter((s) => s.g === all.at(-1).g).map((s) => s.id);
        for (const id of ids) {
          this.total -= this.strokes.get(id).points.length / STRIDE;
          this.strokes.delete(id);
        }
        return { t: "remove", ids };
      }
      case "clear": {
        this.strokes.clear();
        this.total = 0;
        return { t: "clear" };
      }
      case "round": {
        // Only the state and the clock. The word stays on the headset, and a
        // "word" field sent by mistake is never passed on.
        if (msg.state === "on") {
          if (!isNum(msg.secs) || msg.secs <= 0 || msg.secs > LIMITS.maxRoundSeconds) return null;
          this.round = { state: "on", endsAt: now + msg.secs * 1000 };
        } else if (msg.state === "won" || msg.state === "over") {
          this.round = { state: msg.state };
        } else if (msg.state === "off") {
          this.round = null;
        } else {
          return null;
        }
        return { t: "round", round: this.roundInfo(now) };
      }
      default:
        return null;
    }
  }
}

// ---------------------------------------------------------------- keys
// Each room has separate keys, so knowing one doesn't grant another role:
//   code       6 digits, typed on the headset; pairs a headset
//   viewerId   long random id in the phones' QR link; watching only (the lobby uses it too)
//   resumeKey  long random id given to the headset, to reclaim its place after a drop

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
