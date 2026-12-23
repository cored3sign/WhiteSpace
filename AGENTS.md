# WhiteSpace: Agent Instructions

## What it is
A party game for Meta Quest 2 and 3. One player gets a secret word and draws it in 3D with Touch controllers. Friends watch on their phones, from the artist's smoothed point of view, and guess out loud. The prototype worked end to end on a Quest 2 (2026-12-22). Stage: **launch build**. Next: test 0.2.0 on a headset, deploy the relay, then a SideQuest beta and the Meta Horizon Store. Free, MIT, published as Cored3sign.

## Stack
- **Quest app:** Godot 4.3, Compatibility renderer (fastest on Quest 2), OpenXR + Godot OpenXR Vendors plugin 3.1.2.
- **Local server:** Node 20+ with `ws` and `qrcode`, for home Wi-Fi and development.
- **Public relay:** Cloudflare Worker, one Durable Object per room with hibernating WebSockets, plus one directory object for codes and limits. Free plan.
- **Phone viewer:** plain JS + three.js. No build step locally; `relay/build.mjs` bundles it for the relay.
- **Streaming:** pen points and head pose over WebSocket, not video.
- **Data:** nicknames only. Rooms are deleted about 2 hours after everyone leaves.

## Layout
- `server/rooms.js`: room rules, keys and limits, shared by both servers. `server/server.js`: the local server.
- `relay/`: the Worker (`src/`), its build and its test.
- `web/`: lobby and viewer. `ink.js` is the line algorithm, `ink-batches.js` packs lines into few draw calls.
- `quest/scripts/`: `main.gd` (flow), `ink_tube.gd` and `stroke_canvas.gd` (lines), `hand.gd` (controllers, callouts), `teleporter.gd`, `shape_menu.gd`, `clue_shapes.gd`, `ray_button.gd`, `words.gd`, `relay_link.gd` (network).
- `quest/tests/`: headless tests, and `shots.gd` for the pictures. `docs/`: the GitHub Pages site. `tools/make-logo.py`: the logo.

## Keep in step
- `web/ink.js` and `quest/scripts/ink_tube.gd` must build identical geometry. `tools/test-quest.sh` checks it.
- `server/server.js` and `relay/src/` follow one protocol. `server/server.test.js` runs against both.

## Performance rules
- Quest: no per-frame node creation while idle, unshaded materials, no shadows, few draw calls. Target 90 fps on Quest 2.
- Phones: render only when something changed.
- Network: bundle messages at 15 a second. The free plan's limits are shared by all players.

## Room keys (security)
- `code`: 6 digits, pairs the **headset only**. After 5 misses in a minute, an address is locked out for 5 minutes.
- `resumeKey`: given to the headset, which needs it to replace its own dropped connection. Nobody else can replace a live headset.
- `viewerId`: 128-bit random id in the QR link (`/r/<viewerId>`). It grants viewing only; the lobby uses it as `role=host`.
- Browser requests must come from the server's own origin. The Quest app sends no Origin header.
- Never put `code` in viewer links or messages to viewers. Never send the secret word anywhere.

## Protocol (JSON; a frame is one message or a list)
- Points: integers `x,y,z,w`: tenths of a millimetre, and width 1-100. Axes are right-handed, Y up, -Z forward.
- Quest → server: `begin {id, g}` (`g` groups strokes for undo), `pts {id, p}`, `end {id}`, `pose {p, q}`, `undo`, `clear`, `round {state: on|won|over|off, secs}`
- Server → viewers: the same, with `undo` sent as `remove {ids}` and `round {round: {state, left}}`, plus `snapshot {part, of, strokes, pose, round}` and `room {quest, viewers}`
- Server → Quest: `joined {resume}`, `snapshot`, `room`, `error {msg}`. Close code 4000 means refused; don't retry.
- Discovery: Quest broadcasts `WHITESPACE_DISCOVER` to UDP 8788; the server replies `WHITESPACE_HERE <port>`.

## Environments
| Stage | Platform | URL | How to deploy |
|---|---|---|---|
| Prototype | Local computer + sideloaded APK | http://<lan-ip>:8787 | `npm start`; `adb install -r build/WhiteSpace.apk` |
| Shared | Cloudflare Worker + GitHub Releases and SideQuest (planned) | — | `cd relay && npm run deploy` |
| Launch | The same relay + Meta Horizon Store (planned) | — | — |
| Project page | GitHub Pages, from `docs/` on `main` | https://cored3sign.github.io/WhiteSpace/ | push to `main` |

## Commands
- fetch the OpenXR Vendors plugin (not stored in git): `tools/fetch-openxr-vendors.sh`
- dev: `npm run dev`
- test: `npm test`; `GODOT=<path> tools/test-quest.sh`; `cd relay && npm test`
- build Quest APK: `cd quest && godot --headless --xr-mode off --export-debug "Quest" ../build/WhiteSpace.apk`
- install: `adb install -r build/WhiteSpace.apk`

## Rules
- Never commit secrets; read them from the environment. There are none at the prototype stage.
- Ask before any action that spends money, changes DNS, or emails or charges real users.
- Payments stay in test mode until the Launch checklist is signed off.
- Never commit signing keystores (`*.keystore`, `*.jks`).
