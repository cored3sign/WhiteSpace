// End-to-end tests for the lobby, viewer and headset flow. By default they start
// the local server. Set BASE to run the same tests against another server, such as
// the relay under `wrangler dev`.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { WebSocket } from "ws";

const PORT = 18787;
const BASE = process.env.BASE ?? `http://127.0.0.1:${PORT}`;
const PT = [0, 15000, -5000, 80];
let child;

before(async () => {
  if (process.env.BASE) return;
  child = spawn(process.execPath, ["server/server.js"], {
    env: { ...process.env, PORT: String(PORT), DISCOVERY_PORT: "18788" }, stdio: ["ignore", "pipe", "inherit"],
  });
  await new Promise((ok) => child.stdout.once("data", ok));
});
after(() => child?.kill());

const create = async (headers = {}) => fetch(`${BASE}/api/rooms`, { method: "POST", headers });

// Opens a socket and collects its messages. Frames may hold a list of messages.
function open(params, options) {
  const ws = new WebSocket(`${BASE.replace("http", "ws")}/ws?${new URLSearchParams(params)}`, options);
  const got = [];
  const waiting = new Set();
  const check = () => { for (const w of waiting) w(); };
  ws.on("message", (d) => { got.push(...[JSON.parse(d)].flat()); check(); });
  const closed = new Promise((ok) => ws.on("close", (code) => ok(code)));
  ws.on("error", () => {});
  return {
    ws, got, closed,
    send: (m) => ws.send(JSON.stringify(m)),
    until: (pred) => new Promise((ok, no) => {
      const timer = setTimeout(() => { waiting.delete(look); no(new Error(`timed out; got ${JSON.stringify(got).slice(0, 400)}`)); }, 5000);
      const look = () => { const m = got.find(pred); if (m) { clearTimeout(timer); waiting.delete(look); ok(m); } };
      waiting.add(look);
      look();
    }),
  };
}

test("pages, room creation and status", async () => {
  for (const p of ["/", "/privacy", "/static/style.css", "/static/viewer.js", "/static/lobby.js", "/static/logo.svg"]) {
    assert.equal((await fetch(BASE + p)).status, 200, p);
  }
  assert.equal((await fetch(`${BASE}/static/../server/server.js`)).status, 404);
  const res = await create();
  assert.equal(res.status, 201);
  const { code, joinUrl, qr } = await res.json();
  assert.match(code, /^\d{6}$/);
  assert.match(qr, /^<svg/);
  assert.ok(!joinUrl.includes(code), "the phones' link must not reveal the code");
  assert.equal((await fetch(BASE + new URL(joinUrl).pathname)).status, 200);
  assert.equal((await fetch(`${BASE}/r/${code}`)).status, 404);
  const room = joinUrl.split("/").pop();
  const host = open({ role: "host", room });
  assert.deepEqual(await host.until((m) => m.t === "room"), { t: "room", quest: false, viewers: [] });
  const viewer = open({ role: "viewer", room, name: "Ada" });
  await host.until((m) => m.viewers.includes("Ada"));
  assert.ok(host.got.every((m) => m.t === "room"));
  assert.equal(await open({ role: "host", room: code }).closed, 4000);
  viewer.ws.close();
  host.ws.close();
});

test("drawing reaches phones, including ones that join late", async () => {
  const { code, joinUrl } = await (await create()).json();
  const room = joinUrl.split("/").pop();
  const early = open({ role: "viewer", room, name: "Ada" });
  await early.until((m) => m.t === "snapshot");
  const quest = open({ role: "quest", room: code });
  await quest.until((m) => m.t === "joined");
  quest.send([
    { t: "pose", p: [0, 1.6, 0], q: [0, 0, 0, 1] }, { t: "begin", id: 1 }, { t: "pts", id: 1, p: PT }, { t: "end", id: 1 },
    { t: "round", state: "on", secs: 60, word: "secret" },
  ]);
  await early.until((m) => m.t === "end");
  assert.equal((await early.until((m) => m.t === "round")).round.left, 60);
  const late = open({ role: "viewer", room, name: "Bo" });
  const snap = await late.until((m) => m.t === "snapshot");
  assert.deepEqual(snap.strokes, [{ id: 1, g: 1, p: PT }]);
  assert.equal(snap.round.state, "on");
  await quest.until((m) => m.t === "room" && m.viewers.length === 2);
  const seen = JSON.stringify([early.got, late.got]);
  assert.ok(!seen.includes(code) && !seen.includes("secret"));
  quest.send({ t: "undo" });
  assert.deepEqual((await late.until((m) => m.t === "remove")).ids, [1]);
  early.send([{ t: "clear" }]); // phones can't draw
  quest.send({ t: "begin", id: 9 });
  await late.until((m) => m.t === "begin");
  assert.ok(!late.got.some((m) => m.t === "clear"));
  for (const c of [early, late, quest]) c.ws.close();
});

test("one headset per room, and only that headset can reclaim it", async () => {
  const { code, joinUrl } = await (await create()).json();
  const a = open({ role: "quest", room: code });
  const { resume } = await a.until((m) => m.t === "joined");
  const intruder = open({ role: "quest", room: code });
  assert.match((await intruder.until((m) => m.t === "error")).msg, /already/);
  assert.equal(await intruder.closed, 4000);
  const viewerKey = open({ role: "quest", room: joinUrl.split("/").pop() });
  assert.equal(await viewerKey.closed, 4000);
  const again = open({ role: "quest", room: code, resume });
  await again.until((m) => m.t === "joined");
  assert.equal(await a.closed, 4001);
  again.ws.close();
});

test("other sites can't create rooms or connect", async () => {
  assert.equal((await create({ origin: "https://evil.example" })).status, 403);
  const { joinUrl } = await (await create()).json();
  const evil = open({ role: "viewer", room: joinUrl.split("/").pop() }, { origin: "https://evil.example" });
  await evil.closed;
  assert.equal(evil.got.length, 0);
});

test("guessing codes gets an address locked out", async () => {
  const { code } = await (await create()).json();
  for (let i = 0; i < 5; i++) {
    const wrong = String((Number(code) + 1 + i) % 1e6).padStart(6, "0");
    await open({ role: "quest", room: wrong }).closed;
  }
  const right = open({ role: "quest", room: code });
  assert.match((await right.until((m) => m.t === "error")).msg, /Too many/);
});
