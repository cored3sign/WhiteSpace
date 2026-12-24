import { test } from "node:test";
import assert from "node:assert/strict";
import { badges } from "./people.js";

test("up to three people are icons, more are a number", () => {
  assert.deepEqual(badges([]), { icons: [], count: null });
  assert.equal(badges(["Robin", "Maya", "Jo"]).icons.length, 3);
  assert.deepEqual(badges(["a", "b", "c", "d"]), { icons: [], count: 4 });
  const [a, b, c] = badges(["Robin", "Robin", "émile"]).icons;
  assert.deepEqual(a, b);
  assert.equal(c.letter, "É");
});
