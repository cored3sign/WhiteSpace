import { test } from "node:test";
import assert from "node:assert/strict";
import { Game, ROUND_SECONDS } from "./game.js";
import { CLUES } from "./clues.js";

const T = 1_000_000;
const started = (options) => { const g = new Game(options); g.command("new", T); g.command("start", T); return g; };
const wordOf = (g) => g.view(true, T).word;

test("watchers get everything but the word while a round is on", () => {
  const g = new Game();
  assert.deepEqual(g.view(false, T), { state: "idle", turn: 0, level: "medium" });
  assert.equal(g.command("new", T), true);
  assert.deepEqual(g.view(false, T), { state: "pick", turn: 0, level: "medium" });
  const { next } = g.view(true, T);
  g.command("start", T);
  assert.equal(ROUND_SECONDS, 90);
  assert.deepEqual(g.view(false, T + 500), { state: "on", turn: 1, level: "medium", cat: next.cat, left: 90 });
  assert.deepEqual(g.view(true, T), { state: "on", turn: 1, level: "medium", cat: next.cat, word: next.word, left: 90 });
  assert.equal(g.deadline, T + 90_000);
});

test("a right guess wins, names the guesser and lines up the next word", () => {
  const g = started();
  const word = wordOf(g);
  assert.equal(g.guess("zzzz", "Bo", T + 1000), "wrong");
  assert.equal(g.guess(word, "Maya", T + 12_300), "right");
  assert.equal(g.guess(word, "Bo", T + 12_301), null, "too late");
  const seen = g.view(false, T);
  assert.deepEqual([seen.state, seen.by, seen.word, seen.next], ["won", "Maya", word, undefined]);
  assert.notEqual(g.view(true, T).next.word, word);
  assert.equal(g.deadline, null);
  assert.deepEqual(g.log(), { level: "medium", startedAt: T, rounds: [{ turn: 1, cat: seen.cat, word, result: "won", secs: 12, by: "Maya" }] });
});

test("rounds also end by hand, by skipping and by the clock", () => {
  const ways = { won: (g) => g.command("won", T + 5000), skipped: (g) => g.command("skip", T + 5000), over: (g) => g.tick(T + 90_000) };
  for (const [state, end] of Object.entries(ways)) {
    const g = started();
    assert.equal(end(g), true);
    assert.equal(g.view(false, T).state, state);
    assert.equal(g.view(false, T).by, undefined);
    assert.equal(g.log().rounds[0].result, state);
  }
});

test("a right guess after time ran out doesn't count", () => {
  const g = started();
  assert.equal(g.guess(wordOf(g), "Maya", T + 90_001), null);
  assert.equal(g.view(false, T).state, "over");
});

test("commands that make no sense change nothing", () => {
  const g = new Game();
  for (const c of ["won", "skip", "start", "shuffle", "constructor", undefined]) assert.equal(g.command(c, T), false, String(c));
  assert.equal(g.guess("cat", "Bo", T), null);
  g.command("new", T);
  g.command("start", T);
  for (const c of ["start", "new", "shuffle", "doodle"]) assert.equal(g.command(c, T), false, c);
  assert.equal(g.tick(T + 1000), false);
  g.command("skip", T);
  assert.equal(g.command("doodle", T), true);
  assert.equal(g.view(false, T).state, "idle");
  assert.equal(g.command("start", T), false, "the artist hasn't seen the next word");
});

test("no clue repeats until the level runs out", () => {
  const g = new Game({ level: "hard" });
  g.command("new", T);
  const seen = new Set([g.view(true, T).next.word]);
  for (let i = 1; i < CLUES.hard.length; i++) { g.command("shuffle", T); seen.add(g.view(true, T).next.word); }
  assert.equal(seen.size, CLUES.hard.length);
  const last = g.view(true, T).next.word;
  g.command("shuffle", T);
  assert.notEqual(g.view(true, T).next.word, last);
});

test("an unknown level becomes medium", () => {
  assert.equal(new Game({ level: "constructor" }).level, "medium");
});

test("a game can be put away in the middle of a round and taken out again", () => {
  const g = new Game({ level: "hard", seconds: 30 });
  g.command("new", 0); g.command("start", 1000); g.command("won", 5000); g.command("start", 6000);
  const back = Game.load(JSON.parse(JSON.stringify(g.save())), { seconds: 30 });
  for (const artist of [true, false]) assert.deepEqual(back.view(artist, 9000), g.view(artist, 9000));
  assert.deepEqual([back.log(), back.deadline], [g.log(), 36000]);
  assert.equal(back.view(true, 9000).left, 27);
  back.tick(36000); g.tick(36000);
  for (let i = 0; i < 5; i++) { // the same words come next
    assert.deepEqual(back.view(true, 36000), g.view(true, 36000));
    back.command("shuffle", 36000); g.command("shuffle", 36000);
  }
});
