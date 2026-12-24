// Shapes for the background scenes. Everything is built in metres, Y up, -Z ahead,
// inside a local space that inside() moves and turns.
//
// Each corner has a direction, for the shading, and a tone: 1 is the full color of the
// space, less is darker. Drawings are nearly black, so tones stay above 0.5.
import { ShapeUtils, Vector2 } from "three";

let corners, index, shadows, seen, seed, m, tone, depth;
const FLAT = { r: [1, 0, 0, 0, 1, 0, 0, 0, 1], o: [0, 0, 0] };

export function begin(number) {
  corners = []; index = []; shadows = []; seen = new Map(); m = FLAT; tone = 1; depth = 1; seed = number * 7919;
  for (let i = 0; i < 8; i++) rand();
}
export const finish = () => ({ corners, index, shadows });

export function rand(a = 0, b = 1) { // repeatable, so rebuilding changes nothing
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return a + ((seed >>> 8) / 2 ** 24) * (b - a);
}
export const chance = (p) => rand() < p;
export const pick = (list) => list[Math.floor(rand(0, list.length))];
export const count = (n, make) => { for (let i = 0; i < n; i++) make(i); };
export const TURN = 2 * Math.PI;
export const HALF = Math.PI / 2;

// ---------------------------------------------------------------- places and tones
const times = (a, b) => [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => a[r * 3] * b[c] + a[r * 3 + 1] * b[c + 3] + a[r * 3 + 2] * b[c + 6]));
const apply = (r, [x, y, z]) => [r[0] * x + r[1] * y + r[2] * z, r[3] * x + r[4] * y + r[5] * z, r[6] * x + r[7] * y + r[8] * z];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// Runs build() with its zero point at x, y, z. yaw turns it to the left, then pitch and
// roll tilt it, and s sets its size. Tones set in there end with it.
export function inside({ x = 0, y = 0, z = 0, yaw = 0, pitch = 0, roll = 0, s = 1 }, build) {
  const before = [m, tone];
  const [cy, sy, cp, sp, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];
  const turn = times(times([cy, 0, sy, 0, 1, 0, -sy, 0, cy], [1, 0, 0, 0, cp, -sp, 0, sp, cp]), [cr, -sr, 0, sr, cr, 0, 0, 0, 1]);
  const o = apply(m.r, [x, y, z]);
  m = { r: times(m.r, turn.map((v) => v * s)), o: [m.o[0] + o[0], m.o[1] + o[1], m.o[2] + o[2]] };
  build();
  [m, tone] = before;
}
export const put = (x, z, yaw, build, s = 1) => inside({ x, z, yaw, s }, build);
export const world = (p) => { const v = apply(m.r, p); return [v[0] + m.o[0], v[1] + m.o[1], v[2] + m.o[2]]; };
export const paint = (t) => { tone = t; };
// Everything build() makes is k times as dark as painted, for big things behind a drawing.
export function gently(k, build) { const before = depth; depth *= k; build(); depth = before; }
export function painted(t, build) { const before = tone; tone = t; build(); tone = before; }

function corner(p, n, t) {
  t = 1 - (1 - t) * depth;
  const at = world(p).map((v) => Math.round(v * 500));
  const look = n ? unit(apply(m.r, n)).map((v) => Math.round(v * 127)) : [0, 0, 0];
  const all = [...at, ...look, Math.round(Math.min(1, Math.max(0, t)) * 127)];
  const key = all.join();
  if (!seen.has(key)) { seen.set(key, corners.length); corners.push(all); }
  return seen.get(key);
}
function tri(a, b, c, list = index) {
  const [i, j, k] = [corner(...a), corner(...b), corner(...c)];
  if (i !== j && j !== k && k !== i) list.push(i, j, k);
}

// ---------------------------------------------------------------- shapes
// A flat face. Its corners run counter-clockwise seen from the front. tones: one per corner.
export function face(points, tones = null) {
  const n = unit(cross(minus(points[1], points[0]), minus(points[2], points[0])));
  const p = points.map((v, i) => [v, n, tones ? tones[i] : tone]);
  for (let i = 2; i < p.length; i++) tri(p[0], p[i - 1], p[i]);
}

// A sheet of points in rows, shaded smoothly. solid turns it the right way out, for
// shapes that close around a middle.
export function sheet(rows, { solid = true, wrap = false, tones = null } = {}) {
  const R = rows.length, C = rows[0].length;
  const sum = rows.map((r) => r.map(() => [0, 0, 0]));
  const quads = [];
  for (let r = 0; r + 1 < R; r++) for (let c = 0; c + (wrap ? 0 : 1) < C; c++) quads.push([[r, c], [r, (c + 1) % C], [r + 1, (c + 1) % C], [r + 1, c]]);
  const P = ([r, c]) => rows[r][c];
  let out = 0;
  const middle = rows.flat().reduce((a, p) => a.map((v, i) => v + p[i] / (R * C)), [0, 0, 0]);
  for (const q of quads) {
    const n = cross(minus(P(q[2]), P(q[0])), minus(P(q[3]), P(q[1])));
    out += dot(n, minus(P(q[0]), middle));
    for (const [r, c] of q) for (let i = 0; i < 3; i++) sum[r][c][i] += n[i];
  }
  // Rows that shrink to a point share one direction.
  for (let r = 0; r < R; r++) if (rows[r].every((p) => Math.hypot(...minus(p, rows[r][0])) < 1e-6)) {
    const n = sum[r].reduce((a, v) => a.map((x, i) => x + v[i]), [0, 0, 0]);
    sum[r] = sum[r].map(() => n);
  }
  const flip = solid && out < 0;
  const v = ([r, c]) => [rows[r][c], flip ? sum[r][c].map((x) => -x) : sum[r][c], (tones ? tones[r] : 1) * tone];
  for (const q of quads) {
    const [a, b, c, d] = flip ? [q[3], q[2], q[1], q[0]] : q;
    tri(v(a), v(b), v(c)); tri(v(a), v(c), v(d));
  }
}

// A box standing on y, centred on x and z. skip leaves out hidden faces: b(ottom), t(op),
// f(ront, +z), k (back). foot darkens its lower edge, as where things meet the ground.
export function box(x, y, z, w, h, d, { skip = "b", foot = 1 } = {}) {
  const a = w / 2, b = d / 2, t = tone, f = tone * foot;
  const p = (sx, sy, sz) => [x + sx * a, y + sy * h, z + sz * b];
  const side = (n, ...q) => { if (!skip.includes(n)) face(q, [f, f, t, t]); };
  side("f", p(-1, 0, 1), p(1, 0, 1), p(1, 1, 1), p(-1, 1, 1));
  side("r", p(1, 0, 1), p(1, 0, -1), p(1, 1, -1), p(1, 1, 1));
  side("k", p(1, 0, -1), p(-1, 0, -1), p(-1, 1, -1), p(1, 1, -1));
  side("l", p(-1, 0, -1), p(-1, 0, 1), p(-1, 1, 1), p(-1, 1, -1));
  if (!skip.includes("t")) face([p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1)]);
  if (!skip.includes("b")) face([p(-1, 0, -1), p(1, 0, -1), p(1, 0, 1), p(-1, 0, 1)]);
}
export const boxes = (...list) => { for (const [x, y, z, w, h, d] of list) box(x, y, z, w, h, d, { skip: y > 0.02 ? "" : "b" }); };

// A box with rounded edges, for cushions and machines.
export function soft(x, y, z, w, h, d, r = 0.05) {
  const half = [w / 2, h / 2, d / 2];
  r = Math.min(r, ...half.map((v) => v * 0.98));
  const inner = half.map((v) => v - r), mid = [x, y + h / 2, z];
  for (const [u, v, n] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) for (const s of [1, -1]) {
    const steps = (k) => [-half[k], -inner[k], inner[k], half[k]];
    const at = steps(v).map((b) => steps(u).map((a) => {
      const p = [0, 0, 0]; p[u] = a; p[v] = b; p[n] = s * half[n];
      const near = p.map((c, i) => Math.min(inner[i], Math.max(-inner[i], c)));
      const dir = unit(minus(p, near));
      return [near.map((c, i) => mid[i] + c + dir[i] * r), dir, tone];
    }));
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const q = [at[i][j], at[i][j + 1], at[i + 1][j + 1], at[i + 1][j]];
      if (s < 0) q.reverse();
      tri(q[0], q[1], q[2]); tri(q[0], q[2], q[3]);
    }
  }
}

// Something turned on a lathe: [radius, height] pairs from the bottom up. Gentle bends
// are smooth and sharp ones stay sharp.
export function lathe(x, y, z, profile, sides = 10) {
  const dirs = [];
  for (let i = 0; i + 1 < profile.length; i++) dirs.push(unit([profile[i + 1][1] - profile[i][1], profile[i][0] - profile[i + 1][0], 0]));
  const blend = (a, b) => (b && dot(a, b) > 0.7 ? unit([a[0] + b[0], a[1] + b[1], 0]) : a);
  for (let i = 0; i < dirs.length; i++) {
    const lo = blend(dirs[i], dirs[i - 1]), hi = blend(dirs[i], dirs[i + 1]);
    for (let k = 0; k < sides; k++) {
      const v = ([r, h], n, j) => { const a = (j / sides) * TURN, c = Math.cos(a), s = -Math.sin(a); return [[x + c * r, y + h, z + s * r], [n[0] * c, n[1], n[0] * s], tone]; };
      const [a, b, c, d] = [v(profile[i], lo, k), v(profile[i], lo, k + 1), v(profile[i + 1], hi, k + 1), v(profile[i + 1], hi, k)];
      if (profile[i][0] > 0) tri(a, b, c);
      if (profile[i + 1][0] > 0) tri(a, c, d);
    }
  }
}
export const tube = (x, y, z, r0, r1, h, sides = 8, { lid = true } = {}) => lathe(x, y, z, lid ? [[r0, 0], [r1, h], [0, h]] : [[r0, 0], [r1, h]], sides);

// A bent pipe through some points. r may be a list: one radius per point.
export function pipe(points, r, sides = 5) {
  const rings = points.map((p, i) => {
    const along = unit(minus(points[Math.min(i + 1, points.length - 1)], points[Math.max(i - 1, 0)]));
    const u = unit(cross(along, Math.abs(along[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), v = cross(along, u);
    const size = Array.isArray(r) ? r[i] : r;
    return Array.from({ length: sides }, (_, k) => { const a = (k / sides) * TURN; return p.map((c, j) => c + (u[j] * Math.cos(a) + v[j] * Math.sin(a)) * size); });
  });
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < sides; k++) {
    const v = (a, b) => { const p = rings[a][b % sides]; return [p, minus(p, points[a]), tone]; };
    tri(v(i, k), v(i, k + 1), v(i + 1, k + 1)); tri(v(i, k), v(i + 1, k + 1), v(i + 1, k));
  }
}

// A lumpy ball. under darkens its lower side, like the inside of a tree.
const ball = [0, 1, 2].map((level) => {
  const t = (1 + Math.sqrt(5)) / 2;
  const v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(unit);
  let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let i = 0; i < level; i++) {
    const mids = new Map();
    const mid = (a, b) => {
      const k = a < b ? `${a},${b}` : `${b},${a}`;
      if (!mids.has(k)) mids.set(k, v.push(unit(v[a].map((n, j) => n + v[b][j]))) - 1);
      return mids.get(k);
    };
    f = f.flatMap(([a, b, c]) => { const d = mid(a, b), e = mid(b, c), g = mid(c, a); return [[a, d, g], [b, e, d], [c, g, e], [d, e, g]]; });
  }
  return { v, f };
});
export function blob(x, y, z, rx, ry = rx, rz = rx, { lump = 0.1, level = 1, under = 1 } = {}) {
  const { v, f } = ball[level];
  const p = v.map((n) => { const k = 1 + rand(-lump, lump); return [n[0] * rx * k, n[1] * ry * k, n[2] * rz * k]; });
  const sum = v.map(() => [0, 0, 0]);
  for (const t of f) {
    const n = cross(minus(p[t[1]], p[t[0]]), minus(p[t[2]], p[t[0]]));
    for (const i of t) for (let k = 0; k < 3; k++) sum[i][k] += n[k];
  }
  const c = (i) => [[x + p[i][0], y + p[i][1], z + p[i][2]], sum[i], tone * (under + (1 - under) * Math.min(1, Math.max(0, v[i][1] * 0.7 + 0.6)))];
  for (const [a, b, d] of f) tri(c(a), c(b), c(d));
}

// Leaves on the outside of some balls [x, y, z, rx, ry, rz], for trees. Each is shaded
// like the ball under it, so together they look like one soft crown.
export function leaves(balls, n, size) {
  for (let i = 0, tries = 0; i < n && tries < n * 6; tries++) {
    const [x, y, z, rx, ry, rz] = pick(balls), a = rand(0, TURN), up = rand(-0.85, 1), flat = Math.sqrt(1 - up * up), k = rand(0.93, 1.1);
    const d = [Math.cos(a) * flat, up, Math.sin(a) * flat], p = [x + d[0] * rx * k, y + d[1] * ry * k, z + d[2] * rz * k];
    if (balls.some(([bx, by, bz, qx, qy, qz]) => ((p[0] - bx) / qx) ** 2 + ((p[1] - by) / qy) ** 2 + ((p[2] - bz) / qz) ** 2 < 0.8)) continue;
    i++;
    const s = size * rand(0.7, 1.3), u = unit([rand(-1, 1) + d[0], rand(-1, 1) + d[1] * 0.4, rand(-1, 1) + d[2]]), w = unit(cross(u, [rand(-1, 1), rand(-1, 1), rand(-1, 1)]));
    const t = tone * rand(0.86, 1) * (0.86 + 0.14 * Math.min(1, up + 0.6)), v = (f, g) => [[p[0] + u[0] * s * f + w[0] * s * g, p[1] + u[1] * s * f + w[1] * s * g, p[2] + u[2] * s * f + w[2] * s * g], d, t];
    const [q0, q1, q2, q3] = [v(-0.6, 0), v(0.1, 0.42), v(0.9, 0), v(0.1, -0.42)];
    tri(q0, q1, q2); tri(q0, q2, q3); tri(q2, q1, q0); tri(q3, q2, q0);
  }
}

// A shape cut from a board: outline in x and y, d thick, centred on z.
export function cut(outline, d, z = 0) {
  if (ShapeUtils.isClockWise(outline.map(([x, y]) => new Vector2(x, y)))) outline = [...outline].reverse();
  const flat = ShapeUtils.triangulateShape(outline.map(([x, y]) => new Vector2(x, y)), []);
  const at = (i, s) => [outline[i][0], outline[i][1], z + (s * d) / 2];
  for (const [a, b, c] of flat) { face([at(a, 1), at(b, 1), at(c, 1)]); face([at(c, -1), at(b, -1), at(a, -1)]); }
  outline.forEach((_, i) => { const j = (i + 1) % outline.length; face([at(i, -1), at(j, -1), at(j, 1), at(i, 1)]); });
}

// ---------------------------------------------------------------- on the ground
// Marks take the color of the space itself, so they melt into the floor: paths, roads,
// rugs. Seen only from above.
export function mark(points, tones, y = 0.01, list = index) {
  const p = points.map(([x, z], i) => [[x, y, z], null, Array.isArray(tones) ? tones[i] : tones]);
  for (let i = 2; i < p.length; i++) {
    const [a, b, c] = [points[0], points[i - 1], points[i]];
    const up = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) > 0;
    if (up) tri(p[0], p[i - 1], p[i], list); else tri(p[0], p[i], p[i - 1], list);
  }
}
// A soft shadow under something w wide and d deep. It darkens whatever is under it.
export function shadow(w, d, { x = 0, z = 0, dark = 0.2, edge = 0.22, y = 0.02, round = false } = {}) {
  const n = round ? 14 : 12, inner = [], outer = [];
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * TURN, c = Math.cos(a), s = Math.sin(a);
    const k = round ? 1 : 1 / Math.max(Math.abs(c), Math.abs(s));
    const px = c * Math.min(k, 1.25), pz = s * Math.min(k, 1.25);
    inner.push([x + (px * w) / 2 * 0.8, z + (pz * d) / 2 * 0.8]);
    outer.push([x + px * (w / 2) + c * edge, z + pz * (d / 2) + s * edge]);
  }
  mark(inner, 1 - dark, y, shadows);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; mark([inner[i], outer[i], outer[j], inner[j]], [1 - dark, 1, 1, 1 - dark], y, shadows); }
}
export function disc(x, z, r, t, y = 0.01, sides = 28, rz = r) {
  mark(Array.from({ length: sides }, (_, i) => [x + Math.cos((i / sides) * TURN) * r, z + Math.sin((i / sides) * TURN) * rz]), t, y);
}
export function ring(x, z, r0, r1, t, y = 0.012, sides = 28, squash = 1) {
  const p = (r, i) => [x + Math.cos((i / sides) * TURN) * r, z + Math.sin((i / sides) * TURN) * r * squash];
  for (let i = 0; i < sides; i++) mark([p(r0, i), p(r1, i), p(r1, i + 1), p(r0, i + 1)], t, y);
}
// A strip along some points, for paths and roads. Cut into short pieces so that it fades.
export function strip(points, width, t, y = 0.01, longest = 5) {
  const fine = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / longest));
    for (let k = 1; k <= n; k++) fine.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  const sides = fine.map((p, i) => {
    const a = fine[Math.max(i - 1, 0)], b = fine[Math.min(i + 1, fine.length - 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const w = (typeof width === "function" ? width(i / (fine.length - 1)) : width) / 2;
    const nx = ((b[1] - a[1]) / l) * w, nz = (-(b[0] - a[0]) / l) * w;
    return [[p[0] + nx, p[1] + nz], [p[0] - nx, p[1] - nz]];
  });
  for (let i = 1; i < sides.length; i++) mark([sides[i - 1][0], sides[i - 1][1], sides[i][1], sides[i][0]], t, y);
}
