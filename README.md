<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/img/logo-dark.svg">
    <img src="docs/img/logo.svg" alt="WhiteSpace" width="420">
  </picture>
</p>
<p align="center"><strong>Draw in the air. Guess out loud.</strong><br>A party game for one Meta Quest and a room full of phones.</p>
<p align="center"><a href="https://cored3sign.github.io/WhiteSpace/">Project page</a> · <a href="#getting-started">Getting started</a> · <a href="#how-it-works">How it works</a></p>
<p align="center"><img src="docs/img/sailboat.gif" alt="A sailboat drawn in 3D, turning" width="720"></p>

One person puts on the headset, gets a secret word and draws it in 3D. Everyone else scans a QR code, watches on their phone through the artist's eyes, and shouts out guesses. Phones need no app and no account.

**Status:** in development. There is no ready-made headset app to download yet, so you build it yourself for now and sideload it. There's no shared server either: you play on home Wi-Fi or run your own for free. Version 0.5.0 adds play over the internet with your own free server, stroke colors, a pointer on each controller, and menus that stay in front of you.

| | |
|---|---|
| ![The first menu: rooms nearby, scenes and colors, with the scene dimmed behind it](docs/img/lobby.png) | ![One drawing in several stroke colors, on white and at night](docs/img/strokes.png) |
| ![A round in progress, with the secret word and clock above the drawing](docs/img/round.png) | ![The pad: who's watching, the clock, game buttons and six clue shapes](docs/img/menu.png) |

<sub>Pictures were taken from the app running on a computer, with stand-in controllers. On a Quest you see your own controllers.</sub>

## Controls

Both controllers do the same things, so you can play with either hand. Each button is labelled.

| Control | What it does |
|---|---|
| Trigger | Hold to draw. Squeeze harder for a thicker line |
| Grip | Hold to open the pad: new clue, scene, space and stroke colors, clue shapes, leave |
| Grip on a line | Touch a line so it turns blue, then hold to move it |
| Trigger on the X | Delete the line you’re touching. The X lights up when your pointer is on it |
| Stick forward, then let go | Jump to where you're aiming |
| Stick left or right | Turn |
| A or X | Redo |
| B or Y | Undo. Hold to clear everything |

Wander too far from the drawing and a **Back to drawing** button appears.

On a phone or tablet, tap a small picture to switch between the artist's eyes, a wide view and a camera that shows the artist. Pinch to zoom. Shout your guess, or type it: small slips in spelling, tense or plural still count.

## Getting started

Everyone needs the headset app; [build and install it](#build-and-install-the-headset-app) first. Then choose how to play:

| | Good for | What you need |
|---|---|---|
| **[On home Wi-Fi](#play-on-home-wi-fi)** | Playing at home, also without internet | A computer that stays on while you play |
| **[Anywhere](#play-anywhere)** | A friend's house, or a phone's hotspot | [Your own server](#set-up-your-own-server) on the internet, or a friend's |
| **[Your own server](#set-up-your-own-server)** | Hosting your own games | A free Cloudflare account and about 10 minutes |

The headset looks in both places by itself, on your Wi-Fi and on the internet, so there's nothing to switch.

### Play on home Wi-Fi

You need [Node](https://nodejs.org) 22.19 or later on the computer.

```sh
npm install --omit=dev
npm start          # prints the address, such as http://192.168.1.20:8787/
```

Then [start a game](#start-a-game). If your router stops the headset from finding the computer, connect a USB cable and run `adb reverse tcp:8787 tcp:8787`.

### Play anywhere

The headset and the phones only need internet, and they don't have to share a network. A phone's hotspot is enough. On an iPhone, leave Wi-Fi on while you share the hotspot, because the headset connects over it. First [set up your own server](#set-up-your-own-server), or use the address of a friend's.

### Start a game

1. On a phone or computer, open the server's address and choose **Create a room**.
2. Friends scan the QR code.
3. On the headset, open WhiteSpace from **Library → Unknown Sources** and choose your room. A number appears. If the phone that created the room shows the same number, tap **Let them in**.

The headset lists rooms created on its own network. If the phone uses mobile data, choose **Enter a code instead** and type the room's 6-digit code.

No room yet? Choose **Just doodle** to draw on your own. A sign appears when a room opens.

## Set up your own server

You need a GitHub account and about 10 minutes. The free plan is enough for a group of friends.

**1. Get a Cloudflare account**

- *New to Cloudflare:* [sign up](https://dash.cloudflare.com/sign-up) with an email and password, and confirm the email Cloudflare sends you.
- *Already use it for something else:* add a separate free account, so a busy game night can't use up your other projects' daily allowance. In the dashboard, open **Accounts → Create Account**. Your login must be at least 7 days old, and you can add up to five.

**2. Put the server online**

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/cored3sign/WhiteSpace)

- Press the button, sign in, choose your new account, and connect GitHub. Cloudflare puts a copy of this project in your GitHub account.
- Keep the name `whitespace`, or pick your own. If asked, choose a workers.dev name. It becomes part of your address, so don't use anything private. To change it, open **Compute → Workers & Pages** in the dashboard and press the pencil next to **Subdomain**. Do it before you share the address.
- When it finishes, open the address it shows, such as `whitespace.example.workers.dev`. You should see the WhiteSpace page.

**3. Tell the headset**

In WhiteSpace, choose **Use another server**, type the address and press **Check**. The headset remembers it. To stop using it, open the same page and choose **Use the usual server**.

**4. Play**

Open the address on a phone and [start a game](#start-a-game).

### With the command line instead

You need [Node](https://nodejs.org) 22.19 or later and a copy of this repository.

```sh
npm install
npm run test:relay                         # optional: tests it on your computer, no account needed
npx wrangler auth create whitespace        # opens a browser to sign in
npx wrangler auth activate whitespace .    # uses that sign-in for this folder only
npm run deploy                             # prints the address
```

If the sign-in page lists several accounts, select only the one for WhiteSpace.

The two `auth` commands keep this project's sign-in apart, so your other Cloudflare projects stay signed in to their own account. Cloudflare still calls them experimental. If they don't work for you, `npx wrangler login` signs in for every project on the computer.

If you build the headset app yourself, you can also put the address in `whitespace/relay_url` in `quest/project.godot`. Then nobody has to type it. Anyone you give that app to will use your server and its daily allowance, so leave it empty in a copy you share.

### Looking after it

- **Daily limit:** Cloudflare's free plan has a daily allowance. If it runs out, rooms stop until midnight UTC, and the headset and phones say when that is. Without a payment method on the account, there's nothing to charge. Home Wi-Fi keeps working.
- **Update:** with the command line, run `git pull`, `npm install` and `npm run deploy`. If you used the button, remove the server as below, delete the copy in your GitHub account, and press the button again with the same name. The address stays the same, and only open rooms are lost.
- **Remove:** in the Cloudflare dashboard, open **Compute → Workers & Pages**, choose the server, then **Settings → Delete**. Or run `npx wrangler delete`.

### If something goes wrong

| What you see | What to do |
|---|---|
| The new address doesn't open | Give it a few minutes. A new workers.dev name takes a while to work everywhere |
| **Couldn't reach that server** | Check the spelling, and that the headset is online. Only the name is needed, without `https://` |
| **This server needs updating** | Update the server, as above |
| **Update WhiteSpace on the headset** | Install the newest headset app |
| Your room isn't in the headset's list | Choose **Enter a code instead** |

## Build it yourself

### Build and install the headset app

You need Godot 4.3 with its Android export templates, JDK 17, and the Android SDK (build tools 34, platform 34). Turn on Developer Mode on the headset.

```sh
mkdir -p build
tools/fetch-openxr-vendors.sh     # the OpenXR plugin, checksum verified
# In Godot, open quest/ and choose Project → Install Android Build Template
cd quest
godot --headless --xr-mode off --export-debug "Quest" ../build/WhiteSpace.apk
adb install -r ../build/WhiteSpace.apk
```

## How it works

```
 phones ── QR link ──►  server  ◄── room or code ── headset (Godot, OpenXR)
 three.js viewer        rooms        strokes and poses, 15 times a second
```

There's no video. The headset sends the pen points of each line and where the artist's head is. Phones rebuild the same smooth 3D ink and view it from the artist's position, so the picture is sharp on any screen.

- **Smooth ink:** points become one continuous tube along a B-spline, with tapered ends. The headset ([ink_tube.gd](quest/scripts/ink_tube.gd)) and the phones ([ink.js](web/ink.js)) use the same math, and a test compares them.
- **High frame rates:** finished lines are packed together, so hundreds of strokes take a handful of draw calls. The headset aims for 90 frames a second and drops to a steady 72 if needed. Phones draw only when something changes.
- **Two servers, one protocol:** a Node server for home Wi-Fi ([server/](server)) and a Cloudflare Worker for the internet ([relay/](relay)).

## Tests

```sh
npm test                               # rooms, server and ink
GODOT=/path/to/godot tools/test-quest.sh   # the headset app, without a headset
npm run test:relay                     # the Cloudflare server, on this computer
```

## Privacy

No accounts, ads or analytics. The server shows the secret word only to the artist until the round ends. [What a game uses](web/privacy.html).

## License

MIT. See [LICENSE](LICENSE). The background sounds are edited from Pixabay recordings and have [their own license](quest/sounds/CREDITS.md). Libraries keep their own licenses: Godot, three.js, ws, qrcode and Godot OpenXR Vendors are all MIT. Meta Quest is a trademark of Meta Platforms, Inc., which isn't affiliated with this project.
