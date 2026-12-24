// A sleeping room forgets everything it hasn't saved. Restarting the relay in the
// middle of a round is the harshest version of that.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { WebSocket } from "ws";
import { startRelay } from "./dev.mjs";

const PT = [0, 15000, -5000, 80];
const SECONDS = 20;

test("a round survives a restart of the relay", async () => {
  const store = await fs.mkdtemp(path.join(os.tmpdir(), "whitespace-restart-"));
  const start = () => startRelay({ port: 8793, store, vars: { ROUND_SECONDS: SECONDS } });
  let relay = await start();
  const open = (params) => {
    const ws = new WebSocket(`${relay.base.replace("http", "ws")}/ws?${new URLSearchParams(params)}`);
    const got = [];
    ws.on("message", (d) => got.push(...[JSON.parse(d)].flat()));
    ws.on("error", () => {});
    return {
      got, ws, send: (m) => ws.send(JSON.stringify(m)),
      until: async (pred, ms = 8000) => {
        for (const end = Date.now() + ms; Date.now() < end; await new Promise((ok) => setTimeout(ok, 20))) {
          const m = got.find(pred);
          if (m) return m;
        }
        throw new Error(`timed out; got ${JSON.stringify(got).slice(0, 400)}`);
      },
    };
  };
  try {
    const made = await (await fetch(`${relay.base}/api/rooms`, { method: "POST", body: JSON.stringify({ level: "hard" }) })).json();
    const room = made.joinUrl.split("/").pop();
    const quest = open({ role: "quest", v: 5, room: made.code });
    const { resume } = await quest.until((m) => m.t === "joined");
    quest.send([{ t: "game", do: "new" }, { t: "game", do: "start" }]);
    const { word } = (await quest.until((m) => m.round?.state === "on")).round;
    const startedAt = Date.now();
    const maya = open({ role: "viewer", room, name: "Maya" });
    await maya.until((m) => m.t === "snapshot");
    quest.send([
      { t: "scene", name: "city", look: 2 }, { t: "tint", name: "night" },
      { t: "begin", id: 1, c: "red" }, { t: "pts", id: 1, p: PT }, { t: "end", id: 1 },
      { t: "begin", id: 2 }, { t: "pts", id: 2, p: PT }, { t: "end", id: 2 },
    ]);
    await maya.until((m) => m.t === "end" && m.id === 2);
    await relay.stop();
    relay = await start();

    const again = open({ role: "viewer", room, name: "Maya" });
    const snap = await again.until((m) => m.t === "snapshot");
    assert.deepEqual(snap.strokes, [{ id: 1, g: 1, p: PT, c: "red" }, { id: 2, g: 2, p: PT }]);
    assert.deepEqual([snap.scene, snap.look, snap.tint, snap.round.state, snap.round.turn, snap.round.level], ["city", 2, "night", "on", 1, "hard"]);
    assert.ok(snap.round.left <= Math.ceil(SECONDS - (Date.now() - startedAt) / 1000) + 1, `${snap.round.left} s left`);
    const back = open({ role: "quest", v: 5, room, resume });
    assert.equal((await back.until((m) => m.t === "snapshot")).round.word, word);
    assert.ok(!JSON.stringify([maya.got, again.got]).includes(word), "the word leaked");
    const over = await again.until((m) => m.round?.state === "over", SECONDS * 1000);
    assert.equal(over.round.word, word);
    assert.equal((await again.until((m) => m.t === "log")).log.rounds.length, 1);
    for (const c of [maya, again, back]) c.ws.terminate();
  } finally {
    await relay.stop();
    await fs.rm(store, { recursive: true, force: true });
  }
});
