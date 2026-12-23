// The public WhiteSpace relay. Same pages, API and protocol as server/server.js.
//
//   POST /api/rooms   creates a room
//   GET  /ws          WebSocket for the headset, phones and lobby
//   GET  /r/<id>      the phones' viewer page
//   everything else   static files from public/ (see build.mjs)

import QRCode from "qrcode/lib/core/qrcode.js";
import SvgRenderer from "qrcode/lib/renderer/svg-tag.js";
import { CODE_RE, TOKEN_RE, cleanName } from "../../server/rooms.js";

export { RoomObject } from "./room-object.js";
export { Directory } from "./directory.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const p = url.pathname;
    if (p === "/ws") return connect(request, env, url);
    if (p === "/api/rooms" && request.method === "POST") return createRoom(request, env, url);
    if (p.startsWith("/r/") && request.method === "GET" && TOKEN_RE.test(p.slice(3))) {
      return env.ASSETS.fetch(new URL("/viewer", url));
    }
    return Response.json({ error: "not found" }, { status: 404 });
  },
};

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
  const made = await directory(env).create(addressOf(request));
  if (!made) return Response.json({ error: "Too many new rooms. Wait a few minutes and try again." }, { status: 429 });
  await roomFor(env, made.viewerId).init(made);
  const joinUrl = `${url.origin}/r/${made.viewerId}`;
  const qr = SvgRenderer.render(QRCode.create(joinUrl, {}), { margin: 1 });
  return Response.json({ code: made.code, joinUrl, qr }, { status: 201 });
}

async function connect(request, env, url) {
  if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") return new Response("expected a websocket", { status: 426 });
  if (!sameOrigin(request, url)) return new Response("forbidden", { status: 403 });
  const q = url.searchParams;
  const role = q.get("role");
  const key = q.get("room") ?? "";

  let viewerId = key;
  if (role === "quest") {
    const found = CODE_RE.test(key)
      ? await directory(env).find(addressOf(request), key)
      : { error: "No room with that code. Create one in the lobby first." };
    if (found.error) return refuse(found.error);
    viewerId = found.viewerId;
  } else if (role !== "viewer" && role !== "host") {
    return refuse("Unknown role.");
  } else if (!TOKEN_RE.test(key)) {
    return refuse("This room has ended. Ask the host for a new QR code.");
  }

  // Pass on only what the room needs, from values checked here.
  const headers = new Headers({ upgrade: "websocket", "x-role": role });
  if (role === "viewer") headers.set("x-name", encodeURIComponent(cleanName(q.get("name"))));
  if (role === "quest") headers.set("x-resume", TOKEN_RE.test(q.get("resume") ?? "") ? q.get("resume") : "");
  return roomFor(env, viewerId).fetch(new Request("https://room/", { headers }));
}

// Browsers hide the reason when an upgrade fails, so connect, explain, then close.
export function refuse(msg) {
  const [client, server] = Object.values(new WebSocketPair());
  server.accept();
  server.send(JSON.stringify({ t: "error", msg }));
  server.close(4000, msg);
  return new Response(null, { status: 101, webSocket: client });
}
