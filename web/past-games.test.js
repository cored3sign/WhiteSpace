import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { pastGames, saveGame, forgetGames, summary } from "./past-games.js";

let store;
beforeEach(() => {
  store = {};
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } };
});
const round = (word, result = "won", secs = 20, by) => ({ turn: 1, cat: "Thing", word, result, secs, by });
const log = (at, ...rounds) => ({ level: "easy", startedAt: at, rounds });

test("a room is one game, saved again after each round", () => {
  saveGame("a", log(1, round("Kite")), ["Robin", "Maya"]);
  saveGame("a", log(1, round("Kite"), round("Owl")), ["Robin"]);
  const [g, ...rest] = pastGames();
  assert.equal(rest.length, 0);
  assert.equal(g.rounds.length, 2);
  assert.deepEqual(g.players, ["Robin", "Maya"], "people who left still count");
});

test("only the latest ten are kept, newest first", () => {
  for (let i = 1; i <= 11; i++) saveGame(`r${i}`, log(i, round("Kite")), ["Robin"]);
  assert.deepEqual(pastGames().map((g) => g.id), ["r11", "r10", "r9", "r8", "r7", "r6", "r5", "r4", "r3", "r2"]);
  forgetGames();
  assert.deepEqual(pastGames(), []);
});

test("nothing is saved without a finished round, and broken storage is no trouble", () => {
  saveGame("a", log(null), ["Robin"]);
  saveGame("a", undefined, []);
  assert.deepEqual(store, {});
  for (const bad of ["{", "5", '[null, {"id":1}]']) { store["ws-games"] = bad; assert.deepEqual(pastGames(), []); }
  globalThis.localStorage = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("full"); }, removeItem() { throw new Error("blocked"); } };
  saveGame("a", log(1, round("Kite")), ["Robin"]);
  forgetGames();
  assert.deepEqual(pastGames(), []);
});

test("a game is summed up", () => {
  const g = log(1, round("Kite", "won", 30, "Maya"), round("Owl", "won", 12), round("Tent", "over", 90), round("Whale", "won", 40, "Maya"), round("Yo-yo", "won", 50, "Bo"));
  assert.deepEqual(summary(g), { rounds: 5, won: 4, fastest: 12, topGuessers: ["Maya"] });
  assert.deepEqual(summary(log(1, round("Tent", "over", 90))), { rounds: 1, won: 0, fastest: null, topGuessers: [] });
});
