// End-to-end tests for the lobby, viewer and headset flow. By default they start
// the local server. Set BASE to run the same tests against another server, such as
// the relay under `wrangler dev`.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import { spawn } from "node:child_process";
import { WebSocket } from "ws";

const PORT = 18787;
const BASE = process.env.BASE ?? `http://127.0.0.1:${PORT}`;
const PT = [0, 15000, -5000, 80];
let child;

before(async () => {
  if (process.env.BASE) return;
  child = spawn(process.execPath, ["server/server.js"], {
    env: { ...process.env, PORT: String(PORT), DISCOVERY_PORT: "18788", ROUND_SECONDS: "3" }, stdio: ["ignore", "pipe", "inherit"],
  });
  await new Promise((ok) => child.stdout.once("data", ok));
});
after(() => child?.kill());

const create = async (headers = {}, body) => fetch(`${BASE}/api/rooms`, { method: "POST", headers, body: body && JSON.stringify(body) });
const makeRoom = async (body) => { const r = await (await create({}, body)).json(); return { ...r, room: r.joinUrl.split("/").pop() }; };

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
  for (const p of ["/", "/privacy", "/static/style.css", "/static/viewer.js", "/static/home.js", "/static/logo.svg", "/static/scenes/park-1.bin", "/static/fredoka.woff2"]) {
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
  const viewer = open({ role: "viewer", room, name: "Ada" });
  assert.deepEqual(await viewer.until((m) => m.t === "room"), { t: "room", quest: false, viewers: ["Ada"] });
  assert.ok(!JSON.stringify(viewer.got).includes(code), "watchers never get the code");
  assert.equal(await open({ role: "viewer", room: code }).closed, 4000);
  viewer.ws.close();
});

test("drawing reaches phones, including ones that join late", async () => {
  const { code, joinUrl } = await (await create()).json();
  const room = joinUrl.split("/").pop();
  const early = open({ role: "viewer", room, name: "Ada" });
  await early.until((m) => m.t === "snapshot");
  const quest = open({ role: "quest", v: 5, room: code });
  assert.equal((await quest.until((m) => m.t === "joined")).v, 5);
  quest.send([
    { t: "pose", p: [0, 1.6, 0], q: [0, 0, 0, 1] }, { t: "begin", id: 1, c: "red" }, { t: "pts", id: 1, p: PT }, { t: "end", id: 1 },
  ]);
  assert.equal((await early.until((m) => m.t === "begin")).c, "red");
  await early.until((m) => m.t === "end");
  const late = open({ role: "viewer", room, name: "Bo" });
  const snap = await late.until((m) => m.t === "snapshot");
  assert.deepEqual(snap.strokes, [{ id: 1, g: 1, c: "red", p: PT }]);
  assert.equal(snap.round.state, "idle");
  await quest.until((m) => m.t === "room" && m.viewers.length === 2);
  const seen = JSON.stringify([early.got, late.got]);
  assert.ok(!seen.includes(code));
  quest.send([{ t: "scene", name: "park", look: 3 }, { t: "move", g: 1, p: [1, 0, 0], q: [0, 0, 0, 1] }]);
  await late.until((m) => m.t === "move");
  const later = open({ role: "viewer", room, name: "Cy" });
  const moved = await later.until((m) => m.t === "snapshot");
  assert.deepEqual([moved.scene, moved.look, moved.strokes[0].p], ["park", 3, [10000, 15000, -5000, 80]]);
  later.ws.close();
  quest.send([{ t: "remove", g: 1 }]);
  assert.deepEqual((await late.until((m) => m.t === "remove")).ids, [1]);
  early.send([{ t: "clear" }, { t: "game", do: "new" }, { t: "tint", name: "sky" }]); // phones can't draw
  quest.send({ t: "begin", id: 9 });
  await late.until((m) => m.t === "begin");
  assert.ok(!late.got.some((m) => ["clear", "round", "tint"].includes(m.t)));
  for (const c of [early, late, quest]) c.ws.close();
});

test("one headset per room, and only that headset can reclaim it", async () => {
  const { code, joinUrl } = await (await create()).json();
  const a = open({ role: "quest", v: 5, room: code });
  const { resume } = await a.until((m) => m.t === "joined");
  const intruder = open({ role: "quest", v: 5, room: code });
  assert.match((await intruder.until((m) => m.t === "error")).msg, /already/);
  assert.equal(await intruder.closed, 4000);
  const viewerKey = open({ role: "quest", v: 5, room: joinUrl.split("/").pop() });
  assert.equal(await viewerKey.closed, 4000);
  const again = open({ role: "quest", v: 5, room: code, resume });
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

// A room with a headset, two watchers and a round that has just started.
async function playing(body) {
  const made = await makeRoom(body);
  const maya = open({ role: "viewer", room: made.room, name: "Maya" });
  const bo = open({ role: "viewer", room: made.room, name: "Bo" });
  const quest = open({ role: "quest", v: 5, room: made.code });
  const { resume } = await quest.until((m) => m.t === "joined");
  await quest.until((m) => m.t === "room" && m.viewers.length === 2);
  quest.send([{ t: "game", do: "new" }, { t: "game", do: "start" }]);
  const { round } = await quest.until((m) => m.round?.state === "on");
  await bo.until((m) => m.round?.state === "on");
  return { ...made, maya, bo, quest, resume, word: round.word };
}
const stop = (...all) => { for (const c of all) c.ws.close(); };
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));

test("odd requests and guesses don't stop the server", async () => {
  const { code, room } = await makeRoom();
  const quest = open({ v: 5, role: "quest", room: code }), bo = open({ role: "viewer", room, name: "Bo" });
  await Promise.all([quest, bo].map((c) => c.until((m) => m.t === "snapshot")));
  quest.send([{ t: "game", do: "new" }, { t: "game", do: "start" }]);
  await bo.until((m) => m.t === "round" && m.round.state === "on");
  bo.send({ t: "guess", text: "constructor" });
  assert.equal((await bo.until((m) => m.t === "verdict")).verdict, "wrong");
  const status = await new Promise((ok, no) => {
    const { hostname, port } = new URL(BASE);
    const s = net.connect(port, hostname, () => s.write("GET // HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n"));
    let text = ""; s.on("data", (d) => { text += d; }).on("end", () => ok(text.split(" ")[1])).on("error", no);
  });
  assert.ok(process.env.BASE ? Number(status) < 500 : status === "400", status);
  assert.equal((await fetch(`${BASE}/`)).status, 200);
  quest.ws.close(); bo.ws.close();
});

test("a typed guess wins, and nobody is sent the word before that", async () => {
  const { maya, bo, quest, word, code } = await playing({ level: "easy" });
  bo.send({ t: "guess", text: "zzzz" });
  assert.equal((await bo.until((m) => m.t === "verdict")).verdict, "wrong");
  bo.send({ t: "guess", text: word }); // too soon after the last one
  await bo.until((m) => m.verdict === "wait");
  for (const c of [maya, bo]) {
    assert.ok(!JSON.stringify(c.got).includes(word), "the word leaked");
    assert.ok(!c.got.some((m) => m.next || m.round?.next));
  }
  assert.ok(!maya.got.some((m) => m.t === "verdict"), "others don't see a wrong guess");
  maya.send({ t: "guess", text: word.toUpperCase() });
  assert.equal((await maya.until((m) => m.t === "verdict")).verdict, "right");
  const { round } = await bo.until((m) => m.round?.state === "won");
  assert.deepEqual([round.word, round.by, round.level], [word, "Maya", "easy"]);
  assert.equal((await bo.until((m) => m.t === "log")).log.rounds[0].by, "Maya");
  assert.ok((await quest.until((m) => m.round?.state === "won")).round.next.word);
  assert.ok(!JSON.stringify([maya.got, bo.got]).includes(code));
  stop(maya, bo, quest);
});

test("the round goes on while the headset is away", async () => {
  const { room, maya, bo, quest, resume, word } = await playing();
  quest.ws.close();
  assert.equal((await maya.until((m) => m.round?.state === "over")).round.word, word);
  const back = open({ role: "quest", v: 5, room, resume });
  const { round } = await back.until((m) => m.t === "snapshot");
  assert.ok(round.state === "over" && round.next.word);
  stop(maya, bo, back);
});

test("old headset apps are told to update", async () => {
  const { code } = await makeRoom();
  for (const params of [{ role: "quest", room: code }, { role: "quest", v: 4, room: code }, { role: "nearby", v: 4 }]) {
    const old = open(params);
    const { why, msg } = await old.until((m) => m.t === "error");
    assert.deepEqual([why, msg], ["update-app", "Update WhiteSpace on the headset to play here."]);
    assert.equal(await old.closed, 4000);
  }
});

test("a server says what it is", async () => {
  const res = await fetch(`${BASE}/api/hello`);
  assert.deepEqual([res.status, await res.json()], [200, { app: "whitespace", v: 5 }]);
});

async function hosted(name) {
  const made = await makeRoom();
  const host = open({ role: "viewer", room: made.room, name });
  await host.until((m) => m.t === "snapshot");
  host.send({ t: "host", key: made.hostKey });
  await host.until((m) => m.t === "hosting");
  return { ...made, host };
}
const listed = (name) => (m) => m.t === "nearby" && m.rooms.some((r) => r.name === name);

test("a headset asks to come in, and only the creator can let it", async () => {
  const { room, code, hostKey, host } = await hosted("Robin");
  const second = open({ role: "viewer", room, name: "Robin" }); // the creator's other tab
  await second.until((m) => m.t === "snapshot");
  second.send({ t: "host", key: hostKey });
  const guest = open({ role: "viewer", room, name: "Bo" });
  await guest.until((m) => m.t === "snapshot");
  guest.send({ t: "host", key: "A".repeat(22) });
  const quest = open({ role: "nearby", v: 5 });
  const list = await quest.until(listed("Robin"));
  assert.equal(list.v, 5);
  assert.ok(![room, code, hostKey].some((k) => JSON.stringify(quest.got).includes(k)), "no keys in the list");
  quest.send([{ t: "knock", id: list.rooms.find((r) => r.name === "Robin").id }]); // the headset sends lists
  const { number } = await quest.until((m) => m.t === "knocking");
  assert.ok(number >= 10 && number <= 99);
  const asked = await host.until((m) => m.t === "knock");
  assert.equal(asked.number, number);
  await second.until((m) => m.t === "knock");
  guest.send({ t: "admit", id: asked.id, ok: true });
  await pause(100);
  assert.ok(!guest.got.some((m) => m.t === "knock" || m.t === "hosting") && !quest.got.some((m) => m.t === "joined"));
  host.send({ t: "admit", id: asked.id, ok: true });
  const pass = await quest.until((m) => m.t === "admitted");
  assert.equal(pass.room, room);
  quest.ws.close();
  await second.until((m) => m.t === "knock-over");
  assert.ok(!JSON.stringify([host.got, second.got, guest.got]).includes(pass.resume), "only the headset gets its key");
  const inside = open({ role: "quest", v: 5, room, resume: pass.resume });
  assert.equal((await inside.until((m) => m.t === "joined")).room, room);
  inside.send({ t: "begin", id: 1 });
  await guest.until((m) => m.t === "begin");
  const other = open({ role: "nearby", v: 5 });
  await other.until((m) => m.t === "nearby");
  assert.ok(!other.got.some(listed("Robin")), "a room with a headset isn't listed");
  stop(host, second, guest, inside, other);
});

test("a refused headset has to wait, and a room without its creator isn't listed", async () => {
  const { host } = await hosted("Zoe");
  const quest = open({ role: "nearby", v: 5 });
  const { id } = (await quest.until(listed("Zoe"))).rooms.find((r) => r.name === "Zoe");
  quest.send({ t: "knock", id });
  const asked = await host.until((m) => m.t === "knock");
  host.send({ t: "admit", id: asked.id, ok: false });
  assert.equal((await quest.until((m) => m.t === "refused")).why, "no");
  host.got.length = quest.got.length = 0;
  quest.send({ t: "knock", id });
  assert.equal((await quest.until((m) => m.t === "refused")).why, "no");
  assert.ok(!host.got.some((m) => m.t === "knock"));
  host.ws.close();
  await quest.until((m) => m.t === "nearby" && !listed("Zoe")(m));
  quest.ws.close();
});

test("a headset that gives up takes its request with it", async () => {
  const { host } = await hosted("Kim");
  const quest = open({ role: "nearby", v: 5 });
  quest.send({ t: "knock", id: (await quest.until(listed("Kim"))).rooms.find((r) => r.name === "Kim").id });
  const { id } = await host.until((m) => m.t === "knock");
  quest.ws.close();
  assert.equal((await host.until((m) => m.t === "knock-over")).id, id);
  host.ws.close();
});

test("a waiting headset is told when the creator goes, and may ask again", async () => {
  const { host, hostKey, room } = await hosted("Lee");
  const quest = open({ role: "nearby", v: 5 });
  quest.send({ t: "knock", id: (await quest.until(listed("Lee"))).rooms.find((r) => r.name === "Lee").id });
  await host.until((m) => m.t === "knock");
  host.ws.close();
  assert.equal((await quest.until((m) => m.t === "refused")).why, "gone", "nobody said no");
  quest.got.length = 0;
  const back = open({ role: "viewer", room, name: "Lee" });
  await back.until((m) => m.t === "snapshot");
  back.send({ t: "host", key: hostKey });
  quest.send({ t: "knock", id: (await quest.until(listed("Lee"))).rooms.find((r) => r.name === "Lee").id });
  await quest.until((m) => m.t === "knocking");
  stop(back, quest);
});

test("only one of two waiting headsets gets in", async () => {
  const { host } = await hosted("Ida");
  const quests = [open({ role: "nearby", v: 5 }), open({ role: "nearby", v: 5 })];
  for (const q of quests) {
    q.send({ t: "knock", id: (await q.until(listed("Ida"))).rooms.find((r) => r.name === "Ida").id });
    await q.until((m) => m.t === "knocking");
  }
  await pause(100);
  for (const k of host.got.filter((m) => m.t === "knock")) host.send({ t: "admit", id: k.id, ok: true }); // tapped twice
  const answers = await Promise.all(quests.map((q) => q.until((m) => m.t === "admitted" || m.t === "refused")));
  assert.deepEqual(answers.map((m) => m.t).sort(), ["admitted", "refused"]);
  assert.equal(answers.find((m) => m.t === "refused").why, "gone");
  stop(host, ...quests);
});

test("a server answers when asked whether it's still there", async () => {
  const { room, code } = await makeRoom();
  const all = [open({ role: "nearby", v: 5 }), open({ role: "viewer", room, name: "Mo" }), open({ role: "quest", v: 5, room: code })];
  for (const c of all) {
    await c.until((m) => ["nearby", "snapshot"].includes(m.t));
    c.ws.send('{"t":"ping"}');
    await c.until((m) => m.t === "pong");
  }
  stop(...all);
});

test("guessing codes gets an address locked out", async () => {
  const { code } = await (await create()).json();
  for (let i = 0; i < 5; i++) {
    const wrong = String((Number(code) + 1 + i) % 1e6).padStart(6, "0");
    const miss = open({ role: "quest", v: 5, room: wrong });
    assert.equal((await miss.until((m) => m.t === "error")).why, "no-room");
    await miss.closed;
  }
  const right = open({ role: "quest", v: 5, room: code });
  const { why, msg } = await right.until((m) => m.t === "error");
  assert.equal(why, "locked");
  assert.match(msg, /Too many/);
});
