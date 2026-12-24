// Builds the white background scenes. Each file is a plain list of triangles, so
// the headset and the phones show exactly the same thing.
//
//   node tools/make-scenes.mjs
//
// Format: 16-bit little-endian integers, x y z per corner, in units of 2 mm. Corners
// run counter-clockwise seen from outside. The artist starts at 0,0 facing -Z, and
// the middle 3 metres stay clear for drawing.
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let out, seed;
const rand = (a = 0, b = 1) => { // repeatable, so rebuilding changes nothing
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return a + ((seed >>> 8) / 2 ** 24) * (b - a);
};

const tri = (a, b, c) => out.push(...a, ...b, ...c);
const quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
// Places local points: turned by yaw around Y, then moved.
const at = (x, y, z, yaw = 0) => {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return (px, py, pz) => [x + px * c + pz * s, y + py, z - px * s + pz * c];
};

// A box standing on y, centred on x and z. skip leaves out hidden faces: b(ottom), t(op).
function box(x, y, z, w, h, d, yaw = 0, skip = "b") {
  const p = at(x, y, z, yaw), a = w / 2, b = d / 2;
  const lo = [p(-a, 0, b), p(a, 0, b), p(a, 0, -b), p(-a, 0, -b)];
  const hi = [p(-a, h, b), p(a, h, b), p(a, h, -b), p(-a, h, -b)];
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(lo[i], lo[j], hi[j], hi[i]); }
  if (!skip.includes("t")) quad(...hi);
  if (!skip.includes("b")) quad(lo[3], lo[2], lo[1], lo[0]);
}
// A group of boxes that turn together: [x, y, z, w, h, d] each, around ox, oz.
function group(ox, oy, oz, yaw, boxes) {
  const p = at(ox, oy, oz, yaw);
  for (const [x, y, z, w, h, d] of boxes) box(...p(x, y, z), w, h, d, yaw, y > 0.02 ? "" : "b");
}
function gable(x, y, z, w, h, d, yaw = 0) {
  const p = at(x, y, z, yaw), a = w / 2, b = d / 2;
  const f = [p(-a, 0, b), p(a, 0, b), p(0, h, b)], k = [p(-a, 0, -b), p(a, 0, -b), p(0, h, -b)];
  tri(...f); tri(k[1], k[0], k[2]);
  quad(f[1], k[1], k[2], f[2]); quad(k[0], f[0], f[2], k[2]);
}
function tube(x, y, z, r0, r1, h, sides = 7, bottom = false) {
  const ring = (r, py) => Array.from({ length: sides }, (_, i) => {
    const t = (i / sides) * 2 * Math.PI;
    return [x + Math.cos(t) * r, y + py, z - Math.sin(t) * r];
  });
  const lo = ring(r0, 0), hi = ring(r1, h);
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    if (r1 > 0) quad(lo[i], lo[j], hi[j], hi[i]); else tri(lo[i], lo[j], [x, y + h, z]);
    if (r1 > 0) tri(hi[i], hi[j], [x, y + h, z]);
    if (bottom) tri(lo[j], lo[i], [x, y, z]);
  }
}
// A lumpy ball with flat faces: an icosahedron, split once unless `plain`.
function blob(x, y, z, rx, ry = rx, lump = 0.12, plain = false) {
  const t = (1 + Math.sqrt(5)) / 2;
  const v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
  let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  if (!plain) {
    const mids = new Map();
    const mid = (a, b) => {
      const k = a < b ? `${a},${b}` : `${b},${a}`;
      if (!mids.has(k)) mids.set(k, v.push(v[a].map((n, i) => (n + v[b][i]) / 2)) - 1);
      return mids.get(k);
    };
    f = f.flatMap(([a, b, c]) => { const d = mid(a, b), e = mid(b, c), g = mid(c, a); return [[a, d, g], [b, e, d], [c, g, e], [d, e, g]]; });
  }
  const p = v.map((n) => { const l = Math.hypot(...n), k = 1 + rand(-lump, lump); return [x + (n[0] / l) * rx * k, y + (n[1] / l) * ry * k, z + (n[2] / l) * rx * k]; });
  for (const [a, b, c] of f) tri(p[a], p[b], p[c]);
}

// ---------------------------------------------------------------- things
function roundTree(x, z, s = 1) {
  tube(x, 0, z, 0.13 * s, 0.08 * s, 1.5 * s, 6);
  blob(x, 2.35 * s, z, 1.0 * s, 0.95 * s);
  blob(x + 0.6 * s, 1.9 * s, z + 0.25 * s, 0.6 * s, 0.55 * s, 0.12, true);
  blob(x - 0.5 * s, 2.05 * s, z - 0.35 * s, 0.65 * s, 0.6 * s, 0.12, true);
}
function pine(x, z, s = 1) {
  tube(x, 0, z, 0.12 * s, 0.1 * s, 0.6 * s, 6);
  for (const [y, r, h] of [[0.5, 1.05, 1.5], [1.35, 0.82, 1.3], [2.1, 0.56, 1.2]]) tube(x, y * s, z, r * s, 0, h * s, 8, true);
}
const bench = (x, z, yaw) => group(x, 0, z, yaw, [[0, 0.4, 0, 1.6, 0.06, 0.42], [0, 0.6, -0.2, 1.6, 0.3, 0.05], [-0.65, 0, 0, 0.07, 0.4, 0.36], [0.65, 0, 0, 0.07, 0.4, 0.36]]);
function lamp(x, z, h = 3.2) {
  tube(x, 0, z, 0.12, 0.09, 0.3, 6);
  tube(x, 0.3, z, 0.04, 0.035, h - 0.3, 6);
  tube(x, h, z, 0.1, 0.2, 0.32, 6, true);
  tube(x, h + 0.32, z, 0.24, 0, 0.16, 6, true);
}
function plant(x, z, s = 1) {
  tube(x, 0, z, 0.15 * s, 0.21 * s, 0.38 * s, 8);
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9 + rand(0, 0.4), r = rand(0.3, 0.55) * s, h = rand(0.7, 1.25) * s;
    const p = at(x, 0.36 * s, z, a), w = 0.09 * s;
    const base = p(0, 0, 0), l = p(r * 0.6, h * 0.62, w), q = p(r * 0.6, h * 0.62, -w), tip = p(r, h * 0.85, 0);
    for (const [m, n] of [[l, q], [q, l]]) { tri(base, m, n); tri(m, tip, n); }
  }
}
function tower(x, z, w, d, h) {
  box(x, 0, z, w * 1.04, 0.5, d * 1.04);
  const step = rand() < 0.45 && h > 9;
  const h1 = step ? h * rand(0.55, 0.75) : h;
  const shaft = (y, ww, dd, hh) => {
    box(x, y, z, ww, hh, dd);
    const floors = Math.floor(hh / 2.2);
    // Window ledges as bands, plus corner posts on some, give scale without detail.
    for (let i = 1; i < floors; i++) box(x, y + i * (hh / floors), z, ww + 0.16, 0.22, dd + 0.16, 0, "");
    box(x, y + hh, z, ww + 0.24, 0.26, dd + 0.24, 0, "");
  };
  shaft(0.5, w, d, h1);
  if (step) shaft(h1 + 0.7, w * 0.68, d * 0.68, h - h1);
  const top = h + (step ? 1.2 : 0.76);
  const roof = rand();
  if (roof < 0.35) { // water tank
    for (const [a, b] of [[-0.4, -0.4], [0.4, -0.4], [0.4, 0.4], [-0.4, 0.4]]) box(x + a, top, z + b, 0.09, 0.8, 0.09);
    tube(x, top + 0.8, z, 0.65, 0.65, 1.0, 9, true);
    tube(x, top + 1.8, z, 0.75, 0, 0.5, 9, true);
  } else if (roof < 0.7) box(x + w * 0.12, top, z, w * 0.35, 0.8, d * 0.3);
  else tube(x, top, z, 0.08, 0.02, 2.6, 5);
}
function car(x, z, yaw) {
  const p = at(x, 0, z, yaw);
  group(x, 0, z, yaw, [[0, 0.28, 0, 1.7, 0.5, 3.8]]);
  const lo = [p(-0.78, 0.78, 1.1), p(0.78, 0.78, 1.1), p(0.78, 0.78, -1.5), p(-0.78, 0.78, -1.5)];
  const hi = [p(-0.64, 1.3, 0.5), p(0.64, 1.3, 0.5), p(0.64, 1.3, -1.1), p(-0.64, 1.3, -1.1)];
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(lo[i], lo[j], hi[j], hi[i]); }
  quad(...hi);
  group(x, 0, z, yaw, [[-0.8, 0.01, 1.2, 0.22, 0.6, 0.6], [0.8, 0.01, 1.2, 0.22, 0.6, 0.6], [-0.8, 0.01, -1.2, 0.22, 0.6, 0.6], [0.8, 0.01, -1.2, 0.22, 0.6, 0.6]]);
}
// A wall along local X with openings [centre, width, sill, height]. Faces +Z.
function wall(x, z, yaw, length, height, holes = []) {
  const parts = [], t = 0.16;
  let from = -length / 2;
  for (const [c, w, sill, h] of holes) {
    parts.push([(from + c - w / 2) / 2, 0, 0, c - w / 2 - from, height, t]);
    if (sill > 0) parts.push([c, 0, 0, w, sill, t], [c, sill - 0.02, 0.05, w + 0.16, 0.05, t + 0.12]);
    parts.push([c, sill + h, 0, w, height - sill - h, t]);
    if (sill > 0) parts.push([c, sill, 0, 0.05, h, 0.05], [c, sill + h / 2, 0, w, 0.05, 0.05]);
    from = c + w / 2;
  }
  parts.push([(from + length / 2) / 2, 0, 0, length / 2 - from, height, t]);
  parts.push([0, 0, 0.09, length, 0.11, 0.04]);
  group(x, 0, z, yaw, parts);
}
const chair = (x, z, yaw) => {
  tube(x, 0, z, 0.3, 0.26, 0.05, 5);
  tube(x, 0.05, z, 0.035, 0.035, 0.38, 6);
  group(x, 0, z, yaw, [[0, 0.43, 0, 0.5, 0.08, 0.48], [0, 0.6, -0.23, 0.46, 0.5, 0.06]]);
};
function desk(x, z, yaw) {
  group(x, 0, z, yaw, [
    [0, 0.71, 0, 1.6, 0.05, 0.75], [-0.74, 0, 0, 0.05, 0.71, 0.68], [0.55, 0, 0, 0.4, 0.71, 0.66],
    [0, 0.76, -0.16, 0.24, 0.02, 0.18], [0, 0.78, -0.18, 0.05, 0.16, 0.04], [0, 0.9, -0.16, 0.72, 0.42, 0.035],
    [0, 0.76, 0.16, 0.44, 0.02, 0.14], [0.52, 0.76, 0.1, 0.24, 0.05, 0.32],
  ]);
  const c = at(x, 0, z, yaw)(0, 0, 0.7);
  chair(c[0], c[2], yaw + Math.PI + rand(-0.4, 0.4));
}
function shelves(x, z, yaw, w = 1.8, h = 2.2, rows = 5) {
  const parts = [[-w / 2, 0, 0, 0.05, h, 0.34], [w / 2, 0, 0, 0.05, h, 0.34], [0, 0, -0.16, w, h, 0.03]];
  for (let r = 0; r <= rows; r++) parts.push([0, (r * (h - 0.04)) / rows, 0, w, 0.04, 0.34]);
  for (let r = 0; r < rows; r++) {
    for (let px = -w / 2 + 0.1; px < w / 2 - 0.2; ) {
      if (rand() < 0.16) { px += rand(0.15, 0.4); continue; }
      const t = rand(0.04, 0.1);
      parts.push([px, (r * (h - 0.04)) / rows + 0.04, 0.02, t * 0.9, rand(0.22, 0.34), 0.22]);
      px += t;
    }
  }
  group(x, 0, z, yaw, parts);
}
const frame = (x, y, z, yaw, w, h) => group(x, y, z, yaw, [[0, 0.03, 0, w, h, 0.03], [0, 0.03 + h, 0.02, w + 0.1, 0.05, 0.06], [0, -0.02, 0.02, w + 0.1, 0.05, 0.06], [-w / 2 - 0.025, 0.03, 0.02, 0.05, h, 0.06], [w / 2 + 0.025, 0.03, 0.02, 0.05, h, 0.06]]);
function pendant(x, z, y = 2.3) {
  tube(x, y + 0.24, z, 0.008, 0.008, 1.6, 4);
  tube(x, y, z, 0.26, 0.06, 0.24, 10, true);
}

// ---------------------------------------------------------------- scenes
const HALF = Math.PI / 2;
const scenes = {
  park() {
    for (let i = 0; i < 11; i++) { // hills along the horizon
      const a = (i / 11) * 2 * Math.PI + rand(-0.15, 0.15), d = rand(40, 48);
      blob(Math.cos(a) * d, -1, Math.sin(a) * d, rand(10, 14), rand(3.5, 7.5), 0.06);
    }
    for (let i = 0, placed = []; placed.length < 34 && i < 900; i++) {
      const a = rand(0, 2 * Math.PI), d = rand(6.5, 32), x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (Math.abs(x) < 2.1 && z < 0 || Math.hypot(x + 9, z + 7) < 5 || placed.some(([px, pz]) => Math.hypot(px - x, pz - z) < 3.2)) continue;
      placed.push([x, z]);
      (rand() < 0.4 ? pine : roundTree)(x, z, rand(0.9, 1.5));
    }
    for (let i = 0; i < 16; i++) { // a stepping-stone path into the distance
      const z = -3.6 - i * 1.25;
      tube(Math.sin(i * 0.5) * 0.5, 0, z, 0.52, 0.48, 0.05, 7);
    }
    // A pond with stones around it
    tube(-9, 0, -7, 3.1, 3.1, 0.02, 18);
    for (let i = 0; i < 22; i++) { const a = (i / 22) * 2 * Math.PI; blob(-9 + Math.cos(a) * 3.2, 0.05, -7 + Math.sin(a) * 3.2, rand(0.28, 0.46), rand(0.18, 0.3), 0.15, true); }
    bench(2.6, -5.2, -0.35); bench(-2.8, -7.6, 0.4); bench(5, 2.5, -HALF - 0.4);
    lamp(1.7, -6.6); lamp(-1.8, -10.4); lamp(1.8, -14.6); lamp(-5.2, 2.2);
    // A bandstand at the end of the path
    tube(0, 0, -27, 3.4, 3.4, 0.5, 8);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 2 * Math.PI; tube(Math.cos(a) * 3, 0.5, -27 + Math.sin(a) * 3, 0.1, 0.1, 2.7, 6); }
    tube(0, 3.2, -27, 3.7, 0, 1.9, 8, true);
  },
  city() {
    // Blocks around a square, with streets between them
    for (let gx = -4; gx <= 4; gx++) {
      for (let gz = -4; gz <= 4; gz++) {
        const x = gx * 9.5, z = gz * 9.5, ring = Math.max(Math.abs(gx), Math.abs(gz));
        if (ring < 1 || (gx === 0 && gz < 0)) continue; // the view down the avenue
        const w = rand(5, 6.6), d = rand(5, 6.6);
        tower(x + Math.sign(gx) * 1.5, z + Math.sign(gz) * 1.5, w, d, rand(5, 8) + ring * rand(1.5, 5.5));
        if (ring <= 2) box(x + Math.sign(gx) * 1.5, 0, z + Math.sign(gz) * 1.5, 8, 0.12, 8);
      }
    }
    for (let i = 0; i < 8; i++) { lamp(-3.6, -6 - i * 5, 3.8); lamp(3.6, -8.5 - i * 5, 3.8); }
    car(-1.7, -9, 0); car(1.6, -15, Math.PI); car(-1.7, -24, 0.02); car(9, 5.0, HALF);
    for (const [x, z] of [[-4.6, -4.4], [4.6, -4.4], [4.6, 4.2], [-4.6, 4.2]]) { box(x, 0, z, 1.2, 0.45, 1.2); roundTree(x, z, 0.95); }
    for (let i = 0; i < 7; i++) box(-2.4 + i * 0.8, 0, -5.6, 0.45, 0.02, 1.9); // a crossing
    // A bus stop, a mailbox and a hydrant
    group(4.5, 0, -0.6, -HALF, [[0, 0, -0.6, 2.8, 2.3, 0.06], [-1.4, 0, 0, 0.06, 2.3, 1.2], [0, 2.3, 0, 3, 0.09, 1.4], [0.1, 0.42, -0.35, 1.9, 0.06, 0.38], [-0.7, 0, -0.35, 0.08, 0.42, 0.3], [0.9, 0, -0.35, 0.08, 0.42, 0.3]]);
    group(-4.4, 0, -2, HALF, [[0, 0.25, 0, 0.55, 0.85, 0.5], [0, 1.1, 0, 0.45, 0.1, 0.42], [-0.2, 0, 0, 0.08, 0.25, 0.4], [0.2, 0, 0, 0.08, 0.25, 0.4]]);
    tube(-4.2, 0, 0.9, 0.14, 0.12, 0.55, 8); tube(-4.2, 0.55, 0.9, 0.15, 0.04, 0.16, 8);
  },
  office() {
    const W = 13, D = 11, H = 3.1;
    wall(0, -D / 2, 0, W, H, [[-4.4, 2.6, 0.9, 1.6], [-1.3, 2.6, 0.9, 1.6], [1.8, 2.6, 0.9, 1.6], [4.9, 2.4, 0.9, 1.6]]);
    wall(0, D / 2, Math.PI, W, H, [[4.2, 1.1, 0, 2.2]]);
    wall(-W / 2, 0, HALF, D, H); wall(W / 2, 0, -HALF, D, H, [[2.5, 2.2, 0.9, 1.6]]);
    desk(-4.7, -3.7, 0); desk(-2.6, -4.2, 0); desk(2.6, -4.2, 0); desk(4.7, -3.7, 0);
    desk(-5.5, -0.8, HALF); desk(-5.5, 1.5, HALF);
    // A meeting table
    group(4.6, 0, 1.9, 0, [[0, 0.7, 0, 1.5, 0.06, 2.8], [0, 0, -0.9, 0.7, 0.7, 0.09], [0, 0, 0.9, 0.7, 0.7, 0.09]]);
    for (const z of [1.1, 1.9, 2.7]) { chair(3.5, z, HALF); chair(5.7, z, -HALF); }
    // A whiteboard on wheels, a printer cabinet, a water cooler
    group(-1.6, 0, 4.4, Math.PI, [[0, 0.85, 0, 2.2, 1.2, 0.05], [0, 0.8, 0.05, 2.2, 0.05, 0.12], [-1, 0, 0, 0.06, 1.95, 0.06], [1, 0, 0, 0.06, 1.95, 0.06], [-1, 0, 0, 0.08, 0.06, 0.6], [1, 0, 0, 0.08, 0.06, 0.6]]);
    group(1.4, 0, 5, Math.PI, [[0, 0, 0, 1.1, 0.8, 0.5], [0, 0.8, 0, 0.6, 0.35, 0.45], [0, 0.9, 0.28, 0.4, 0.03, 0.25]]);
    box(-5.9, 0, 3.6, 0.4, 1.05, 0.4); tube(-5.9, 1.05, 3.6, 0.1, 0.17, 0.1, 10); tube(-5.9, 1.15, 3.6, 0.17, 0.17, 0.36, 10);
    shelves(-3.8, 5.2, Math.PI, 1.6, 1.9, 4);
    plant(-5.9, -5, 1.1); plant(5.9, -5, 1.2); plant(5.9, 4.8, 1.1); plant(0.15, -5, 0.9);
    for (const x of [-4, 0, 4]) for (const z of [-2.8, 2]) pendant(x, z, 2.35);
  },
  home() {
    const W = 11, D = 10, H = 2.9;
    wall(0, -D / 2, 0, W, H, [[-3.4, 1.8, 0.8, 1.5], [3.4, 1.8, 0.8, 1.5]]);
    wall(0, D / 2, Math.PI, W, H, [[-3.6, 1.0, 0, 2.15]]);
    wall(-W / 2, 0, HALF, D, H, [[-0.2, 2.4, 0.8, 1.5]]); wall(W / 2, 0, -HALF, D, H);
    // Fireplace, with a chimney, a mantel and a fire
    group(0, 0, -4.72, 0, [[-0.72, 0, 0, 0.4, 1.15, 0.5], [0.72, 0, 0, 0.4, 1.15, 0.5], [0, 0.85, 0, 1.1, 0.3, 0.5], [0, 1.15, 0.04, 2.1, 0.09, 0.62], [0, 1.24, -0.08, 1.4, 1.66, 0.34], [0, 0, 0.42, 1.9, 0.06, 0.5]]);
    for (const [x, y, a] of [[-0.12, 0.02, 0.3], [0.14, 0.02, -0.3], [0, 0.14, 0.05]]) box(x, y, -4.6, 0.6, 0.12, 0.12, a, "");
    tube(-0.7, 1.24, -4.6, 0.05, 0.08, 0.28, 7); tube(0.72, 1.24, -4.6, 0.09, 0.03, 0.2, 7);
    frame(0, 1.6, -4.5, 0, 0.8, 0.6);
    // Sofa, armchair and side table
    group(-4.2, 0, -0.4, HALF, [[0, 0.12, 0, 2.3, 0.3, 0.9], [-0.52, 0.42, 0.06, 1.0, 0.14, 0.76], [0.52, 0.42, 0.06, 1.0, 0.14, 0.76], [0, 0.3, -0.42, 2.3, 0.62, 0.22], [-1.2, 0, 0, 0.22, 0.64, 0.95], [1.2, 0, 0, 0.22, 0.64, 0.95], [-0.8, 0.58, -0.2, 0.42, 0.36, 0.16], [0.82, 0.58, -0.2, 0.42, 0.36, 0.16]]);
    group(-3.3, 0, -3.3, 0.7, [[0, 0.12, 0, 0.8, 0.3, 0.8], [0, 0.42, 0.05, 0.6, 0.13, 0.7], [0, 0.3, -0.36, 0.8, 0.75, 0.2], [-0.42, 0, 0, 0.16, 0.62, 0.84], [0.42, 0, 0, 0.16, 0.62, 0.84]]);
    tube(-4.5, 0, -2.2, 0.2, 0.05, 0.05, 8); tube(-4.5, 0.05, -2.2, 0.04, 0.04, 0.5, 6); tube(-4.5, 0.55, -2.2, 0.3, 0.3, 0.04, 12, true);
    tube(-4.5, 0.59, -2.2, 0.1, 0.05, 0.2, 7); tube(-4.5, 0.79, -2.2, 0.2, 0.12, 0.24, 9, true);
    tube(0, 0, 0, 2.5, 2.48, 0.015, 28); // a round rug under the drawing
    shelves(2.0, -4.7, 0, 1.2, 2.1, 5); shelves(-4.6, 4.75, Math.PI, 1.4, 2.1, 5);
    // Kitchen counter with stools, cupboards and a fridge
    group(4.95, 0, 1.3, -HALF, [[0, 0, 0, 4.2, 0.88, 0.62], [0, 0.88, 0.02, 4.3, 0.05, 0.7], [-0.9, 1.55, -0.14, 2.2, 0.75, 0.36], [1.5, 1.55, -0.14, 1.0, 0.75, 0.36], [0.4, 0.93, -0.2, 0.06, 0.32, 0.06], [0.4, 1.22, -0.08, 0.05, 0.05, 0.28], [-1.4, 0.93, 0, 0.5, 0.04, 0.45]]);
    for (const z of [-0.5, 0.4, 1.3, 2.2, 3.1]) box(4.62, 0.12, z, 0.03, 0.66, 0.02);
    group(4.85, 0, 4.2, -HALF, [[0, 0, 0, 0.85, 1.9, 0.72], [0, 1.22, 0.37, 0.8, 0.02, 0.02], [0.3, 1.35, 0.4, 0.03, 0.4, 0.04], [0.3, 0.6, 0.4, 0.03, 0.5, 0.04]]);
    group(3.4, 0, 1.2, HALF, [[0, 0, 0, 2.2, 0.86, 0.55], [0, 0.86, 0, 2.5, 0.06, 0.85]]);
    for (const z of [0.4, 1.2, 2.0]) { tube(2.75, 0, z, 0.2, 0.18, 0.04, 8); tube(2.75, 0.04, z, 0.03, 0.03, 0.6, 6); tube(2.75, 0.64, z, 0.18, 0.18, 0.06, 10, true); }
    tube(3.4, 0.92, 1.6, 0.1, 0.2, 0.1, 9, true);
    for (const z of [0.6, 1.8]) pendant(3.4, z, 1.95);
    // An upright piano
    group(-0.4, 0, 4.6, Math.PI, [[0, 0, -0.1, 1.5, 1.2, 0.35], [0, 0.66, 0.2, 1.45, 0.09, 0.32], [-0.68, 0, 0.3, 0.07, 0.66, 0.07], [0.68, 0, 0.3, 0.07, 0.66, 0.07], [0, 0.42, 0.85, 0.7, 0.06, 0.32], [-0.28, 0, 0.85, 0.05, 0.42, 0.28], [0.28, 0, 0.85, 0.05, 0.42, 0.28]]);
    frame(-5.4, 1.4, -3.4, HALF, 0.55, 0.75); frame(5.4, 1.5, -2.6, -HALF, 1.1, 0.75); frame(-0.4, 1.6, 4.9, Math.PI, 0.9, 0.6);
    plant(4.8, -4.3, 1.2); plant(-4.9, -4.4, 1.1); plant(-4.9, 1.9, 0.9);
  },
};

for (const dir of ["web/scenes", "quest/scenes"]) await fs.mkdir(path.join(root, dir), { recursive: true });
for (const [name, build] of Object.entries(scenes)) {
  out = [];
  seed = 7;
  build();
  const data = Int16Array.from(out, (v) => {
    const n = Math.round(v * 500);
    if (!Number.isFinite(v) || Math.abs(n) > 32767) throw new Error(`${name}: ${v} doesn't fit`);
    return n;
  });
  for (const dir of ["web/scenes", "quest/scenes"]) await fs.writeFile(path.join(root, dir, `${name}.bin`), Buffer.from(data.buffer));
  console.log(`${name}: ${data.length / 9} triangles, ${Math.round(data.byteLength / 1024)} KB`);
}
