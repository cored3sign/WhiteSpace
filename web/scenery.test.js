import { test } from "node:test";
import assert from "node:assert/strict";
import { sceneryLoader } from "./scenery.js";

test("the artist's own room is a blank space here, and nothing is fetched for it", async (t) => {
  const asked = [], shown = [];
  t.mock.method(globalThis, "fetch", async (url) => { asked.push(url); return new Response(new Int16Array([500, 0, -500]).buffer); });
  const show = sceneryLoader((pos) => shown.push(pos && [...pos]));
  await show("park");
  await show("room");
  assert.deepEqual(asked, ["/static/scenes/park.bin"]);
  assert.deepEqual(shown, [[1, 0, -1], null]);
});
