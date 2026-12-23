import { test } from "node:test";
import assert from "node:assert/strict";
import { InkTube, SIDES, MAX_RADIUS, ringIndices, fromWire } from "./ink.js";

const draw = (pts) => { const t = new InkTube(); for (const p of pts) t.add(p); t.finish(); return t; };
const at = (t, ring, i) => Array.from(t.pos.subarray((ring * SIDES + i) * 3, (ring * SIDES + i) * 3 + 3));
const used = (t) => t.pos.subarray(0, t.rings * SIDES * 3);
const ringSize = (t, r) => { const c = t.info[r][0]; return Math.hypot(...at(t, r, 0).map((v, k) => v - c[k])); };

test("a stroke is one closed tube with tapered ends", () => {
  const t = draw(Array.from({ length: 40 }, (_, i) => [i * 0.005, 1.5, 0, 0.004]));
  assert.ok(ringSize(t, 0) < 1e-6 && ringSize(t, t.rings - 1) < 1e-6);
  assert.ok(ringSize(t, 1) < 0.002);
  assert.ok(Math.abs(ringSize(t, t.rings >> 1) - 0.004) < 1e-5);
  assert.ok(ringSize(t, t.rings - 2) < 0.002);
  assert.ok(used(t).every(Number.isFinite));
});

test("rings never jump further than the pen points do", () => {
  const t = draw(Array.from({ length: 200 }, (_, i) => [Math.cos(i / 10) * 0.05, 1.5, Math.sin(i / 10) * 0.05, 0.004]));
  for (let r = 1; r < t.rings; r++) {
    assert.ok(Math.hypot(...t.info[r][0].slice(0, 3).map((v, k) => v - t.info[r - 1][0][k])) < 0.0055);
  }
});

test("jitter is smoothed out", () => {
  const t = draw(Array.from({ length: 60 }, (_, i) => [i * 0.005, 1.5 + (i % 2) * 0.001, 0, 0.004]));
  const ys = t.info.slice(5, -5).map((r) => r[0][1]);
  assert.ok(Math.max(...ys) - Math.min(...ys) < 0.0006);
});

test("a repeated point makes a corner that reaches the point", () => {
  const c = [0.1, 1.5, 0, 0.004];
  const t = draw([[0, 1.5, 0, 0.004], c, c, [0.1, 1.6, 0, 0.004]]);
  assert.ok(t.info.some(([p]) => Math.hypot(p[0] - 0.1, p[1] - 1.5) < 1e-6));
  assert.ok(used(t).every(Number.isFinite));
});

test("a tap leaves a dot, and awkward input stays finite", () => {
  const dot = draw([[0, 1.5, 0, 0.004]]);
  assert.ok(dot.rings > 4 && used(dot).every(Number.isFinite));
  const p = [0, 1.5, 0, 0.004], q = [0.01, 1.5, 0, 0.004];
  for (const pts of [[p, p, p], [p, q, p, q], [p, q, q, q, p], [p, [0, 1.6, 0, 0.004], [0, 1.4, 0, 0.004]]]) {
    assert.ok(used(draw(pts)).every(Number.isFinite), JSON.stringify(pts));
  }
  new InkTube().finish();
});

test("triangles face outward", () => {
  const t = draw([[0, 0, 0, 0.004], [0, 0, 0.05, 0.004], [0, 0, 0.1, 0.004]]);
  const [a, b, c] = ringIndices(t.rings).subarray(2 * SIDES * 6, 2 * SIDES * 6 + 3);
  const P = [a, b, c].map((i) => at(t, 0, i));
  const [e, f] = [1, 2].map((i) => P[i].map((v, k) => v - P[0][k]));
  const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
  assert.ok(n[0] * P[0][0] + n[1] * P[0][1] > 0);
});

test("an unfinished stroke can be drawn at any time without changing the result", () => {
  const pts = Array.from({ length: 30 }, (_, i) => [i * 0.005, 1.5, Math.sin(i / 4) * 0.02, 0.004]);
  const live = new InkTube();
  for (const p of pts) { live.add(p); live.capped(); }
  live.finish();
  const whole = draw(pts);
  assert.equal(live.rings, whole.rings);
  assert.deepEqual(used(live), used(whole));
});

test("wire units", () => {
  assert.deepEqual(fromWire([9, 10000, -5000, 20000, 100], 1), [1, -0.5, 2, MAX_RADIUS]);
});
