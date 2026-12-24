// The public WhiteSpace relay. Same pages, API and protocol as server/server.js.
//
//   POST /api/rooms   creates a room
//   GET  /api/hello   says what this server is
//   GET  /ws          WebSocket for headsets and watchers
//   GET  /r/<id>      the phones' viewer page
//   everything else   static files from public/ (see build.mjs)

import QRCode from "qrcode/lib/core/qrcode.js";
import SvgRenderer from "qrcode/lib/renderer/svg-tag.js";
import { CODE_RE, HELLO, PROTOCOL, TOKEN_RE, cleanName } from "../../server/rooms.js";
import { fullToday, nextMidnightUTC } from "../../web/limit.js";
import { refuse } from "./refuse.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      return await answer(request, env, url);
    } catch (err) {
      const full = isFreeLimit(err);
      if (!full) console.error(err);
      const until = nextMidnightUTC();
      if (full && url.pathname === "/ws") return refuse("full-today", "The free server is full for today.", { until });
      return full ? Response.json({ error: fullToday(until, "en-US", "UTC").replace(", or", " UTC, or"), why: "full-today", until }, { status: 503 })
        : Response.json({ error: "Something went wrong. Try again in a moment." }, { status: 500 });
    }
  },
};

// Cloudflare's errors name the free tier when the day's allowance has run out.
export const isFreeLimit = (err) => /free (tier|plan)/i.test(err?.message ?? "");

async function answer(request, env, url) {
  const p = url.pathname;
  if (p === "/ws") return connect(request, env, url);
  if (p === "/api/hello") return Response.json(HELLO);
  if (p === "/api/rooms" && request.method === "POST") return createRoom(request, env, url);
  if (p.startsWith("/r/") && request.method === "GET" && TOKEN_RE.test(p.slice(3))) {
    return env.ASSETS.fetch(new URL("/viewer", url));
  }
  return Response.json({ error: "not found" }, { status: 404 });
}

// Browsers send an Origin header; only our own pages may connect or create rooms.
// The Quest app is a native client and sends none.
function sameOrigin(request, url) {
  const origin = request.headers.get("origin");
  return !origin || origin === url.origin;
}

// One home or phone usually gets a whole IPv6 /64, so count that as one address.
function addressOf(request) {
  const ip = request.headers.get("cf-connecting-ip") ?? "local";
  if (!ip.includes(":")) return ip;
  const [head, tail] = ip.split("::");
  const left = head.split(":").filter(Boolean);
  const right = tail === undefined ? [] : tail.split(":").filter(Boolean);
  const zeros = tail === undefined ? 0 : 8 - left.length - right.length;
  return [...left, ...Array(Math.max(zeros, 0)).fill("0"), ...right].slice(0, 4).map((h) => parseInt(h, 16).toString(16)).join(":");
}

const directory = (env) => env.DIRECTORY.get(env.DIRECTORY.idFromName("directory"));
const roomFor = (env, viewerId) => env.ROOMS.get(env.ROOMS.idFromName(viewerId));

async function createRoom(request, env, url) {
  if (!sameOrigin(request, url)) return Response.json({ error: "forbidden" }, { status: 403 });
  const level = await askedLevel(request);
  const made = await directory(env).create(addressOf(request));
  if (!made) return Response.json({ error: "Too many new rooms. Wait a few minutes and try again." }, { status: 429 });
  await roomFor(env, made.viewerId).init({ ...made, level });
  const joinUrl = `${url.origin}/r/${made.viewerId}`;
  const qr = SvgRenderer.render(QRCode.create(joinUrl, {}), { margin: 1 });
  return Response.json({ code: made.code, joinUrl, qr, hostKey: made.hostKey }, { status: 201 });
}

async function askedLevel(request) {
  if (Number(request.headers.get("content-length")) > 1000) return undefined;
  try {
    return JSON.parse((await request.text()).slice(0, 1000))?.level;
  } catch {
    return undefined; // no body: the usual level
  }
}

async function connect(request, env, url) {
  if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") return new Response("expected a websocket", { status: 426 });
  if (!sameOrigin(request, url)) return new Response("forbidden", { status: 403 });
  const q = url.searchParams;
  const role = q.get("role");
  const key = q.get("room") ?? "";
  const porch = env.PORCHES.idFromName(addressOf(request));

  if ((role === "quest" || role === "nearby") && !(Number(q.get("v")) >= PROTOCOL)) return refuse("update-app", "Update WhiteSpace on the headset to play here.");
  // Objects are given only what they need, from values checked here.
  const pass = (stub, headers) => stub.fetch(new Request("https://room/", { headers: { upgrade: "websocket", ...headers } }));
  if (role === "nearby") return pass(env.PORCHES.get(porch), {});
  if (role === "quest") {
    const resume = q.get("resume") ?? "";
    const headers = { "x-role": role, "x-resume": TOKEN_RE.test(resume) ? resume : "" };
    if (TOKEN_RE.test(key)) return pass(roomFor(env, key), { ...headers, "x-let-in": "1" });
    if (!CODE_RE.test(key)) return refuse("no-room", "No room with that code. Create one in the lobby first.");
    const found = await directory(env).find(addressOf(request), key);
    return found.viewerId ? pass(roomFor(env, found.viewerId), headers) : refuse(found.why, found.msg);
  }
  if (role !== "viewer") return refuse("other", "Unknown role.");
  if (!TOKEN_RE.test(key)) return refuse("ended", "This room has ended. Ask the host for a new QR code.");
  return pass(roomFor(env, key), { "x-role": role, "x-name": encodeURIComponent(cleanName(q.get("name"))), "x-porch": porch.toString() });
}
