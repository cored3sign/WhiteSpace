import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { sceneryLoader, unpack } from "./scenery.js";
import { LOOKS, SCENES } from "../server/rooms.js";

const file = (id) => { const b = fs.readFileSync(new URL(`scenes/${id}.bin`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };

test("the artist's own room is a blank space here, and nothing is fetched for it", async (t) => {
  const asked = [], shown = [];
  t.mock.method(globalThis, "fetch", async (url) => { asked.push(url); return new Response(file("park-3")); });
  const show = sceneryLoader((model) => shown.push(model && model.index.length > 0));
  await show("park", 3);
  await show("park", 3); // already there
  await show("room", 1);
  assert.deepEqual(asked, ["/static/scenes/park-3.bin"]);
  assert.deepEqual(shown, [true, null]);
});

test("every version of every scene is there, whole, and the same for the headset", () => {
  for (const name of SCENES.filter((s) => s !== "blank" && s !== "room")) for (let look = 1; look <= LOOKS; look++) {
    const id = `${name}-${look}`, buffer = file(id), { pos, look: looks, index } = unpack(buffer);
    assert.equal(buffer.byteLength, 20 + pos.length / 3 * 10 + index.length * 2, id);
    assert.ok(index.length % 3 === 0 && index.every((i) => i < pos.length / 3), id);
    assert.ok(looks.length === pos.length / 3 * 4 && looks.every((v, i) => i % 4 !== 3 || v > 60), `${id} is light enough to draw on`);
    assert.ok(Buffer.from(buffer).equals(fs.readFileSync(new URL(`../quest/scenes/${id}.bin`, import.meta.url))), id);
  }
});
