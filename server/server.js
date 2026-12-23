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
import { Room, LIMITS, makeCode, makeToken, TOKEN_RE, cleanName } from "./rooms.js";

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
// Each room has three keys, so knowing one doesn't grant another role:
//   code      4 digits, typed on the headset keypad; pairs the headset only
//   viewerId  long random id in the phones' QR link
//   hostToken long random id the lobby page uses to poll room status

const rooms = new Map(); // code -> entry
const byViewerId = new Map(); // viewerId -> entry
const byHostToken = new Map(); // hostToken -> entry

function roomInfo(entry) {
  return {
    t: "room",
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

function deleteRoom(entry) {
  rooms.delete(entry.room.code);
  byViewerId.delete(entry.viewerId);
  byHostToken.delete(entry.hostToken);
}

setInterval(() => {
  const now = Date.now();
  for (const e of rooms.values()) {
    if (!e.quest && e.viewers.size === 0 && now - e.room.touched > LIMITS.roomIdleMs) deleteRoom(e);
  }
  for (const [ip, f] of failures) if (now > f.until && now - f.first > FAIL_WINDOW_MS) failures.delete(ip);
}, 60_000).unref();

// Wrong headset codes: after FAIL_MAX misses in FAIL_WINDOW_MS, lock that address out.
const FAIL_MAX = 5;
const FAIL_WINDOW_MS = 60_000;
const FAIL_LOCK_MS = 5 * 60_000;
const failures = new Map(); // ip -> { count, first, until }

function lockedOut(ip, now = Date.now()) {
  const f = failures.get(ip);
  return !!f && now < f.until;
}

function recordFailure(ip, now = Date.now()) {
  let f = failures.get(ip);
  if (!f || now - f.first > FAIL_WINDOW_MS) f = { count: 0, first: now, until: 0 };
  f.count += 1;
  if (f.count >= FAIL_MAX) f.until = now + FAIL_LOCK_MS;
  failures.set(ip, f);
}

// ---------------------------------------------------------------- HTTP

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  const p = url.pathname;

  if (req.method === "POST" && p === "/api/rooms") {
    if (!sameOrigin(req.headers.origin)) return json(res, 403, { error: "forbidden" });
    const code = makeCode(rooms);
    const entry = { room: new Room(code), quest: null, viewers: new Set(), viewerId: makeToken(), hostToken: makeToken() };
    rooms.set(code, entry);
    byViewerId.set(entry.viewerId, entry);
    byHostToken.set(entry.hostToken, entry);
    const joinUrl = `http://${lanAddress()}:${PORT}/r/${entry.viewerId}`;
    const qr = await QRCode.toString(joinUrl, { type: "svg", margin: 1 });
    return json(res, 201, { code, joinUrl, qr, hostToken: entry.hostToken });
  }

  const m = p.match(/^\/api\/rooms\/([A-Za-z0-9_-]{22})$/);
  if (req.method === "GET" && m) {
    const e = byHostToken.get(m[1]);
    return e ? json(res, 200, roomInfo(e)) : json(res, 404, { error: "no such room" });
  }

  if (req.method !== "GET") return notFound(res);
  if (p === "/") return sendFile(res, WEB, "lobby.html");
  if (p.startsWith("/r/") && TOKEN_RE.test(p.slice(3))) return sendFile(res, WEB, "viewer.html");
  if (p.startsWith("/vendor/three/")) return sendFile(res, THREE, p.slice("/vendor/three/".length));
  if (p.startsWith("/static/")) return sendFile(res, WEB, p.slice("/static/".length));
  notFound(res);
});

// Browsers send an Origin header; only our own pages may connect or create rooms.
// The Quest app is a native client and sends none.
function sameOrigin(origin) {
  if (!origin) return true;
  const allowed = new Set([`http://${lanAddress()}:${PORT}`, `http://localhost:${PORT}`, `http://127.0.0.1:${PORT}`]);
  return allowed.has(origin);
}

// ---------------------------------------------------------------- WebSocket

const wss = new WebSocketServer({
  server,
  path: "/ws",
  maxPayload: 64 * 1024,
  verifyClient: ({ origin }) => sameOrigin(origin),
});

wss.on("connection", (ws, req) => {
  ws.on("error", (err) => console.warn(`WebSocket error: ${err.message}`));
  const q = new URL(req.url, "http://x").searchParams;
  const role = q.get("role");
  const key = q.get("room") ?? "";
  const ip = req.socket.remoteAddress ?? "";
  const fail = (msg) => {
    ws.send(JSON.stringify({ t: "error", msg }));
    ws.close(4000, msg);
  };

  if (role === "quest") {
    if (lockedOut(ip)) return fail("Too many wrong codes. Wait a few minutes and try again.");
    const entry = rooms.get(key);
    if (!entry) {
      recordFailure(ip);
      return fail("No room with that code. Create one in the lobby first.");
    }
    if (entry.quest && entry.quest.readyState === entry.quest.OPEN) {
      return fail("A headset is already drawing in this room.");
    }
    entry.quest = ws;
    ws.send(JSON.stringify({ t: "joined", code: key, viewers: entry.viewers.size }));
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
    const entry = TOKEN_RE.test(key) ? byViewerId.get(key) : undefined;
    if (!entry) return fail("This room has ended. Ask the host for a new QR code.");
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
