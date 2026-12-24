import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { wideShot, chaseShot, corners, Zoom, FOV } from "./shots.js";
import { InkBatches, FLOATS } from "./ink-batches.js";

function sees({ p, target }, points, aspect) {
  const cam = new THREE.PerspectiveCamera(FOV, aspect, 0.05, 90);
  cam.position.fromArray(p);
  cam.lookAt(...target);
  cam.updateMatrixWorld();
  return points.every((c) => { const v = new THREE.Vector3(...c).project(cam); return Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 && v.z < 1; });
}
const boxes = [{ min: [-0.5, 1, -1.5], max: [0.6, 1.9, -0.8] }, { min: [-4, 0.1, -4], max: [4, 2.5, 3] }, { min: [0, 1.5, 0], max: [0, 1.5, 0] }];
const looking = (p, yaw) => ({ p, q: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)] });

test("the wide view frames the whole drawing, from the artist's side", () => {
  for (const aspect of [0.5, 1, 2]) for (const box of boxes) assert.ok(sees(wideShot(box, [0, 1.6, 0.4], aspect), corners(box), aspect), `${aspect}`);
  assert.ok(wideShot(boxes[0], [0, 1.6, 3], 1).p[2] > 0, "in front");
  assert.ok(wideShot(boxes[0], [0, 1.6, -5], 1).p[2] < -2, "behind");
  assert.ok(wideShot(null, [0, 1.6, 0], 1).p.every(Number.isFinite));
});

test("the camera view keeps the artist and the drawing in frame", () => {
  for (const aspect of [0.5, 1, 2]) {
    for (const box of [boxes[0], boxes[1]]) for (const yaw of [0, 1, 3]) {
      const pose = looking([0.3, 1.6, 0.2], yaw);
      assert.ok(sees(chaseShot(pose, box, aspect), [...corners(box), pose.p], aspect));
    }
    assert.ok(sees(chaseShot(looking([0, 1.6, 0], 0), null, aspect), [[0, 1.6, 0], [0, 1.5, -0.9]], aspect));
  }
});

test("zoom keeps its limits and the point under the fingers", () => {
  const z = new Zoom();
  z.by(2, 0.75, 0.5);
  assert.deepEqual([z.level, z.x, z.y], [2, 0.375, 0.25]);
  for (let i = 0; i < 20; i++) z.by(2, 1, 1);
  assert.deepEqual([z.level, z.x], [8, 0.75]);
  z.pan(-100, 0);
  assert.equal(z.x, 0.875, "can't pan off the picture");
  for (let i = 0; i < 20; i++) z.by(0.5, 0, 0);
  assert.ok(Math.abs(z.level - 0.6) < 1e-9 && z.x < 0 && Math.abs(z.x * 2 + z.size - 1) < 1e-9, "zoomed out, and centred");
  z.reset();
  assert.deepEqual([z.level, z.x, z.y], [1, 0, 0]);
});

test("ink knows its size", () => {
  const ink = new InkBatches({ create: (rings) => ({ rings, pos: new Float32Array(rings * FLOATS), nor: new Float32Array(rings * FLOATS), col: new Float32Array(rings * FLOATS) }), update() {}, remove() {} });
  assert.equal(ink.bounds(), null);
  ink.load(1, [0, 10000, 0, 50, 5000, 12000, 0, 50, 10000, 15000, -5000, 50]);
  const { min, max } = ink.bounds();
  assert.ok(Math.abs(min[0]) < 0.02 && Math.abs(max[0] - 1) < 0.02 && Math.abs(max[1] - 1.5) < 0.02 && Math.abs(min[2] + 0.5) < 0.02);
  ink.begin(2);
  ink.points(2, [0, 0, 0, 50, 0, 1000, 0, 50, 0, 2000, 0, 50, 0, 30000, 0, 50, 0, 31000, 0, 50, 0, 32000, 0, 50]);
  ink.advance(1);
  assert.ok(ink.bounds().max[1] > 2, "counts a line still being drawn");
});
