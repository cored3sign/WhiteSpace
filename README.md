<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/img/logo-dark.svg">
    <img src="docs/img/logo.svg" alt="WhiteSpace" width="420">
  </picture>
</p>
<p align="center"><strong>Draw in the air. Guess out loud.</strong><br>A party game for one Meta Quest and a room full of phones.</p>
<p align="center"><a href="https://cored3sign.github.io/WhiteSpace/">Project page</a> · <a href="#play-it-on-your-wi-fi">Play it</a> · <a href="#how-it-works">How it works</a></p>
<p align="center"><img src="docs/img/sailboat.gif" alt="A sailboat drawn in 3D, turning" width="720"></p>

One person puts on the headset, gets a secret word and draws it in 3D. Everyone else scans a QR code, watches on their phone through the artist's eyes, and shouts out guesses. Phones need no app and no account.

**Status:** in development. You can build it and play on your own Wi-Fi today. A public relay, a SideQuest beta and a Meta Horizon Store release are planned. Version 0.2.0 (controllers, rounds, smooth ink) passes its automated tests but hasn't been tried on a headset yet. The last version played on a Quest 2 is tagged `v0.1.0`; it uses hand tracking.

| | |
|---|---|
| ![A round in progress, with the secret word and clock above the left hand](docs/img/round.png) | ![The clue shape menu, with a movie camera ready to place](docs/img/menu.png) |

<sub>Pictures were taken from the app running on a computer, with stand-in controllers. On a Quest you see your own controllers.</sub>

## Controls

Look down at your hands and each button is labelled.

| Control | What it does |
|---|---|
| Trigger | Hold to draw. Squeeze harder for a thicker line |
| Stick forward, then let go | Jump to where you're aiming |
| Stick left or right | Turn |
| A or X | Clue shapes: sounds like, movie, book, arrow, song, plus |
| B or Y | Undo. Hold to clear everything |
| Menu (left hand) | Secret word, start and end a round |

## Play it on your Wi-Fi

You need Node 20 or later.

```sh
npm install
npm start          # prints the lobby address, such as http://192.168.1.20:8787/
```

Open the lobby, choose **Create a room**, and let phones scan the QR code. On the headset, open WhiteSpace from **Library → Unknown Sources**, and enter the 6-digit code. The headset finds the server by itself. If your router blocks that, connect a USB cable and run `adb reverse tcp:8787 tcp:8787`.

### Build and install the headset app

You need Godot 4.3 with its Android export templates, JDK 17, and the Android SDK (build tools 34, platform 34). Turn on Developer Mode on the headset.

```sh
tools/fetch-openxr-vendors.sh     # the OpenXR plugin, checksum verified
# In Godot, open quest/ and choose Project → Install Android Build Template
cd quest
godot --headless --xr-mode off --export-debug "Quest" ../build/WhiteSpace.apk
adb install -r ../build/WhiteSpace.apk
```

## How it works

```
 phones ── QR link ──►  relay  ◄── 6-digit code ── headset (Godot, OpenXR)
 three.js viewer        rooms       strokes and head pose, 15 times a second
```

There's no video. The headset sends the pen points of each line and where the artist's head is. Phones rebuild the same smooth 3D ink and view it from the artist's position, so the picture is sharp on any screen.

- **Smooth ink:** points become one continuous tube along a B-spline, with tapered ends. The headset ([ink_tube.gd](quest/scripts/ink_tube.gd)) and the phones ([ink.js](web/ink.js)) use the same math, and a test compares them.
- **High frame rates:** finished lines are packed together, so hundreds of strokes take a handful of draw calls. The headset aims for 90 frames a second and drops to a steady 72 if needed. Phones draw only when something changes.
- **Two servers, one protocol:** a Node server for home Wi-Fi ([server/](server)) and a Cloudflare Worker for the internet ([relay/](relay)).

## Run your own public relay

It fits Cloudflare's free plan for small groups.

```sh
npm install
cd relay
npm install
npm test                 # runs locally, no account needed
npx wrangler login
npm run deploy           # prints the address
```

Then set `whitespace/relay_url` in `quest/project.godot` to that address and rebuild the headset app.

## Tests

```sh
npm test                               # rooms, server and ink
GODOT=/path/to/godot tools/test-quest.sh   # the headset app, without a headset
cd relay && npm test                   # the Cloudflare relay, locally
```

## Privacy

No accounts, ads or analytics. The secret word never leaves the headset. [What a game uses](web/privacy.html).

## License

MIT. See [LICENSE](LICENSE). Libraries keep their own licenses: Godot, three.js, ws, qrcode and Godot OpenXR Vendors are all MIT. Meta Quest is a trademark of Meta Platforms, Inc., which isn't affiliated with this project.
