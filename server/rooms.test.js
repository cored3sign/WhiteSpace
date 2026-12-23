import { test } from "node:test";
import assert from "node:assert/strict";
import {
  Room, LIMITS, CODE_RE, TOKEN_RE, CODE_GUESSES, makeCode, makeToken, secureInt, countEvent, isLocked, cleanName,
} from "./rooms.js";

const PT = [0, 15000, -5000, 80];
const draw = (r, id, g) => { r.apply({ t: "begin", id, g }); r.apply({ t: "pts", id, p: PT }); r.apply({ t: "end", id }); };

test("a stroke is begun, extended and ended", () => {
  const r = new Room();
  assert.deepEqual(r.apply({ t: "begin", id: 1 }), { t: "begin", id: 1, g: 1 });
  assert.deepEqual(r.apply({ t: "pts", id: 1, p: PT }), { t: "pts", id: 1, p: PT });
  assert.deepEqual(r.apply({ t: "end", id: 1 }), { t: "end", id: 1 });
  assert.deepEqual(r.snapshot()[0].strokes, [{ id: 1, g: 1, p: PT }]);
});

test("invalid messages are dropped", () => {
  const r = new Room();
  for (const m of [null, 5, { t: "nope" }, { t: "pts", id: 9, p: PT }, { t: "begin", id: "a" }, { t: "begin", id: -1 }]) {
    assert.equal(r.apply(m), null);
  }
  r.apply({ t: "begin", id: 1 });
  assert.equal(r.apply({ t: "begin", id: 1 }), null, "duplicate id");
  const bad = [[], [0, 0, 0], [0, "x", 0, 50], [0, NaN, 0, 50], [0.5, 0, 0, 50], [0, 0, 0, 0], [0, 0, 0, 101], [1e9, 0, 0, 50]];
  for (const p of bad) assert.equal(r.apply({ t: "pts", id: 1, p }), null, JSON.stringify(p));
  assert.equal(r.apply({ t: "pose", p: [0, 0], q: [0, 0, 0, 1] }), null);
});

test("a frame can carry several messages, and bad ones don't stop the rest", () => {
  const r = new Room();
  const out = r.applyFrame([{ t: "begin", id: 1 }, { t: "bad" }, { t: "pts", id: 1, p: PT }]);
  assert.deepEqual(out.map((m) => m.t), ["begin", "pts"]);
  assert.equal(r.applyFrame({ t: "clear" }).length, 1, "a single message still works");
  assert.equal(r.applyFrame(new Array(500).fill({ t: "clear" })).length, LIMITS.maxBatch);
});

test("undo removes the latest group, clear removes everything", () => {
  const r = new Room();
  draw(r, 1);
  draw(r, 2, 2);
  draw(r, 3, 2); // same clue shape as 2
  assert.deepEqual(r.apply({ t: "undo" }), { t: "remove", ids: [2, 3] });
  assert.equal(r.total, 1);
  assert.deepEqual(r.apply({ t: "clear" }), { t: "clear" });
  assert.equal(r.total, 0);
  assert.equal(r.apply({ t: "undo" }), null, "nothing to undo");
});

test("point limits hold per stroke and per room", () => {
  const r = new Room();
  const chunk = (n) => new Array(n).fill(PT).flat();
  r.apply({ t: "begin", id: 0 });
  assert.ok(r.apply({ t: "pts", id: 0, p: chunk(LIMITS.maxPointsPerStroke) }));
  assert.equal(r.apply({ t: "pts", id: 0, p: PT }), null);
  r.total = LIMITS.maxPointsPerRoom;
  r.apply({ t: "begin", id: 1 });
  assert.equal(r.apply({ t: "pts", id: 1, p: PT }), null);
});

test("big snapshots are split, and restore brings strokes back", () => {
  const r = new Room();
  const points = new Array(9000).fill(PT).flat();
  for (let id = 0; id < 5; id++) r.restore({ id, g: id, points });
  r.apply({ t: "pose", p: [0, 1.6, 0], q: [0, 0, 0, 1] });
  const parts = r.snapshot();
  assert.ok(parts.length > 1);
  assert.deepEqual(parts.flatMap((p) => p.strokes.map((s) => s.id)), [0, 1, 2, 3, 4]);
  assert.deepEqual(parts[0].pose.p, [0, 1.6, 0]);
  assert.ok(parts.every((p, i) => p.part === i && p.of === parts.length && JSON.stringify(p).length < 900_000));
});

test("an empty room still sends one snapshot", () => {
  assert.deepEqual(new Room().snapshot(), [{ t: "snapshot", part: 0, of: 1, strokes: [], pose: null, round: null }]);
});

test("rounds share the clock but never the word", () => {
  const r = new Room();
  const out = r.apply({ t: "round", state: "on", secs: 90, word: "giraffe" }, 1000);
  assert.deepEqual(out, { t: "round", round: { state: "on", left: 90 } });
  assert.ok(!JSON.stringify(r.snapshot(1000)).includes("giraffe"));
  assert.deepEqual(r.roundInfo(31_000), { state: "on", left: 60 });
  assert.deepEqual(r.roundInfo(200_000), { state: "over" });
  assert.deepEqual(r.apply({ t: "round", state: "won" }).round, { state: "won" });
  assert.equal(r.apply({ t: "round", state: "off" }).round, null);
  assert.equal(r.apply({ t: "round", state: "on", secs: 1e9 }), null);
});

test("room codes are 6 digits and skip taken ones", () => {
  let calls = 0;
  assert.equal(makeCode((c) => c === "000000", () => (calls++ === 0 ? 0 : 4321)), "004321");
  assert.match(makeCode(() => false), CODE_RE);
  assert.throws(() => makeCode(() => true));
  for (let i = 0; i < 200; i++) assert.ok(secureInt(7) < 7);
});

test("tokens are random and URL-safe", () => {
  const seen = new Set(Array.from({ length: 200 }, makeToken));
  assert.equal(seen.size, 200);
  for (const t of seen) assert.match(t, TOKEN_RE);
});

test("addresses are locked after repeated wrong codes, then released", () => {
  let rec;
  for (let i = 0; i < CODE_GUESSES.max; i++) {
    assert.equal(isLocked(rec, i), false);
    rec = countEvent(rec, CODE_GUESSES, i);
  }
  assert.equal(isLocked(rec, 10), true);
  assert.equal(isLocked(rec, 10 + CODE_GUESSES.lockMs), false);
  assert.equal(countEvent(rec, CODE_GUESSES, 10 + CODE_GUESSES.lockMs).count, 1, "the window restarts");
});

test("names are cleaned", () => {
  assert.equal(cleanName("  Ada <script> "), "Ada script");
  assert.equal(cleanName(""), "Guest");
  assert.equal(cleanName("x".repeat(40)).length, 20);
  assert.equal(cleanName("Sh1t head"), "Guest");
  assert.equal(cleanName("Zoë 7"), "Zoë 7");
});
