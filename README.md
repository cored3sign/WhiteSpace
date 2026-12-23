# WhiteSpace

A social VR drawing game. One player wears a Meta Quest 2 and draws in 3D with their hands. Everyone else watches on their phones, from the artist's point of view, and guesses.

**Stage:** prototype. It runs on one computer on your home Wi-Fi.

## How it works

```
Phone browser ──QR──► lobby ──► viewer (three.js)
                         ▲            ▲ strokes + head pose
                         │ WebSocket  │
                 Node server on the computer (port 8787, UDP 8788)
                         │ WebSocket
                         ▼
          Quest 2: Godot app (OpenXR hand tracking)
```

The headset doesn't stream video. It sends the 3D points of each line and where the player's head is, about 30 times a second. Each phone redraws the scene from that viewpoint, slightly smoothed, so lines stay sharp at any resolution.

## Run the server

```sh
npm install
npm start          # prints the lobby URL, e.g. http://192.168.1.20:8787/
npm test
```

Open the lobby, choose **Create a room**, and let phones scan the QR code.

## Build and install the Quest app

Requirements: Godot 4.3, the Godot 4.3 Android export templates, JDK 17, and the Android SDK (build tools 34, platform 34). The headset needs Developer Mode turned on.

The Godot OpenXR Vendors plugin isn't stored in this repo. Fetch it (v3.1.2, checksum verified), then install the Android build template from Godot's **Project → Install Android Build Template** menu:

```sh
tools/fetch-openxr-vendors.sh
cd quest
godot --headless --export-debug "Quest 2" ../build/WhiteSpace.apk
adb install -r ../build/WhiteSpace.apk
```

On the headset, open WhiteSpace from **Library → Unknown Sources**. It finds the server by itself. If your router blocks that, plug in the USB cable and run `adb reverse tcp:8787 tcp:8787`.

## Playing

- **Draw:** pinch your thumb and middle finger together. The line comes from the tip of your index finger.
- **Keypad and buttons:** push a fingertip into a button to press it.
- **Undo / Clear:** use the two buttons floating near your left side.

## License

MIT. See [LICENSE](LICENSE). Third-party libraries keep their own licenses: three.js (MIT), ws (MIT), qrcode (MIT), Godot (MIT), Godot OpenXR Vendors (MIT).
