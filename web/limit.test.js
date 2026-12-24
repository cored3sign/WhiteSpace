import { test } from "node:test";
import assert from "node:assert/strict";
import { nextMidnightUTC, fullToday, isFull } from "./limit.js";

test("the free server opens again at midnight UTC", () => {
  const at = (s) => nextMidnightUTC(Date.parse(s));
  assert.equal(at("2026-12-23T23:59:59Z"), Date.parse("2026-12-24T00:00:00Z"));
  assert.equal(at("2026-12-24T00:00:00Z"), Date.parse("2026-12-25T00:00:00Z"));
  assert.equal(at("2026-12-31T12:00:00Z"), Date.parse("2027-01-01T00:00:00Z"));
  const text = fullToday(Date.parse("2026-12-24T00:00:00Z"), "en-US", "America/Los_Angeles");
  assert.equal(text.replace(/\s/g, " "), "The free server is full for today. It opens again at 4:00 PM, or play on home Wi-Fi.");
});

test("a server that Cloudflare has cut off is told apart from one that's down", async () => {
  const reply = (status, body) => async () => new Response(body, { status });
  assert.equal(await isFull(reply(429, "")), true);
  assert.equal(await isFull(reply(503, "<h1>Error 1027</h1>")), true);
  assert.equal(await isFull(reply(200, '{"app":"whitespace","v":5}')), false);
  assert.equal(await isFull(reply(502, "bad gateway")), false);
  assert.equal(await isFull(async () => { throw new TypeError("offline"); }), false);
});
