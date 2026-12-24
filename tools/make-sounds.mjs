// Makes the game's sounds: soft wooden notes and small pops, written as WAV files.
// The background sounds are recordings; see tools/make-ambience.mjs.
//   node tools/make-sounds.mjs
import fs from "node:fs";

const RATE = 32000;
const note = { C5: 523.25, E5: 659.26, G5: 783.99, A5: 880, C6: 1046.5, E6: 1318.51 };

function make(file, notes, seconds) {
  const n = Math.round(RATE * seconds), out = new Float64Array(n);
  for (const [name, at, loud] of notes) {
    const f = note[name];
    for (let i = Math.round(at * RATE); i < n; i++) {
      const t = i / RATE - at;
      const env = Math.min(1, t / 0.004) * Math.exp(-t * 7);
      out[i] += loud * env * (Math.sin(2 * Math.PI * f * t) + 0.28 * Math.exp(-t * 18) * Math.sin(2 * Math.PI * f * 3.93 * t) + 0.15 * Math.sin(4 * Math.PI * f * t));
    }
  }
  save(file, out);
}

// Small sounds for buttons: [from, to, seconds, loudness, starts at] for each blip, which
// glides like a drop of water, with a soft knock at the start.
function pops(file, blips, knock = 0.12) {
  const end = Math.max(...blips.map(([, , secs, , at = 0]) => at + secs)) + 0.03;
  const n = Math.round(RATE * end), out = new Float64Array(n);
  let seed = 7;
  for (const [from, to, secs, loud, at = 0] of blips) {
    let phase = 0, dull = 0;
    for (let i = Math.round(at * RATE); i < n; i++) {
      const t = i / RATE - at, f = to + (from - to) * Math.exp(-t * 5 / secs);
      phase += 2 * Math.PI * f / RATE;
      seed = (seed * 16807) % 2147483647;
      dull += 0.25 * (seed / 1073741823.5 - 1 - dull);
      const env = Math.min(1, t / 0.002) * Math.exp(-t * 5.5 / secs);
      out[i] += loud * (env * (Math.sin(phase) + 0.18 * Math.sin(2 * phase)) + knock * Math.exp(-t * 320) * dull * 3);
    }
  }
  save(file, out);
}

function save(file, out) {
  const n = out.length;
  const data = Buffer.alloc(44 + n * 2);
  data.write("RIFF", 0); data.writeUInt32LE(36 + n * 2, 4); data.write("WAVEfmt ", 8);
  data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22);
  data.writeUInt32LE(RATE, 24); data.writeUInt32LE(RATE * 2, 28); data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34);
  data.write("data", 36); data.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const fade = Math.min(1, (n - i) / (RATE * 0.03));
    data.writeInt16LE(Math.round(Math.tanh(out[i] * fade) * 30000), 44 + i * 2);
  }
  for (const f of [file].flat()) fs.writeFileSync(new URL(`../${f}`, import.meta.url), data);
}

fs.mkdirSync(new URL("../quest/sounds", import.meta.url), { recursive: true });
make("quest/sounds/join.wav", [["G5", 0, 0.4], ["C6", 0.12, 0.45]], 0.7);
make("quest/sounds/leave.wav", [["G5", 0, 0.4], ["C5", 0.14, 0.42]], 0.75);
make(["quest/sounds/correct.wav", "web/correct.wav"], [["C5", 0, 0.32], ["E5", 0.08, 0.32], ["G5", 0.16, 0.34], ["C6", 0.24, 0.4], ["E6", 0.36, 0.3]], 1.2);

pops("quest/sounds/hover.wav", [[1500, 1750, 0.03, 0.10]], 0.05);
pops("quest/sounds/tap.wav", [[420, 660, 0.10, 0.42]], 0.3);
pops("quest/sounds/go.wav", [[440, 660, 0.09, 0.36], [660, 990, 0.16, 0.36, 0.07]], 0.25);
pops("quest/sounds/back.wav", [[620, 390, 0.11, 0.4]], 0.25);
pops("quest/sounds/open.wav", [[390, 520, 0.07, 0.24], [520, 690, 0.07, 0.24, 0.045], [690, 920, 0.12, 0.26, 0.09]], 0.08);
pops("quest/sounds/close.wav", [[880, 660, 0.07, 0.2], [600, 430, 0.12, 0.24, 0.055]], 0.08);
pops("quest/sounds/place.wav", [[300, 170, 0.12, 0.5], [1050, 1400, 0.07, 0.16, 0.05]], 0.5);
