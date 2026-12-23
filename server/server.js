// WhiteSpace prototype server: lobby + viewer pages, WebSocket relay, and a UDP
// responder so the Quest app can find this machine on the local network.
//
//   HTTP + WebSocket : PORT (default 8787)
//   UDP discovery    : DISCOVERY_PORT (default 8788)

import http from "node:http";
import dgram from "node:dgram";
import os from "node:os";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";
import QRCode from "qrcode";
import { Room, LIMITS, makeCode, cleanName } from "./rooms.js";

const PORT = Number(process.env.PORT) || 8787;
const DISCOVERY_PORT = Number(process.env.DISCOVERY_PORT) || 8788;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const WEB = path.join(ROOT, "web");
const THREE = path.join(ROOT, "node_modules", "three");

const DISCOVER_MSG = "WHITESPACE_DISCOVER";
const HERE_MSG = "WHITESPACE_HERE";

// ---------------------------------------------------------------- helpers

export function lanAddress() {
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list ?? []) {
      if (a.family === "IPv4" && !a.internal && !a.address.startsWith("169.254.")) return a.address;
    }
  }
  return "127.0.0.1";
}

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json",
};

async function sendFile(res, base, rel) {
  const file = path.resolve(base, "." + path.posix.normalize("/" + rel));
  if (!file.startsWith(base + path.sep)) return notFound(res);
  try {
    const body = await fs.readFile(file);
    res.writeHead(200, {
      "content-type": TYPES[path.extname(file)] ?? "application/octet-stream",
      "cache-control": "no-cache",
    });
    res.end(body);
  } catch {
    notFound(res);
  }
}

function notFound(res) {
  res.writeHead(404, { "content-type": "text/plain" });
  res.end("Not found");
}

function json(res, status, data) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(data));
}

// ---------------------------------------------------------------- rooms

const rooms = new Map(); // code -> { room, quest: ws|null, viewers: Set<ws> }

function roomInfo(entry) {
  return {
    t: "room",
    code: entry.room.code,
    quest: !!entry.quest,
    viewers: [...entry.viewers].map((v) => v.name),
  };
}

function broadcast(entry, msg, { toQuest = false } = {}) {
  const data = JSON.stringify(msg);
  for (const v of entry.viewers) if (v.readyState === v.OPEN) v.send(data);
  const quest = entry.quest;
  if (toQuest && quest && quest.readyState === quest.OPEN) quest.send(data);
}

setInterval(() => {
  const now = Date.now();
  for (const [code, e] of rooms) {
    if (!e.quest && e.viewers.size === 0 && now - e.room.touched > LIMITS.roomIdleMs) rooms.delete(code);
  }
}, 60_000).unref();

// ---------------------------------------------------------------- HTTP

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  const p = url.pathname;

  if (req.method === "POST" && p === "/api/rooms") {
    const code = makeCode(rooms);
    rooms.set(code, { room: new Room(code), quest: null, viewers: new Set() });
    const joinUrl = `http://${lanAddress()}:${PORT}/r/${code}`;
    const qr = await QRCode.toString(joinUrl, { type: "svg", margin: 1 });
    return json(res, 201, { code, joinUrl, qr });
  }

  const m = p.match(/^\/api\/rooms\/(\d{4})$/);
  if (req.method === "GET" && m) {
    const e = rooms.get(m[1]);
    return e ? json(res, 200, roomInfo(e)) : json(res, 404, { error: "no such room" });
  }

  if (req.method !== "GET") return notFound(res);
  if (p === "/") return sendFile(res, WEB, "lobby.html");
  if (/^\/r\/\d{4}$/.test(p)) return sendFile(res, WEB, "viewer.html");
  if (p.startsWith("/vendor/three/")) return sendFile(res, THREE, p.slice("/vendor/three/".length));
  if (p.startsWith("/static/")) return sendFile(res, WEB, p.slice("/static/".length));
  notFound(res);
});

// ---------------------------------------------------------------- WebSocket

const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 64 * 1024 });

wss.on("connection", (ws, req) => {
  ws.on("error", (err) => console.warn(`WebSocket error: ${err.message}`));
  const q = new URL(req.url, "http://x").searchParams;
  const role = q.get("role");
  const code = q.get("room") ?? "";
  const entry = rooms.get(code);
  const fail = (msg) => {
    ws.send(JSON.stringify({ t: "error", msg }));
    ws.close(4000, msg);
  };

  if (!entry) return fail("No room with that code. Create one in the lobby first.");

  if (role === "quest") {
    if (entry.quest && entry.quest !== ws) entry.quest.close(4001, "Another headset joined this room.");
    entry.quest = ws;
    ws.send(JSON.stringify({ t: "joined", code, viewers: entry.viewers.size }));
    ws.send(JSON.stringify(entry.room.snapshot())); // so a reconnecting headset can redraw
    broadcast(entry, roomInfo(entry), { toQuest: true });

    ws.on("message", (data) => {
      let msg;
      try { msg = JSON.parse(data); } catch { return; }
      const out = entry.room.apply(msg);
      if (out) broadcast(entry, out);
    });
    ws.on("close", () => {
      if (entry.quest === ws) entry.quest = null;
      broadcast(entry, roomInfo(entry));
    });
    return;
  }

  if (role === "viewer") {
    if (entry.viewers.size >= LIMITS.maxViewers) return fail("This room is full.");
    ws.name = cleanName(q.get("name"));
    entry.viewers.add(ws);
    ws.send(JSON.stringify(entry.room.snapshot()));
    broadcast(entry, roomInfo(entry), { toQuest: true });
    ws.on("close", () => {
      entry.viewers.delete(ws);
      entry.room.touched = Date.now();
      broadcast(entry, roomInfo(entry), { toQuest: true });
    });
    return;
  }

  fail("Unknown role.");
});

// ---------------------------------------------------------------- UDP discovery
// The Quest app broadcasts DISCOVER_MSG; we reply directly with our HTTP port.

const udp = dgram.createSocket({ type: "udp4", reuseAddr: true });
udp.on("message", (msg, rinfo) => {
  if (msg.toString().trim() === DISCOVER_MSG) {
    udp.send(`${HERE_MSG} ${PORT}`, rinfo.port, rinfo.address);
  }
});
udp.on("error", (err) => console.warn(`Discovery disabled: ${err.message}`));

server.listen(PORT, "0.0.0.0", () => {
  udp.bind(DISCOVERY_PORT, "0.0.0.0");
  console.log(`WhiteSpace lobby:  http://${lanAddress()}:${PORT}/`);
  console.log(`Quest discovery:   UDP ${DISCOVERY_PORT}`);
});
