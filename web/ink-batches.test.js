import { test } from "node:test";
import assert from "node:assert/strict";
import { InkBatches, FLOATS, SIDES } from "./ink-batches.js";
import { InkTube, fromWire, moveWire } from "./ink.js";

// A stand-in for the graphics card: keeps only what update() was told to send.
function screen() {
  const meshes = new Set();
  return {
    meshes,
    create(rings) { const m = { rings, pos: new Float32Array(rings * FLOATS), nor: new Float32Array(rings * FLOATS), gpu: new Float32Array(rings * FLOATS), col: new Float32Array(rings * SIDES), paint: new Float32Array(rings * SIDES), drawn: 0 }; meshes.add(m); return m; },
    update(m, from, to, drawn) { m.gpu.set(m.pos.subarray(from * FLOATS, to * FLOATS), from * FLOATS); m.paint.set(m.col.subarray(from * SIDES, to * SIDES), from * SIDES); m.drawn = drawn; },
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

test("a carried stroke glides to its new place, and others stay put", () => {
  const s = screen(), ink = new InkBatches(s);
  const w = [stroke(40), stroke(40, 500), stroke(40, 900)];
  w.forEach((p, id) => ink.load(id, p));
  const h = Math.SQRT1_2, run = (n) => { let c = 0; for (let i = 0; i < n; i++) c += ink.advance(1 / 60); return c; };
  const close = (a, b) => { assert.equal(a.length, b.length); a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 5e-4, `${i}: ${v} ${b[i]}`)); };
  const turned = (wire, p) => { // turn the finished tube, as the phones do
    const t = expected(wire), out = [];
    for (let i = 0; i < t.length; i += 3) out.push(t[i + 2] + p[0], t[i + 1] + p[1], -t[i] + p[2]);
    return out;
  };
  ink.move([1, 2], [0.1, 0, 0], [0, 0.1, 0, Math.sqrt(0.99)], false);
  run(5);
  ink.move([1, 2], [0.2, 0.1, 0], [0, h, 0, h], false);
  run(3);
  ink.move([1, 2], [0.2, 0.1, 0], [0, h, 0, h], true);
  assert.ok(run(200) < 100, "it comes to rest");
  close(s.all(), [...expected(w[0]), ...turned(w[1], [0.2, 0.1, 0]), ...turned(w[2], [0.2, 0.1, 0])]);
  // Undo sends the opposite move; do it twice in a row without waiting.
  ink.move([1, 2], [0, -0.1, -0.2], [0, -h, 0, h], true);
  ink.move([1, 2], [0, 0, 0], [0, 0, 0, 1], true);
  run(200);
  close(s.all(), expected(...w));
  ink.move([0], [1, 0, 0], [0, 0, 0, 1], false);
  run(20);
  ink.dropCarried();
  run(200);
  close(s.all(), expected(...w));
});

test("strokes in one batch keep their own colors", () => {
  const s = screen(), ink = new InkBatches(s);
  const seen = () => { // the color of each ring, with repeats left out
    const [m] = s.meshes;
    return Array.from(m.paint.subarray(0, m.drawn * SIDES)).filter((v, i, all) => i === 0 || v !== all[i - 1]);
  };
  ink.load(1, stroke(20), "red");
  ink.load(2, stroke(20, 300));
  ink.begin(3, "pink");
  ink.points(3, stroke(30, 600));
  ink.advance(1);
  assert.ok([...s.meshes].at(-1).paint.subarray(0, SIDES * 5).every((v) => v === 7), "while it's being drawn, too");
  ink.end(3);
  for (let i = 0; i < 50; i++) ink.advance(0.1);
  assert.equal(s.meshes.size, 1);
  assert.deepEqual(seen(), [1, 0, 7]);
  ink.move([2], [1, 0, 0], [0, 0, 0, 1], true);
  for (let i = 0; i < 50; i++) ink.advance(0.1);
  assert.deepEqual(seen(), [1, 0, 7]);
  ink.remove(1);
  assert.deepEqual(seen(), [0, 7]);
});
