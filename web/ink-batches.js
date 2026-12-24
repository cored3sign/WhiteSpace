import { InkTube, INDICES_PER_RING, SIDES, fromWire, ringIndices } from "./ink.js";
import { strokeIndex } from "./tints.js";

const FLOATS = SIDES * 3;
const BATCH_RINGS = 4096; // 32,768 corners, so 16-bit indices are enough

// Turns and shifts: { q: quaternion, p: shift }, applied as q * v + p.
const STILL = { p: [0, 0, 0], q: [0, 0, 0, 1] };
const turn = ([x, y, z, w], [a, b, c]) => {
  const s = 2 * (y * c - z * b), t = 2 * (z * a - x * c), u = 2 * (x * b - y * a);
  return [a + w * s + y * u - z * t, b + w * t + z * s - x * u, c + w * u + x * t - y * s];
};
const times = ([a, b, c, d], [x, y, z, w]) => [d * x + a * w + b * z - c * y, d * y - a * z + b * w + c * x, d * z + a * y - b * x + c * w, d * w - a * x - b * y - c * z];
// The change that takes something from `from` to `to`.
function between(from, to) {
  const q = times(to.q, [-from.q[0], -from.q[1], -from.q[2], from.q[3]]);
  const back = turn(q, from.p);
  return { q, p: to.p.map((v, i) => v - back[i]) };
}
function blend(a, b, k) {
  const sign = a.q.reduce((n, v, i) => n + v * b.q[i], 0) < 0 ? -1 : 1;
  const q = a.q.map((v, i) => v + (b.q[i] * sign - v) * k);
  const l = Math.hypot(...q);
  return { q: q.map((v) => v / l), p: a.p.map((v, i) => v + (b.p[i] - v) * k) };
}
const apart = (a, b) => Math.hypot(...a.p.map((v, i) => v - b.p[i])) + 1 - Math.abs(a.q.reduce((n, v, i) => n + v * b.q[i], 0));

// Holds every stroke, and packs finished ones into a few big buffers: a drawing of
// hundreds of strokes takes only a handful of draw calls. Knows nothing about
// three.js; `host` creates the buffers on screen:
//   host.create(rings) -> mesh with { pos, nor, col }   host.update(mesh, fromRing, toRing, drawnRings)   host.remove(mesh)
export class InkBatches {
  constructor(host) {
    this.host = host;
    this.live = new Map(); // id -> { tube, color, mesh, sent, queue, ended }
    this.moves = []; // { ids, now, goal, last }: strokes being carried
    this.batches = []; // { mesh, used, parts: [{ id, start, rings }] }
  }

  get empty() {
    return this.live.size === 0 && this.batches.length === 0;
  }

  // `color` is a name from tints.js, or nothing for the ink of the space.
  begin(id, color) {
    this.live.set(id, { tube: new InkTube(), color: strokeIndex(color), mesh: null, sent: 0, queue: [], ended: false });
  }

  // Points arrive in bursts, 15 times a second. advance() draws them out evenly.
  points(id, wire) {
    const s = this.live.get(id);
    if (s) for (let i = 0; i < wire.length; i += 4) s.queue.push(fromWire(wire, i));
  }

  end(id) {
    const s = this.live.get(id);
    if (s) s.ended = true;
  }

  // Adds a complete stroke at once.
  load(id, wire, color) {
    const tube = new InkTube();
    for (let i = 0; i < wire.length; i += 4) tube.add(fromWire(wire, i));
    tube.finish();
    this.#bake(id, tube, strokeIndex(color));
  }

  // Carries strokes to a new place, easing between messages. Places are relative to
  // where the strokes were put down last. `last` puts them down.
  move(ids, p, q, last) {
    let m = this.moves.find((m) => m.ids[0] === ids[0]);
    if (m?.last) { // still gliding from the previous move: finish that first
      this.#carry(m, m.goal);
      this.moves.splice(this.moves.indexOf(m), 1);
      m = null;
    }
    if (!m) this.moves.push(m = { ids, now: STILL });
    m.goal = { p, q };
    m.last = last;
  }

  // The headset left while carrying something: put it back.
  dropCarried() {
    for (const m of this.moves) if (!m.last) { m.goal = STILL; m.last = true; }
  }

  #carry(m, to) {
    const { p, q } = between(m.now, to);
    m.now = to;
    for (const b of this.batches) {
      for (const part of b.parts) {
        if (!m.ids.includes(part.id)) continue;
        for (let i = part.start * FLOATS; i < (part.start + part.rings) * FLOATS; i += 3) {
          const v = turn(q, [b.mesh.pos[i], b.mesh.pos[i + 1], b.mesh.pos[i + 2]]);
          for (let k = 0; k < 3; k++) b.mesh.pos[i + k] = v[k] + p[k];
          b.mesh.nor.set(turn(q, [b.mesh.nor[i], b.mesh.nor[i + 1], b.mesh.nor[i + 2]]), i);
        }
        this.host.update(b.mesh, part.start, part.start + part.rings, b.used);
      }
    }
  }

  // Draws queued points and moves. Returns true if anything changed on screen.
  advance(seconds) {
    let changed = false;
    for (const m of [...this.moves]) {
      const near = apart(m.now, m.goal) < 1e-4;
      if (near && !m.last) continue;
      this.#carry(m, near ? m.goal : blend(m.now, m.goal, 1 - Math.exp(-18 * seconds)));
      if (near) this.moves.splice(this.moves.indexOf(m), 1);
      changed = true;
    }
    for (const [id, s] of this.live) {
      const n = s.queue.length > 150 ? s.queue.length : Math.min(s.queue.length, Math.ceil(s.queue.length * Math.min(1, seconds / 0.07)));
      for (const p of s.queue.splice(0, n)) s.tube.add(p);
      if (s.ended && s.queue.length === 0) {
        s.tube.finish();
        this.#drop(id);
        this.#bake(id, s.tube, s.color);
        changed = true;
      } else if (n > 0) {
        this.#draw(s);
        changed = true;
      }
    }
    return changed;
  }

  #draw(s) {
    const rings = s.tube.capped();
    if (rings === 0) return;
    if (!s.mesh || s.mesh.rings < rings) {
      if (s.mesh) this.host.remove(s.mesh);
      s.mesh = this.host.create(Math.max(256, rings * 2));
      s.sent = 0;
    }
    const from = Math.max(s.sent - 1, 0) * FLOATS, to = rings * FLOATS;
    s.mesh.pos.set(s.tube.pos.subarray(from, to), from);
    s.mesh.nor.set(s.tube.nor.subarray(from, to), from);
    s.mesh.col.fill(s.color, from / 3, to / 3);
    this.host.update(s.mesh, from / FLOATS, rings, rings);
    s.sent = rings;
  }

  #drop(id) {
    const s = this.live.get(id);
    if (s?.mesh) this.host.remove(s.mesh);
    return this.live.delete(id);
  }

  #bake(id, tube, color) {
    // A stroke longer than one batch continues in the next, sharing a ring.
    for (let start = 0; start < tube.rings - 1; ) {
      let b = this.batches.at(-1);
      const rest = tube.rings - start;
      if (!b || b.used + Math.min(rest, BATCH_RINGS) > BATCH_RINGS) {
        b = { mesh: this.host.create(BATCH_RINGS), used: 0, parts: [] };
        this.batches.push(b);
      }
      const n = Math.min(rest, BATCH_RINGS);
      b.mesh.pos.set(tube.pos.subarray(start * FLOATS, (start + n) * FLOATS), b.used * FLOATS);
      b.mesh.nor.set(tube.nor.subarray(start * FLOATS, (start + n) * FLOATS), b.used * FLOATS);
      b.mesh.col.fill(color, b.used * SIDES, (b.used + n) * SIDES);
      b.parts.push({ id, start: b.used, rings: n });
      b.used += n;
      this.host.update(b.mesh, b.used - n, b.used, b.used);
      start += n === rest ? n : n - 1;
    }
  }

  remove(id) {
    this.moves = this.moves.filter((m) => !m.ids.includes(id));
    if (this.#drop(id)) return;
    for (const b of [...this.batches]) {
      const i = b.parts.findIndex((p) => p.id === id);
      if (i === -1) continue;
      const [gone] = b.parts.splice(i, 1);
      const after = gone.start + gone.rings;
      b.mesh.pos.copyWithin(gone.start * FLOATS, after * FLOATS, b.used * FLOATS);
      b.mesh.nor.copyWithin(gone.start * FLOATS, after * FLOATS, b.used * FLOATS);
      b.mesh.col.copyWithin(gone.start * SIDES, after * SIDES, b.used * SIDES);
      for (const p of b.parts.slice(i)) p.start -= gone.rings;
      b.used -= gone.rings;
      if (b.used === 0) {
        this.host.remove(b.mesh);
        this.batches.splice(this.batches.indexOf(b), 1);
      } else {
        this.host.update(b.mesh, gone.start, b.used, b.used);
      }
    }
  }

  // The box around everything drawn, or null. One corner per ring is close enough.
  bounds() {
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    const add = (pos, rings) => {
      for (let i = 0; i < rings * FLOATS; i += FLOATS) for (let k = 0; k < 3; k++) {
        const v = pos[i + k];
        if (v < min[k]) min[k] = v;
        if (v > max[k]) max[k] = v;
      }
    };
    for (const b of this.batches) add(b.mesh.pos, b.used);
    for (const s of this.live.values()) if (s.mesh) add(s.mesh.pos, s.sent);
    return min[0] === Infinity ? null : { min, max };
  }

  clear() {
    for (const id of [...this.live.keys()]) this.#drop(id);
    for (const b of this.batches) this.host.remove(b.mesh);
    this.batches = [];
    this.moves = [];
  }
}

export { INDICES_PER_RING, FLOATS, SIDES, ringIndices };
