import { InkTube, INDICES_PER_RING, SIDES, fromWire, ringIndices } from "./ink.js";

const FLOATS = SIDES * 3;
const BATCH_RINGS = 4096; // 32,768 corners, so 16-bit indices are enough

// Holds every stroke, and packs finished ones into a few big buffers: a drawing of
// hundreds of strokes takes only a handful of draw calls. Knows nothing about
// three.js; `host` creates the buffers on screen:
//   host.create(rings) -> mesh with { pos, nor }   host.update(mesh, fromRing, toRing, drawnRings)   host.remove(mesh)
export class InkBatches {
  constructor(host) {
    this.host = host;
    this.live = new Map(); // id -> { tube, mesh, sent, queue, ended }
    this.batches = []; // { mesh, used, parts: [{ id, start, rings }] }
  }

  get empty() {
    return this.live.size === 0 && this.batches.length === 0;
  }

  begin(id) {
    this.live.set(id, { tube: new InkTube(), mesh: null, sent: 0, queue: [], ended: false });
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
  load(id, wire) {
    const tube = new InkTube();
    for (let i = 0; i < wire.length; i += 4) tube.add(fromWire(wire, i));
    tube.finish();
    this.#bake(id, tube);
  }

  // Draws queued points. Returns true if anything changed on screen.
  advance(seconds) {
    let changed = false;
    for (const [id, s] of this.live) {
      const n = s.queue.length > 150 ? s.queue.length : Math.min(s.queue.length, Math.ceil(s.queue.length * Math.min(1, seconds / 0.07)));
      for (const p of s.queue.splice(0, n)) s.tube.add(p);
      if (s.ended && s.queue.length === 0) {
        s.tube.finish();
        this.#drop(id);
        this.#bake(id, s.tube);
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
    this.host.update(s.mesh, from / FLOATS, rings, rings);
    s.sent = rings;
  }

  #drop(id) {
    const s = this.live.get(id);
    if (s?.mesh) this.host.remove(s.mesh);
    return this.live.delete(id);
  }

  #bake(id, tube) {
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
      b.parts.push({ id, start: b.used, rings: n });
      b.used += n;
      this.host.update(b.mesh, b.used - n, b.used, b.used);
      start += n === rest ? n : n - 1;
    }
  }

  remove(id) {
    if (this.#drop(id)) return;
    for (const b of [...this.batches]) {
      const i = b.parts.findIndex((p) => p.id === id);
      if (i === -1) continue;
      const [gone] = b.parts.splice(i, 1);
      const after = gone.start + gone.rings;
      b.mesh.pos.copyWithin(gone.start * FLOATS, after * FLOATS, b.used * FLOATS);
      b.mesh.nor.copyWithin(gone.start * FLOATS, after * FLOATS, b.used * FLOATS);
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

  clear() {
    for (const id of [...this.live.keys()]) this.#drop(id);
    for (const b of this.batches) this.host.remove(b.mesh);
    this.batches = [];
  }
}

export { INDICES_PER_RING, FLOATS, SIDES, ringIndices };
