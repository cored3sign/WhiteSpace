import { test } from "node:test";
import assert from "node:assert/strict";
import { CLUES, CATEGORIES, LEVELS } from "./clues.js";
import { judge } from "./guess.js";

const clue = (word, ...also) => ({ cat: "Thing", word, also });
const each = (want, pairs) => { for (const [text, c] of pairs) assert.equal(judge(text, typeof c === "string" ? clue(c) : c), want, `${text} for ${c.word ?? c}`); };

test("the same answer in other words is right", () => {
  each("right", [
    ["snowman", "Snowman"], ["snowmen", "Snowman"], ["the SNOWMAN!", "Snowman"], ["snow man", "Snowman"],
    ["walk the dog", "Walking the dog"], ["walked dogs", "Walking the dog"], ["ran a race", "Running a race"],
    ["deja vu", "Déjà vu"], ["umbrela", "Umbrella"], ["skatebording", "Skateboarding"], ["tv", clue("Television", "TV")],
    ["it's a rocket", "Rocket"], ["butterflies", "Butterfly"], ["knives", "Knife"], ["et", "E.T."], ["baking cakes", "Bake a cake"],
  ]);
});

test("other answers are wrong", () => {
  each("wrong", [
    ["cat", "Hat"], ["goat", "Boat"], ["whale", "Whole"], ["dog", "Snowman"],
    ["", "Hat"], ["🙂🙂", "Hat"], ["...", "Hat"], [null, "Hat"], [42, "Hat"], [{}, "Hat"], ["x".repeat(5000), "Hat"], ["the", "Hat"], ["猫", "Hat"],
  ]);
});

test("part of the answer is close", () => {
  each("close", [["row your goat", "Row your boat"], ["dog", "Walking the dog"], ["pirate", "Pirate ship"], ["castle", "Sand castle"], ["castle in the sand box", "Sand castle"]]);
});

test("natural ways to say the clue are right", () => {
  const by = Object.fromEntries(LEVELS.flatMap((l) => CLUES[l]).map((c) => [c.word, c]));
  each("right", Object.entries({
    "raindrops keep falling on my head": "Raindrops Keep Fallin’ on My Head", "raindrops keep fallin on my head": "Raindrops Keep Fallin’ on My Head", "singing in the rain": "Singin’ in the Rain",
    "3 blind mice": "Three Blind Mice", "3 little pigs": "The Three Little Pigs", "thre little pigs": "The Three Little Pigs", "cloud 9": "Cloud nine", "6th sense": "Sixth sense", "2 left feet": "Two left feet", "3rd wheel": "Third wheel", "area fifty one": "Area 51",
    "20000 leagues under the sea": "Twenty Thousand Leagues Under the Sea", "20,000 leagues under the sea": "Twenty Thousand Leagues Under the Sea", "20 thousand leagues under the sea": "Twenty Thousand Leagues Under the Sea",
    "holding my breath": "Holding your breath", "changing my mind": "Changing your mind", "butterflies in my stomach": "Butterflies in your stomach", "hold my horses": "Hold your horses", "forgetting a name": "Forgetting someone’s name",
    "brushing your teeth": "Brushing teeth", "cross fingers": "Crossing your fingers", "row your boat": "Row, Row, Row Your Boat", "built a sand castle": "Building a sandcastle",
  }).map(([text, word]) => { assert.ok(by[word], word); return [text, by[word]]; }));
});

test("names that JavaScript itself uses are only words", () => {
  each("wrong", ["constructor", "Constructor!", "the constructor", "__proto__", "toString", "hasOwnProperty"].map((t) => [t, "Hat"]));
});

test("a clue is never right for another clue", () => {
  const all = LEVELS.flatMap((l) => CLUES[l]);
  for (const a of all) for (const b of all) if (a !== b && !(a.word === "Rowing a boat" && b.word.startsWith("Row, Row"))) assert.notEqual(judge(a.word, b), "right", `${a.word} for ${b.word}`);
});

test("the clues are complete, tidy and guessable", () => {
  const seen = new Set();
  assert.deepEqual(Object.keys(CLUES), LEVELS);
  for (const level of LEVELS) {
    assert.ok(CLUES[level].length >= 140 && CLUES[level].length <= 170, `${level}: ${CLUES[level].length}`);
    for (const c of CLUES[level]) {
      assert.ok(CATEGORIES.includes(c.cat), c.cat);
      assert.ok(c.word.length <= 60);
      assert.ok(!seen.has(c.word.toLowerCase()), `twice: ${c.word}`);
      seen.add(c.word.toLowerCase());
      for (const w of [c.word, ...(c.also ?? [])]) assert.equal(judge(w, c), "right", w);
    }
  }
});
