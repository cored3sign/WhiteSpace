import { test } from "node:test";
import assert from "node:assert/strict";
import { Room, LIMITS, makeCode, makeToken, TOKEN_RE, cleanName } from "./rooms.js";

test("a stroke is begun, extended and ended", () => {
  const r = new Room("1234");
  assert.deepEqual(r.apply({ t: "begin", id: 1 }), { t: "begin", id: 1 });
  assert.deepEqual(r.apply({ t: "pts", id: 1, p: [0, 1, 2, 3, 4, 5] }), { t: "pts", id: 1, p: [0, 1, 2, 3, 4, 5] });
  assert.deepEqual(r.apply({ t: "end", id: 1 }), { t: "end", id: 1 });
  assert.deepEqual(r.snapshot().strokes, [{ id: 1, p: [0, 1, 2, 3, 4, 5] }]);
});

test("invalid messages are dropped", () => {
  const r = new Room("1234");
  assert.equal(r.apply(null), null);
  assert.equal(r.apply({ t: "nope" }), null);
  assert.equal(r.apply({ t: "pts", id: 9, p: [0, 0, 0] }), null, "points for an unknown stroke");
  r.apply({ t: "begin", id: 1 });
  assert.equal(r.apply({ t: "begin", id: 1 }), null, "duplicate stroke id");
  assert.equal(r.apply({ t: "pts", id: 1, p: [0, 0] }), null, "not a multiple of 3");
  assert.equal(r.apply({ t: "pts", id: 1, p: [0, "x", 0] }), null, "non-number");
  assert.equal(r.apply({ t: "pts", id: 1, p: [0, NaN, 0] }), null, "NaN");
  assert.equal(r.apply({ t: "pose", p: [0, 0], q: [0, 0, 0, 1] }), null, "short position");
});

test("pose is stored and included in snapshots", () => {
  const r = new Room("1234");
  r.apply({ t: "pose", p: [0, 1.6, 0], q: [0, 0, 0, 1] });
  assert.deepEqual(r.snapshot().pose, { p: [0, 1.6, 0], q: [0, 0, 0, 1] });
});

test("undo removes the latest stroke, clear removes all", () => {
  const r = new Room("1234");
  r.apply({ t: "begin", id: 1 });
  r.apply({ t: "begin", id: 2 });
  assert.deepEqual(r.apply({ t: "undo" }), { t: "remove", id: 2 });
  assert.deepEqual(r.snapshot().strokes.map((s) => s.id), [1]);
  assert.deepEqual(r.apply({ t: "clear" }), { t: "clear" });
  assert.deepEqual(r.snapshot().strokes, []);
  assert.equal(r.apply({ t: "undo" }), null, "nothing to undo");
});

test("stroke and point limits hold", () => {
  const r = new Room("1234");
  r.apply({ t: "begin", id: 1 });
  const big = new Array(LIMITS.maxPointsPerStroke * 3).fill(0);
  assert.ok(r.apply({ t: "pts", id: 1, p: big }));
  assert.equal(r.apply({ t: "pts", id: 1, p: [0, 0, 0] }), null);
});

test("room codes are 4 digits and unique", () => {
  const taken = new Map([["0000", 1]]);
  let calls = 0;
  const rand = () => (calls++ === 0 ? 0 : 4321); // first try collides with 0000
  assert.equal(makeCode(taken, rand), "4321");
  assert.match(makeCode(new Map()), /^\d{4}$/);
});

test("names are cleaned", () => {
  assert.equal(cleanName("  Ada <script> "), "Ada script");
  assert.equal(cleanName(""), "Guest");
  assert.equal(cleanName("x".repeat(40)).length, 20);
});

test("tokens are long, random and URL-safe", () => {
  const a = makeToken(), b = makeToken();
  assert.match(a, TOKEN_RE);
  assert.notEqual(a, b);
});
