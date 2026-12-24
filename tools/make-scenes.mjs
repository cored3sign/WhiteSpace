// Builds the background scenes: five versions each of a park, a city, an office and a
// home. The headset and the phones read the same files, so everyone sees the same place.
//
//   node tools/make-scenes.mjs
//
// The scenes are in tools/scenes: outdoors.mjs and indoors.mjs, made from shapes.mjs.
// The artist starts at 0,0 facing -Z, and the middle 3 metres stay clear for drawing.
//
// A file, all little-endian:
//   u32 corners, u32 of them solid, u32 indices, u32 of them solid, u16 half width, u16 half depth
//       how far the player may walk, in units of 2 mm; 0 is an open space
//   per corner: i16 x, y, z in units of 2 mm
//   per corner: i8 x, y, z of its direction out of 127, i8 tone out of 127
//       no direction means a mark on the floor, in the color of the space itself
//   u16 indices, three per triangle, counter-clockwise seen from outside; the rest
//       are the shadows, which only darken what is under them
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { begin, finish } from "./scenes/shapes.mjs";
import { park, city } from "./scenes/outdoors.mjs";
import { office, home } from "./scenes/indoors.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const CLEAR = 1.5; // metres around the start without anything that stands up
const folders = ["web/scenes", "quest/scenes"].map((dir) => path.join(root, dir));

for (const dir of folders) await fs.mkdir(dir, { recursive: true });
for (const [name, looks] of Object.entries({ park, city, office, home })) {
  for (const [i, build] of looks.entries()) {
    begin(i + 1);
    const room = build() ?? [0, 0];
    const { corners: list, index: solid, shadows } = finish();
    // Corners in the order they are used: first the solid things, then the shadows.
    const corners = [], index = [], used = [new Map(), new Map()];
    let solidCorners = 0;
    [solid, shadows].forEach((part, k) => {
      for (const i of part) {
        if (!used[k].has(i)) { used[k].set(i, corners.length); corners.push(list[i]); }
        index.push(used[k].get(i));
      }
      if (k === 0) solidCorners = corners.length;
    });
    const n = corners.length, id = `${name}-${i + 1}`;
    if (n > 65535) throw new Error(`${id}: ${n} corners are too many`);
    for (const c of corners) if (c.some((v) => !Number.isFinite(v) || Math.abs(v) > 32767)) throw new Error(`${id}: ${c} doesn't fit`);
    const blocked = corners.find((c) => (c[3] || c[4] || c[5]) && c[1] > 25 && c[1] < 1100 && Math.hypot(c[0], c[2]) < CLEAR * 500);
    if (blocked) throw new Error(`${id}: something stands in the middle, at ${blocked.slice(0, 3).map((v) => v / 500)}`);
    const data = Buffer.alloc(20 + n * 10 + index.length * 2);
    data.writeUInt32LE(n, 0); data.writeUInt32LE(solidCorners, 4); data.writeUInt32LE(index.length, 8); data.writeUInt32LE(solid.length, 12);
    room.forEach((v, k) => data.writeUInt16LE(Math.round(v * 500), 16 + k * 2));
    corners.forEach((c, k) => {
      for (let j = 0; j < 3; j++) data.writeInt16LE(c[j], 20 + k * 6 + j * 2);
      for (let j = 0; j < 4; j++) data.writeInt8(c[3 + j], 20 + n * 6 + k * 4 + j);
    });
    index.forEach((v, k) => data.writeUInt16LE(v, 20 + n * 10 + k * 2));
    for (const dir of folders) await fs.writeFile(path.join(dir, `${id}.bin`), data);
    console.log(`${id}: ${index.length / 3} triangles, ${n} corners, ${Math.round(data.length / 1024)} KB`);
  }
}
