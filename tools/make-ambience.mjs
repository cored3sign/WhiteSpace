// Turns recordings into the looping background sound of each scene: cuts off the fades at
// both ends, blends the ending into the beginning, and evens out the volume.
//   node tools/make-ambience.mjs <folder>     (needs ffmpeg)
// The recordings aren't in this repository; quest/sounds/CREDITS.md says where they're from.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

const RATE = 32000, BLEND = 4; // seconds
const SCENES = { // name in the file, seconds to cut from the start and the end, and decibels to add
  park: { file: "31901", start: 0.4, end: 0.7, gain: 25.5 },
  city: { file: "30537", start: 1.6, end: 1.3, gain: 1.5 },
  office: { file: "6322", start: 0.5, end: 1.0, gain: 10.5 },
  home: { file: "429845", start: 0.2, end: 0.2, gain: 16 },
};

const folder = process.argv[2];
if (!folder) throw new Error("Say which folder the recordings are in.");
const files = fs.readdirSync(folder);
for (const [scene, { file, start, end, gain }] of Object.entries(SCENES)) {
  const from = files.find((f) => f.includes(file));
  if (!from) throw new Error(`No recording for ${scene} (${file}).`);
  const raw = path.join(os.tmpdir(), `whitespace-${scene}.raw`), out = new URL(`../quest/sounds/${scene}.ogg`, import.meta.url).pathname;
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", path.join(folder, from), "-ar", RATE, "-ac", 2, "-f", "f32le", raw]);
  const bytes = fs.readFileSync(raw), all = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4);
  const x = all.subarray(Math.round(start * RATE) * 2, all.length - Math.round(end * RATE) * 2);
  const blend = BLEND * RATE, n = x.length / 2 - blend, y = Buffer.alloc(n * 4), k = 10 ** (gain / 20);
  let peak = 0;
  for (let i = 0; i < n * 2; i++) {
    const t = (i >> 1) / blend; // what comes after the last sample is the first one
    const v = k * (t < 1 ? x[i] * Math.sin(t * Math.PI / 2) + x[n * 2 + i] * Math.cos(t * Math.PI / 2) : x[i]);
    peak = Math.max(peak, Math.abs(v));
    y.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), i * 2);
  }
  fs.writeFileSync(raw, y);
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-f", "s16le", "-ar", RATE, "-ac", 2, "-i", raw, "-c:a", "vorbis", "-strict", -2, "-q:a", 4, "-map_metadata", -1, "-fflags", "+bitexact", "-flags:a", "+bitexact", out]);
  fs.rmSync(raw);
  console.log(`${scene}: ${(n / RATE).toFixed(1)} s, ${Math.round(fs.statSync(out).size / 1024)} KB, peak ${peak.toFixed(2)}`);
}
