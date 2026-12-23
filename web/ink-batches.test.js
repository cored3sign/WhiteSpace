import { test } from "node:test";
import assert from "node:assert/strict";
import { InkBatches, FLOATS } from "./ink-batches.js";
import { InkTube, fromWire } from "./ink.js";

// A stand-in for the graphics card: keeps only what update() was told to send.
function screen() {
  const meshes = new Set();
  return {
    meshes,
    create(rings) { const m = { rings, pos: new Float32Array(rings * FLOATS), nor: new Float32Array(rings * FLOATS), gpu: new Float32Array(rings * FLOATS), drawn: 0 }; meshes.add(m); return m; },
    update(m, from, to, drawn) { m.gpu.set(m.pos.subarray(from * FLOATS, to * FLOATS), from * FLOATS); m.drawn = drawn; },
    remove(m) { meshes.delete(m); },
    all() { return [...meshes].flatMap((m) => Array.from(m.gpu.subarray(0, m.drawn * FLOATS))); },
  };
}
const stroke = (n, z = 0) => Array.from({ length: n }, (_, i) => [i * 50, 15000 + Math.round(Math.sin(i / 5) * 200), z, 80]).flat();
function expected(...wires) {
  return wires.flatMap((w) => {
    const t = new InkTube();
    for (let i = 0; i < w.length; i += 4) t.add(fromWire(w, i));
    t.finish();
    return Array.from(t.pos.subarray(0, t.rings * FLOATS));
  });
}

test("a stroke drawn live ends up the same as one loaded whole", () => {
  const s = screen(), ink = new InkBatches(s), w = stroke(300);
  ink.begin(1);
  for (let i = 0; i < w.length; i += 40) { ink.points(1, w.slice(i, i + 40)); ink.advance(1 / 60); }
  ink.end(1);
  for (let i = 0; i < 200; i++) ink.advance(1 / 60);
  assert.equal(ink.live.size, 0);
  assert.deepEqual(s.all(), expected(w));
});

test("many strokes share few draw calls, and any one can be removed", () => {
  const s = screen(), ink = new InkBatches(s);
  const w = Array.from({ length: 100 }, (_, i) => stroke(20, i * 100));
  w.forEach((p, id) => ink.load(id, p));
  assert.equal(s.meshes.size, 1);
  for (const id of [99, 50, 0]) ink.remove(id);
  assert.deepEqual(s.all(), expected(...w.filter((_, id) => ![99, 50, 0].includes(id))));
  ink.clear();
  assert.equal(s.meshes.size, 0);
  assert.ok(ink.empty);
});

test("very long strokes span batches and are removed whole", () => {
  const s = screen(), ink = new InkBatches(s);
  ink.load(1, stroke(10));
  ink.load(2, stroke(9000));
  assert.ok(s.meshes.size >= 3);
  ink.remove(2);
  assert.deepEqual(s.all(), expected(stroke(10)));
});

test("undoing a stroke that is still being drawn removes it", () => {
  const s = screen(), ink = new InkBatches(s);
  ink.begin(1); ink.points(1, stroke(30)); ink.advance(0.01);
  assert.equal(s.meshes.size, 1);
  ink.remove(1);
  assert.equal(s.meshes.size, 0);
});
