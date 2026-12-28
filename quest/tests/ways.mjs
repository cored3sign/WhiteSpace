// Runs ways.gd against a stand-in for the internet server that, like the real one, shows
// a headset only the rooms at its own kind of address: "Four" over IPv4, "Six" over IPv6.
import { spawn } from "node:child_process";
import http from "node:http";
import { WebSocketServer } from "ws";

const PORT = 18991;
const hosts = [];
async function serve(address, name) {
  const server = http.createServer();
  new WebSocketServer({ server }).on("connection", (ws, req) => {
    hosts.push(req.headers.host);
    ws.send(JSON.stringify({ t: "nearby", v: 5, rooms: [{ id: name, name }] }));
    ws.on("message", (d) => {
      for (const m of [JSON.parse(d)].flat()) {
        if (m.t === "knock") ws.send(JSON.stringify({ t: "knocking", number: 47 }) );
        if (m.t === "knock") ws.send(JSON.stringify({ t: "admitted", room: m.id, resume: "x".repeat(70000) })); // long, so it takes several reads
      }
    });
  });
  await new Promise((ok, no) => server.on("error", no).listen({ port: PORT, host: address, ipv6Only: true }, ok));
}
await serve("127.0.0.1", "Four");
await serve("::1", "Six");

const run = spawn("perl", ["-e", "alarm shift; exec @ARGV", "60", process.argv[2], "--headless", "--xr-mode", "off", "--path", "quest", "--script", "res://tests/ways.gd"], { env: { ...process.env, WAYS_SERVER: `ws://localhost:${PORT}` } });
let out = "";
for (const s of [run.stdout, run.stderr]) s.on("data", (d) => { out += d; if (/SCRIPT ERROR/.test(d)) run.kill(); });
const status = await new Promise((ok) => run.on("exit", ok));
console.log(out.split("\n").filter((l) => /^(ok|FAIL)|SCRIPT ERROR|res:\/\/(scripts|tests)/.test(l)).join("\n"));
const named = hosts.length >= 2 && hosts.every((h) => h === `localhost:${PORT}`);
console.log(`${named ? "ok  " : "FAIL"} the server sees its own name both ways: ${[...new Set(hosts)]}`);
process.exit(status === 0 && named && !/FAIL|SCRIPT ERROR/.test(out) ? 0 : 1);
