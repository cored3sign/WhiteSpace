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
  Room, LIMITS, PING, PONG, PROTOCOL, HELLO, CODE_GUESSES, TOKEN_RE, makeCode, makeToken, secureInt, countEvent, isLocked, cleanName,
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
  ".woff2": "font/woff2",
  ".bin": "application/octet-stream",
  ".wav": "audio/wav",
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
  const quest = entry.quest;
  if (toQuest && quest && quest.readyState === quest.OPEN) quest.send(data);
}

const send = (ws, msg) => { if (ws?.readyState === ws?.OPEN) ws?.send(JSON.stringify(msg)); };

// Tells everyone how the game stands. Only the headset is sent the word early.
function shareGame(entry) {
  const { game } = entry.room;
  send(entry.quest, { t: "round", round: game.view(true) });
  broadcast(entry, { t: "round", round: game.view(false) });
  if (game.rounds.length > entry.logged) broadcast(entry, { t: "log", log: game.log() });
  entry.logged = game.rounds.length;
  clearTimeout(entry.timer);
  if (game.deadline) entry.timer = setTimeout(() => { game.tick(); shareGame(entry); }, Math.max(0, game.deadline - Date.now()) + 5);
}

function deleteRoom(entry) {
  clearTimeout(entry.timer);
  rooms.delete(entry.code);
  byViewerId.delete(entry.viewerId);
}

setInterval(() => {
  const now = Date.now();
  for (const e of rooms.values()) {
    if (!e.quest && e.viewers.size === 0 && now - e.room.touched > LIMITS.roomIdleMs) deleteRoom(e);
  }
  for (const [k, until] of refusals) if (now > until) refusals.delete(k);
  for (const [ip, f] of failures) if (now > f.until && now - f.first > CODE_GUESSES.windowMs) failures.delete(ip);
}, 60_000).unref();

const failures = new Map(); // address -> wrong headset codes, see countEvent

// ---------------------------------------------------------------- HTTP

const server = http.createServer(async (req, res) => {
  try {
    await answer(req, res);
  } catch (err) {
    console.error(err);
    if (res.headersSent) res.destroy(); else json(res, 500, { error: "server" });
  }
});

async function answer(req, res) {
  if (!URL.canParse(req.url, "http://x")) return json(res, 400, { error: "bad address" });
  const url = new URL(req.url, "http://x");
  const p = url.pathname;

  if (req.method === "POST" && p === "/api/rooms") {
    if (!sameOrigin(req.headers.origin)) return json(res, 403, { error: "forbidden" });
    const { level } = await readJson(req);
    const code = makeCode((c) => rooms.has(c));
    const entry = {
      code, room: new Room({ level }), quest: null, viewers: new Set(), knocks: new Map(), logged: 0,
      viewerId: makeToken(), resumeKey: makeToken(), hostKey: makeToken(),
    };
    rooms.set(code, entry);
    byViewerId.set(entry.viewerId, entry);
    const joinUrl = `http://${lanAddress()}:${PORT}/r/${entry.viewerId}`;
    const qr = await QRCode.toString(joinUrl, { type: "svg", margin: 1 });
    return json(res, 201, { code, joinUrl, qr, hostKey: entry.hostKey });
  }

  if (req.method !== "GET") return notFound(res);
  if (p === "/api/hello") return json(res, 200, HELLO);
  if (p === "/privacy") return sendFile(res, WEB, "privacy.html");
  if (p === "/") return sendFile(res, WEB, "home.html");
  if (p.startsWith("/r/") && TOKEN_RE.test(p.slice(3))) return sendFile(res, WEB, "viewer.html");
  if (p.startsWith("/vendor/three/")) return sendFile(res, THREE, p.slice("/vendor/three/".length));
  if (p.startsWith("/static/")) return sendFile(res, WEB, p.slice("/static/".length));
  notFound(res);
}

// A small JSON body, or {} if there's none or it makes no sense.
async function readJson(req) {
  let text = "";
  try {
    for await (const chunk of req) if ((text += chunk).length > 1000) return {};
    return JSON.parse(text) ?? {};
  } catch {
    return {};
  }
}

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
  const fail = (why, msg) => {
    ws.send(JSON.stringify({ t: "error", why, msg }));
    ws.close(4000, `${why}: ${msg}`); // the headset can miss a message that comes with the close
  };

  if ((role === "quest" || role === "nearby") && !(Number(q.get("v")) >= PROTOCOL)) return fail("update-app", "Update WhiteSpace on the headset to play here.");
  if (role === "nearby") return lookNearby(ws, ip);

  if (role === "quest") {
    const resume = q.get("resume");
    if (TOKEN_RE.test(key)) { // a headset that was let in has no code, and comes back with its own key
      const entry = byViewerId.get(key);
      if (!entry || resume !== entry.resumeKey) return fail("ended", "This room has ended. Join it again from the lobby.");
      entry.quest?.close(4001, "replaced");
      return seatHeadset(entry, ws);
    }
    if (isLocked(failures.get(ip))) return fail("locked", "Too many wrong codes. Wait a few minutes and try again.");
    const entry = rooms.get(key);
    if (!entry) {
      failures.set(ip, countEvent(failures.get(ip), CODE_GUESSES));
      return fail("no-room", "No room with that code. Create one in the lobby first.");
    }
    if (entry.quest && entry.quest.readyState === entry.quest.OPEN) {
      // Only the headset that already holds the room may replace its own dropped connection.
      if (resume !== entry.resumeKey) return fail("taken", "A headset is already drawing in this room.");
      entry.quest.close(4001, "replaced");
    }
    return seatHeadset(entry, ws);
  }

  if (role === "viewer") {
    const entry = TOKEN_RE.test(key) ? byViewerId.get(key) : undefined;
    if (!entry) return fail("ended", "This room has ended. Ask the host for a new QR code.");
    if (entry.viewers.size >= LIMITS.maxViewers) return fail("full-room", "This room is full.");
    ws.name = cleanName(q.get("name"));
    entry.viewers.add(ws);
    for (const part of entry.room.snapshot()) send(ws, part);
    broadcast(entry, roomInfo(entry), { toQuest: true });
    listen(ws, (data) => { for (const m of parseAll(data)) fromViewer(entry, ws, m); });
    ws.on("close", () => {
      entry.viewers.delete(ws);
      entry.room.touched = Date.now();
      broadcast(entry, roomInfo(entry), { toQuest: true });
      if (!hostsOf(entry).length) for (const knock of [...entry.knocks.values()]) endKnock(knock, false, false); // nobody is left to answer
      listNearby();
    });
    return;
  }

  fail("other", "Unknown role.");
});

// One bad message mustn't end everyone's game.
function listen(ws, use) {
  ws.on("message", (data) => {
    if (String(data) === PING) return ws.send(PONG);
    try { use(data); } catch (err) { console.error(err); }
  });
}

function parse(data) {
  try { return JSON.parse(data) ?? {}; } catch { return {}; }
}
// A frame is one message or a list. Neither list here ever needs to be long.
const parseAll = (data) => [parse(data)].flat().slice(0, 8).filter((m) => m && typeof m === "object");

function seatHeadset(entry, ws) {
  entry.quest = ws;
  send(ws, { t: "joined", v: PROTOCOL, resume: entry.resumeKey, room: entry.viewerId });
  for (const part of entry.room.snapshot(Date.now(), true)) send(ws, part); // so a reconnecting headset can compare drawings
  broadcast(entry, roomInfo(entry), { toQuest: true });
  for (const knock of [...entry.knocks.values()]) endKnock(knock, false);
  listNearby();
  listen(ws, (data) => {
    if (entry.quest !== ws) return;
    const out = entry.room.applyFrame(parse(data));
    if (out.length) broadcast(entry, out);
    if (entry.room.takeNews()) shareGame(entry);
  });
  ws.on("close", () => {
    if (entry.quest !== ws) return;
    entry.quest = null;
    broadcast(entry, roomInfo(entry));
    listNearby();
  });
}

// Watchers can guess. The room's creator can also let a headset in.
function fromViewer(entry, ws, m) {
  if (m.t === "guess") {
    const now = Date.now();
    if (now - (ws.guessedAt ?? 0) < LIMITS.guessEveryMs) return send(ws, { t: "verdict", verdict: "wait" });
    ws.guessedAt = now;
    const verdict = entry.room.guess(m.text, ws.name, now);
    if (verdict) send(ws, { t: "verdict", verdict });
    if (entry.room.takeNews()) shareGame(entry);
  } else if (m.t === "host" && m.key === entry.hostKey && !ws.host) {
    ws.host = true;
    send(ws, { t: "hosting" });
    for (const { id, number } of entry.knocks.values()) send(ws, { t: "knock", id, number });
    listNearby();
  } else if (m.t === "admit" && ws.host) {
    const knock = entry.knocks.get(m.id);
    if (knock) endKnock(knock, m.ok === true);
  }
}

// ---------------------------------------------------------------- letting a headset in
// A headset without a code sees the rooms on this network and asks to join one. The
// creator checks the number on both screens, then lets it in: the headset is given the
// room's key, and connects again with it. Lists hold throwaway ids, never real keys.

const nearby = new Set(); // sockets of headsets looking for a room
const refusals = new Map(); // "address code" -> when it may ask again

const hostsOf = (entry) => [...entry.viewers].filter((v) => v.host);

function listNearby() {
  for (const ws of nearby) {
    const list = [];
    for (const entry of rooms.values()) {
      const host = hostsOf(entry)[0];
      if (!host || entry.quest || list.length === 20) continue;
      let id = [...ws.ids].find(([, e]) => e === entry)?.[0];
      if (!id) ws.ids.set(id = makeToken(), entry);
      list.push({ id, name: host.name });
    }
    const text = JSON.stringify({ t: "nearby", v: PROTOCOL, rooms: list });
    if (text !== ws.listed && ws.readyState === ws.OPEN) ws.send(ws.listed = text);
  }
}

function lookNearby(ws, ip) {
  ws.ids = new Map(); // id in this headset's list -> entry
  nearby.add(ws);
  listNearby();
  listen(ws, (data) => {
    const m = parseAll(data).find((m) => m.t === "knock");
    const entry = m && ws.ids.get(m.id);
    if (!entry) return;
    if (ws.knock) endKnock(ws.knock, null);
    const until = refusals.get(`${ip} ${entry.code}`) ?? 0;
    const hosts = hostsOf(entry);
    if (Date.now() < until) return send(ws, { t: "refused", why: "no" });
    if (!hosts.length || entry.quest || entry.knocks.size >= LIMITS.maxKnocks) return send(ws, { t: "refused", why: "gone" });
    let number;
    do number = 10 + secureInt(90); while ([...entry.knocks.values()].some((k) => k.number === number));
    const knock = ws.knock = { id: makeToken(), number, ws, ip, entry };
    entry.knocks.set(knock.id, knock);
    send(ws, { t: "knocking", number });
    for (const h of hosts) send(h, { t: "knock", id: knock.id, number });
  });
  ws.on("close", () => {
    nearby.delete(ws);
    if (ws.knock) endKnock(ws.knock, null);
  });
}

// ok: true lets it in, false refuses it, null means it went away. A headset that was
// really refused must wait before it asks again.
function endKnock(knock, ok, wait = true) {
  const { id, ws, ip, entry } = knock;
  if (!entry.knocks.delete(id)) return;
  ws.knock = null;
  for (const h of hostsOf(entry)) send(h, { t: "knock-over", id });
  if (ok && !entry.quest && ws.readyState === ws.OPEN) {
    send(ws, { t: "admitted", room: entry.viewerId, resume: entry.resumeKey }); // it leaves by itself
    for (const other of [...entry.knocks.values()]) endKnock(other, false, false); // there's room for one
  } else if (ok !== null) {
    const no = wait && !entry.quest;
    if (no) refusals.set(`${ip} ${entry.code}`, Date.now() + LIMITS.refusedMs);
    send(ws, { t: "refused", why: no ? "no" : "gone" });
  }
}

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
