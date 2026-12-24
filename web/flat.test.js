import { test } from "node:test";
import assert from "node:assert/strict";
import { PerspectiveCamera } from "three";
import { FlatRenderer } from "./flat.js";
import { InkBatches } from "./ink-batches.js";
import { TINTS } from "./tints.js";

// A canvas that only notes what is painted.
function paper() {
  const strokes = [], fills = [];
  let path = [];
  const ctx = {
    fillRect() {}, ellipse() {}, closePath() {}, beginPath() { path = []; }, moveTo(x, y) { path.push([x, y]); }, lineTo(x, y) { path.push([x, y]); },
    stroke() { strokes.push({ path, width: ctx.lineWidth, colour: ctx.strokeStyle }); }, fill() { if (path.length) fills.push(path); },
  };
  return { strokes, fills, canvas: { width: 0, height: 0, getContext: () => ctx } };
}
const camera = () => { const c = new PerspectiveCamera(90, 1, 0.05, 90); c.position.set(0, 1.5, 0); return c; };
const line = (x0, x1, z) => Array.from({ length: 41 }, (_, i) => [Math.round((x0 + (x1 - x0) * i / 40) * 10000), 15000, Math.round(z * 10000), 100]).flat();

test("ink lands where the camera sees it, and strokes aren't joined together", () => {
  const p = paper(), r = new FlatRenderer(p.canvas), ink = new InkBatches(r);
  r.setSize(1000, 1000);
  ink.load(1, line(-0.5, -0.2, -1));
  ink.load(2, line(0.2, 0.5, -1));
  r.render(null, camera());
  const xs = p.strokes.flatMap((s) => s.path.map(([x]) => x));
  assert.ok(Math.abs(Math.min(...xs) - 250) < 3 && Math.abs(Math.max(...xs) - 750) < 3, "50 cm at 1 m is halfway to the edge");
  assert.ok(xs.every((x) => x < 405 || x > 595), "nothing is painted between the two");
  assert.ok(p.strokes.every((s) => s.path.every(([, y]) => Math.abs(y - 500) < 0.01)));
  assert.ok(Math.abs(Math.max(...p.strokes.map((s) => s.width)) - 5) < 0.5, "10 mm at 1 m is 5 pixels here");
});

test("ink behind the viewer isn't painted", () => {
  const p = paper(), r = new FlatRenderer(p.canvas), ink = new InkBatches(r);
  r.setSize(1000, 1000);
  ink.load(1, line(-0.5, 0.5, 1));
  r.render(null, camera());
  assert.equal(p.strokes.length, 0);
});

test("scenery is painted back to front, without faces that point away", () => {
  const p = paper(), r = new FlatRenderer(p.canvas);
  r.setSize(1000, 1000);
  const face = (z, s) => [-s, 1.5 - s, z, s, 1.5 - s, z, 0, 1.5 + s, z];
  const away = [-1, 0.5, -3, 0, 2.5, -3, 1, 0.5, -3];
  const pos = Float32Array.from([...face(-2, 0.5), ...face(-5, 0.5), ...away]);
  r.setFaces({ pos, look: new Int8Array(36).fill(127), index: Uint16Array.from({ length: 9 }, (_, i) => i), solid: 9 });
  r.render(null, camera());
  const widths = p.fills.filter((f) => f.length === 3).map((f) => Math.round(Math.max(...f.map(([x]) => x)) - Math.min(...f.map(([x]) => x))));
  assert.ok(widths.length === 2 && Math.abs(widths[0] - 100) < 3 && Math.abs(widths[1] - 250) < 3, String(widths));
});

test("each line is painted in its own color, which follows the space", () => {
  const p = paper(), r = new FlatRenderer(p.canvas), ink = new InkBatches(r);
  r.setSize(1000, 1000);
  ink.load(1, line(-0.5, -0.2, -1), "red");
  ink.load(2, line(0.2, 0.5, -1));
  const colors = (tint) => { r.setTint(TINTS[tint]); p.strokes.length = 0; r.render(null, camera()); return [...new Set(p.strokes.map((s) => s.colour))]; };
  assert.deepEqual(colors("white"), ["#c4161c", "#090909"]);
  assert.deepEqual(colors("night"), ["#ff7a73", "#ffe9b0"]);
});
