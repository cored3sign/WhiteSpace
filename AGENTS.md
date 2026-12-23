# WhiteSpace: Agent Instructions

## What it is
A social VR drawing game for small groups at home. One player draws volumetric black lines in a white 3D space on a Meta Quest 2, using hand tracking only. Friends join a room from their phones by QR code and watch the drawing from the artist's smoothed point of view. Stage: **prototype working end to end on Quest 2 (2026-12-22)**; next goal is a public Quest 2 release. Guessing, timers and rounds come after the draw-and-watch loop works.

## Stack
- **Quest app:** Godot 4.3, Compatibility renderer, OpenXR + Godot OpenXR Vendors plugin. A native app was requested; the Compatibility renderer is fastest on Quest 2.
- **Server:** Node 20+ with `ws` and `qrcode`. Long-lived WebSockets, so not serverless.
- **Phone viewer:** plain HTML + three.js served from `node_modules`. No build step; works offline on the LAN.
- **Streaming:** JSON stroke points + head pose over WebSocket, not video. Godot's WebRTC is data-only, and reading frames back in Godot 4.3 stalls VR rendering.
- **Data:** none stored. Rooms live in memory; nicknames only.

## Layout
- `server/`: `server.js` (HTTP, WebSocket relay, UDP discovery) and `rooms.js` (pure room logic, unit tested)
- `web/`: `lobby.html`, `viewer.html`, `style.css`
- `quest/`: Godot project. `scripts/main.gd` (flow, hands, network), `stroke_canvas.gd`, `poke_button.gd`

## Room keys (security)
- `code`: 4 digits from a secure random generator, typed on the headset keypad. It pairs the **headset only**. After 5 misses in a minute, that address is locked out for 5 minutes. A live headset can't be replaced.
- `viewerId`: 128-bit random id in the phones' QR link (`/r/<viewerId>`). It grants viewing only.
- `hostToken`: 128-bit random id the lobby uses to poll `GET /api/rooms/<hostToken>`.
- Browser requests (room creation, WebSocket upgrade) must come from the server's own origin. The Quest app sends no Origin header.
- Never put `code` in viewer links or in messages sent to viewers.

## Protocol (JSON text frames)
- Quest → server: `begin {id}`, `pts {id, p:[x,y,z,…]}`, `end {id}`, `pose {p:[x,y,z], q:[x,y,z,w]}`, `undo`, `clear`
- Server → viewers: the same, with `undo` sent as `remove {id}`, plus `snapshot {strokes, pose}` and `room {quest, viewers}`
- Server → Quest: `joined {code}`, `snapshot`, `room`, `error {msg}`
- Discovery: Quest broadcasts `WHITESPACE_DISCOVER` to UDP 8788; the server replies `WHITESPACE_HERE <port>`.
- Coordinates: metres, Godot/three.js axes (right-handed, Y up, -Z forward).

## Environments
| Stage | Platform | URL | How to deploy |
|---|---|---|---|
| Prototype | Local computer + sideloaded APK | http://<lan-ip>:8787 | `npm start`; `adb install -r build/WhiteSpace.apk` |
| Shared | Render or Fly.io + hosted relay (planned) | — | — |
| Launch | Custom domain (planned) | — | — |

## Commands
- fetch the OpenXR Vendors plugin (not stored in git): `tools/fetch-openxr-vendors.sh`
- dev: `npm run dev`
- test: `npm test`
- build Quest APK: `cd quest && godot --headless --export-debug "Quest 2" ../build/WhiteSpace.apk`
- install: `adb install -r build/WhiteSpace.apk`

## Rules
- Never commit secrets; read them from the environment. There are none at the prototype stage.
- Ask before any action that spends money, changes DNS, or emails or charges real users.
- Payments stay in test mode until the Launch checklist is signed off.
- Never commit signing keystores (`*.keystore`, `*.jks`).
