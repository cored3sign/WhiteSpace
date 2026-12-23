// WhiteSpace local server, for playing on home Wi-Fi and for development: lobby
// and viewer pages, WebSocket relay, and a UDP responder so the Quest app can
// find this machine. The public relay (relay/) follows the same protocol.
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
import {
  Room, LIMITS, CODE_GUESSES, TOKEN_RE, makeCode, makeToken, countEvent, isLocked, cleanName,
} from "./rooms.js";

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
// The keys are described in rooms.js.

const rooms = new Map(); // code -> entry
const byViewerId = new Map(); // viewerId -> entry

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
  if (msg.t === "room") for (const h of entry.hosts) if (h.readyState === h.OPEN) h.send(data);
  const quest = entry.quest;
  if (toQuest && quest && quest.readyState === quest.OPEN) quest.send(data);
}

function deleteRoom(entry) {
  rooms.delete(entry.code);
  byViewerId.delete(entry.viewerId);
}

setInterval(() => {
  const now = Date.now();
  for (const e of rooms.values()) {
    if (!e.quest && e.viewers.size === 0 && now - e.room.touched > LIMITS.roomIdleMs) deleteRoom(e);
  }
  for (const [ip, f] of failures) if (now > f.until && now - f.first > CODE_GUESSES.windowMs) failures.delete(ip);
}, 60_000).unref();

const failures = new Map(); // address -> wrong headset codes, see countEvent

// ---------------------------------------------------------------- HTTP

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  const p = url.pathname;

  if (req.method === "POST" && p === "/api/rooms") {
    if (!sameOrigin(req.headers.origin)) return json(res, 403, { error: "forbidden" });
    const code = makeCode((c) => rooms.has(c));
    const entry = {
      code, room: new Room(), quest: null, viewers: new Set(), hosts: new Set(),
      viewerId: makeToken(), resumeKey: makeToken(),
    };
    rooms.set(code, entry);
    byViewerId.set(entry.viewerId, entry);
    const joinUrl = `http://${lanAddress()}:${PORT}/r/${entry.viewerId}`;
    const qr = await QRCode.toString(joinUrl, { type: "svg", margin: 1 });
    return json(res, 201, { code, joinUrl, qr });
  }

  if (req.method !== "GET") return notFound(res);
  if (p === "/privacy") return sendFile(res, WEB, "privacy.html");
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
  maxPayload: LIMITS.maxFrameBytes,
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

  const sendSnapshot = (entry) => {
    for (const part of entry.room.snapshot()) ws.send(JSON.stringify(part));
  };

  if (role === "quest") {
    if (isLocked(failures.get(ip))) return fail("Too many wrong codes. Wait a few minutes and try again.");
    const entry = rooms.get(key);
    if (!entry) {
      failures.set(ip, countEvent(failures.get(ip), CODE_GUESSES));
      return fail("No room with that code. Create one in the lobby first.");
    }
    if (entry.quest && entry.quest.readyState === entry.quest.OPEN) {
      // Only the headset that already holds the room may replace its own dropped connection.
      if (q.get("resume") !== entry.resumeKey) return fail("A headset is already drawing in this room.");
      entry.quest.close(4001, "replaced");
    }
    entry.quest = ws;
    ws.send(JSON.stringify({ t: "joined", resume: entry.resumeKey }));
    sendSnapshot(entry); // so a reconnecting headset can compare drawings
    broadcast(entry, roomInfo(entry), { toQuest: true });

    ws.on("message", (data) => {
      if (entry.quest !== ws) return;
      let frame;
      try { frame = JSON.parse(data); } catch { return; }
      const out = entry.room.applyFrame(frame);
      if (out.length) broadcast(entry, out);
    });
    ws.on("close", () => {
      if (entry.quest !== ws) return;
      entry.quest = null;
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
    sendSnapshot(entry);
    broadcast(entry, roomInfo(entry), { toQuest: true });
    ws.on("close", () => {
      entry.viewers.delete(ws);
      entry.room.touched = Date.now();
      broadcast(entry, roomInfo(entry), { toQuest: true });
    });
    return;
  }

  // The lobby page: hears who is in the room, and nothing else.
  if (role === "host") {
    const entry = TOKEN_RE.test(key) ? byViewerId.get(key) : undefined;
    if (!entry) return fail("This room has ended.");
    if (entry.hosts.size >= LIMITS.maxHosts) return fail("This room is open in too many tabs.");
    entry.hosts.add(ws);
    ws.send(JSON.stringify(roomInfo(entry)));
    ws.on("close", () => entry.hosts.delete(ws));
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
