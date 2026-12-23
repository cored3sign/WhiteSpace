#!/bin/sh
# Downloads the Godot OpenXR Vendors plugin (v3.1.2, the last release for Godot 4.3)
# into quest/addons/ and checks its SHA-256. Run from the repo root.
set -eu
VERSION="3.1.2-stable"
SHA256="30713327d3343cb31f5da4d8c6f25d7e8511e662f720bcff6b1460cb148f3f43"
URL="https://github.com/GodotVR/godot_openxr_vendors/releases/download/${VERSION}/godotopenxrvendorsaddon.zip"

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
echo "Downloading OpenXR Vendors ${VERSION}…"
curl -fsSL -o "$tmp/addon.zip" "$URL"
echo "${SHA256}  $tmp/addon.zip" | shasum -a 256 -c -
unzip -q "$tmp/addon.zip" -d "$tmp/x"
rm -rf quest/addons/godotopenxrvendors
mkdir -p quest/addons
cp -R "$tmp/x/asset/addons/godotopenxrvendors" quest/addons/
echo "Installed to quest/addons/godotopenxrvendors"
