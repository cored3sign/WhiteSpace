// The offices and the homes. The artist stands at 0,0 facing -Z. Each room is a list of
// walls and furniture, and says how far the player may walk: [half width, half depth].
import { rand, leaves, chance, pick, count, TURN, HALF, inside, put, paint, painted, face, sheet, box, boxes, soft, lathe, tube, pipe, blob, cut, mark, shadow, disc, ring } from "./shapes.mjs";

const METAL = 0.7, WOOD = 0.86, DARK = 0.6;

// ---------------------------------------------------------------- the room
// A wall along local X that faces +Z, with openings [centre, width, sill, height]. Those
// that reach the floor are doorways, with a door when `door` is set.
function wall(x, z, yaw, length, height, holes = [], { bars = 1, panels = false } = {}) {
  const t = 0.16;
  put(x, z, yaw, () => {
    const part = (a, b, y, h) => { if (b - a > 0.001) box((a + b) / 2, y, 0, b - a, h, t, { skip: "b" }); };
    const skirting = (a, b) => { if (b - a > 0.01) { painted(1, () => box((a + b) / 2, 0, 0.09, b - a, 0.12, 0.03)); mark([[a, 0.1], [b, 0.1], [b, 0.42], [a, 0.42]], [0.88, 0.88, 1, 1], 0.008); } };
    let from = -length / 2; paint(0.97);
    for (const [c, w, sill, h, door] of [...holes].sort((a, b) => a[0] - b[0])) {
      const a = c - w / 2, b = c + w / 2;
      part(from, a, 0, height); part(a, b, sill + h, height - sill - h); if (sill > 0) part(a, b, 0, sill);
      skirting(from, sill > 0 ? b : a);
      painted(1, () => { // the frame
        const f = (fx, y, w2, h2) => box(fx, y, 0.03, w2, h2, t + 0.05, { skip: "" });
        f(a - 0.03, sill, 0.07, h); f(b + 0.03, sill, 0.07, h); f(c, sill + h, w + 0.15, 0.08);
        if (sill > 0) { box(c, sill - 0.04, 0.08, w + 0.24, 0.05, t + 0.16, { skip: "" }); const n = Math.max(1, Math.round(w / 0.85)); for (let i = 1; i < n; i++) box(a + (w * i) / n, sill, 0, 0.045, h, 0.05, { skip: "" }); for (let i = 1; i <= bars; i++) box(c, sill + (h * i) / (bars + 1), 0, w, 0.04, 0.045, { skip: "" }); }
      });
      if (door) { paint(0.92); box(c, 0, -0.03, w - 0.04, h - 0.02, 0.05); for (const [y, dh] of [[0.25, 0.75], [1.15, 0.8]]) for (const s of [-1, 1]) painted(0.82, () => { box(c + s * w * 0.22, y, 0, w * 0.34, dh, 0.004, { skip: "" }); painted(0.95, () => box(c + s * w * 0.22, y + 0.025, 0.002, w * 0.34 - 0.05, dh - 0.05, 0.006, { skip: "" })); }); paint(METAL); inside({ x: c + w * 0.4, y: 1.02, pitch: HALF }, () => lathe(0, 0, 0, [[0.02, 0], [0.02, 0.04], [0.035, 0.06], [0.03, 0.085], [0, 0.09]], 8)); paint(0.97); }
      from = b;
    }
    part(from, length / 2, 0, height); skirting(from, length / 2);
    if (panels) { paint(0.84); for (let px = -length / 2 + 0.6; px < length / 2 - 0.3; px += 0.6) if (!holes.some(([c, w]) => Math.abs(px - c) < w / 2 + 0.08)) box(px, 0.12, t / 2 + 0.003, 0.012, 0.92, 0.008); paint(1); let a = -length / 2; for (const [c, w, sill] of [...holes, [length / 2, 0, 0]].sort((p, q) => p[0] - q[0])) { if (sill < 1.04) { const b = c - w / 2; if (b - a > 0.05) box((a + b) / 2, 1.04, t / 2 + 0.01, b - a, 0.05, 0.05, { skip: "" }); a = c + w / 2; } } }
  });
}
// Four walls, each with its own openings: ahead, behind, left, right.
function room(W, D, H, { ahead = [], behind = [], left = [], right = [], ...look } = {}) {
  wall(0, -D / 2, 0, W, H, ahead, look); wall(0, D / 2, Math.PI, W, H, behind, look); wall(-W / 2, 0, HALF, D, H, left, look); wall(W / 2, 0, -HALF, D, H, right, look);
  return [W / 2 - 0.6, D / 2 - 0.6];
}

// ---------------------------------------------------------------- small things
function plant(x, z, s = 1, kind = "leafy") {
  put(x, z, rand(0, TURN), () => {
    shadow(0.6, 0.6, { round: true, dark: 0.22 }); paint(0.94); lathe(0, 0, 0, [[0.14, 0], [0.2, 0.36], [0.215, 0.36], [0.215, 0.41], [0.18, 0.41], [0.17, 0.36], [0, 0.35]], 14);
    const leaf = (a, out, h, w, droop) => { const c = Math.cos(a), n = Math.sin(a), at = (d, y, k) => [c * d - n * k, 0.36 + y, n * d + c * k]; const rows = [[0.02, 0.05, 0.01], [out * 0.45, h * 0.62, w], [out * 0.8, h, w * 0.85], [out, h - droop, 0.004]].map(([d, y, k]) => [at(d, y, -k), at(d, y - 0.02, 0), at(d, y, k)]); sheet(rows, { solid: false }); sheet(rows.map((r) => [...r].reverse()), { solid: false }); };
    if (kind === "leafy") count(13, (i) => { paint(rand(0.76, 0.9)); leaf(i * 2.4 + rand(-0.2, 0.2), rand(0.28, 0.6), rand(0.4, 1.05), rand(0.05, 0.09), rand(0.04, 0.16)); });
    if (kind === "palm") { painted(0.72, () => pipe([[0, 0.3, 0], [0.03, 0.8, 0], [0, 1.2, 0.02]], [0.04, 0.03, 0.025], 6)); inside({ y: 0.8 }, () => count(12, (i) => { paint(rand(0.78, 0.9)); leaf(i * 2.4, rand(0.45, 0.72), rand(0.2, 0.62), 0.045, rand(0.14, 0.3)); })); }
    if (kind === "tree") { painted(0.7, () => { pipe([[0, 0.3, 0], [0.02, 0.9, 0], [-0.02, 1.35, 0]], 0.022, 6); }); const balls = Array.from({ length: 6 }, (_, i) => [Math.cos(i * 2.4) * 0.17, 1.42 + (i % 3) * 0.16, Math.sin(i * 2.4) * 0.17, 0.2, 0.18, 0.2]); for (const b of balls) { paint(rand(0.86, 0.94)); blob(...b, { under: 0.8, lump: 0.1 }); } paint(0.95); leaves(balls, 230, 0.1); }
    if (kind === "snake") count(11, (i) => { paint(rand(0.76, 0.88)); leaf(i * 2.4, rand(0.05, 0.16), rand(0.5, 0.95), 0.035, -0.12); });
  }, s);
}
function mug(x, y, z) { paint(0.94); lathe(x, y, z, [[0.036, 0], [0.04, 0.09], [0.034, 0.09], [0.032, 0.02], [0, 0.02]], 10); pipe([[x + 0.038, y + 0.075, z], [x + 0.066, y + 0.06, z], [x + 0.06, y + 0.03, z], [x + 0.037, y + 0.02, z]], 0.006, 4); }
const picture = (x, y, z, yaw, w, h, art = 0) => inside({ x, y, z, yaw }, () => {
  paint(0.68); boxes([0, -h / 2 - 0.03, 0, w + 0.06, 0.03, 0.04], [0, h / 2, 0, w + 0.06, 0.03, 0.04], [-w / 2 - 0.015, -h / 2, 0, 0.03, h, 0.04], [w / 2 + 0.015, -h / 2, 0, 0.03, h, 0.04]); paint(1); box(0, -h / 2, 0, w, h, 0.012, { skip: "" });
  const spot = (px, py, r, t, q = r) => { paint(t); face(Array.from({ length: 14 }, (_, i) => [px + Math.cos((i / 14) * TURN) * r, py + Math.sin((i / 14) * TURN) * q, 0.008 + t * 0.004])); };
  const area = (pts, t) => { paint(t); face(pts.map(([a, b]) => [a * w * 0.38, b * h * 0.38, 0.0165 - t * 0.006])); };
  if (art === 0) { spot(w * 0.14, h * 0.17, Math.min(w, h) * 0.11, 0.8); area([[-1, -1], [1, -1], [0.35, 0.3], [-0.2, -0.2]], 0.74); area([[-1, -1], [0.3, -1], [-0.45, 0.55]], 0.84); }
  if (art === 1) { spot(-w * 0.1, h * 0.05, Math.min(w, h) * 0.22, 0.76); spot(w * 0.13, -h * 0.12, Math.min(w, h) * 0.15, 0.88); }
  if (art === 2) for (let i = 0; i < 4; i++) area([[-1, -1 + i * 0.5], [1, -1 + i * 0.5], [1, -0.68 + i * 0.5], [-1, -0.68 + i * 0.5]], [0.7, 0.86, 0.78, 0.92][i]);
});
function pendant(x, z, y = 2.2, kind = "cone") {
  paint(DARK); pipe([[x, y + 0.24, z], [x, y + 1.6, z]], 0.007, 4);
  if (kind === "cone") { paint(0.88); lathe(x, y, z, [[0.27, 0], [0.24, 0.05], [0.07, 0.2], [0.05, 0.28], [0, 0.29]], 18); painted(0.74, () => lathe(x, y, z, [[0, 0.2], [0.265, 0.002]], 18)); paint(1); blob(x, y + 0.04, z, 0.055, 0.06, 0.055, { lump: 0 }); }
  if (kind === "globe") { paint(1); blob(x, y + 0.14, z, 0.17, 0.17, 0.17, { lump: 0, level: 2 }); }
  if (kind === "bar") { paint(0.9); box(x, y + 0.2, z, 1.4, 0.07, 0.14, { skip: "" }); painted(1, () => box(x, y + 0.19, z, 1.34, 0.01, 0.1, { skip: "t" })); }
  if (kind === "paper") { paint(0.99); lathe(x, y, z, [[0.1, 0], [0.24, 0.07], [0.31, 0.2], [0.24, 0.35], [0.09, 0.42]], 18); paint(0.86); for (const [h, r] of [[0.07, 0.243], [0.2, 0.313], [0.35, 0.243]]) lathe(x, y + h, z, [[r, 0], [r, 0.008]], 18); }
}
function floorLamp(x, z, arc = false, yaw = 0) {
  put(x, z, yaw, () => {
    shadow(0.4, 0.4, { round: true }); paint(METAL); lathe(0, 0, 0, [[0.16, 0], [0.16, 0.02], [0.02, 0.04]], 16);
    if (arc) { pipe([[0, 0.02, 0], [0, 1.3, 0], [0.12, 1.75, 0], [0.45, 2.02, 0], [0.85, 2.0, 0], [1.05, 1.82, 0]], 0.014, 6); paint(0.97); lathe(1.05, 1.6, 0, [[0.2, 0], [0.17, 0.12], [0.06, 0.22], [0, 0.23]], 16); }
    else { pipe([[0, 0.02, 0], [0, 1.35, 0]], 0.013, 6); paint(0.99); lathe(0, 1.32, 0, [[0.22, 0], [0.15, 0.3]], 18); painted(0.86, () => lathe(0, 1.32, 0, [[0.15, 0.298], [0.218, 0]], 18)); }
  });
}
function tableLamp(x, y, z) { paint(0.86); lathe(x, y, z, [[0.07, 0], [0.09, 0.05], [0.07, 0.16], [0.02, 0.22], [0.015, 0.28]], 12); paint(1); lathe(x, y + 0.25, z, [[0.16, 0], [0.11, 0.2]], 16); painted(0.88, () => lathe(x, y + 0.25, z, [[0.11, 0.198], [0.158, 0]], 16)); }
function vase(x, y, z, stems = 5) { paint(0.92); lathe(x, y, z, [[0.045, 0], [0.075, 0.07], [0.06, 0.16], [0.03, 0.2], [0.038, 0.23]], 12); count(stems, (i) => { const a = i * 2.4, d = rand(0.05, 0.14), h = rand(0.36, 0.52); paint(0.76); pipe([[x, y + 0.18, z], [x + Math.cos(a) * d * 0.5, y + h * 0.7, z + Math.sin(a) * d * 0.5], [x + Math.cos(a) * d, y + h, z + Math.sin(a) * d]], 0.005, 3); paint(0.98); blob(x + Math.cos(a) * d, y + h, z + Math.sin(a) * d, 0.042, 0.034, 0.042, { lump: 0.15 }); }); }
function rug(x, z, w, d, yaw = 0) { put(x, z, yaw, () => { const r = (k, t, y) => mark([[-w / 2 + k, -d / 2 + k], [w / 2 - k, -d / 2 + k], [w / 2 - k, d / 2 - k], [-w / 2 + k, d / 2 - k]], t, y); r(0, 0.86, 0.006); r(0.1, 0.95, 0.008); r(0.2, 0.89, 0.01); r(0.24, 0.95, 0.012); }); }
function roundRug(x, z, r) { disc(x, z, r, 0.88, 0.004, 44); disc(x, z, r - 0.07, 0.96, 0.006, 44); ring(x, z, r - 0.32, r - 0.26, 0.9, 0.008, 44); ring(x, z, r - 0.44, r - 0.42, 0.9, 0.008, 44); }
function books(x, y, z, room2, h = 0.3) { // standing in a row from x, with gaps and a few leaning
  for (let px = x; px < x + room2 - 0.05; ) {
    if (chance(0.08)) { px += rand(0.08, 0.2); continue; }
    if (chance(0.07) && px + 0.26 < x + room2) { count(3, (i) => { paint(pick([0.7, 0.82, 0.94])); box(px + 0.12, y + i * 0.035, z, 0.22 - i * 0.02, 0.033, 0.17); }); px += 0.27; continue; }
    const t = rand(0.022, 0.05), hh = h * rand(0.7, 0.97); paint(pick([0.64, 0.72, 0.8, 0.88, 0.96, 1])); box(px + t / 2, y, z + rand(-0.012, 0.012), t * 0.94, hh, 0.19); px += t;
  }
}
function shelves(x, z, yaw, w = 1.8, h = 2.1, rows = 5, { open = false, full = 0.85 } = {}) {
  put(x, z, yaw, () => {
    shadow(w, 0.34, { dark: 0.24 }); paint(0.9); const step = (h - 0.08) / rows, cols = Math.max(1, Math.round(w / 0.95)), cw = w / cols;
    if (!open) { painted(0.76, () => box(0, 0.06, -0.15, w, h - 0.06, 0.02)); boxes([0, 0, 0, w, 0.06, 0.3]); }
    for (let c = 0; c <= cols; c++) box(-w / 2 + c * cw, 0, 0, 0.028, h, 0.31); for (let r = 0; r <= rows; r++) box(0, 0.04 + r * step, 0, w, 0.026, 0.315, { skip: "" });
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x0 = -w / 2 + c * cw + 0.03, y = 0.066 + r * step, q = cw - 0.06;
      if (chance(full)) books(x0, y, 0.01, chance(0.4) ? q * 0.55 : q, step - 0.06);
      else { const k = rand(); if (k < 0.35) vase(x0 + q / 2, y, 0, 0); else if (k < 0.7) { paint(0.84); box(x0 + q / 2, y, 0, q * 0.7, step * 0.55, 0.24); } else { paint(0.8); blob(x0 + q / 2, y + 0.1, 0, 0.1, 0.1, 0.1, { lump: 0, level: 2 }); } }
    }
  });
}
function clock(x, y, z, yaw) { inside({ x, y, z, yaw }, () => inside({ pitch: HALF }, () => { paint(DARK); lathe(0, 0, 0, [[0.17, 0], [0.17, 0.03], [0.155, 0.035]], 24); paint(1); lathe(0, 0, 0, [[0.155, 0.025], [0, 0.026]], 24); paint(0.55); inside({ yaw: 2.6 }, () => box(0, 0.03, 0.04, 0.014, 0.004, 0.09)); inside({ yaw: 4.6 }, () => box(0, 0.032, 0.055, 0.01, 0.004, 0.13)); })); }

// ---------------------------------------------------------------- seats
function officeChair(x, z, yaw, arms = true) {
  put(x, z, yaw, () => {
    shadow(0.6, 0.6, { round: true, dark: 0.22 }); paint(DARK);
    count(5, (i) => { const a = (i / 5) * TURN + 0.3, c = Math.cos(a), n = Math.sin(a); pipe([[c * 0.03, 0.12, n * 0.03], [c * 0.17, 0.1, n * 0.17], [c * 0.3, 0.075, n * 0.3]], [0.026, 0.02, 0.016], 5); blob(c * 0.3, 0.032, n * 0.3, 0.03, 0.032, 0.03, { lump: 0, level: 0 }); });
    lathe(0, 0.1, 0, [[0.04, 0], [0.04, 0.12], [0.022, 0.13], [0.022, 0.3], [0.1, 0.33]], 8);
    paint(0.76); soft(0, 0.43, 0.01, 0.5, 0.085, 0.48, 0.04);
    pipe([[0, 0.43, -0.16], [0, 0.45, -0.29], [0, 0.62, -0.3]], 0.022, 5);
    // The back curves around the sitter
    const row = (y, w, d) => [-1, -0.5, 0, 0.5, 1].map((k) => [k * w, y, d + k * k * 0.05]), back = [row(0.58, 0.17, -0.27), row(0.68, 0.215, -0.265), row(0.86, 0.22, -0.28), row(1.0, 0.2, -0.31), row(1.06, 0.14, -0.33)];
    sheet(back, { solid: false }); sheet(back.map((r) => r.map(([a, b, c]) => [a, b, c - 0.035]).reverse()), { solid: false });
    if (arms) { paint(DARK); for (const s of [-0.27, 0.27]) { pipe([[s * 0.8, 0.45, -0.02], [s, 0.48, -0.03], [s, 0.64, -0.03]], 0.014, 4); soft(s, 0.64, 0.03, 0.055, 0.028, 0.25, 0.012); } }
  });
}
// A shell seat on four wooden legs
function shellChair(x, z, yaw, h = 0.45) {
  put(x, z, yaw, () => {
    shadow(0.46, 0.46, { round: true, dark: 0.18 }); paint(0.74); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) pipe([[a * 0.21, 0, b * 0.21], [a * 0.12, h - 0.02, b * 0.12]], [0.012, 0.018], 5);
    const row = (y, w, d, up) => [-1, -0.55, 0, 0.55, 1].map((k) => [k * w, y + k * k * up, d]), shell = [row(h - 0.01, 0.19, 0.22, 0.015), row(h + 0.01, 0.22, 0.12, 0.04), row(h, 0.225, -0.06, 0.07), row(h + 0.05, 0.215, -0.18, 0.08), row(h + 0.2, 0.2, -0.235, 0.03), row(h + 0.38, 0.165, -0.27, -0.03)];
    paint(0.96); sheet(shell, { solid: false }); paint(0.84); sheet(shell.map((r) => r.map(([a, b, c]) => [a, b - 0.012, c - 0.012]).reverse()), { solid: false });
  });
}
function woodChair(x, z, yaw) {
  put(x, z, yaw, () => {
    shadow(0.46, 0.46, { dark: 0.18 }); paint(WOOD - 0.04); for (const s of [-0.19, 0.19]) { pipe([[s, 0, 0.19], [s, 0.45, 0.18]], 0.017, 5); pipe([[s, 0, -0.21], [s, 0.45, -0.19], [s, 0.92, -0.26]], 0.017, 5); pipe([[s, 0.2, 0.18], [s, 0.2, -0.2]], 0.011, 4); }
    paint(0.95); soft(0, 0.44, 0, 0.44, 0.045, 0.43, 0.02); paint(WOOD - 0.04); for (const y of [0.6, 0.73, 0.86]) sheet([[[-0.19, y, -0.215], [0, y, -0.25], [0.19, y, -0.215]], [[-0.19, y + 0.06, -0.225], [0, y + 0.06, -0.26], [0.19, y + 0.06, -0.225]]], { solid: false }), sheet([[[0.19, y, -0.235], [0, y, -0.27], [-0.19, y, -0.235]], [[0.19, y + 0.06, -0.245], [0, y + 0.06, -0.28], [-0.19, y + 0.06, -0.245]]], { solid: false });
  });
}
function stool(x, z, h = 0.68) { put(x, z, rand(0, 1), () => { shadow(0.36, 0.36, { round: true }); paint(METAL); count(4, (i) => { const a = (i / 4) * TURN; pipe([[Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2], [Math.cos(a) * 0.12, h, Math.sin(a) * 0.12]], 0.012, 4); }); pipe(Array.from({ length: 13 }, (_, i) => [Math.cos((i / 12) * TURN) * 0.175, 0.22, Math.sin((i / 12) * TURN) * 0.175]), 0.008, 4); paint(0.86); lathe(0, h - 0.01, 0, [[0.14, 0], [0.175, 0.02], [0.175, 0.05], [0.15, 0.062], [0, 0.055]], 18); }); }
function cushion(x, y, z, s = 0.42, yaw = 0, tone = 0.88) { inside({ x, y, z, yaw, pitch: -0.32 }, () => { paint(tone); soft(0, 0, 0, s, s * 0.95, 0.15, 0.07); }); }
function sofa(x, z, yaw, w = 2.2, seats = 3, { chaise = false } = {}) {
  put(x, z, yaw, () => {
    shadow(w, 0.95, { dark: 0.26 }); paint(DARK); for (const s of [-1, 1]) for (const d of [-0.34, 0.36]) tube(s * (w / 2 - 0.12), 0, d, 0.018, 0.028, 0.12, 6);
    paint(0.92); soft(0, 0.12, 0, w, 0.24, 0.9, 0.05); soft(0, 0.3, -0.36, w - 0.1, 0.5, 0.2, 0.08); for (const s of [-1, 1]) soft(s * (w / 2 - 0.09), 0.14, 0.01, 0.2, 0.5, 0.92, 0.08);
    const q = (w - 0.4) / seats; count(seats, (i) => { const px = -w / 2 + 0.2 + q * (i + 0.5); paint(0.97); soft(px, 0.34, 0.08, q - 0.015, 0.15, 0.72, 0.05); inside({ x: px, y: 0.47, z: -0.2, pitch: -0.18 }, () => soft(0, 0, 0, q - 0.03, 0.4, 0.17, 0.07)); });
    if (chaise) { paint(0.92); soft(w / 2 - 0.2 - q / 2, 0.12, 0.85, q, 0.24, 0.85, 0.05); paint(0.97); soft(w / 2 - 0.2 - q / 2, 0.34, 0.84, q - 0.015, 0.15, 0.82, 0.05); }
    cushion(-w / 2 + 0.38, 0.5, -0.03, 0.4, 0.35, 0.8); cushion(w / 2 - 0.4, 0.5, -0.02, 0.38, -0.3, 0.86);
  });
}
function armchair(x, z, yaw, wing = false) {
  put(x, z, yaw, () => {
    shadow(0.8, 0.8, { dark: 0.26 }); paint(0.72); for (const a of [-0.31, 0.31]) for (const b of [-0.3, 0.32]) pipe([[a * 1.1, 0, b * 1.1], [a, 0.2, b]], [0.014, 0.022], 5);
    paint(0.9); soft(0, 0.18, 0, 0.78, 0.18, 0.76, 0.05); inside({ y: 0.32, z: -0.32, pitch: -0.14 }, () => soft(0, 0, 0, 0.74, wing ? 0.82 : 0.56, 0.17, 0.07)); for (const s of [-1, 1]) { soft(s * 0.36, 0.26, 0.02, 0.14, 0.34, 0.74, 0.06); if (wing) soft(s * 0.35, 0.6, -0.24, 0.1, 0.42, 0.28, 0.045); }
    paint(0.98); soft(0, 0.34, 0.05, 0.56, 0.14, 0.64, 0.05); cushion(0.04, 0.46, -0.1, 0.36, 0.1, 0.82);
  });
}

// ---------------------------------------------------------------- work
function monitor(x, y, z, yaw = 0, w = 0.62, h = 0.36) { inside({ x, y, z, yaw }, () => { paint(METAL); soft(0, 0, 0, 0.24, 0.014, 0.17, 0.006); pipe([[0, 0.01, -0.03], [0, 0.26, -0.035]], 0.017, 6); paint(0.62); soft(0, 0.13, 0, w, h, 0.03, 0.01); paint(0.92); box(0, 0.143, 0.0165, w - 0.026, h - 0.026, 0.002, { skip: "bk" }); paint(0.74); box(-w * 0.32, 0.17, 0.018, w * 0.2, h - 0.1, 0.002, { skip: "bk" }); for (let i = 0; i < 4; i++) box(w * 0.08 - (i % 2) * 0.03, 0.4 - i * 0.055 + h - 0.36, 0.018, w * 0.42 - (i % 2) * 0.06, 0.014, 0.002, { skip: "bk" }); }); }
function laptop(x, y, z, yaw = 0) { inside({ x, y, z, yaw }, () => { paint(0.84); soft(0, 0, 0, 0.33, 0.016, 0.23, 0.007); painted(0.64, () => box(0, 0.0165, -0.03, 0.29, 0.001, 0.11)); inside({ y: 0.012, z: -0.115, pitch: -0.3 }, () => { soft(0, 0, 0, 0.33, 0.22, 0.01, 0.004); painted(0.68, () => box(0, 0.012, 0.006, 0.31, 0.195, 0.001, { skip: "bk" })); }); }); }
function desk(x, z, yaw, { w = 1.6, kind = "desk", chair = true, busy = true } = {}) {
  put(x, z, yaw, () => {
    const h = 0.74; shadow(w, 0.75, { dark: 0.18 }); paint(0.97); soft(0, h - 0.035, 0, w, 0.035, 0.76, 0.012); paint(METAL);
    for (const s of [-1, 1]) { const a = s * (w / 2 - 0.08); if (kind === "trestle") for (const d of [-0.3, 0.3]) pipe([[a + s * 0.03, 0, d], [a - s * 0.03, h - 0.035, d * 0.5]], 0.018, 5); else { box(a, 0.03, 0, 0.05, h - 0.065, 0.07, { skip: "" }); soft(a, 0, 0, 0.07, 0.035, 0.68, 0.012); } }
    if (kind !== "trestle") { box(0, h - 0.12, -0.02, w - 0.2, 0.06, 0.04, { skip: "" }); paint(0.9); soft(w / 2 - 0.33, 0.04, 0.02, 0.4, 0.55, 0.56, 0.015); paint(0.68); for (const y of [0.2, 0.37]) box(w / 2 - 0.33, y, 0.301, 0.4, 0.006, 0.002, { skip: "" }); for (const y of [0.14, 0.3, 0.48]) box(w / 2 - 0.33, y, 0.305, 0.12, 0.012, 0.012, { skip: "" }); }
    if (busy) {
      const two = w > 1.5 && chance(0.4); if (two) { monitor(-0.33, h, -0.18, 0.16); monitor(0.33, h, -0.18, -0.16); } else monitor(rand(-0.08, 0.08), h, -0.18, 0, 0.7, 0.4);
      paint(0.88); soft(0, h, 0.14, 0.42, 0.018, 0.13, 0.007); paint(0.72); for (let r = 0; r < 4; r++) box(0, h + 0.018, 0.099 + r * 0.027, 0.39 - (r === 3 ? 0.1 : 0), 0.004, 0.019); paint(0.84); blob(0.31, h + 0.014, 0.15, 0.03, 0.02, 0.05, { lump: 0, level: 1 });
      if (chance(0.7)) mug(-0.42, h, 0.12); paint(1); inside({ x: w / 2 - 0.26, y: h, z: 0.1, yaw: rand(-0.4, 0.3) }, () => { box(0, 0, 0, 0.21, 0.02, 0.297); painted(0.8, () => box(0.02, 0.02, 0.01, 0.15, 0.012, 0.21)); });
      if (chance(0.55)) { paint(METAL); lathe(-w / 2 + 0.17, h, -0.2, [[0.075, 0], [0.075, 0.015], [0.01, 0.02]], 12); pipe([[-w / 2 + 0.17, h + 0.01, -0.2], [-w / 2 + 0.1, h + 0.26, -0.22], [-w / 2 + 0.3, h + 0.43, -0.12]], 0.008, 4); inside({ x: -w / 2 + 0.32, y: h + 0.36, z: -0.11 }, () => lathe(0, 0, 0, [[0.07, 0], [0.03, 0.08], [0, 0.09]], 12)); }
      else { paint(0.9); lathe(-w / 2 + 0.2, h, -0.22, [[0.045, 0], [0.055, 0.09], [0, 0.085]], 10); paint(0.8); count(5, (i) => blob(-w / 2 + 0.2 + Math.cos(i * 2.4) * 0.04, h + 0.13 + (i % 2) * 0.04, -0.22 + Math.sin(i * 2.4) * 0.04, 0.045, 0.05, 0.045, { level: 0, lump: 0.2 })); }
    } else laptop(0, h, 0.05, 0.1);
    if (chair) officeChair(rand(-0.12, 0.12), rand(0.62, 0.78), Math.PI + rand(-0.5, 0.5));
  });
}
function meetingTable(x, z, yaw, w, d, each, { chairs = "office", round = false } = {}) {
  put(x, z, yaw, () => {
    shadow(w, d, { dark: 0.16, edge: 0.4, round }); 
    if (round) { paint(0.97); lathe(0, 0.71, 0, [[w / 2 - 0.02, 0], [w / 2, 0.02], [w / 2 - 0.01, 0.035], [0, 0.035]], 32); paint(METAL); lathe(0, 0, 0, [[0.36, 0], [0.34, 0.03], [0.06, 0.08], [0.05, 0.71]], 18); }
    else { paint(0.97); soft(0, 0.71, 0, w, 0.04, d, 0.015); paint(METAL); for (const s of [-1, 1]) { pipe([[-w * 0.3, 0.02, s * (d / 2 - 0.4)], [-w * 0.18, 0.7, s * (d / 2 - 0.4)], [w * 0.18, 0.7, s * (d / 2 - 0.4)], [w * 0.3, 0.02, s * (d / 2 - 0.4)]], 0.024, 5); } }
    const seat = chairs === "office" ? officeChair : chairs === "shell" ? shellChair : woodChair;
    if (round) count(each, (i) => { const a = (i / each) * TURN + 0.4; seat(Math.cos(a) * (w / 2 + 0.24), Math.sin(a) * (w / 2 + 0.24), -a - HALF + rand(-0.15, 0.15)); });
    else count(each, (i) => { const p = (i - (each - 1) / 2) * (d / each); seat(-w / 2 - 0.22, p, HALF + rand(-0.2, 0.2)); seat(w / 2 + 0.22, p, -HALF + rand(-0.2, 0.2)); });
  });
}
function whiteboard(x, z, yaw, wheels = true, w = 2) {
  put(x, z, yaw, () => {
    if (wheels) { shadow(w, 0.4, { dark: 0.14 }); paint(METAL); for (const s of [-1, 1]) { pipe([[s * w / 2, 0.06, 0], [s * w / 2, 1.95, 0]], 0.018, 5); pipe([[s * w / 2, 0.07, -0.28], [s * w / 2, 0.1, 0], [s * w / 2, 0.07, 0.28]], 0.018, 5); for (const d of [-0.28, 0.28]) blob(s * w / 2, 0.035, d, 0.022, 0.035, 0.035, { lump: 0 }); } }
    paint(METAL); boxes([0, 0.84, 0, w, 0.03, 0.04], [0, 1.95, 0, w, 0.03, 0.04]); box(0, 0.82, 0.06, w * 0.5, 0.015, 0.09, { skip: "" }); paint(1); box(0, 0.87, 0, w - 0.02, 1.08, 0.022, { skip: "" });
    paint(0.62); const pen = (pts) => pipe(pts.map(([a, b]) => [a, b, 0.013]), 0.007, 3); pen([[-0.8, 1.7], [-0.45, 1.72], [-0.44, 1.5], [-0.8, 1.49], [-0.8, 1.7]]); pen([[-0.42, 1.6], [-0.16, 1.6], [-0.22, 1.64]]); pen(Array.from({ length: 17 }, (_, i) => [0.02 + Math.cos((i / 16) * TURN) * 0.14, 1.6 + Math.sin((i / 16) * TURN) * 0.12])); pen([[0.2, 1.56], [0.44, 1.36], [0.36, 1.38]]); for (let i = 0; i < 4; i++) pen([[-0.8, 1.28 - i * 0.09], [-0.7 + rand(0.2, 0.6), 1.28 - i * 0.09]]); paint(0.84); for (const [a, b] of [[0.55, 1.7], [0.68, 1.68], [0.56, 1.56], [0.7, 1.53]]) box(a, b, 0.014, 0.1, 0.1, 0.004, { skip: "" });
  });
}
function cooler(x, z, yaw) { put(x, z, yaw, () => { shadow(0.34, 0.34); paint(0.97); soft(0, 0, 0, 0.32, 0.98, 0.32, 0.03); painted(0.64, () => box(0, 0.66, 0.155, 0.22, 0.2, 0.012, { skip: "" })); painted(0.9, () => { for (const s of [-0.05, 0.05]) box(s, 0.79, 0.175, 0.03, 0.035, 0.04, { skip: "" }); }); paint(0.86); lathe(0, 0.98, 0, [[0.06, 0], [0.13, 0.07], [0.135, 0.12], [0.125, 0.14], [0.135, 0.16], [0.135, 0.34], [0.1, 0.38], [0, 0.39]], 16); }); }
function printer(x, z, yaw) { put(x, z, yaw, () => { shadow(0.95, 0.5); paint(0.93); soft(0, 0, 0, 1, 0.7, 0.48, 0.02); paint(0.7); box(0, 0.05, 0.243, 0.006, 0.6, 0.002, { skip: "" }); for (const s of [-0.05, 0.05]) box(s, 0.34, 0.25, 0.015, 0.12, 0.015, { skip: "" }); paint(0.98); soft(0, 0.7, 0, 0.56, 0.3, 0.42, 0.04); paint(0.64); box(0, 0.79, 0.21, 0.4, 0.05, 0.006, { skip: "" }); box(0.17, 0.96, 0.17, 0.14, 0.045, 0.06, { skip: "" }); paint(1); inside({ y: 0.79, z: 0.27, pitch: 0.16 }, () => box(0, 0, 0, 0.24, 0.008, 0.2, { skip: "" })); }); }
function screen(x, z, w, d, h = 1.35, tone = 0.9) { shadow(w, d, { x, z, dark: 0.18, edge: 0.16 }); paint(tone); soft(x, 0.04, z, w, h - 0.04, d, 0.02); paint(0.72); box(x, h - 0.01, z, w + 0.01, 0.025, d + 0.01, { skip: "" }); }
// Glass in thin frames, from a to b
function glassWall(x, z, yaw, w, h, door = null) {
  put(x, z, yaw, () => { paint(0.66); boxes([0, 0, 0, w, 0.05, 0.05], [0, h - 0.05, 0, w, 0.05, 0.05]); if (door !== null) { boxes([door, 2.1, 0, 0.95, 0.04, 0.04]); painted(0.6, () => pipe([[door + 0.36, 0.8, 0.05], [door + 0.36, 1.3, 0.05]], 0.012, 5)); } const n = Math.round(w / 1.1); for (let i = 0; i <= n; i++) box(-w / 2 + (i * w) / n, 0, 0, 0.04, h, 0.045); paint(0.95); box(0, 1.15, 0, w, 0.12, 0.008, { skip: "" }); });
}
function kitchenette(x, z, yaw, w = 2.6) {
  put(x, z, yaw, () => {
    shadow(w, 0.62); paint(0.95); box(0, 0.08, 0, w, 0.8, 0.6); painted(0.66, () => box(0, 0, -0.03, w, 0.08, 0.52)); painted(0.84, () => soft(0, 0.88, 0.01, w + 0.04, 0.04, 0.65, 0.01)); const n = Math.round(w / 0.55); paint(0.72); for (let i = 1; i < n; i++) box(-w / 2 + (i * w) / n, 0.1, 0.302, 0.008, 0.76, 0.002, { skip: "" }); for (let i = 0; i < n; i++) box(-w / 2 + ((i + 0.5) * w) / n, 0.78, 0.31, 0.16, 0.014, 0.018, { skip: "" });
    paint(0.91); box(0, 1.5, -0.12, w, 0.7, 0.34, { skip: "" }); paint(0.72); for (let i = 1; i < n; i++) box(-w / 2 + (i * w) / n, 1.5, 0.052, 0.008, 0.7, 0.002, { skip: "" });
    paint(0.7); box(-w * 0.22, 0.915, 0, 0.5, 0.01, 0.38, { skip: "b" }); paint(METAL); pipe([[-w * 0.22, 0.92, -0.22], [-w * 0.22, 1.2, -0.22], [-w * 0.22, 1.25, -0.12], [-w * 0.22, 1.16, -0.05]], 0.012, 5);
    paint(0.68); soft(w * 0.28, 0.92, -0.08, 0.26, 0.36, 0.34, 0.02); paint(0.9); box(w * 0.28, 1.08, 0.095, 0.18, 0.12, 0.01, { skip: "" }); mug(w * 0.28, 0.93, 0.16); for (let i = 0; i < 4; i++) mug(w * 0.05 + (i % 2) * 0.1, 0.92, -0.05 + Math.floor(i / 2) * 0.1);
  });
}
function pingPong(x, z, yaw) { put(x, z, yaw, () => { shadow(2.6, 1.45, { dark: 0.15, edge: 0.35 }); paint(0.78); box(0, 0.73, 0, 2.74, 0.03, 1.525, { skip: "" }); paint(1); for (const s of [-1, 1]) { box(0, 0.76, s * 0.752, 2.74, 0.003, 0.02); box(s * 1.36, 0.76, 0, 0.02, 0.003, 1.52); } box(0, 0.76, 0, 2.74, 0.003, 0.008); paint(DARK); for (const a of [-1.05, 1.05]) for (const b of [-0.6, 0.6]) box(a, 0, b, 0.05, 0.73, 0.05); paint(0.93); box(0, 0.77, 0, 0.012, 0.15, 1.7, { skip: "" }); paint(0.62); for (const [a, b] of [[0.7, 0.3], [-0.8, -0.2]]) { inside({ y: 0.765 }, () => lathe(a, 0, b, [[0.075, 0], [0.075, 0.012], [0, 0.013]], 14)); box(a + 0.11, 0.763, b, 0.1, 0.018, 0.026); } paint(1); blob(0.45, 0.782, -0.2, 0.02, 0.02, 0.02, { lump: 0 }); }); }
function beanBag(x, z, s = 1) { put(x, z, rand(0, TURN), () => { shadow(0.8, 0.8, { round: true, dark: 0.26 }); paint(0.88); lathe(0, 0, 0, [[0.36, 0], [0.45, 0.1], [0.44, 0.24], [0.33, 0.42], [0.2, 0.58], [0.1, 0.68], [0, 0.7]], 16); }, s); }
function coffeeTable(x, z, yaw, w = 1.1, d = 0.6, round = false) { put(x, z, yaw, () => { shadow(w, d, { round, dark: 0.2 }); paint(0.9); if (round) lathe(0, 0.36, 0, [[w / 2, 0], [w / 2, 0.035], [0, 0.035]], 28); else soft(0, 0.36, 0, w, 0.035, d, 0.012); paint(0.7); for (const a of [-1, 1]) for (const b of [-1, 1]) pipe([[a * w * (round ? 0.34 : 0.44), 0, b * d * (round ? 0.34 : 0.4)], [a * w * (round ? 0.25 : 0.4), 0.36, b * d * (round ? 0.25 : 0.34)]], 0.014, 5); paint(0.72); inside({ x: -w * 0.18, y: 0.395, yaw: 0.3 }, () => { box(0, 0, 0, 0.26, 0.03, 0.19); painted(0.96, () => box(0.01, 0.03, 0, 0.23, 0.025, 0.17)); }); mug(w * 0.2, 0.395, 0.08); }); }

const officeRoom = (W, D, open, look) => room(W, D, 3.1, { bars: 0, ...open, ...look });
export const office = [
  // 1. An open floor by the windows, with a meeting table
  () => {
    const size = officeRoom(13, 11, { ahead: [[-4.4, 2.6, 0.9, 1.6], [-1.3, 2.6, 0.9, 1.6], [1.8, 2.6, 0.9, 1.6], [4.9, 2.4, 0.9, 1.6]], behind: [[-4.2, 1.0, 0, 2.15, true]], right: [[2.5, 2.2, 0.9, 1.6]] });
    desk(-4.7, -3.7, 0); desk(-2.6, -4.3, 0); desk(2.6, -4.3, 0); desk(4.7, -3.7, 0); desk(-5.6, -0.8, HALF); desk(-5.6, 1.6, HALF);
    meetingTable(4.6, 1.9, 0, 1.4, 2.9, 3); whiteboard(-1.6, 4.5, Math.PI); printer(1.4, 5.0, Math.PI); cooler(-6.1, 3.7, HALF); shelves(-3.9, 5.2, Math.PI, 1.9, 1.9, 4);
    plant(-5.9, -4.9, 1.1); plant(5.9, -4.9, 1.2, "tree"); plant(5.9, 4.8, 1.1, "palm"); plant(0.05, -5, 0.9, "snake"); clock(-6.4, 2.3, 0.4, HALF); picture(0.2, 1.75, 5.4, Math.PI, 0.9, 0.65, 1);
    for (const x of [-4, 0, 4]) for (const z of [-2.8, 2.4]) pendant(x, z, 2.35, "bar"); return size;
  },
  // 2. A studio in an old workshop: long tables, tall windows, bare pipes
  () => {
    const size = officeRoom(14, 11, { ahead: [[-5, 1.9, 0.6, 2.2], [-2.5, 1.9, 0.6, 2.2], [0, 1.9, 0.6, 2.2], [2.5, 1.9, 0.6, 2.2], [5, 1.9, 0.6, 2.2]], left: [[-2.6, 1.9, 0.6, 2.2], [0, 1.9, 0.6, 2.2]], behind: [[3.6, 1.1, 0, 2.2, true]] }, { bars: 3 });
    for (const s of [-1, 1]) { desk(s * 4.5, -3.6, 0, { w: 1.9, kind: "trestle" }); desk(s * 5.9, 0, s * -HALF, { w: 1.9, kind: "trestle" }); } desk(-1.1, -4.4, 0, { w: 1.7, kind: "trestle" }); desk(1.6, -4.4, 0, { w: 1.7, kind: "trestle", busy: false });
    paint(0.8); for (const [y, z, r] of [[2.86, -5.2, 0.07], [2.68, -5.24, 0.045]]) pipe([[-7, y, z], [7, y, z]], r, 8); pipe([[6.8, 0, -5.24], [6.8, 3.05, -5.24]], 0.055, 8);
    paint(0.9); for (const x of [-3.5, 3.5]) { lathe(x, 0, 3.4, [[0.2, 0], [0.2, 0.2], [0.13, 0.28], [0.12, 2.75], [0.22, 2.95], [0.22, 3.1], [0, 3.1]], 14); shadow(0.4, 0.4, { x, z: 3.4, round: true }); }
    sofa(-4.9, 4.55, Math.PI, 2.1, 3); coffeeTable(-4.9, 3.4, 0); armchair(-6.1, 2.9, 1.7); whiteboard(1, 5.35, Math.PI, false, 2.6); kitchenette(4.9, 5.05, Math.PI, 2.2); bike(-1.9, 5.15, HALF); shelves(6.75, 2.9, -HALF, 1.9, 2.2, 5, { open: true, full: 0.6 }); plant(-6.4, -4.8, 1.3, "palm"); plant(6.2, -4.7, 1.1, "tree"); plant(6.5, 4.6, 0.9);
    for (const x of [-4.4, -1.5, 1.5, 4.4]) pendant(x, -3.2, 2.15, "cone"); pendant(-4.9, 3.4, 2.1, "cone"); return size;
  },
  // 3. Desks between low screens, with a glass meeting room
  () => {
    const size = officeRoom(13, 12, { ahead: [[-3.9, 4.2, 0.9, 1.7], [3.9, 4.2, 0.9, 1.7]], right: [[-3.4, 2.4, 0.9, 1.7]], behind: [[0, 1.6, 0, 2.2]] });
    for (const s of [-1, 1]) { screen(s * 4.1, -3.05, 0.06, 2.0); screen(s * 4.1, -4.1, 4.2, 0.06); for (const k of [-1, 1]) { desk(s * 4.1 + k * 1.05, -3.65, 0, { w: 1.7 }); } screen(s * 4.1, -5.0, 0.06, 1.6); }
    for (const z of [0, 2.4]) { desk(-5.4, z, HALF, { w: 1.7 }); screen(-5.3, z + 1.2, 1.5, 0.06); } screen(-5.3, -1.2, 1.5, 0.06);
    glassWall(3.5, 3.2, HALF, 5.4, 2.6, -1.2); glassWall(5, 0.5, 0, 3, 2.6); meetingTable(5, 3.2, 0, 1.2, 2.4, 3); inside({ x: 6.38, y: 1.5, z: 3.2, yaw: -HALF }, () => { paint(0.6); soft(0, -0.45, 0, 1.6, 0.9, 0.05, 0.015); paint(0.86); box(0, -0.42, 0.027, 1.54, 0.84, 0.002, { skip: "" }); });
    printer(-2.2, 5.5, Math.PI); shelves(-4.4, 5.75, Math.PI, 2.6, 1.3, 3, { full: 0.7 }); cooler(1.9, 5.6, Math.PI); plant(-6, 4.6, 1.1, "snake"); plant(0, -5.4, 1.2, "tree"); plant(2.8, 5.4, 1, "leafy"); clock(-2.6, 2.4, 5.9, Math.PI); picture(-6.4, 1.8, 3.9, HALF, 0.8, 1.05, 2);
    for (const x of [-4.1, 0, 4.1]) pendant(x, -3.5, 2.4, "bar"); pendant(-4.9, 1.2, 2.4, "bar"); pendant(5, 3.2, 2.1, "globe"); return size;
  },
  // 4. A lounge for a small team: sofas, table tennis and a coffee bar
  () => {
    const size = officeRoom(13, 11, { ahead: [[0, 5.4, 0.35, 2.3], [-5, 1.8, 0.9, 1.7], [5, 1.8, 0.9, 1.7]], left: [[-3, 2.4, 0.9, 1.6]], behind: [[4.6, 1.0, 0, 2.15, true]] });
    rug(-4.4, -2.9, 3.2, 2.6); sofa(-5.75, -2.9, HALF, 2.2, 3); sofa(-3.9, -4.7, 0, 1.7, 2); coffeeTable(-4.3, -2.9, HALF, 1.0, 1.0, true); beanBag(-3.1, -1.9, 1); beanBag(5.5, -1.3, 1.05); beanBag(4.5, -0.6, 0.95);
    pingPong(4.6, -3.4, 0); kitchenette(-1.4, 5.05, Math.PI, 3); put(-1.4, 3.6, 0, () => { shadow(2.6, 0.6); paint(0.9); box(0, 0, -0.08, 2.4, 1.0, 0.4, { foot: 0.86 }); painted(0.98, () => soft(0, 1.0, 0, 2.7, 0.05, 0.72, 0.02)); painted(0.8, () => count(12, (i) => box(-1.1 + i * 0.2, 0.05, -0.285, 0.02, 0.9, 0.012))); mug(0.6, 1.05, 0.1); vase(-0.9, 1.05, 0, 6); }); for (const x of [-2.2, -1.4, -0.6]) stool(x, 3.12, 0.74);
    meetingTable(4.8, 2.6, 0, 1.3, 1.3, 4, { round: true, chairs: "shell" }); desk(-5.7, 1.4, HALF, { busy: false }); shelves(6.25, 0.9, -HALF, 1.6, 2.0, 5, { open: true, full: 0.55 }); plant(-6, 3.4, 1.2, "tree"); plant(-6, -4.9, 1.15); plant(2.95, -5, 1.1, "palm"); plant(6, 4.7, 1.1, "snake"); floorLamp(-5.9, -1.2, true, 0.7);
    picture(1.6, 1.7, 5.4, Math.PI, 1.3, 0.85, 0); picture(2.9, 1.7, 5.4, Math.PI, 0.6, 0.85, 1); for (const x of [-2.3, -1.4, -0.5]) pendant(x, 3.6, 2.0, "cone"); pendant(4.8, 2.6, 1.9, "paper"); pendant(-4.3, -2.9, 2.2, "paper"); return size;
  },
  // 5. An architect's office: drawing boards, models and rolls of paper
  () => {
    const size = officeRoom(12.5, 11.5, { ahead: [[-3.1, 5, 1.0, 1.7], [3.1, 5, 1.0, 1.7]], left: [[0, 3.2, 1.0, 1.7]], behind: [[-4.4, 1.0, 0, 2.15, true]] });
    for (const x of [-4.6, -2.1, 2.1, 4.6]) drawingBoard(x, -4.3, 0); desk(-5.2, -0.4, HALF); desk(-5.2, 2, HALF, { busy: false });
    put(4.5, 0.6, 0, () => { // a model of a neighbourhood on a big table
      shadow(1.7, 2.7, { dark: 0.17, edge: 0.35 }); paint(0.92); soft(0, 0.8, 0, 1.7, 0.05, 2.7, 0.015); paint(0.86); for (const a of [-0.65, 0.65]) for (const b of [-1.1, 1.1]) box(a, 0, b, 0.07, 0.8, 0.07); paint(1); box(0, 0.85, 0, 1.4, 0.03, 2.3); paint(0.84); box(0, 0.88, 0, 0.12, 0.003, 2.3); box(0, 0.88, 0.2, 1.4, 0.003, 0.12);
      for (const s of [-1, 1]) for (const z of [-0.95, -0.65, -0.35, 0.0, 0.45, 0.75, 1.0]) for (const k of [0.22, 0.5]) if (chance(0.85)) { paint(rand(0.86, 1)); box(s * k, 0.88, z, rand(0.14, 0.22), rand(0.06, 0.42), rand(0.16, 0.22)); } else { paint(0.8); lathe(s * k, 0.88, z, [[0.01, 0], [0.01, 0.05], [0.05, 0.07], [0.03, 0.15], [0, 0.17]], 7); }
    });
    put(1.9, 5.3, Math.PI, () => { // plan drawers with rolls on top
      shadow(1.5, 0.75); paint(0.92); box(0, 0, 0, 1.4, 0.95, 0.75); for (let i = 0; i < 7; i++) { painted(0.7, () => box(0, 0.1 + i * 0.12, 0.376, 1.36, 0.006, 0.002, { skip: "" })); painted(0.62, () => { for (const s of [-0.4, 0.4]) box(s, 0.145 + i * 0.12, 0.385, 0.12, 0.014, 0.02, { skip: "" }); }); }
      count(5, (i) => { paint(rand(0.9, 1)); inside({ x: -0.5 + rand(-0.05, 0.05), y: 1.0 + (i > 2 ? 0.07 : 0), z: -0.18 + (i > 2 ? 0.05 + (i - 3) * 0.1 : i * 0.1), roll: -HALF }, () => lathe(0, 0, 0, [[0, 0], [0.045, 0], [0.045, 0.95], [0.03, 0.95], [0.03, 0.8]], 10)); });
    });
    whiteboard(-1.2, 5.6, Math.PI, false, 2.4); shelves(6, 4.1, -HALF, 2.4, 2.2, 5, { full: 0.75 }); shelves(6, -2.4, -HALF, 1.4, 1.2, 3); for (const x of [-0.6, 0.8]) stool(x + 3.9, 2.45, 0.62); plant(0, -5.1, 1.1, "tree"); plant(-5.6, -5, 1.0, "palm"); plant(-5.7, 4.6, 1.1); clock(6.14, 2.35, 1.2, -HALF); picture(6.14, 1.75, 0.2, -HALF, 1.2, 0.85, 2);
    for (const x of [-3.4, 0, 3.4]) pendant(x, -3.6, 2.35, "bar"); pendant(4.5, 0, 2.0, "cone"); pendant(4.5, 1.2, 2.0, "cone"); return size;
  },
];
function drawingBoard(x, z, yaw) { put(x, z, yaw, () => { shadow(1.4, 0.7); paint(METAL); for (const s of [-0.5, 0.5]) { soft(s, 0, 0, 0.06, 0.04, 0.72, 0.015); pipe([[s, 0.03, 0.05], [s, 0.86, 0]], 0.022, 5); } pipe([[-0.5, 0.35, 0.03], [0.5, 0.35, 0.03]], 0.016, 5); inside({ y: 0.92, pitch: 0.62 }, () => { paint(0.93); soft(0, 0, 0, 1.45, 0.03, 0.95, 0.01); paint(1); box(0, 0.032, 0, 1.0, 0.002, 0.7); paint(0.62); const pen = (p) => pipe(p.map(([a, b]) => [a, 0.036, b]), 0.003, 3); pen([[-0.35, 0.2], [-0.35, -0.15], [-0.1, -0.3], [0.15, -0.15], [0.15, 0.2], [-0.35, 0.2]]); pen([[-0.35, -0.15], [0.15, -0.15]]); pen([[0.25, 0.2], [0.42, 0.2], [0.42, -0.05]]); paint(0.72); box(0, 0.034, 0.27, 1.4, 0.014, 0.05); }); stool(rand(-0.15, 0.15), 0.72, 0.66); paint(METAL); pipe([[0.6, 1.1, -0.38], [0.66, 1.5, -0.42], [0.36, 1.72, -0.2]], 0.009, 4); lathe(0.34, 1.62, -0.18, [[0.08, 0], [0.035, 0.09], [0, 0.1]], 12); }); }
function bike(x, z, yaw) { put(x, z, yaw, () => { paint(0.6); for (const wz of [-0.52, 0.52]) pipe(Array.from({ length: 19 }, (_, i) => [0, 0.34 + Math.sin((i / 18) * TURN) * 0.33, wz + Math.cos((i / 18) * TURN) * 0.33]), 0.015, 4); paint(0.78); for (const p of [[[0, 0.34, 0.52], [0, 0.3, 0.05], [0, 0.72, -0.36], [0, 0.76, 0.2], [0, 0.34, 0.52]], [[0, 0.3, 0.05], [0, 0.92, 0.26]], [[0, 0.34, -0.52], [0, 0.95, -0.32]], [[-0.24, 0.98, -0.24], [0, 0.96, -0.33], [0.24, 0.98, -0.24]]]) pipe(p, 0.016, 5); soft(0, 0.92, 0.28, 0.13, 0.05, 0.26, 0.02); }); }

// ---------------------------------------------------------------- at home
function fireplace(x, z, yaw, H) {
  put(x, z, yaw, () => {
    shadow(2, 0.6, { dark: 0.2 }); paint(0.96); boxes([-0.74, 0, 0, 0.42, 1.12, 0.46], [0.74, 0, 0, 0.42, 1.12, 0.46], [0, 0.82, 0, 1.08, 0.3, 0.46]); box(0, 1.2, -0.06, 1.5, H - 1.2, 0.34); paint(1); soft(0, 1.12, 0.03, 2.15, 0.08, 0.6, 0.02); paint(0.86); soft(0, 0, 0.36, 2.0, 0.06, 0.5, 0.015);
    paint(0.76); box(0, 0.02, -0.2, 1.06, 0.8, 0.03, { skip: "" }); paint(0.82); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) box(s * (0.74 + (i % 2 ? 0.04 : -0.04)), 0.1 + i * 0.165, 0.232, 0.32, 0.008, 0.002, { skip: "" });
    paint(0.7); for (const [a, y, r] of [[-0.12, 0.09, 0.2], [0.12, 0.09, -0.2], [0, 0.21, 0.05]]) inside({ x: a - 0.28, y, z: 0.02 + r * 0.2, yaw: r, roll: -HALF }, () => lathe(0, 0, 0, [[0, 0], [0.055, 0], [0.055, 0.56], [0, 0.561]], 9)); paint(1); for (const [a, h] of [[-0.14, 0.2], [0, 0.32], [0.13, 0.22]]) lathe(a, 0.24, 0.02, [[0.03, 0], [0.055, h * 0.3], [0.025, h * 0.7], [0, h]], 7);
    vase(-0.75, 1.2, 0.04, 4); paint(0.9); for (const [a, h] of [[0.62, 0.24], [0.74, 0.17], [0.84, 0.21]]) lathe(a, 1.2, 0.04, [[0.03, 0], [0.03, h], [0.004, h + 0.005], [0.004, h + 0.02]], 9);
  });
  inside({ x, z, yaw }, () => picture(0, 1.85, 0.135, 0, 0.85, 0.62, 0));
}
function sideTable(x, z, lampOn = true) { put(x, z, 0, () => { shadow(0.45, 0.45, { round: true }); paint(0.86); lathe(0, 0.5, 0, [[0.25, 0], [0.25, 0.025], [0, 0.026]], 20); paint(0.72); count(3, (i) => { const a = (i / 3) * TURN; pipe([[Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2], [Math.cos(a) * 0.13, 0.5, Math.sin(a) * 0.13]], 0.013, 5); }); if (lampOn) tableLamp(0, 0.525, 0); else mug(0.05, 0.525, 0.04); }); }
function kitchen(x, z, yaw, w = 4.2, fridge = true) {
  put(x, z, yaw, () => {
    shadow(w, 0.64); const n = Math.round(w / 0.6), q = w / n; paint(0.96); box(0, 0.1, 0, w, 0.78, 0.6); painted(0.64, () => box(0, 0, -0.03, w, 0.1, 0.52)); painted(0.86, () => soft(0, 0.88, 0.015, w + 0.03, 0.04, 0.66, 0.01)); painted(0.92, () => box(0, 0.92, -0.295, w, 0.55, 0.012));
    painted(0.82, () => { for (let r = 1; r < 5; r++) box(0, 0.92 + r * 0.11, -0.287, w, 0.005, 0.002, { skip: "" }); });
    const hob = Math.floor(n * 0.7), sink = Math.floor(n * 0.25);
    for (let i = 0; i < n; i++) {
      const cx = -w / 2 + (i + 0.5) * q; paint(0.72); box(cx + q / 2, 0.12, 0.302, 0.008, 0.74, 0.002, { skip: "" });
      if (i === hob) { paint(0.62); box(cx, 0.24, 0.302, q * 0.8, 0.4, 0.006, { skip: "" }); paint(0.8); pipe([[cx - q * 0.34, 0.69, 0.33], [cx + q * 0.34, 0.69, 0.33]], 0.011, 5); paint(0.58); box(cx, 0.92, 0.02, q * 0.92, 0.008, 0.5); paint(0.76); for (const a of [-0.13, 0.13]) for (const b of [-0.11, 0.13]) lathe(cx + a, 0.928, b, [[0.09, 0], [0.08, 0.006], [0, 0.007]], 14); paint(0.82); lathe(cx - 0.13, 0.935, -0.11, [[0.095, 0], [0.1, 0.13], [0.105, 0.13], [0, 0.15]], 16); pipe([[cx - 0.24, 1.04, -0.11], [cx - 0.46, 1.07, -0.08]], 0.011, 5); paint(0.9); sheet([[[cx - q / 2, 1.62, 0.18], [cx + q / 2, 1.62, 0.18], [cx + q / 2, 1.62, -0.28], [cx - q / 2, 1.62, -0.28]], [[cx - 0.14, 1.95, -0.02], [cx + 0.14, 1.95, -0.02], [cx + 0.14, 1.95, -0.28], [cx - 0.14, 1.95, -0.28]]], { wrap: true }); box(cx, 1.95, -0.15, 0.28, 0.6, 0.26); continue; }
      paint(0.74); box(cx, 0.8, 0.312, 0.16, 0.014, 0.02, { skip: "" }); if (i === sink) { paint(0.7); box(cx, 0.915, 0.02, q * 0.8, 0.01, 0.4); paint(METAL); pipe([[cx, 0.92, -0.22], [cx, 1.2, -0.22], [cx, 1.27, -0.12], [cx, 1.17, -0.04]], 0.012, 6); }
      if (Math.abs(i - hob) > 0 && i !== sink) { paint(0.91); box(cx, 1.5, -0.13, q - 0.006, 0.75, 0.34, { skip: "" }); paint(0.74); box(cx + q * 0.36, 1.56, 0.046, 0.014, 0.12, 0.02, { skip: "" }); }
    }
    vase(-w / 2 + 0.25, 0.92, -0.05, 4); paint(0.84); for (const [a, h] of [[0.05, 0.2], [0.17, 0.16], [0.28, 0.12]]) lathe(a, 0.92, -0.16, [[0.05, 0], [0.05, h], [0.03, h + 0.02], [0, h + 0.03]], 12);
    if (fridge) { const fx = w / 2 + 0.42; shadow(0.8, 0.7, { x: fx }); paint(0.97); soft(fx, 0.02, 0.02, 0.78, 1.88, 0.7, 0.03); paint(0.7); box(fx, 1.22, 0.372, 0.77, 0.008, 0.002, { skip: "" }); for (const [y, h] of [[0.62, 0.5], [1.32, 0.34]]) pipe([[fx - 0.3, y, 0.375], [fx - 0.3, y + 0.03, 0.405], [fx - 0.3, y + h, 0.405], [fx - 0.3, y + h + 0.03, 0.375]], 0.011, 5); }
  });
}
function island(x, z, yaw, w = 2.3, stools = 3) { put(x, z, yaw, () => { shadow(w, 0.7); paint(0.93); box(0, 0, -0.08, w - 0.2, 0.88, 0.5, { foot: 0.86 }); painted(0.8, () => { for (let i = 1; i < 12; i++) box(-w / 2 + 0.1 + (i * (w - 0.2)) / 12, 0.04, 0.171, 0.008, 0.82, 0.002, { skip: "" }); }); painted(0.99, () => soft(0, 0.88, 0.02, w + 0.1, 0.05, 0.86, 0.015)); count(stools, (i) => stool((i - (stools - 1) / 2) * (w / stools), 0.52, 0.66)); paint(0.86); lathe(w * 0.2, 0.93, -0.02, [[0.07, 0], [0.16, 0.08], [0.15, 0.08], [0.06, 0.015], [0, 0.015]], 18); paint(0.97); for (const [a, b, h] of [[-0.05, 0, 0.07], [0.05, 0.03, 0.07], [0, -0.05, 0.07], [0.01, 0.01, 0.12]]) blob(w * 0.2 + a, 0.93 + h, b - 0.02, 0.042, 0.04, 0.042, { lump: 0.03 }); }); }
function piano(x, z, yaw) { put(x, z, yaw, () => { shadow(1.5, 0.6); paint(0.8); box(0, 0, -0.12, 1.5, 1.2, 0.32); painted(0.88, () => soft(0, 1.2, -0.11, 1.56, 0.035, 0.38, 0.01)); boxes([0, 0.6, 0.14, 1.5, 0.08, 0.34]); for (const s of [-0.72, 0.72]) { box(s, 0.68, 0.12, 0.06, 0.14, 0.32); lathe(s * 0.98, 0, 0.26, [[0.035, 0], [0.025, 0.08], [0.035, 0.5], [0.045, 0.6]], 8); } paint(1); box(0, 0.68, 0.18, 1.36, 0.02, 0.18); paint(0.72); for (let i = 1; i < 36; i++) box(-0.68 + (i * 1.36) / 36, 0.7, 0.18, 0.003, 0.0015, 0.18); paint(0.54); for (let i = 0; i < 35; i++) if (![2, 6].includes(i % 7)) box(-0.68 + ((i + 1) * 1.36) / 36, 0.7, 0.135, 0.02, 0.012, 0.09); paint(1); inside({ y: 0.92, z: 0.05, pitch: -0.2 }, () => { for (const s of [-0.12, 0.12]) box(s, 0, 0, 0.22, 0.28, 0.006); painted(0.72, () => { for (const s of [-0.12, 0.12]) for (let i = 0; i < 5; i++) box(s, 0.04 + i * 0.045, 0.004, 0.17, 0.006, 0.002); }); }); paint(0.74); for (const s of [-0.06, 0.06]) box(s, 0.05, 0.08, 0.035, 0.015, 0.1, { skip: "" }); tableLamp(0.55, 1.235, -0.1); }); put(x, z, yaw, () => inside({ z: 0.72 }, () => { shadow(0.75, 0.34); paint(0.76); for (const a of [-0.32, 0.32]) for (const b of [-0.12, 0.12]) tube(a, 0, b, 0.016, 0.022, 0.44, 6); paint(0.9); soft(0, 0.42, 0, 0.74, 0.09, 0.34, 0.035); })); }
function bed(x, z, yaw, w = 1.7) { put(x, z, yaw, () => { const L = 2.1; shadow(w + 0.1, L, { dark: 0.28 }); paint(0.8); soft(0, 0.1, 0, w + 0.08, 0.2, L, 0.03); for (const a of [-1, 1]) for (const b of [-1, 1]) tube(a * (w / 2 - 0.1), 0, b * (L / 2 - 0.12), 0.025, 0.035, 0.12, 7); paint(0.86); soft(0, 0.1, -L / 2 - 0.02, w + 0.16, 1.05, 0.1, 0.045); painted(0.76, () => { for (const s of [-w / 4, 0, w / 4]) box(s, 0.5, -L / 2 + 0.032, 0.008, 0.6, 0.002, { skip: "" }); }); paint(1); soft(0, 0.28, 0.01, w, 0.24, L - 0.06, 0.07); paint(0.94); soft(0, 0.3, 0.28, w + 0.12, 0.27, L - 0.6, 0.09); paint(0.84); soft(0, 0.33, 0.72, w + 0.15, 0.255, 0.5, 0.08); for (const s of [-1, 1]) { inside({ x: s * w * 0.24, y: 0.5, z: -L / 2 + 0.36, pitch: 0.24 }, () => { paint(1); soft(0, 0, 0, w * 0.42, 0.15, 0.42, 0.075); }); cushion(s * w * 0.18, 0.55, -L / 2 + 0.6, 0.36, s * -0.2, 0.86); } }); }
function drawers(x, z, yaw, w = 0.5, h = 0.5, rows = 2, d = 0.42) { put(x, z, yaw, () => { shadow(w, d); paint(0.9); box(0, 0.1, 0, w, h - 0.12, d, { skip: "" }); painted(0.95, () => soft(0, h - 0.02, 0, w + 0.03, 0.025, d + 0.03, 0.008)); paint(0.74); for (const a of [-1, 1]) for (const b of [-1, 1]) tube(a * (w / 2 - 0.05), 0, b * (d / 2 - 0.05), 0.014, 0.02, 0.1, 6); const q = (h - 0.14) / rows; for (let r = 0; r < rows; r++) { painted(0.97, () => box(0, 0.12 + r * q, d / 2 + 0.004, w - 0.04, q - 0.02, 0.012, { skip: "" })); for (const s of w > 0.8 ? [-w / 4, w / 4] : [0]) { paint(0.66); blob(s, 0.11 + r * q + q / 2, d / 2 + 0.022, 0.014, 0.014, 0.014, { lump: 0 }); } } }); }
function wardrobe(x, z, yaw, w = 1.8, h = 2.2) { put(x, z, yaw, () => { shadow(w, 0.6, { dark: 0.26 }); paint(0.95); box(0, 0, 0, w, h, 0.6, { foot: 0.88 }); painted(1, () => box(0, h, 0.01, w + 0.06, 0.06, 0.66, { skip: "" })); const n = Math.round(w / 0.5), q = w / n; for (let i = 0; i < n; i++) { const c = -w / 2 + (i + 0.5) * q; painted(0.78, () => { if (i) box(c - q / 2, 0.08, 0.302, 0.008, h - 0.12, 0.002, { skip: "" }); for (const [y, k] of [[0.18, h * 0.36], [h * 0.36 + 0.3, h * 0.48]]) { box(c, y, 0.302, q - 0.12, k, 0.002, { skip: "" }); painted(0.98, () => box(c, y + 0.012, 0.303, q - 0.144, k - 0.024, 0.004, { skip: "" })); } }); painted(0.64, () => pipe([[c + (i % 2 ? -1 : 1) * (q / 2 - 0.035), 0.95, 0.32], [c + (i % 2 ? -1 : 1) * (q / 2 - 0.035), 1.15, 0.32]], 0.008, 4)); } }); }
function curtains(x, z, yaw, w, h, y = 0.02) { put(x, z, yaw, () => { paint(0.66); pipe([[-w / 2 - 0.42, y + h, 0.16], [w / 2 + 0.42, y + h, 0.16]], 0.014, 6); for (const s of [-1, 1]) { blob(s * (w / 2 + 0.43), y + h, 0.16, 0.03, 0.03, 0.03, { lump: 0 }); const n = 17, row = (py, k) => Array.from({ length: n }, (_, i) => [s * (w / 2 - 0.05) + s * (i / (n - 1)) * 0.44 * k, py, 0.15 + Math.sin(i * 1.55) * 0.035]), rows = [row(y, 1), row(y + h * 0.5, 0.95), row(y + h - 0.03, 0.88)]; paint(0.97); const go = s > 0 ? rows : rows.map((r) => [...r].reverse()); sheet(go, { solid: false }); sheet(go.map((r) => [...r].reverse()), { solid: false }); } }); }
function television(x, z, yaw, w = 1.3) { put(x, z, yaw, () => { shadow(1.9, 0.42); paint(0.9); box(0, 0.14, 0, 1.9, 0.34, 0.4, { skip: "" }); painted(0.74, () => { for (const s of [-0.32, 0.32]) box(s, 0.16, 0.201, 0.008, 0.3, 0.002, { skip: "" }); for (const a of [-0.8, 0.8]) for (const b of [-0.12, 0.12]) tube(a, 0, b, 0.014, 0.02, 0.14, 6); }); paint(0.58); soft(0, 0.55, -0.04, w, w * 0.57, 0.04, 0.012); painted(0.66, () => box(0, 0.562, -0.019, w - 0.03, w * 0.57 - 0.03, 0.002, { skip: "" })); box(0, 0.48, -0.04, 0.5, 0.012, 0.2, { skip: "" }); box(0, 0.48, -0.05, 0.08, 0.08, 0.03); vase(0.8, 0.48, 0, 3); paint(0.84); inside({ x: -0.78, y: 0.48 }, () => { box(0, 0, 0, 0.22, 0.03, 0.16); box(0.01, 0.03, 0, 0.2, 0.025, 0.15); }); }); }
function diningTable(x, z, yaw, w, d, each) { put(x, z, yaw, () => { shadow(w, d, { dark: 0.16, edge: 0.4 }); paint(0.92); soft(0, 0.71, 0, w, 0.045, d, 0.014); paint(0.84); for (const a of [-1, 1]) for (const b of [-1, 1]) pipe([[a * (w / 2 - 0.06), 0, b * (d / 2 - 0.08)], [a * (w / 2 - 0.12), 0.71, b * (d / 2 - 0.16)]], [0.022, 0.034], 6); count(each, (i) => { const p = (i - (each - 1) / 2) * ((d - 0.3) / each); for (const s of [-1, 1]) { woodChair(s * (w / 2 + 0.2), p, s * -HALF + rand(-0.1, 0.1)); paint(1); lathe(s * (w / 2 - 0.2), 0.756, p, [[0.08, 0], [0.125, 0.014], [0.118, 0.016], [0.08, 0.006], [0, 0.006]], 18); } }); vase(0, 0.756, 0, 8); }); }
function easel(x, z, yaw) { put(x, z, yaw, () => { shadow(0.7, 0.6, { round: true, dark: 0.16 }); paint(0.76); for (const s of [-1, 1]) pipe([[s * 0.36, 0, 0.18], [s * 0.05, 1.75, -0.08]], 0.016, 5); pipe([[0, 0, -0.5], [0, 1.7, -0.1]], 0.016, 5); inside({ y: 0.72, z: 0.1, pitch: -0.15 }, () => { box(0, 0, 0.02, 0.72, 0.03, 0.07, { skip: "" }); painted(1, () => box(0, 0.03, 0, 0.62, 0.8, 0.02, { skip: "" })); paint(0.76); blob(0.1, 0.58, 0.011, 0.1, 0.1, 0.002, { lump: 0, level: 2 }); face([[-0.28, 0.08, 0.012], [0.28, 0.08, 0.012], [0.1, 0.36, 0.012], [-0.06, 0.24, 0.012], [-0.16, 0.42, 0.012]]); }); }); }
function guitar(x, z, yaw) { put(x, z, yaw, () => { shadow(0.4, 0.3, { round: true }); inside({ y: 0.03, pitch: -0.18 }, () => { paint(0.82); const side = [[0, 0], [0.13, 0.015], [0.19, 0.1], [0.18, 0.2], [0.12, 0.28], [0.13, 0.36], [0.14, 0.42], [0.09, 0.48], [0, 0.5]]; cut([...side, ...side.slice(1, -1).reverse().map(([a, b]) => [-a, b])], 0.1); paint(0.62); inside({ y: 0.3, z: 0.05, pitch: HALF }, () => lathe(0, 0, 0, [[0.045, 0], [0.045, 0.004], [0, 0.005]], 16)); box(0, 0.42, 0.055, 0.05, 0.5, 0.02, { skip: "" }); box(0, 0.92, 0.05, 0.075, 0.14, 0.02, { skip: "" }); box(0, 0.13, 0.055, 0.12, 0.02, 0.015, { skip: "" }); }); paint(METAL); pipe([[-0.16, 0, 0.12], [0, 0.3, -0.1], [0.16, 0, 0.12]], 0.01, 4); pipe([[0, 0, -0.28], [0, 0.3, -0.1]], 0.01, 4); }); }

const homeRoom = (W, D, open, look) => room(W, D, 2.9, { ...open, ...look });
export const home = [
  // 1. A living room with a fire, open to the kitchen
  () => {
    const size = homeRoom(11, 10, { ahead: [[-3.4, 1.8, 0.8, 1.5], [3.4, 1.8, 0.8, 1.5]], behind: [[3.6, 0.95, 0, 2.1, true]], left: [[-0.2, 2.4, 0.8, 1.5]] });
    roundRug(0, 0, 2.5); fireplace(0, -4.68, 0, 2.9); sofa(-4.55, -0.5, HALF); armchair(-3.4, -3.3, 0.75, true); sideTable(-4.8, -2.3); coffeeTable(-3.2, -0.5, HALF); shelves(1.9, -4.75, 0, 1.1, 2.1, 5); shelves(-4.6, 4.75, Math.PI, 1.5, 2.1, 5);
    kitchen(5.1, 0.6, -HALF, 4.2); island(3.35, 0.5, -HALF); for (const z of [-0.1, 1.1]) pendant(3.35, z, 1.95, "cone"); piano(-0.4, 4.6, Math.PI); for (const x of [-3.4, 3.4]) curtains(x, -4.92, 0, 1.8, 2.4); curtains(-5.42, 0.2, HALF, 2.4, 2.4);
    picture(-5.4, 1.6, -3.3, HALF, 0.55, 0.75, 1); picture(-0.4, 1.85, 4.9, Math.PI, 0.9, 0.6, 0); picture(5.4, 1.6, -3.1, -HALF, 1.1, 0.75, 2); plant(4.8, -4.3, 1.2, "tree"); plant(-4.9, -4.3, 1.1); plant(-4.9, 2.4, 0.9, "snake"); return size;
  },
  // 2. A bedroom with a reading corner
  () => {
    const size = homeRoom(9.6, 9.4, { ahead: [[-2.9, 1.6, 0.7, 1.7], [2.9, 1.6, 0.7, 1.7]], behind: [[-3.2, 0.95, 0, 2.1, true]], right: [[-0.6, 2.2, 0.8, 1.5]] }, { panels: true });
    rug(0, -3.0, 3.4, 2.6); bed(0, -3.55, 0, 1.8); for (const s of [-1, 1]) { drawers(s * 1.45, -4.38, 0, 0.52, 0.52); inside({ x: s * 1.45, z: -4.38 }, () => tableLamp(0, 0.525, 0)); curtains(s * 2.9, -4.62, 0, 1.6, 2.5); } picture(-0.42, 1.9, -4.6, 0, 0.55, 0.72, 1); picture(0.42, 1.9, -4.6, 0, 0.55, 0.72, 0);
    wardrobe(-4.42, 0.2, HALF, 2.4); drawers(-4.5, -2.6, HALF, 1.2, 0.85, 3, 0.46); inside({ x: -4.72, z: -2.6, yaw: HALF }, () => { paint(0.7); inside({ y: 1.65, pitch: HALF }, () => { lathe(0, 0, 0, [[0.38, 0], [0.38, 0.04], [0.34, 0.045]], 32); paint(0.9); lathe(0, 0, 0, [[0.34, 0.03], [0, 0.031]], 32); }); vase(-0.4, 0.85, 0.2, 5); });
    armchair(3.6, 1.5, -HALF - 0.4, true); floorLamp(4.2, 2.4); sideTable(3.9, 0.55, false); shelves(4.55, 3.4, -HALF, 1.5, 2.1, 5); curtains(4.72, -0.6, -HALF, 2.2, 2.4); desk(0.4, 4.2, Math.PI, { w: 1.3, kind: "trestle", busy: false, chair: false }); shellChair(0.4, 3.5, 0); inside({ x: 0.4, z: 4.2 }, () => tableLamp(-0.45, 0.74, 0.1)); picture(0.4, 1.7, 4.6, Math.PI, 1.0, 0.7, 2); guitar(2.3, 4.2, Math.PI - 0.3);
    plant(4.2, -4.1, 1.1, "palm"); plant(-4.2, -4.15, 1.0); plant(-1.6, 4.25, 1, "tree"); pendant(0, -1.7, 2.15, "paper"); return size;
  },
  // 3. A dining kitchen
  () => {
    const size = homeRoom(11, 9.6, { ahead: [[2.9, 2.6, 0, 2.2]], left: [[-1.6, 1.8, 0.95, 1.3], [1.8, 1.8, 0.95, 1.3]], right: [[1.6, 3, 0.7, 1.6]], behind: [[-2.4, 0.95, 0, 2.1, true]] });
    kitchen(-2.6, -4.42, 0, 3.6); paint(0.98); put(2.9, -4.8, 0, () => { for (const x of [-0.65, 0, 0.65]) box(x, 0, 0, 0.06, 2.2, 0.05); for (const x of [-0.97, -0.33, 0.33, 0.97]) for (const y of [0.55, 1.1, 1.65]) box(x, y, 0, 0.6, 0.03, 0.03, { skip: "" }); }); curtains(2.9, -4.72, 0, 2.6, 2.45);
    rug(3.8, 0.9, 2.6, 3.6); diningTable(3.8, 0.9, 0, 1.0, 2.3, 3); pendant(3.8, 0.2, 1.75, "cone"); pendant(3.8, 1.6, 1.75, "cone"); island(-4.0, -1.5, HALF, 2, 3);
    drawers(5.2, -2.7, -HALF, 1.5, 0.9, 3, 0.46); inside({ x: 5.2, z: -2.7, yaw: -HALF }, () => { vase(0.5, 0.92, 0, 6); tableLamp(-0.5, 0.92, 0); }); picture(5.4, 1.75, -2.7, -HALF, 1.1, 0.75, 0); shelves(-4.9, 4.55, Math.PI, 1.1, 2.1, 5, { full: 0.5 }); sofa(0.6, 4.2, Math.PI, 1.9, 2); sideTable(2.0, 4.3); picture(0.3, 1.7, 4.7, Math.PI, 0.6, 0.8, 1); picture(1.1, 1.7, 4.7, Math.PI, 0.6, 0.8, 2); clock(-5.4, 2.3, 0.1, HALF); wardrobe(3.8, 4.45, Math.PI, 1.6, 1.9);
    plant(4.9, -4.2, 1.2, "tree"); plant(1.0, -4.3, 1, "snake"); plant(5, 3.5, 1.0); plant(-4.9, 1.1, 0.9, "palm"); return size;
  },
  // 4. A library with a piano and tall shelves
  () => {
    const size = homeRoom(10.4, 10, { ahead: [[0, 2.8, 0.55, 1.95]], behind: [[0, 1.5, 0, 2.2]], right: [[0.6, 1.7, 0.8, 1.6]] }, { panels: true, bars: 2 });
    rug(0, 0, 4.6, 3.6); for (const s of [-1, 1]) shelves(s * 3.35, -4.7, 0, 3.4, 2.55, 6); shelves(-4.95, -0.9, HALF, 3.8, 2.55, 6); shelves(4.95, -2.5, -HALF, 2.4, 2.55, 6);
    put(-4.45, 0.35, HALF, () => inside({ x: 0, y: 0, pitch: -0.2 }, () => { paint(0.76); for (const s of [-0.23, 0.23]) pipe([[s, 0, 0.28], [s, 2.5, 0.28]], 0.02, 5); for (let i = 1; i < 9; i++) pipe([[-0.23, i * 0.28, 0.28], [0.23, i * 0.28, 0.28]], 0.014, 5); }));
    put(0, -4.55, 0, () => { shadow(2.7, 0.5); paint(0.93); box(0, 0, 0, 2.8, 0.42, 0.55); paint(0.99); soft(0, 0.42, 0.01, 2.76, 0.1, 0.56, 0.04); cushion(-1.05, 0.54, 0, 0.42, 0.5, 0.82); cushion(1.05, 0.54, 0, 0.42, -0.5, 0.88); }); curtains(0, -4.92, 0, 2.8, 2.7);
    desk(3.7, 1.9, -HALF - 0.5, { w: 1.7, busy: false }); inside({ x: 3.7, z: 1.9, yaw: -HALF - 0.5 }, () => tableLamp(-0.6, 0.74, -0.15)); armchair(-3.2, 2.5, 2.3, true); armchair(-1.9, 3.7, 2.8, true); sideTable(-3.3, 3.8); floorLamp(-4.5, 2.3, true, -0.7); piano(3.0, 4.6, Math.PI); inside({ x: 2.6, z: -3.0 }, () => { shadow(0.6, 0.6, { round: true }); paint(0.74); count(3, (i) => { const a = (i / 3) * TURN; pipe([[Math.cos(a) * 0.24, 0, Math.sin(a) * 0.24], [Math.cos(a) * 0.05, 0.35, Math.sin(a) * 0.05], [0, 0.62, 0]], 0.018, 5); }); pipe(Array.from({ length: 15 }, (_, i) => { const a = -1.9 + (i / 14) * 3.6; return [Math.sin(a) * 0.29, 0.92 - Math.cos(a) * 0.29, 0]; }), 0.012, 5); paint(0.88); blob(0, 0.92, 0, 0.26, 0.26, 0.26, { lump: 0, level: 2 }); paint(0.74); inside({ y: 0.92 }, () => { for (const k of [-0.13, 0, 0.13]) lathe(0, k - 0.004, 0, [[Math.sqrt(0.0692 - k * k), 0], [Math.sqrt(0.0692 - k * k), 0.008]], 20); }); });
    picture(3.0, 1.95, 4.9, Math.PI, 1.1, 0.75, 0); picture(-2.6, 1.8, 4.9, Math.PI, 0.7, 0.9, 1); plant(-4.5, 4.3, 1.1, "palm"); plant(4.5, -0.6, 1.1, "snake"); pendant(-0.9, -2.6, 2.2, "globe"); pendant(0.9, -2.6, 2.2, "globe"); return size;
  },
  // 5. A loft with big windows, a corner sofa and an easel
  () => {
    const size = homeRoom(12, 10.4, { ahead: [[-3.6, 3.6, 0.3, 2.35], [0.4, 3.6, 0.3, 2.35], [4.2, 3.2, 0.3, 2.35]], left: [[-2.4, 3, 0.3, 2.35]], behind: [[4.4, 0.95, 0, 2.1, true]] }, { bars: 3 });
    rug(-3.6, -2.2, 3.6, 3); sofa(-3.5, -4.15, 0, 2.7, 3, { chaise: true }); coffeeTable(-3.9, -2.2, 0, 1.1, 1.1, true); armchair(-5.1, -1.6, HALF - 0.2); floorLamp(-5.4, -3.9, true, -0.5); television(-3.7, 0.9, Math.PI, 1.3); easel(3.4, -3.5, -0.4); stool(3.05, -2.7, 0.6); drawers(4.9, -4.4, -0.5, 0.6, 0.72, 3, 0.45);
    count(3, (i) => inside({ x: 5.62 - i * 0.07, z: -2.6 + i * 0.12, yaw: -HALF, pitch: -0.13 }, () => { paint([0.96, 0.84, 1][i]); box(0, 0, 0, 0.9 - i * 0.18, 1.15 - i * 0.25, 0.03); })); kitchen(5.6, 1.1, -HALF, 3.6); diningTable(3.35, 1.4, 0, 0.9, 1.9, 2); pendant(3.35, 1.4, 1.75, "paper"); bed(-3.6, 3.75, Math.PI, 1.6); drawers(-2.4, 4.75, Math.PI, 0.5, 0.5); inside({ x: -2.4, z: 4.75 }, () => tableLamp(0, 0.5, 0)); shelves(-0.3, 5.0, Math.PI, 2.4, 1.5, 4, { open: true, full: 0.65 }); bike(2.4, 4.95, HALF); guitar(-5.3, 1.3, HALF + 0.4); picture(-3.6, 1.8, 5.1, Math.PI, 1.2, 0.7, 2);
    paint(0.82); for (const z of [-2.6, 1.2]) box(0, 2.7, z, 12, 0.18, 0.16, { skip: "" }); paint(0.88); lathe(1.95, 0, 3.6, [[0.12, 0], [0.12, 2.9]], 14); shadow(0.24, 0.24, { x: 1.95, z: 3.6, round: true }); plant(-1.5, -4.6, 1.2, "tree"); plant(2.35, -4.6, 1.15, "palm"); plant(-5.4, 2.4, 1.1); plant(5.4, 4.6, 0.9, "snake"); return size;
  },
];
