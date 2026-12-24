# WhiteSpace: Agent Instructions

## What it is
A party game for Meta Quest 2 and 3. One player gets a secret word and draws it in 3D with Touch controllers. Friends watch on their phones, from the artist's smoothed point of view, and guess out loud. The prototype worked end to end on a Quest 2 (2026-12-22). Stage: **launch build**. 0.3.0 was played on a Quest 2 (2026-12-23) and led to 0.4.0: the pad, one-handed play, server-run rounds, typed guesses, views, colors and past games (design/2026-12-23-playtest-0.4.md). 0.4.0 was played on a Quest 2 the same day and went well. 0.5.0 (design/2026-12-23-design-0.5.md) is built and being tested: Cloudflare as the main connection on its own free account, home Wi-Fi as backup, stroke colors, pointer tips, menus that follow. Then a SideQuest beta and the Meta Horizon Store. Voice, headset-run rooms and drawing from a phone come later. Free, MIT, published as Cored3sign.

## Stack
- **Quest app:** Godot 4.3, Compatibility renderer (fastest on Quest 2), OpenXR + Godot OpenXR Vendors plugin 3.1.2.
- **Local server:** Node 22.19+ with `ws` and `qrcode`, for home Wi-Fi and development.
- **Public relay:** Cloudflare Worker with hibernating WebSockets. One Durable Object per room, one per network for headsets looking for a room (the porch), and one directory for codes and limits. Free plan, on WhiteSpace's own account. Its config is `wrangler.jsonc` at the root, because the deploy button needs everything in one folder. Logs stay off: they could hold room codes.
- **Phone viewer:** plain JS + three.js. No build step locally; `relay/build.mjs` bundles it for the relay.
- **Streaming:** pen points and head pose over WebSocket, not video.
- **Data:** nicknames only. Rooms are deleted about 2 hours after everyone leaves.

## Layout
- `server/rooms.js`: room rules, keys and limits, shared by both servers. `server/game.js`: rounds, clock, results. `server/guess.js`: checks typed guesses. `server/clues.js`: the words, by difficulty. `server/server.js`: the local server.
- `relay/`: the Worker (`src/`: `app.js` routes, `room-object.js`, `porch.js`, `directory.js`, `refuse.js`), its build and its tests. `restart.test.mjs` restarts it in the middle of a round.
- `web/`: `home` (create a room; the background is a drawable white space) and `viewer` (a room, for guests and its creator). `stage.js` is their shared 3D scene, `ink.js` is the line algorithm, `ink-batches.js` packs lines into few draw calls, `flat.js` draws without WebGL, `shots.js` and `views.js` are the three views and zoom, `tints.js` the colors, `people.js` the faces, `past-games.js` the last 10 games, `limit.js` the daily limit, `alive.js` notices dead connections.
- `quest/scripts/`: `main.gd` (flow), `headset_lobby.gd` (code and scene), `room_sign.gd` (says a room is open, while doodling alone), `turns.gd` (word card, clock, Correct!), `pad.gd` (the grip menu), `drawing_history.gd` (undo and redo), `grabber.gd` (moving and deleting strokes), `tints.gd`, `chimes.gd` (sounds for people and buttons), `ambience.gd` (each scene's background sound), `speaker_button.gd` (all sound on or off, kept on the headset), `scenery.gd`, `floater.gd`, `button_finder.gd` (callout positions, from the controller model), `ink_tube.gd` and `stroke_canvas.gd` (lines), `hand.gd` (controllers, callouts), `teleporter.gd`, `shape_in_hand.gd`, `clue_shapes.gd`, `ray_button.gd`, `relay_link.gd` (one connection), `room_finder.gd` (looks on this Wi-Fi and on the internet at once), `servers.gd` (a typed server address), `dimmer.gd` (the scene behind menus).
- `quest/tests/`: headless tests, and `shots.gd` for the pictures. `docs/`: the GitHub Pages site; `start.html` and the README's "Getting started" say the same. `tools/make-logo.py`: the logo. `tools/make-scenes.mjs`: the scenes, five versions of each, written to both `web/scenes` and `quest/scenes`. It holds the file format; the models are in `tools/scenes/` (`shapes.mjs`, `outdoors.mjs`, `indoors.mjs`). `tools/make-sounds.mjs`: the sounds. `tools/make-ambience.mjs`: turns recordings into looping background sounds (needs ffmpeg). The recordings are from Pixabay and must not be committed; `quest/sounds/CREDITS.md` lists them. `design/`: design notes.

## Keep in step
- Scene names: `SCENES` in `server/rooms.js` and `NAMES` in `quest/scripts/scenery.gd`. Scene shading: `web/stage.js` and `quest/shaders/scenery.gdshader` and `scenery_shadow.gdshader`. The number of versions: `LOOKS` in `server/rooms.js` and `quest/scripts/scenery.gd`.
- Choosing a scene shows a random version, never the same twice in a row. The headset picks it and sends its number (`look`). Scenes stand still on purpose: movement would distract from the drawing. Keep them light, because the ink is nearly black, and the middle 3 metres clear (the script checks).
- The scene `room` ("My room") shows the real room through the headset's cameras, only on headsets that can. The app never receives the picture, and phones show `blank`. Its lines have no outline: that was too slow on Quest 2.
- A new scene needs a background sound in `ambience.gd`, or it is silent, like `blank` and `room`.
- Colors: `web/tints.js` and `quest/scripts/tints.gd` (a test compares them), and `TINTS` and `STROKES` in `server/rooms.js`.
- The protocol number: `PROTOCOL` in `server/rooms.js` and `quest/scripts/relay_link.gd`.
- `web/ink.js` and `quest/scripts/ink_tube.gd` must build identical geometry. `tools/test-quest.sh` checks it.
- `server/server.js` and `relay/src/` follow one protocol. The same tests (`server/server.test.js`) run against both.

## Controls
Both controllers do the same, so one hand is enough.
- Trigger: draw, or press what you point at. Grip on a blue line: move it. Trigger on its X: delete it.
- Grip away from a line: the pad, open while held. Its buttons are touched with a controller tip, or pointed at.
- Stick: teleport and turn. A/X: redo. B/Y: undo, hold to clear.
- Callouts are always on, except on a hand that is drawing or moving a line, and while the pad is open.

## Performance rules
- Quest: no per-frame node creation while idle, unshaded materials, no shadows, few draw calls. Target 90 fps on Quest 2.
- Phones: render only when something changed.
- Network: bundle messages at 15 a second. The free plan's limits are shared by all players.

## Room keys (security)
- `code`: 6 digits, pairs the **headset only**. After 5 misses in a minute, an address is locked out for 5 minutes.
- `resumeKey`: given to the headset, which needs it to replace its own dropped connection. Nobody else can replace a live headset.
- `hostKey`: long random id kept by the creator's browser. Only its holder is asked to let a nearby headset in, and only it can say yes. The headset and the phone show the same number.
- `viewerId`: 128-bit random id in the QR link (`/r/<viewerId>`). It grants viewing only. The room's creator watches with it too; only their browser keeps the `code`.
- Browser requests must come from the server's own origin. The Quest app sends no Origin header.
- Never put `code`, `resumeKey` or `hostKey` in viewer links or messages to viewers.
- The server picks the word and sends it only to the artist. Watchers get it once the round has ended (`won`, `over`, `skipped`). The next word goes only to the artist.
- Only the rooms on the server's own network are listed to a nearby headset, by name, never by code.

## Protocol 5 (JSON; a frame is one message or a list, in both directions)
- Points: integers `x,y,z,w`: tenths of a millimetre, and width 1-100. Axes are right-handed, Y up, -Z forward.
- The headset connects to `/ws?v=5&role=quest&room=<code or viewerId>&resume=<key>`. An older app is told to update.
- Headset → server, drawing: `begin {id, g, c?}` (`g` groups strokes for undo; `c` is a stroke color, left out for the ink of the space), `pts {id, p}`, `end {id}`, `pose {p, q, h}` (`h`: left and right hand, each null or 7 numbers), `remove {g}`, `clear`, `drag {g, p, q}` (while carried, not kept), `move {g, p, q}` (turn by q, then shift by p metres), `scene {name, look}` (`look`: which version, 1-5; 1 if left out), `tint {name}`. The headset owns undo and redo, and sends plain edits.
- Headset → server, game: `game {do: new|shuffle|start|won|skip|doodle}`. `start` clears the drawing. The server owns the word, the clock and the results.
- Watcher → server: `guess {text}`, answered with `verdict {right|close|wrong|wait}`; `wait` means it came too soon and wasn't checked. The creator also sends `host {key}` and `admit {id, ok}`.
- Server → watchers: the drawing messages, with `ids` in place of `g` in `remove`, `drag` and `move`; `round {round: {state: idle|pick|on|won|over|skipped, ...}}`, `log {log}` after each round, `snapshot {part, of, strokes, pose, round, scene, look, tint, log}` and `room {quest, viewers}`. The creator also gets `hosting`, `knock {id, number}` and `knock-over {id}`.
- Server → headset: `joined {v, resume, room}`, `snapshot`, `round` (with `word` and `next`), `room`, `error {why, msg}`. Close code 4000 means refused, with the reason `why: msg`; don't retry. `why` is `no-room`, `locked`, `taken`, `ended`, `full-room`, `full-today`, `update-app` or `other`.
- Close code 4001 means another headset took the room; don't retry.
- `{"t":"ping"}`, alone and exactly like that, is answered with `{"t":"pong"}`. Phones and headsets ask when it has been quiet, to notice dead connections. The relay answers without waking the room.
- `GET /api/hello` gives `{app: "whitespace", v: 5}`. The headset uses it to check a typed address.
- A typed code goes to the server on this Wi-Fi first, then to the one on the internet.
- Daily limit: replies are 503 with `why: "full-today"` and `until`. If Cloudflare answers instead (429 or error 1027), clients treat it the same.
- Joining without a code: `/ws?v=5&role=nearby` gets `nearby {v, rooms: [{id, name}]}`. `knock {id}` gets `knocking {number}`, then `refused {why: no|gone}` or `admitted {room, resume}`. The headset then closes that connection and opens a `role=quest` one with those keys. After a no, that headset waits 30 seconds.
- Discovery: Quest broadcasts `WHITESPACE_DISCOVER` to UDP 8788; the server replies `WHITESPACE_HERE <port>`.

## Environments
| Stage | Platform | URL | How to deploy |
|---|---|---|---|
| Prototype | Local computer + sideloaded APK | http://<lan-ip>:8787 | `npm start`; `adb install -r build/WhiteSpace.apk` |
| Shared | Cloudflare Worker + GitHub Releases and SideQuest (planned) | — | `npm run deploy`, signed in to WhiteSpace's own account |
| Launch | The same relay + Meta Horizon Store (planned) | — | — |
| Project page | GitHub Pages, from `docs/` on `main` | https://cored3sign.github.io/WhiteSpace/ | push to `main` |

## Commands
- fetch the OpenXR Vendors plugin (not stored in git): `tools/fetch-openxr-vendors.sh`
- dev: `npm run dev`
- test: `npm test`; `GODOT=<path> tools/test-quest.sh`; `npm run test:relay`
- build Quest APK: `cd quest && godot --headless --xr-mode off --export-debug "Quest" ../build/WhiteSpace.apk`
  - Godot's debug key setting is shared by every project on the computer, and may point to another project's key. To sign with the standard Android debug key, set `GODOT_ANDROID_KEYSTORE_DEBUG_PATH=~/.android/debug.keystore`, `GODOT_ANDROID_KEYSTORE_DEBUG_USER=androiddebugkey` and `GODOT_ANDROID_KEYSTORE_DEBUG_PASSWORD=android` (the public defaults) for the build.
- run the relay on this computer: `npm run dev:relay` (no account needed)
- pictures: `quest/tests/shots.gd`; run its parts (`ONLY=pad|places|game|lobby`) side by side; `ONLY=scenes SCENE=park|city|office|home` shows every version
- test the headset app against other servers: a debug build reads `WHITESPACE_HOME` and `WHITESPACE_RELAY`
- install: `adb install -r build/WhiteSpace.apk`

## Rules
- Never commit secrets; read them from the environment. There are none at the prototype stage.
- Ask before any action that spends money, changes DNS, or emails or charges real users.
- Payments stay in test mode until the Launch checklist is signed off.
- Never put our server address, an account ID or an email in the repository. The address is added when a release is built. Examples use `whitespace.example.workers.dev`.
- Never commit signing keystores (`*.keystore`, `*.jks`).
