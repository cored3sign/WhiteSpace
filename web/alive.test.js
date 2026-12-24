import { test } from "node:test";
import assert from "node:assert/strict";
import { ASK_EVERY_MS, PING, PONG, keepAlive, retryDelay } from "./alive.js";

function fakeSocket() {
  const s = new EventTarget();
  return Object.assign(s, { readyState: 1, sent: [], send: (d) => s.sent.push(d), hear: () => s.dispatchEvent(new Event("message")), close: () => s.dispatchEvent(new Event("close")) });
}

test("a connection that has gone silent is noticed", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const s = fakeSocket();
  let dead = 0;
  keepAlive(s, () => { dead += 1; });
  t.mock.timers.tick(ASK_EVERY_MS);
  assert.deepEqual(s.sent, [PING]);
  s.hear();
  t.mock.timers.tick(ASK_EVERY_MS);
  assert.deepEqual([s.sent.length, dead], [2, 0]);
  t.mock.timers.tick(ASK_EVERY_MS); // no answer this time
  t.mock.timers.tick(ASK_EVERY_MS * 5);
  assert.deepEqual([s.sent.length, dead], [2, 1]);
});

test("a closed connection isn't asked anything", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const s = fakeSocket();
  keepAlive(s, () => assert.fail("it had already closed"));
  s.close();
  t.mock.timers.tick(ASK_EVERY_MS * 5);
  assert.equal(s.sent.length, 0);
});

test("retries slow down, so a page left open doesn't use up the free server", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 50].map(retryDelay), [1500, 3000, 6000, 12000, 15000, 15000]);
  assert.deepEqual(JSON.parse(PONG), { t: "pong" });
});
