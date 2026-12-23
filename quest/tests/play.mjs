// Runs play.gd against a local server, watching as a phone would.
import { spawn } from "node:child_process";
import { WebSocket } from "ws";

const godot = process.argv[2];
// The app looks for port 8787 over the network, so use the usual one.
const BASE = "http://127.0.0.1:8787";
const own = !(await fetch(BASE).catch(() => null));
const server = own && spawn(process.execPath, ["server/server.js"], { stdio: "ignore" });
for (let i = 0; own && i < 50 && !(await fetch(BASE).catch(() => null)); i++) await new Promise((ok) => setTimeout(ok, 100));

const { code, joinUrl } = await (await fetch(`${BASE}/api/rooms`, { method: "POST" })).json();
const phone = new WebSocket(`${BASE.replace("http", "ws")}/ws?role=viewer&name=Test&room=${joinUrl.split("/").pop()}`);
const seen = [];
const strokes = new Map();
let frames = 0;
phone.on("message", (d) => {
  frames += 1;
  for (const m of [JSON.parse(d)].flat()) {
    seen.push(m);
    if (m.t === "begin") strokes.set(m.id, 0);
    if (m.t === "pts") strokes.set(m.id, strokes.get(m.id) + m.p.length / 4);
    if (m.t === "remove") m.ids.forEach((id) => strokes.delete(id));
    if (m.t === "clear") strokes.clear();
  }
});

const run = spawn("perl", ["-e", "alarm shift; exec @ARGV", "60", godot, "--headless", "--xr-mode", "off", "--fixed-fps", "90", "--path", "quest", "--script", "res://tests/play.gd"], { env: { ...process.env, ROOM_CODE: code } });
let out = "";
for (const s of [run.stdout, run.stderr]) s.on("data", (d) => { out += d; });
const status = await new Promise((ok) => run.on("exit", ok));
const lines = out.split("\n").filter((l) => /^(ok|FAIL|WORD)|SCRIPT ERROR|res:\/\/(scripts|tests)/.test(l));
const word = lines.find((l) => l.startsWith("WORD"))?.slice(5);
console.log(lines.filter((l) => !l.startsWith("WORD")).join("\n"));

let bad = status !== 0 || lines.some((l) => /FAIL|ERROR/.test(l));
const check = (ok, what) => { bad ||= !ok; console.log(`${ok ? "ok  " : "FAIL"} ${what}`); };
check(strokes.size === 2 && [...strokes.values()].every((n) => n > 20), `the phone ended with both lines: ${[...strokes.values()]} points`);
check(seen.some((m) => m.t === "round" && m.round?.state === "won"), "the phone saw the round being won");
check(word && !JSON.stringify(seen).includes(word), "the phone never got the secret word");
console.log(`     ${frames} frames received`);
phone.terminate();
if (server) server.kill();
process.exit(bad ? 1 : 0);
