// Runs play.gd against its own local server, with two phones: Robin, who created the
// room and lets the headset in, and Maya, who guesses.
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { WebSocket } from "ws";

const godot = process.argv[2];
// Two servers: one stands in for the internet. Never on the usual port, where a real
// game may be on.
const HOME = "http://127.0.0.1:18987", RELAY = "http://127.0.0.1:18989";
const CODE_FILE = path.join(os.tmpdir(), `whitespace-code-${process.pid}`);
const servers = {};
let run;
process.on("exit", () => { for (const s of Object.values(servers)) s.kill("SIGKILL"); run?.kill(); });
for (const s of ["SIGTERM", "SIGINT"]) process.on(s, () => process.exit(1));
for (const base of [HOME, RELAY]) if (await fetch(base).catch(() => null)) throw new Error(`Something is already using ${base}.`);

async function serve(base) {
  const port = Number(new URL(base).port);
  servers[base] = spawn(process.execPath, ["server/server.js"], { stdio: "ignore", env: { ...process.env, PORT: port, DISCOVERY_PORT: port + 10 } });
  for (let i = 0; i < 50 && !(await fetch(base).catch(() => null)); i++) await new Promise((ok) => setTimeout(ok, 50));
}
const create = async (base) => (await fetch(`${base}/api/rooms`, { method: "POST", body: JSON.stringify({ level: "easy" }) })).json();
const phone = (base, made, name) => {
  const ws = new WebSocket(`${base.replace("http", "ws")}/ws?role=viewer&name=${name}&room=${made.joinUrl.split("/").pop()}`);
  return ws.on("error", () => {});
};

let asked = 0;
// Someone who creates a room, and lets a headset in.
async function creator(base, name) {
  const made = await create(base);
  const ws = phone(base, made, name);
  ws.on("open", () => ws.send(JSON.stringify({ t: "host", key: made.hostKey })));
  ws.on("message", (d) => {
    for (const m of [JSON.parse(d)].flat()) {
      if (m.t !== "knock") continue;
      asked = m.number;
      setTimeout(() => ws.send(JSON.stringify({ t: "admit", id: m.id, ok: true })), 300);
    }
  });
  return made;
}

let maya;
async function open() {
  await Promise.all([serve(HOME), serve(RELAY)]);
  const room = await creator(HOME, "Robin");
  await creator(RELAY, "Zoe");
  maya?.terminate();
  maya = phone(HOME, room, "Maya");
  maya.on("message", watch);
}
const seen = [];
const strokes = new Map();
let frames = 0, atWin = [];
function watch(d) {
  frames += 1;
  for (const m of [JSON.parse(d)].flat()) {
    seen.push(m);
    if (m.t === "begin") strokes.set(m.id, 0);
    if (m.t === "pts") strokes.set(m.id, strokes.get(m.id) + m.p.length / 4);
    if (m.t === "remove") m.ids.forEach((id) => strokes.delete(id));
    if (m.t === "clear") strokes.clear();
    if (m.t === "round" && m.round.state === "won") atWin = [...strokes.values()];
  }
}
await open();
async function act(what) {
  if (what === "stop-home") servers[HOME].kill();
  else if (what === "stop-relay") servers[RELAY].kill();
  else if (what === "freeze-home") servers[HOME].kill("SIGSTOP");
  else if (what === "thaw-home") servers[HOME].kill("SIGCONT");
  else if (what === "start-both") {
    await open();
    await fs.writeFile(CODE_FILE, (await create(RELAY)).code); // a second room there, joined by its code
  }
}

run = spawn("perl", ["-e", "alarm shift; exec @ARGV", "60", godot, "--headless", "--xr-mode", "off", "--fixed-fps", "90", "--path", "quest", "--script", "res://tests/play.gd"], { env: { ...process.env, WHITESPACE_HOME: HOME.replace("http", "ws"), WHITESPACE_RELAY: RELAY.replace("http", "ws"), CODE_FILE } });
let out = "", word = "";
for (const s of [run.stdout, run.stderr]) {
  s.on("data", (d) => {
    out += d;
    for (const [, what] of String(d).matchAll(/^DO (.*)$/gm)) act(what);
    if (/SCRIPT ERROR/.test(d)) setTimeout(() => run.kill(), 200); // it would only hang
    const found = out.match(/^SECRET (.*)$/m);
    if (!found || word) return;
    word = found[1];
    maya.send(JSON.stringify({ t: "guess", text: word.toLowerCase() }));
  });
}
const status = await new Promise((ok) => run.on("exit", ok));
const lines = out.split("\n").filter((l) => /^(ok|FAIL)|SCRIPT ERROR|res:\/\/(scripts|tests)/.test(l));
console.log(lines.join("\n"));

let bad = status !== 0 || lines.some((l) => /FAIL|ERROR/.test(l));
const check = (ok, what) => { bad ||= !ok; console.log(`${ok ? "ok  " : "FAIL"} ${what}`); };
const won = seen.findIndex((m) => m.t === "round" && m.round.state === "won");
check(asked >= 10, "the creator was asked to let the headset in");
check(atWin.length === 2 && atWin.every((n) => n > 20), `the phone had both lines when the round was won: ${atWin} points`);
check(word && won > 0 && !JSON.stringify(seen.slice(0, won).filter((m) => m.t !== "verdict")).includes(`"${word}"`) && seen[won].round.word === word, "the phone got the word only once the round was over");
check(["drag", "move", "remove"].every((t) => seen.some((m) => m.t === t)), "the phone saw the line being moved, and one deleted");
const colors = seen.filter((m) => m.t === "begin").map((m) => m.c);
check(colors.includes("red") && colors.includes(undefined) && colors.at(-1) === "red", "the phone gets each line’s color, also after a dropped connection");
check(seen.some((m) => m.t === "scene" && m.name === "park") && seen.some((m) => m.t === "tint" && m.name === "night"), "the phone shows the same scene and color");
check(seen.some((m) => m.t === "pose" && m.h?.[0]?.length === 7 && m.h[1]?.length === 7), "the phone knows where the hands are");
check(seen.findLast((m) => m.t === "log")?.log.rounds.map((r) => r.result).join() === "won,skipped", "the phone has both rounds for past games");
check(seen.findLast((m) => m.t === "room")?.quest === false, "the phone saw the headset leave");
console.log(`     ${frames} frames received`);
maya.terminate();
await fs.rm(CODE_FILE, { force: true });
process.exit(bad ? 1 : 0);
