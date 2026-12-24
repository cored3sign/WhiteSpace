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

test("a stroke keeps its color, and an unknown one means automatic", () => {
  const r = new Room();
  assert.deepEqual(r.apply({ t: "begin", id: 1, c: "red" }), { t: "begin", id: 1, g: 1, c: "red" });
  for (const [i, c] of ["mauve", 7, "constructor", null].entries()) {
    assert.deepEqual(r.apply({ t: "begin", id: 2 + i, c }), { t: "begin", id: 2 + i, g: 2 + i });
  }
  r.apply({ t: "pts", id: 1, p: PT });
  const [first, second] = r.snapshot()[0].strokes;
  assert.deepEqual([first.c, "c" in second], ["red", false]);
  const again = new Room();
  again.restore({ id: 1, g: 1, c: "red", points: PT });
  assert.equal(again.snapshot()[0].strokes[0].c, "red");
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

test("remove takes a whole group, clear removes everything", () => {
  const r = new Room();
  draw(r, 1);
  draw(r, 2, 2);
  draw(r, 3, 2); // same clue shape as 2
  assert.deepEqual(r.apply({ t: "remove", g: 2 }), { t: "remove", ids: [2, 3] });
  assert.equal(r.total, 1);
  assert.deepEqual(r.apply({ t: "clear" }), { t: "clear" });
  assert.equal(r.total, 0);
  assert.equal(r.apply({ t: "remove", g: 2 }), null, "nothing to remove");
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
  assert.deepEqual(new Room().snapshot(), [{
    t: "snapshot", part: 0, of: 1, strokes: [], pose: null, scene: "blank", look: 1, tint: "white",
    round: { state: "idle", turn: 0, level: "medium" }, log: { level: "medium", startedAt: null, rounds: [] },
  }]);
});

test("the headset runs the game, and starting a round clears the page", () => {
  const r = new Room({ level: "easy" });
  draw(r, 1);
  assert.deepEqual(r.applyFrame({ t: "game", do: "new" }), []);
  assert.equal(r.takeNews(), true);
  assert.equal(r.takeNews(), false, "told once");
  assert.equal(r.strokes.size, 1);
  assert.deepEqual(r.applyFrame([{ t: "game", do: "start" }, { t: "begin", id: 2 }]).map((m) => m.t), ["clear", "begin"]);
  assert.deepEqual([...r.strokes.keys()], [2]);
  const { word } = r.game.view(true);
  assert.ok(word && !JSON.stringify(r.snapshot()).includes(word));
  assert.ok(JSON.stringify(r.snapshot(Date.now(), true)).includes(word));
  r.takeNews();
  assert.deepEqual(r.applyFrame({ t: "game", do: "start" }), [], "already playing");
  assert.equal(r.takeNews(), false);
  assert.equal(r.strokes.size, 1);
});

test("hand positions are passed on, and bad ones are left out", () => {
  const r = new Room();
  const hand = [0.2, 1.2, -0.3, 0, 0, 0, 1];
  const pose = { t: "pose", p: [0, 1.6, 0], q: [0, 0, 0, 1] };
  assert.deepEqual(r.apply({ ...pose, h: [null, hand] }), { ...pose, h: [null, hand] });
  assert.deepEqual(r.snapshot()[0].pose.h, [null, hand]);
  for (const h of [[hand], [hand, [1, 2]], "x", [hand, hand, hand]]) assert.deepEqual(r.apply({ ...pose, h }), pose);
});

test("strokes move as a group, and dragging alone changes nothing", () => {
  const r = new Room();
  draw(r, 1, 1);
  draw(r, 2, 1);
  draw(r, 3);
  const turn = [0, Math.SQRT1_2, 0, Math.SQRT1_2]; // a quarter turn around Y
  assert.deepEqual(r.apply({ t: "drag", g: 1, p: [1, 0, 0], q: turn }), { t: "drag", ids: [1, 2], p: [1, 0, 0], q: turn });
  assert.deepEqual(r.strokes.get(1).points, PT);
  r.apply({ t: "move", g: 1, p: [1, 0, 0], q: turn });
  assert.deepEqual(r.strokes.get(2).points, [5000, 15000, 0, 80]);
  assert.deepEqual(r.strokes.get(3).points, PT);
  for (const bad of [{ g: 9, p: [0, 0, 0], q: turn }, { g: 1, p: [0, 0], q: turn }, { g: 1, p: [0, 0, 0], q: [0, 0, 0, 5] }, { g: 1, p: [101, 0, 0], q: turn }]) {
    assert.equal(r.apply({ t: "move", ...bad }), null);
  }
});

test("a scene and a color are one of the known names", () => {
  const r = new Room();
  assert.deepEqual(r.apply({ t: "scene", name: "park", look: 4 }), { t: "scene", name: "park", look: 4 });
  assert.equal(r.snapshot()[0].look, 4);
  for (const look of [undefined, 0, 6, 1.5, "2"]) assert.equal(r.apply({ t: "scene", name: "park", look }).look, 1);
  assert.equal(r.apply({ t: "scene", name: "../x" }), null);
  assert.equal(r.snapshot()[0].scene, "park");
  assert.deepEqual(r.apply({ t: "scene", name: "room" }), { t: "scene", name: "room", look: 1 });
  assert.deepEqual(r.apply({ t: "tint", name: "butter" }), { t: "tint", name: "butter" });
  assert.equal(r.apply({ t: "tint", name: "constructor" }), null);
  assert.equal(r.snapshot()[0].tint, "butter");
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

test("a guess that comes just too late still tells everyone the round is over", () => {
  const room = new Room({ seconds: 3 });
  room.apply({ t: "game", do: "new" });
  room.apply({ t: "game", do: "start" });
  assert.equal(room.takeNews(), true);
  assert.equal(room.guess("zzz", "Maya", Date.now()), "wrong");
  assert.equal(room.takeNews(), false, "a wrong guess is nobody's business");
  assert.equal(room.guess("zzz", "Maya", Date.now() + 4000), null);
  assert.equal(room.game.state, "over");
  assert.equal(room.takeNews(), true);
});
