import { test } from "node:test";
import assert from "node:assert/strict";
import app, { isFreeLimit } from "./src/app.js";
import { nextMidnightUTC } from "../web/limit.js";

// Cloudflare, with a directory that fails.
const cloudflare = (message) => {
  const stub = { create: async () => { throw new Error(message); } };
  const objects = { idFromName: () => "id", get: () => stub };
  return { DIRECTORY: objects, ROOMS: objects, PORCHES: objects };
};
const create = (env) => app.fetch(new Request("https://x.example/api/rooms", { method: "POST" }), env);

test("a room can't be created once the free limit is used up, and people are told until when", async () => {
  const res = await create(cloudflare("Exceeded allowed duration in Durable Objects free tier."));
  const { why, until } = await res.json();
  assert.deepEqual([res.status, why, until], [503, "full-today", nextMidnightUTC()]);
});

test("any other failure isn't blamed on the limit", async () => {
  const error = console.error;
  console.error = () => {};
  const res = await create(cloudflare("Worker exceeded memory limit."));
  console.error = error;
  assert.equal(res.status, 500);
  assert.ok(!("until" in await res.json()));
  assert.ok(isFreeLimit(new Error("Exceeded allowed rows written in Durable Objects free tier.")));
});
