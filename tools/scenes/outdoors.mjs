// The parks and the cities. The artist stands at 0,0 facing -Z.
import { rand, gently, leaves, chance, pick, count, TURN, HALF, inside, put, paint, painted, face, sheet, box, boxes, soft, lathe, tube, pipe, blob, cut, mark, shadow, disc, ring, strip } from "./shapes.mjs";

const WOOD = 0.78, METAL = 0.68, STONE = 0.9;
const far = (x, z) => Math.hypot(x, z);

// ---------------------------------------------------------------- plants
function trunk(h, r, lean = 0) {
  painted(0.7, () => {
    pipe([[0, -0.05, 0], [lean * 0.2, 0.22, 0], [lean * 0.6, h * 0.55, 0.02], [lean, h, 0]], [r * 1.7, r * 1.05, r * 0.85, r * 0.6], 7);
  });
}
// kind: round, oak (wide and low), birch (slim and tall). d is how far away it is.
function leafy(x, z, s = 1, kind = "round", { d = far(x, z), ground = true } = {}) {
  put(x, z, rand(0, TURN), () => {
    const [h, wide, tall, r] = { round: [1.5, 1.05, 1.15, 0.12], oak: [1.35, 1.6, 1.0, 0.19], birch: [1.7, 0.72, 1.55, 0.075] }[kind];
    if (ground) shadow(wide * 2.2, wide * 2.2, { round: true, dark: 0.13, edge: 0.5, x: -0.25, z: -0.2 });
    trunk(h + 0.35, r, rand(-0.1, 0.1));
    const middle = h + tall * 0.75, n = d < 13 ? 9 : d < 24 ? 5 : 3;
    if (d < 15) painted(0.7, () => count(4, (i) => {
      const a = i * 1.6 + rand(0, 0.5), out = wide * 0.55;
      pipe([[0, h * 0.8, 0], [Math.cos(a) * out * 0.5, h + 0.12, Math.sin(a) * out * 0.5], [Math.cos(a) * out, h + tall * 0.4, Math.sin(a) * out]], [r * 0.5, r * 0.35, r * 0.15], 4);
    }));
    const balls = [[0, middle + tall * 0.1, 0, wide * 0.72, tall * 0.76, wide * 0.72]];
    count(n, (i) => {
      const a = (i / n) * TURN * 1.62 + rand(-0.2, 0.2), up = ((i % 3) - 1) * 0.42 * tall + rand(-0.1, 0.1), k = rand(0.36, 0.52);
      const out = wide * 0.62 * Math.sqrt(1 - (up / tall) ** 2 * 0.8);
      balls.push([Math.cos(a) * out, middle + up, Math.sin(a) * out, wide * k, wide * k * 0.86, wide * k]);
    });
    gently(0.75, () => {
      for (const b of balls) { paint(rand(0.93, 0.99)); blob(...b, { lump: 0.09, under: 0.84, level: d < 30 ? 1 : 0 }); }
      paint(1); leaves(balls, Math.round((d < 9 ? 380 : d < 15 ? 170 : d < 23 ? 50 : 0) * wide * s), d < 10 ? 0.13 : d < 17 ? 0.18 : 0.26);
    });
  }, s);
}
function pine(x, z, s = 1) {
  put(x, z, rand(0, TURN), () => {
    const near = far(x, z) < 20, layers = near ? 6 : 4, sides = near ? 11 : 8;
    shadow(1.7, 1.7, { round: true, dark: 0.14, edge: 0.4, x: -0.2, z: -0.15 });
    painted(0.68, () => tube(0, 0, 0, 0.13, 0.08, 1, 7, { lid: false }));
    count(layers, (i) => {
      const t = i / (layers - 1), y = 0.45 + t * 2.35, r = 1.02 - t * 0.72, h = 0.95 - t * 0.2;
      // Each layer is a skirt with an uneven hem, darker underneath.
      const rim = (k, dy) => Array.from({ length: sides }, (_, j) => { const a = (j / sides) * TURN + i, q = r * k * (j % 2 ? 0.8 : 1.08); return [Math.cos(a) * q, y + dy + (j % 2 ? 0.1 : 0), Math.sin(a) * q]; });
      paint(rand(0.93, 1));
      sheet([Array(sides).fill([0, y + 0.22, 0]), rim(1, 0), rim(0.52, h * 0.42), Array(sides).fill([0, y + h, 0])], { wrap: true, tones: [0.72, 0.86, 0.96, 1] });
    });
  }, s);
}
function bush(x, z, s = 1) {
  put(x, z, rand(0, TURN), () => {
    shadow(1.1, 0.8, { round: true, dark: 0.16, edge: 0.18 });
    for (const [bx, bz, r] of [[0, 0, 0.42], [0.36, 0.08, 0.3], [-0.34, 0.1, 0.32], [0.08, -0.26, 0.29]]) { paint(rand(0.92, 0.99)); blob(bx, r * 0.72, bz, r, r * 0.86, r, { under: 0.8, lump: 0.1 }); }
    paint(0.97); leaves([[0, 0.3, 0, 0.42, 0.36, 0.42], [0.36, 0.22, 0.08, 0.3, 0.26, 0.3], [-0.34, 0.23, 0.1, 0.32, 0.28, 0.32], [0.08, 0.21, -0.26, 0.29, 0.25, 0.29]], 110, 0.09);
  }, s);
}
function grass(x, z, s = 1, blades = 7) {
  put(x, z, rand(0, TURN), () => count(blades, (i) => {
    const a = (i / blades) * TURN + rand(-0.3, 0.3), c = Math.cos(a), n = Math.sin(a), h = rand(0.14, 0.3), out = rand(0.05, 0.14), w = 0.014;
    const base = [c * 0.03, 0, n * 0.03], tip = [c * out + base[0], h, n * out + base[2]];
    const l = [base[0] - n * w, 0, base[2] + c * w], r = [base[0] + n * w, 0, base[2] - c * w];
    paint(0.86); face([l, r, tip]); face([r, l, tip]);
  }), s);
}
function flowers(x, z, r = 0.8, n = 16) {
  put(x, z, 0, () => {
    disc(0, 0, r, 0.86, 0.012, 14);
    painted(STONE, () => count(12, (i) => { const a = (i / 12) * TURN; blob(Math.cos(a) * r, 0.03, Math.sin(a) * r, 0.12, 0.08, 0.1, { level: 0 }); }));
    count(n, () => {
      const a = rand(0, TURN), d = Math.sqrt(rand()) * r * 0.82, fx = Math.cos(a) * d, fz = Math.sin(a) * d, h = rand(0.16, 0.34);
      paint(0.75); pipe([[fx, 0, fz], [fx + rand(-0.03, 0.03), h, fz]], 0.007, 3);
      paint(1); lathe(fx, h - 0.01, fz, [[0.012, 0], [0.055, 0.03], [0, 0.022]], 6);
    });
  });
}
function rocks(x, z, s = 1) {
  put(x, z, rand(0, TURN), () => {
    shadow(1.1, 0.8, { round: true, dark: 0.18, edge: 0.14 });
    paint(STONE); blob(0, 0.16, 0, 0.48, 0.34, 0.38, { lump: 0.12, under: 0.85 }); blob(0.48, 0.08, 0.16, 0.24, 0.17, 0.2, { lump: 0.12, under: 0.85 });
  }, s);
}

// ---------------------------------------------------------------- outdoor furniture
function bench(x, z, yaw) {
  put(x, z, yaw, () => {
    shadow(1.7, 0.55, { dark: 0.2 });
    paint(METAL);
    for (const s of [-0.68, 0.68]) {
      pipe([[s, 0, 0.24], [s, 0.4, 0.2], [s, 0.42, -0.16], [s, 0.86, -0.3]], 0.024, 5);
      pipe([[s, 0, -0.27], [s, 0.42, -0.14]], 0.024, 5);
      pipe([[s, 0.4, 0.2], [s, 0.62, 0.22], [s, 0.64, -0.2]], 0.02, 5);
    }
    paint(0.86);
    for (const sz of [0.17, 0.06, -0.05, -0.15]) box(0, 0.43, sz, 1.62, 0.03, 0.09, { skip: "" });
    for (const [y, sz] of [[0.53, -0.2], [0.65, -0.235], [0.77, -0.27]]) inside({ y, z: sz, pitch: -0.3 }, () => box(0, 0, 0, 1.62, 0.09, 0.026, { skip: "" }));
  });
}
function lamp(x, z, h = 3.4, style = "globe", yaw = 0) {
  put(x, z, yaw, () => {
    shadow(0.34, 0.34, { round: true, dark: 0.22, edge: 0.14 });
    paint(METAL);
    lathe(0, 0, 0, [[0.14, 0], [0.14, 0.08], [0.085, 0.16], [0.07, 0.42], [0.045, 0.5], [0.036, h - 0.1], [0.06, h - 0.06], [0.06, h], [0, h]], 8);
    if (style === "globe") { paint(1); lathe(0, h, 0, [[0.05, 0], [0.15, 0.08], [0.18, 0.2], [0.14, 0.33], [0, 0.38]], 10); paint(METAL); lathe(0, h + 0.35, 0, [[0.07, 0], [0.03, 0.06], [0, 0.12]], 6); }
    if (style === "lantern") {
      paint(0.98); lathe(0, h, 0, [[0.09, 0], [0.16, 0.34]], 4);
      paint(METAL); lathe(0, h + 0.34, 0, [[0.22, 0], [0.05, 0.16], [0.03, 0.24], [0, 0.26]], 4);
      count(4, (i) => { const a = (i / 4) * TURN; pipe([[Math.cos(a) * 0.09, h, -Math.sin(a) * 0.09], [Math.cos(a) * 0.17, h + 0.34, -Math.sin(a) * 0.17]], 0.012, 3); });
    }
    if (style === "street") {
      pipe([[0, h - 0.1, 0], [0, h + 0.5, 0], [0.35, h + 0.85, 0], [1.3, h + 0.92, 0]], 0.036, 6);
      soft(1.5, h + 0.84, 0, 0.72, 0.12, 0.24, 0.05); painted(1, () => box(1.55, h + 0.825, 0, 0.5, 0.02, 0.17, { skip: "t" }));
    }
  });
}
function bin(x, z) {
  put(x, z, 0, () => {
    shadow(0.5, 0.5, { round: true });
    paint(METAL); lathe(0, 0, 0, [[0.2, 0], [0.24, 0.06], [0.25, 0.8], [0.27, 0.82], [0.27, 0.88], [0.17, 0.92], [0.15, 0.84], [0, 0.82]], 12);
  });
}
function picnicTable(x, z, yaw) {
  put(x, z, yaw, () => {
    shadow(1.9, 1.7, { dark: 0.16 });
    paint(0.88);
    for (const pz of [-0.3, -0.15, 0, 0.15, 0.3]) box(0, 0.72, pz, 1.9, 0.04, 0.13, { skip: "" });
    for (const s of [-1, 1]) for (const o of [0.64, 0.78]) box(0, 0.42, s * o, 1.9, 0.04, 0.12, { skip: "" });
    paint(WOOD);
    for (const px of [-0.65, 0.65]) {
      box(px, 0.36, 0, 0.05, 0.07, 1.7, { skip: "" });
      for (const s of [-1, 1]) pipe([[px, 0, s * 0.62], [px, 0.72, s * 0.24]], 0.04, 4);
    }
  });
}
function fountain(x, z, s = 1) {
  put(x, z, 0, () => {
    shadow(4.4, 4.4, { round: true, dark: 0.14, edge: 0.35 });
    paint(STONE);
    lathe(0, 0, 0, [[2.15, 0], [2.15, 0.1], [2.0, 0.14], [2.0, 0.42], [2.14, 0.46], [2.14, 0.54], [1.86, 0.54], [1.84, 0.3]], 28);
    paint(0.8); lathe(0, 0.4, 0, [[1.86, 0], [0, 0.001]], 28); paint(0.92); for (const r of [0.7, 1.15, 1.5]) lathe(0, 0.404, 0, [[r + 0.025, 0], [r, 0.004]], 24);
    paint(0.95);
    lathe(0, 0.2, 0, [[0.5, 0], [0.4, 0.2], [0.2, 0.36], [0.16, 0.8], [0.26, 0.92], [0.95, 1.14], [1.02, 1.22], [0.92, 1.2], [0, 1.1]], 20);
    lathe(0, 1.3, 0, [[0.14, 0], [0.1, 0.45], [0.18, 0.54], [0.5, 0.68], [0.54, 0.74], [0.46, 0.72], [0.08, 0.68], [0.06, 0.95], [0.1, 1.02], [0, 1.14]], 14);
    paint(1); // falling water
    count(10, (i) => { const a = (i / 10) * TURN, c = Math.cos(a), n = Math.sin(a); pipe([[c * 0.95, 1.4, n * 0.95], [c * 1.12, 1.3, n * 1.12], [c * 1.22, 0.9, n * 1.22], [c * 1.26, 0.41, n * 1.26]], [0.012, 0.016, 0.02, 0.028], 4); });
  }, s);
}
function statue(x, z, yaw = 0) {
  put(x, z, yaw, () => {
    shadow(2.4, 2.4, { dark: 0.16, edge: 0.3 });
    paint(STONE); box(0, 0, 0, 2.4, 0.22, 2.4); box(0, 0.22, 0, 1.9, 0.2, 1.9);
    paint(0.95); box(0, 0.42, 0, 1.2, 1.5, 1.2); paint(STONE); soft(0, 0.42, 0, 1.36, 0.18, 1.36, 0.05); soft(0, 1.88, 0, 1.42, 0.16, 1.42, 0.05);
    paint(0.75); box(0, 1.0, 0.61, 0.7, 0.4, 0.02);
    paint(0.84); // an abstract figure: three curves that lean on each other
    pipe([[-0.4, 2.0, 0.1], [-0.42, 2.8, 0.05], [-0.1, 3.6, 0], [0.1, 4.2, 0]], [0.22, 0.2, 0.15, 0.05], 10);
    pipe([[0.4, 2.0, -0.1], [0.46, 2.7, 0], [0.2, 3.4, 0.02], [-0.16, 3.9, 0.05]], [0.2, 0.19, 0.14, 0.05], 10);
    blob(0.02, 4.42, 0, 0.2, 0.23, 0.2, { lump: 0, level: 2 });
  });
}
// An open pavilion with posts, a railing and a roof. n: its number of sides.
function bandstand(x, z, r = 3, n = 8, tall = 2.7) {
  put(x, z, 0, () => {
    shadow(r * 2.4, r * 2.4, { round: true, dark: 0.15, edge: 0.6 });
    const at = (i, k = 1) => [Math.cos((i / n) * TURN) * r * k, -Math.sin((i / n) * TURN) * r * k];
    paint(STONE); lathe(0, 0, 0, [[r * 1.24, 0], [r * 1.24, 0.17], [r * 1.16, 0.171], [r * 1.16, 0.34], [r * 1.08, 0.341], [r * 1.08, 0.5], [0, 0.5]], n);
    paint(0.96);
    count(n, (i) => { const [px, pz] = at(i); lathe(px, 0.5, pz, [[0.13, 0], [0.13, 0.2], [0.08, 0.26], [0.075, tall - 0.22], [0.13, tall - 0.12], [0.13, tall], [0, tall]], 8); });
    count(n, (i) => {
      const [a, b] = [at(i), at(i + 1)], front = Math.abs((i + 0.5) / n - 0.75) < 0.6 / n;
      const beam = (y, rr) => pipe([[a[0], y, a[1]], [b[0], y, b[1]]], rr, 4);
      beam(0.5 + tall, 0.12);
      for (const k of [0.25, 0.5, 0.75]) { const g = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; if (!front) pipe([[g[0], 0.55, g[1]], [g[0], 1.35, g[1]]], 0.025, 4); }
      if (!front) { beam(1.38, 0.045); beam(0.68, 0.03); }
    });
    painted(0.86, () => lathe(0, 0.5 + tall, 0, [[r * 1.24, 0.02], [r * 1.24, 0.1], [r * 0.72, 0.75], [r * 0.34, 1.35], [0.12, 1.75]], n));
    painted(0.7, () => lathe(0, 0.5 + tall, 0, [[0, 0.6], [r * 1.22, 0.03]].reverse(), n));
    paint(METAL); lathe(0, 2.2 + tall, 0, [[0.14, 0], [0.18, 0.12], [0.05, 0.24], [0.03, 0.8], [0, 0.85]], 8);
  });
}
// A bridge along local X, with a stream or path of width w under it.
function archBridge(x, z, yaw, w = 5, deep = 1.9) {
  put(x, z, yaw, () => {
    const n = 10, top = (t) => 0.12 + Math.sin(t * Math.PI) * 1.05, low = (t) => Math.max(0, Math.sin(Math.min(1, Math.max(0, (t - 0.14) / 0.72)) * Math.PI) * 0.86);
    const px = (t) => (t - 0.5) * w * 1.5;
    shadow(w * 1.4, deep, { dark: 0.2, edge: 0.4 });
    paint(0.92);
    for (let i = 0; i < n; i++) {
      const [a, b] = [i / n, (i + 1) / n];
      face([[px(a), top(a), deep / 2], [px(b), top(b), deep / 2], [px(b), top(b), -deep / 2], [px(a), top(a), -deep / 2]]);
      painted(0.7, () => face([[px(a), low(a), -deep / 2], [px(b), low(b), -deep / 2], [px(b), low(b), deep / 2], [px(a), low(a), deep / 2]]));
      painted(0.86, () => { for (const s of [1, -1]) { const q = [[px(a), low(a), s * deep / 2], [px(b), low(b), s * deep / 2], [px(b), top(b), s * deep / 2], [px(a), top(a), s * deep / 2]]; face(s > 0 ? q : q.reverse()); } });
    }
    for (const s of [1, -1]) {
      paint(0.95); pipe(Array.from({ length: n + 1 }, (_, i) => [px(i / n), top(i / n) + 0.86, s * (deep / 2 - 0.07)]), 0.055, 6);
      paint(0.88); count(n + 1, (i) => pipe([[px(i / n), top(i / n), s * (deep / 2 - 0.07)], [px(i / n), top(i / n) + 0.86, s * (deep / 2 - 0.07)]], 0.032, 5));
    }
  });
}
function swings(x, z, yaw) {
  put(x, z, yaw, () => {
    shadow(3.2, 1.1, { dark: 0.12, edge: 0.4 });
    paint(0.8);
    for (const s of [-1.6, 1.6]) for (const d of [-0.75, 0.75]) pipe([[s * 1.08, 0, d], [s, 2.4, 0]], 0.05, 6);
    pipe([[-1.7, 2.4, 0], [1.7, 2.4, 0]], 0.055, 6);
    for (const c of [-0.72, 0.72]) {
      paint(0.62); for (const k of [-0.22, 0.22]) pipe([[c + k, 2.38, 0], [c + k, 0.5, 0.06]], 0.01, 3);
      paint(0.74); box(c, 0.47, 0.06, 0.5, 0.035, 0.2, { skip: "" });
    }
  });
}
function slide(x, z, yaw) {
  put(x, z, yaw, () => {
    shadow(1, 3.4, { z: 0.6, dark: 0.14, edge: 0.3 });
    paint(0.78); for (const s of [-0.42, 0.42]) { for (const d of [-0.42, -1.1]) pipe([[s, 0, d], [s, d < -1 ? 2.3 : 2.35, d]], 0.04, 6); pipe([[s, 2.3, -1.1], [s, 2.35, -0.42]], 0.035, 5); }
    for (let i = 1; i <= 5; i++) pipe([[-0.42, i * 0.27, -1.1], [0.42, i * 0.27, -1.1]], 0.026, 4);
    paint(0.88); box(0, 1.48, -0.76, 0.9, 0.05, 0.72, { skip: "" });
    paint(0.97);
    const path = [[1.53, -0.4], [1.42, -0.1], [0.98, 0.6], [0.5, 1.4], [0.26, 1.95], [0.2, 2.45]];
    const row = (px, up) => path.map(([y, d]) => [px, y + up, d]);
    for (let i = 0; i + 1 < path.length; i++) {
      const strip2 = (a, b) => { const q = [a[i], a[i + 1], b[i + 1], b[i]]; face(q); face([...q].reverse()); };
      strip2(row(-0.3, 0), row(0.3, 0)); painted(0.86, () => { strip2(row(-0.34, 0.16), row(-0.3, 0)); strip2(row(0.3, 0), row(0.34, 0.16)); });
    }
  });
}
function hedge(x, z, w, h, d, yaw = 0) {
  put(x, z, yaw, () => {
    shadow(w, d, { dark: 0.18 });
    paint(0.93); soft(0, 0, 0, w, h, d, 0.12);
    painted(0.99, () => count(Math.round(w * 2.2), () => blob(rand(-w / 2 + 0.15, w / 2 - 0.15), h - 0.02, rand(-d / 2 + 0.1, d / 2 - 0.1), 0.2, 0.09, 0.17, { level: 0, lump: 0.2 })));
  });
}
function topiary(x, z, s = 1) {
  put(x, z, 0, () => {
    shadow(0.8, 0.8, { round: true });
    paint(0.85); lathe(0, 0, 0, [[0.24, 0], [0.32, 0.42], [0.36, 0.44], [0.36, 0.52], [0.3, 0.52], [0, 0.46]], 12);
    painted(0.7, () => pipe([[0, 0.45, 0], [0, 1.7, 0]], 0.03, 5));
    paint(0.96); blob(0, 0.98, 0, 0.42, 0.42, 0.42, { level: 2, lump: 0.05, under: 0.8 }); blob(0, 1.72, 0, 0.3, 0.3, 0.3, { lump: 0.05, under: 0.8 });
  }, s);
}
// Water with a stony edge: outline points around x, z.
function pond(x, z, rx, rz, { reeds = 10, lilies = 5, stones = 30 } = {}) {
  put(x, z, 0, () => {
    const wobble = [rand(0, 6), rand(0, 6)], edge = (a, k = 1) => { const r = k * (1 + 0.1 * Math.sin(a * 2 + wobble[0]) + 0.06 * Math.sin(a * 3 + wobble[1])); return [Math.cos(a) * rx * r, Math.sin(a) * rz * r]; };
    const n = 30, all = (k) => Array.from({ length: n }, (_, i) => edge((i / n) * TURN, k));
    const [bank, water, deep] = [all(1.06), all(0.94), all(0.55)];
    count(n, (i) => { const j = (i + 1) % n; mark([bank[i], bank[j], water[j], water[i]], 0.88, 0.012); mark([water[i], water[j], deep[j], deep[i]], [0.8, 0.8, 0.9, 0.9], 0.012); });
    mark(deep, 0.9, 0.012);
    count(3, (i) => { const a = rand(0, TURN), k = rand(0.1, 0.45); for (const r of [0.22, 0.42, 0.62]) ring(Math.cos(a) * rx * k, Math.sin(a) * rz * k, r, r + 0.018, 0.99, 0.018, 18, 0.9); });
    count(stones, (i) => { const [px, pz] = edge((i / stones) * TURN + rand(-0.05, 0.05), 1.03), r = rand(0.16, 0.36); paint(rand(0.84, 0.96)); blob(px, r * 0.2, pz, r, r * 0.6, r * 0.8, { lump: 0.14, level: r > 0.25 ? 1 : 0 }); });
    count(lilies, () => { const a = rand(0, TURN), k = rand(0.45, 0.8), [px, pz] = edge(a, k), r = rand(0.12, 0.2); mark(Array.from({ length: 10 }, (_, i) => { const b = 0.3 + (i / 9) * 5.7; return i ? [px + Math.cos(b) * r, pz + Math.sin(b) * r] : [px, pz]; }), 0.72, 0.022); });
    count(reeds, () => {
      const [px, pz] = edge(2.6 + rand(-0.6, 0.6), rand(0.9, 1)), h = rand(0.7, 1.25), l = rand(-0.12, 0.12);
      paint(0.8); pipe([[px, 0, pz], [px + l * 0.4, h * 0.6, pz], [px + l, h, pz]], 0.011, 3);
      if (chance(0.6)) { paint(0.62); lathe(px + l, h - 0.05, pz, [[0, 0], [0.028, 0.03], [0.028, 0.18], [0, 0.21]], 5); }
    });
  });
}
function hills(n = 13, low = 3, high = 7.5) {
  count(n, (i) => { const a = (i / n) * TURN + rand(-0.15, 0.15), d = rand(43, 49); paint(0.98); blob(Math.cos(a) * d, -1.2, Math.sin(a) * d, rand(10, 14), rand(low, high), rand(9, 13), { lump: 0.03, level: 2 }); });
}
// Trees and undergrowth wherever free(x, z) allows it.
function wood(n, free, kinds, { near = 6.5, size = [0.95, 1.5] } = {}) {
  const placed = [];
  for (let i = 0; placed.length < n && i < 2500; i++) {
    const a = rand(0, TURN), d = rand(near, 29), x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (!free(x, z) || placed.some(([px, pz]) => Math.hypot(px - x, pz - z) < 3.3)) continue;
    placed.push([x, z]);
    const kind = pick(kinds), s = rand(...size);
    if (kind === "pine") pine(x, z, s * 1.15); else leafy(x, z, s, kind);
  }
  for (let i = 0, k = 0; k < 40 && i < 400; i++) {
    const a = rand(0, TURN), d = rand(3.6, 14), x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (!free(x, z)) continue;
    k++;
    if (k % 5 === 0) bush(x, z, rand(0.7, 1.15)); else if (k % 11 === 0) rocks(x, z, rand(0.5, 0.9)); else grass(x, z, rand(0.9, 1.5));
  }
}
const winding = (z0, z1, sway, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [Math.sin(t * 5) * sway * Math.min(1, t * 3), z0 + (z1 - z0) * t]; });
const offPath = (path, w) => (x, z) => path.every(([px, pz]) => Math.hypot(px - x, pz - z) > w);
const all = (...tests) => (x, z) => tests.every((t) => t(x, z));
const awayFrom = (x, z, r) => (px, pz) => Math.hypot(px - x, pz - z) > r;

export const park = [
  // 1. A pond, and a path to a bandstand
  () => {
    const path = winding(-3.4, -24, 0.9);
    hills(); strip(path, 1.7, 0.93); strip(path, 1.35, 0.96, 0.014);
    pond(-8.4, -7, 3.5, 2.8); bandstand(0.2, -27.5);
    bench(2.9, -5.4, -0.35); bench(-3.6, -4.4, 0.5); bench(5, 2.5, -HALF - 0.4); bin(4.2, -5.5);
    lamp(2.1, -7.4); lamp(-2.2, -11.4); lamp(2, -16); lamp(-5.2, 2.6);
    flowers(4.4, -8.6, 0.9); flowers(-4.2, 4.2, 0.7, 12);
    wood(34, all(offPath(path, 2.4), awayFrom(-8.4, -7, 5.2), awayFrom(0.2, -27.5, 5.2), awayFrom(4.4, -8.6, 2)), ["round", "round", "oak", "pine", "birch"]);
  },
  // 2. A stream under an arched bridge
  () => {
    const stream = Array.from({ length: 27 }, (_, i) => [-32 + i * 2.5, -8.6 + Math.sin(i * 0.55) * 1.3]);
    const path = [[0, -3.6], [0.2, -5.4], [0.1, -7]], beyond = winding(-11.6, -30, 1.4, 14);
    hills(13, 4, 9);
    strip(stream, 3.6, 0.88, 0.01); strip(stream, 3.0, 0.8, 0.014, 2.5); strip(stream, 1.4, 0.87, 0.018, 2.5);
    strip(path, 1.6, 0.94); strip(beyond, 1.6, 0.94);
    count(46, (i) => { const [x, z] = stream[Math.floor(rand(4, 23))], s = i % 2 ? 1 : -1, r = rand(0.16, 0.42); if (Math.abs(x) < 2.6) return; paint(rand(0.84, 0.95)); blob(x + rand(-1.2, 1.2), r * 0.2, z + s * rand(1.55, 2.0), r, r * 0.62, r * 0.8, { lump: 0.14, level: r > 0.28 ? 1 : 0 }); });
    archBridge(0.1, -9.2, HALF, 4.3, 1.9);
    bench(3.6, -5.2, -0.5); bench(-4.4, 1.8, HALF + 0.2); lamp(-1.9, -5.6, 3.3, "lantern"); lamp(2, -13.4, 3.3, "lantern"); lamp(-2.4, -20, 3.3, "lantern");
    picnicTable(-5.4, -3.2, 0.5); picnicTable(5.8, 3.6, -0.4);
    const wet = (x, z) => stream.every(([sx, sz]) => Math.hypot(sx - x, sz - z) > 3.1);
    wood(36, all(wet, offPath(path, 2.2), offPath(beyond, 2.4), awayFrom(-5.4, -3.2, 2.6), awayFrom(5.8, 3.6, 2.6), awayFrom(3.6, -5.2, 1.5)), ["birch", "birch", "round", "oak"]);
  },
  // 3. A formal garden around a fountain
  () => {
    hills(12, 2.5, 5);
    strip([[0, -3.4], [0, -6]], 2.4, 0.94); ring(0, -9.5, 3.0, 4.6, 0.94, 0.01, 32); strip([[0, -13.4], [0, -36]], 2.4, 0.94);
    strip([[-4.4, -9.5], [-20, -9.5]], 2, 0.94); strip([[4.4, -9.5], [20, -9.5]], 2, 0.94);
    fountain(0, -9.5, 1.05); statue(0, -31);
    for (const s of [-1, 1]) {
      for (const z of [-15.5, -19.5, -23.5, -27.5]) leafy(s * 3.4, z, 1, "round");
      for (const [z, w] of [[-4.6, 3.2], [-14.2, 3.4]]) hedge(s * 4.1, z, w, 0.62, 0.55);
      hedge(s * 5.9, 0.6, 6.2, 0.62, 0.55, HALF); topiary(s * 2.05, -4.6); topiary(s * 6.1, -4.6); topiary(s * 6.1, -14.2); topiary(s * 2.05, -14.2);
      bench(s * 5.1, -7.1, s * -0.9); bench(s * 5.1, -11.9, s * -2.2); lamp(s * 2.1, -17.5); lamp(s * 2.1, -25.5); lamp(s * 7.4, -7.9);
      flowers(s * 7.4, -2.4, 1); flowers(s * 7.4, 1.4, 1);
    }
    hedge(0, 5.6, 8.4, 0.62, 0.55); bench(0, 4.7, Math.PI);
    wood(28, (x, z) => (Math.abs(x) > 9.6 || z > 7.5) && Math.abs(z + 9.5) > 1.9, ["round", "oak", "round", "pine"], { near: 8 });
  },
  // 4. A playground and a meadow for picnics
  () => {
    const path = winding(-3.6, -30, -2.2);
    hills(14, 3, 6.5); strip(path, 1.6, 0.94);
    disc(6.8, -7.2, 3.9, 0.92, 0.01, 26); swings(5.4, -8.6, 0.35); slide(8.6, -6.4, -0.5);
    put(6.6, -5, 0.3, () => { // a sandpit with a bucket
      paint(WOOD + 0.1); for (const [x, z, w, d] of [[0, 0.75, 1.7, 0.16], [0, -0.75, 1.7, 0.16], [0.77, 0, 0.16, 1.4], [-0.77, 0, 0.16, 1.4]]) box(x, 0, z, w, 0.2, d);
      mark([[-0.7, -0.68], [0.7, -0.68], [0.7, 0.68], [-0.7, 0.68]], 0.97, 0.09); paint(0.97); blob(0.2, 0.05, -0.2, 0.36, 0.2, 0.32, { lump: 0.05 }); paint(0.75); tube(-0.3, 0.09, 0.25, 0.08, 0.11, 0.18, 10);
    });
    picnicTable(-5.2, -5.2, 0.4); picnicTable(-8.4, -3, -0.5); picnicTable(-6.2, 3.4, 1.2);
    put(-4.2, -9, 0.3, () => { shadow(1.9, 1.5, { dark: 0.1, edge: 0.1 }); mark([[-0.95, -0.75], [0.95, -0.75], [0.95, 0.75], [-0.95, 0.75]], 0.84, 0.028); for (const k of [-0.55, 0, 0.55]) mark([[k - 0.1, -0.75], [k + 0.1, -0.75], [k + 0.1, 0.75], [k - 0.1, 0.75]], 0.97, 0.034); paint(0.75); soft(0.4, 0.03, 0.2, 0.46, 0.26, 0.3, 0.05); pipe([[0.2, 0.26, 0.2], [0.27, 0.5, 0.2], [0.53, 0.5, 0.2], [0.6, 0.26, 0.2]], 0.014, 4); });
    bench(3.7, -3.9, -0.7); bench(-2.9, -13, 0.9); lamp(2.2, -5.6); lamp(-3.6, -7.2); lamp(2.6, -15); bin(-3.6, -4.2);
    flowers(-3.8, 5, 0.9); flowers(3.6, 5.2, 0.9);
    wood(34, all(offPath(path, 2.4), awayFrom(6.8, -7.2, 5), awayFrom(-5.2, -5.2, 2.6), awayFrom(-8.4, -3, 2.6), awayFrom(-6.2, 3.4, 2.6), awayFrom(-4.2, -9, 2.4), awayFrom(-3.8, 5, 1.8), awayFrom(3.6, 5.2, 1.8)), ["oak", "round", "round", "birch"]);
  },
  // 5. A lake among the pines, with a jetty and a boathouse
  () => {
    hills(14, 6, 13);
    pond(1.5, -17, 13, 8.6, { reeds: 26, lilies: 16, stones: 60 });
    const path = [[0, -3.5], [0.3, -5.4], [0.8, -7.4]];
    strip(path, 1.4, 0.94);
    paint(0.86); count(17, (i) => box(0.9, 0.42, -7.2 - i * 0.34, 1.6, 0.05, 0.31, { skip: "" })); // the jetty
    paint(WOOD); for (const z of [-7.4, -9.2, -11, -12.6]) for (const s of [-0.72, 0.72]) tube(0.9 + s, 0, z, 0.07, 0.07, z < -11 ? 0.95 : 0.5, 7);
    put(3, -11.4, 0.5, () => { // a rowing boat
      const rib = (z, w, h) => [-1, -0.75, -0.35, 0, 0.35, 0.75, 1].map((k) => [k * w, 0.04 + h * k * k, z]);
      const hull = [rib(-1.35, 0.04, 0.52), rib(-0.9, 0.4, 0.44), rib(-0.2, 0.56, 0.4), rib(0.6, 0.54, 0.4), rib(1.15, 0.42, 0.44)];
      shadow(1.1, 2.5, { dark: 0.2 });
      paint(0.95); sheet(hull.map((r) => r.map(([x, y, z]) => [x, y, z])), { solid: false }); paint(0.8); sheet(hull.map((r) => [...r].reverse().map(([x, y, z]) => [x * 0.96, y + 0.02, z])), { solid: false });
      paint(0.88); for (const z of [-0.45, 0.45]) box(0, 0.3, z, 0.96, 0.04, 0.22, { skip: "" });
    });
    put(-13, -12, 0.9, () => { // the boathouse
      shadow(4.6, 5.6, { dark: 0.18, edge: 0.4 }); paint(0.93); box(0, 0, 0, 4, 2.5, 5, { foot: 0.86 });
      paint(0.84); count(11, (i) => boxes([-2.02, 0.2 + i * 0.2, 0, 0.03, 0.03, 5], [2.02, 0.2 + i * 0.2, 0, 0.03, 0.03, 5], [0, 0.2 + i * 0.2, 2.52, 4, 0.03, 0.03]));
      paint(0.93); cut([[-2, 2.5], [2, 2.5], [0, 4.1]], 5); paint(0.8);
      for (const s of [-1, 1]) inside({ x: s * 1.12, y: 3.32, roll: s * -0.675 }, () => box(0, -0.06, 0, 3.15, 0.1, 5.7, { skip: "" }));
      paint(0.66); box(0, 0, 2.53, 2, 2, 0.04); paint(0.97); boxes([0, 0, 2.56, 0.06, 2, 0.04], [0, 2, 2.56, 2.2, 0.1, 0.06], [-1.05, 0, 2.56, 0.1, 2, 0.06], [1.05, 0, 2.56, 0.1, 2, 0.06]);
    });
    rocks(-3.6, -5.6, 1.6); rocks(5.6, -5.9, 2.1); rocks(6.7, -5.2, 1.1); rocks(-6, 2.2, 1.4); bench(-2.6, -5, 0.2); bench(4.8, 3, -2.2); lamp(2.1, -5.9, 3.2, "lantern"); lamp(-5.2, -2.4, 3.2, "lantern");
    put(-4.6, 4, 0, () => { // a campfire
      shadow(1.1, 1.1, { round: true, dark: 0.26, edge: 0.3 }); count(9, (i) => { const a = (i / 9) * TURN; paint(rand(0.82, 0.94)); blob(Math.cos(a) * 0.5, 0.06, Math.sin(a) * 0.5, 0.17, 0.13, 0.14, { level: 0 }); });
      paint(0.68); count(5, (i) => { const a = i * 1.26; pipe([[Math.cos(a) * 0.36, 0.03, Math.sin(a) * 0.36], [0, 0.46, 0]], 0.045, 6); });
      paint(0.82); for (const [x, z, a] of [[0, 1.4, 0], [1.4, -0.2, HALF]]) put(x, z, a, () => { shadow(1.4, 0.3, {}); inside({ x: -0.7, y: 0.2, roll: -HALF }, () => tube(0, 0, 0, 0.19, 0.19, 1.4, 10)); });
    });
    wood(44, all((x, z) => ((x - 1.5) / 14.8) ** 2 + ((z + 17) / 10.4) ** 2 > 1, offPath(path, 2.6), awayFrom(-13, -12, 5), awayFrom(-4.6, 4, 3.2), awayFrom(5.8, -5.6, 2.4)), ["pine", "pine", "pine", "birch"], { size: [1, 1.8] });
  },
];

// ---------------------------------------------------------------- cars
// Sizes in metres. Heights along the side view: bonnet, waist (where the windows
// start) and boot, and where the cabin begins, tops out, and ends, from 0 at the front.
const CARS = {
  sedan: { L: 4.6, W: 1.82, H: 1.43, nose: 0.68, hood: 0.86, waist: 0.93, boot: 0.96, tail: 0.86, cabin: [0.27, 0.43, 0.66, 0.84] },
  hatch: { L: 4.0, W: 1.78, H: 1.48, nose: 0.7, hood: 0.9, waist: 0.96, boot: 1.0, tail: 0.96, cabin: [0.24, 0.42, 0.8, 0.96] },
  suv: { L: 4.65, W: 1.92, H: 1.74, nose: 0.84, hood: 1.04, waist: 1.1, boot: 1.12, tail: 1.06, cabin: [0.27, 0.4, 0.86, 0.965], lift: 0.06 },
  van: { L: 5.1, W: 1.98, H: 2.05, nose: 0.86, hood: 1.08, waist: 1.18, boot: 1.2, tail: 1.18, cabin: [0.16, 0.33, 0.95, 0.985], lift: 0.04, closed: true },
};
// Its nose points along -Z.
function car(x, z, yaw, kind = "sedan", { color = 1, taxi = false } = {}) {
  const c = CARS[kind], { L, W, H, lift = 0 } = c, w = W / 2, Z = (t) => (t - 0.5) * L;
  inside({ x, z, yaw, y: 0.02 }, () => {
    shadow(W * 0.98, L * 0.97, { dark: 0.34, edge: 0.22, y: 0.012 });
    // The body: slices from front to back, each from one sill over the top to the other.
    const slice = (t, wide, low, top, crown = 0.03) => {
      const a = w * wide, mid = low + (top - low) * 0.52;
      const half = [[a * 0.9, low], [a * 0.985, low + 0.09], [a, mid], [a * 0.975, top - 0.07], [a * 0.9, top - 0.015], [a * 0.5, top + crown * 0.7]];
      return [...half.map(([px, y]) => [px, y, Z(t)]), [0, top + crown, Z(t)], ...[...half].reverse().map(([px, y]) => [-px, y, Z(t)])];
    };
    const low = 0.2 + lift, body = [
      slice(0, 0.72, low + 0.14, c.nose - 0.1, 0), slice(0.012, 0.84, low + 0.05, c.nose - 0.03, 0.01), slice(0.05, 0.93, low, c.nose + 0.04), slice(0.14, 0.985, low, (c.nose + c.hood) / 2 + 0.05),
      slice(c.cabin[0], 1, low, c.hood + 0.02), slice(0.5, 1, low, c.waist, 0), slice(0.8, 0.995, low, c.boot, 0.01), slice(0.94, 0.95, low + 0.02, c.boot - 0.02), slice(0.988, 0.88, low + 0.07, c.tail - 0.02, 0.01), slice(1, 0.8, low + 0.16, c.tail - 0.1, 0),
    ];
    paint(color); sheet(body);
    const cap = (row, back) => { const q = back ? row : [...row].reverse(); face(q); };
    cap(body[0], false); cap(body.at(-1), true);
    // The cabin: dark glass, a roof, and posts between them.
    const [t0, t1, t2, t3] = c.cabin, base = c.waist - 0.015, roof = H - 0.05, wb = w * 0.9, wr = w * (kind === "van" ? 0.84 : 0.71);
    const B = [[-wb, base, Z(t0)], [wb, base, Z(t0)], [wb, base, Z(t3)], [-wb, base, Z(t3)]], R = [[-wr, roof, Z(t1)], [wr, roof, Z(t1)], [wr, roof, Z(t2)], [-wr, roof, Z(t2)]];
    paint(0.6);
    face([B[1], B[0], R[0], R[1]]); face([B[3], B[2], R[2], R[3]]); face([B[2], B[1], R[1], R[2]]); face([B[0], B[3], R[3], R[0]]);
    paint(color);
    const across = (t, y, k) => [-1, -0.82, -0.4, 0, 0.4, 0.82, 1].map((s) => [s * wr * k, y - (Math.abs(s) === 1 ? 0.045 : 0) + (1 - s * s) * 0.025, Z(t)]);
    const mid = (t1 + t2) / 2;
    sheet([across(t1 - 0.012, roof - 0.01, 0.98), across(t1 + 0.03, roof + 0.03, 1.01), across(mid, roof + 0.05, 1.02), across(t2 - 0.03, roof + 0.035, 1.01), across(t2 + 0.012, roof - 0.01, 0.98)]);
    const post = (a, b, r = 0.036) => pipe([a, b], r, 5);
    for (let i = 0; i < 4; i++) post(B[i], R[i], i > 1 ? 0.055 : 0.036);
    for (const s of [-1, 1]) {
      const k = c.closed ? [0.42, 0.64] : [0.5, 0.74];
      for (const t of k) { if (!c.closed && t > t2 + 0.03) continue; const lean = (t < t2 ? 1 : 0.8); post([s * wb, base, Z(t)], [s * wr * lean, roof, Z(t)], 0.03); }
      if (c.closed) face([[s * (wb + 0.012), base, Z(0.42)], [s * (wb + 0.012), base, Z(0.97)], [s * (wr + 0.012), roof, Z(0.945)], [s * (wr + 0.012), roof, Z(0.42)]][s > 0 ? "reverse" : "slice"]());
      // Doors, handles, a mirror, the sill
      const line = (t, y0, y1) => { const q = [[s * (w + 0.004), y0, Z(t) + 0.007], [s * (w + 0.004), y0, Z(t) - 0.007], [s * (w * 0.985 + 0.003), y1, Z(t) - 0.007], [s * (w * 0.985 + 0.003), y1, Z(t) + 0.007]]; paint(0.66); face(s > 0 ? q : q.reverse()); };
      for (const t of [t0 + 0.045, k[0] + 0.012, k[1] + (c.closed ? 0.2 : 0.02)]) line(t, low + 0.12, c.waist - 0.09);
      paint(0.7); for (const t of [k[0] - 0.035, k[1] - 0.035]) box(s * (w + 0.004), c.waist - 0.19, Z(t), 0.03, 0.03, 0.16, { skip: "" });
      box(s * (w - 0.03), low - 0.02, Z(0.49), 0.07, 0.08, L * 0.44, { skip: "" });
      paint(color); soft(s * (w + 0.09), c.waist + 0.0, Z(t0 + 0.055), 0.16, 0.13, 0.09, 0.035);
      // Wheels, in dark arches
      for (const t of [0.175, 0.8]) {
        const r = 0.33 + lift * 0.4, n = 14, arch = Array.from({ length: n }, (_, i) => { const a = (i / (n - 1)) * Math.PI * 1.24 - 0.377; return [s * (w * (t < 0.2 ? 0.992 : 0.998) + 0.008), Math.max(r + Math.sin(a) * r * 1.17, low - 0.01), Z(t) + Math.cos(a) * r * 1.17]; });
        paint(0.52); face(s > 0 ? [...arch].reverse() : arch); 
        inside({ x: s * (w - 0.2), y: r, z: Z(t), roll: s * -HALF }, () => {
          paint(0.55); lathe(0, 0, 0, [[r * 0.8, 0], [r * 0.97, 0.02], [r, 0.05], [r, 0.18], [r * 0.95, 0.215], [r * 0.68, 0.222]], 18);
          paint(0.88); lathe(0, 0, 0, [[r * 0.68, 0.222], [r * 0.62, 0.2], [r * 0.2, 0.19], [r * 0.16, 0.225], [0, 0.23]], 18);
          paint(0.6); count(5, (i) => { const a = (i / 5) * TURN + 0.3, f = (d, o) => [Math.cos(a + o) * r * d, 0.207, Math.sin(a + o) * r * d]; face([f(0.28, -0.3), f(0.28, 0.3), f(0.57, 0.36), f(0.57, -0.36)].reverse()); });
        });
      }
      // Lights
      paint(1); soft(s * w * 0.66, c.nose - 0.15, Z(0.016), 0.36, 0.13, 0.12, 0.05); paint(0.7); soft(s * w * 0.72, c.tail - 0.22, Z(0.986), 0.3, 0.15, 0.1, 0.04);
    }
    paint(0.58); soft(0, c.nose - 0.17, Z(0.001), 0.72, 0.11, 0.05, 0.02); soft(0, low + 0.1, Z(0.004), W * 0.7, 0.1, 0.08, 0.03); soft(0, low + 0.12, Z(0.996), W * 0.72, 0.1, 0.08, 0.03);
    paint(0.97); box(0, c.nose - 0.32, Z(-0.004), 0.44, 0.1, 0.03, { skip: "" }); box(0, c.tail - 0.34, Z(1.003), 0.44, 0.1, 0.03, { skip: "" });
    if (taxi) { paint(0.98); soft(0, H + 0.03, Z(mid - 0.04), 0.5, 0.15, 0.2, 0.04); paint(0.66); for (const s of [-1, 1]) count(12, (i) => { const zc = Z(0.34 + i * 0.03), y = c.waist - 0.3 - (i % 2) * 0.06, q = [[s * (w + 0.006), y, zc + 0.069], [s * (w + 0.006), y, zc - 0.069], [s * (w + 0.006), y + 0.06, zc - 0.069], [s * (w + 0.006), y + 0.06, zc + 0.069]]; face(s > 0 ? q : q.reverse()); }); }
  });
}
function bus(x, z, yaw) {
  inside({ x, z, yaw, y: 0.02 }, () => {
    const L = 10.5, W = 2.5, H = 3;
    shadow(W, L, { dark: 0.34, y: 0.012 }); paint(0.98); soft(0, 0.3, 0, W, H - 0.3, L, 0.16);
    paint(0.6);
    for (const s of [-1, 1]) {
      count(6, (i) => { const c = -L / 2 + 1.5 + i * 1.52, q = [[s * (W / 2 + 0.006), 1.35, c + 0.7], [s * (W / 2 + 0.006), 1.35, c - 0.7], [s * (W / 2 + 0.006), 2.45, c - 0.7], [s * (W / 2 + 0.006), 2.45, c + 0.7]]; face(s > 0 ? q : q.reverse()); });
      for (const wz of [-3.3, 3.1]) inside({ x: s * (W / 2 - 0.24), y: 0.46, z: wz, roll: s * -HALF }, () => { painted(0.55, () => lathe(0, 0, 0, [[0.46, 0], [0.46, 0.22], [0.3, 0.27]], 18)); painted(0.88, () => lathe(0, 0, 0, [[0.3, 0.27], [0.12, 0.2], [0, 0.24]], 14)); });
      painted(1, () => { soft(s * 0.9, 0.7, -L / 2, 0.36, 0.18, 0.08, 0.03); }); painted(0.7, () => { soft(s * 1.0, 0.8, L / 2, 0.22, 0.4, 0.08, 0.03); });
      painted(0.82, () => box(s * (W / 2 + 0.004), 0.95, 0, 0.012, 0.16, L * 0.96, { skip: "" }));
    }
    box(0, 1.1, -L / 2 - 0.004, W * 0.88, 1.3, 0.02, { skip: "" }); box(0, 1.6, L / 2 + 0.004, W * 0.8, 0.9, 0.02, { skip: "" });
    painted(0.7, () => box(0, 2.52, -L / 2 - 0.008, W * 0.7, 0.26, 0.02, { skip: "" }));
  });
}
function bicycle(x, z, yaw) {
  put(x, z, yaw, () => inside({ roll: 0.1 }, () => {
    paint(0.6);
    for (const wz of [-0.52, 0.52]) { pipe(Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * TURN; return [0, 0.34 + Math.sin(a) * 0.33, wz + Math.cos(a) * 0.33]; }), 0.016, 4); count(4, (i) => { const a = (i / 4) * Math.PI; pipe([[0, 0.34 + Math.sin(a) * 0.32, wz + Math.cos(a) * 0.32], [0, 0.34 - Math.sin(a) * 0.32, wz - Math.cos(a) * 0.32]], 0.004, 3); }); }
    paint(0.75); for (const p of [[[0, 0.34, 0.52], [0, 0.3, 0.05], [0, 0.72, -0.36], [0, 0.76, 0.2], [0, 0.34, 0.52]], [[0, 0.3, 0.05], [0, 0.92, 0.26]], [[0, 0.34, -0.52], [0, 0.95, -0.32]], [[-0.24, 0.98, -0.24], [0, 0.96, -0.33], [0.24, 0.98, -0.24]]]) pipe(p, 0.016, 4);
    soft(0, 0.92, 0.28, 0.13, 0.05, 0.26, 0.02);
  }));
}

// ---------------------------------------------------------------- buildings
// One side of a building, facing +Z at z = 0, w wide and h tall. detail: 2 close by, 1
// further off, 0 on the horizon.
function windows(w, h, { style, floor, bay, detail, from = 0 }) {
  const rows = Math.max(1, Math.floor((h - 0.5) / floor)), cols = Math.max(1, Math.round(w / bay)), step = w / cols, up = (h - 0.3) / rows;
  const pane = (x, y, pw, ph, z = 0.02) => face([[x - pw / 2, y, z], [x + pw / 2, y, z], [x + pw / 2, y + ph, z], [x - pw / 2, y + ph, z]]);
  for (let r = from; r < rows; r++) {
    const y = r * up + up * 0.24;
    if (style === "glass") {
      if (detail) for (let c = 0; c < cols; c++) { paint(rand(0.68, 0.82)); pane((c - (cols - 1) / 2) * step, r * up + 0.35, step - 0.12, up - 0.42); } else { paint(rand(0.72, 0.8)); pane(0, r * up + 0.35, w - 0.3, up - 0.5); }
    } else if (style === "ribbon") { paint(rand(0.68, 0.76)); pane(0, y, w - 0.5, up * 0.5); if (detail) { paint(0.93); for (let c = 1; c < cols; c++) pane((c - cols / 2) * step, y, 0.09, up * 0.5, 0.035); } }
    else for (let c = 0; c < cols; c++) {
      const x = (c - (cols - 1) / 2) * step, pw = Math.min(step * 0.56, 1.3), ph = up * 0.58;
      paint(rand(0.64, 0.78)); pane(x, y, pw, ph);
      if (detail > 0) { paint(1); box(x, y - 0.1, 0.06, pw + 0.22, 0.1, 0.14, { skip: detail > 1 ? "bk" : "bklr" }); }
      if (detail > 1) { paint(0.98); box(x, y + ph, 0.04, pw + 0.18, 0.14, 0.1, { skip: "tk" }); pane(x, y, 0.05, ph, 0.035); pane(x, y + ph * 0.52, pw, 0.05, 0.036); }
    }
  }
  if (style === "piers") { paint(1); for (let c = 0; c <= cols; c++) box((c - cols / 2) * step, 0, 0.08, 0.34, h, 0.2, { skip: "bk" }); }
}
function shopFront(w, color) {
  const cols = Math.max(1, Math.round(w / 4)), step = w / cols;
  for (let c = 0; c < cols; c++) inside({ x: (c - (cols - 1) / 2) * step }, () => {
    const q = step - 0.5, door = chance(0.5) ? -1 : 1;
    paint(0.62); box(-door * 0.55, 0.45, 0.02, q - 1.3, 2.05, 0.04, { skip: "bk" }); box(door * (q / 2 - 0.5), 0, 0.02, 0.95, 2.5, 0.04, { skip: "bk" });
    paint(1); box(0, 2.5, 0.08, q + 0.2, 0.55, 0.16, { skip: "k" }); box(door * (q / 2 - 1.05), 0, 0.05, 0.1, 2.5, 0.1, { skip: "bk" }); box(-door * 0.55, 0.28, 0.06, q - 1.25, 0.17, 0.14, { skip: "bk" }); box(-door * 0.55, 0.45, 0.05, 0.06, 2.05, 0.06, { skip: "bk" });
    paint(0.7); box(door * (q / 2 - 0.85), 0.95, 0.06, 0.04, 0.4, 0.05, { skip: "k" });
    paint(0.8); box(0, 2.66, 0.165, q * 0.55, 0.22, 0.02, { skip: "bk" });
    if (chance(0.65)) count(8, (i) => { // a striped awning
      const a = -q / 2 + (i * q) / 8, b = a + q / 8; paint(i % 2 ? color * 0.78 : 1);
      face([[a, 2.45, 1.25], [b, 2.45, 1.25], [b, 3.0, 0.18], [a, 3.0, 0.18]]); face([[b, 2.45, 1.25], [a, 2.45, 1.25], [a, 3.0, 0.18], [b, 3.0, 0.18]]); face([[a, 2.25, 1.25], [b, 2.25, 1.25], [b, 2.45, 1.25], [a, 2.45, 1.25]]); face([[b, 2.25, 1.25], [a, 2.25, 1.25], [a, 2.45, 1.25], [b, 2.45, 1.25]]);
    });
  });
}
function waterTank(x, y, z) {
  paint(METAL); for (const [a, b] of [[-0.6, -0.6], [0.6, -0.6], [0.6, 0.6], [-0.6, 0.6]]) pipe([[x + a, y, z + b], [x + a * 0.9, y + 1.3, z + b * 0.9]], 0.06, 4);
  paint(0.86); lathe(x, y + 1.3, z, [[1.0, 0], [1.0, 1.7], [1.08, 1.7], [0, 2.4]], 12); paint(0.7); for (const h of [0.3, 0.8, 1.3]) lathe(x, y + 1.3 + h, z, [[1.02, 0], [1.02, 0.05]], 12);
}
// style: brick, glass, ribbon, piers. shops puts them along its foot.
function building(x, z, w, d, h, style, { shops = false, steps = 0, tone = rand(0.86, 1), detail = far(x, z) < 17.5 ? 2 : far(x, z) < 29 ? 1 : 0, roof = true, y = 0 } = {}) {
  const floor = { brick: 3.1, glass: 3.6, ribbon: 3.4, piers: 3.3 }[style], bay = { brick: 2.1, glass: 1.9, ribbon: 2.4, piers: 1.7 }[style];
  gently(0.62, () => inside({ x, z, y }, () => {
    if (!y) shadow(w, d, { dark: 0.2, edge: 0.7 });
    let base = 0, ww = w, dd = d;
    for (let s = 0; s <= steps; s++) {
      const hh = s < steps ? (h - base) * 0.6 : h - base;
      paint(tone); box(0, base, 0, ww, hh, dd, { foot: base ? 1 : 0.88 });
      for (const [yaw, wide, deep] of [[0, ww, dd], [HALF, dd, ww], [Math.PI, ww, dd], [-HALF, dd, ww]]) {
        const nx = Math.sin(yaw), nz = Math.cos(yaw), ox = x + nx * deep / 2, oz = z + nz * deep / 2;
        if (nx * ox + nz * oz > (detail ? 6 : -4)) continue; // a side that nobody standing near the middle can see
        inside({ x: nx * deep / 2, z: nz * deep / 2, y: base, yaw }, () => {
          const shop = shops && !base; windows(wide - 0.3, hh, { style, floor, bay, detail, from: shop ? 1 : 0 });
          if (shop) { paint(0.97); box(0, floor + 0.1, 0.1, wide + 0.2, 0.28, 0.3, { skip: "k" }); if (detail) shopFront(wide - 0.4, tone); }
        });
      }
      paint(Math.min(1, tone + 0.05)); box(0, base + hh, 0, ww + 0.36, 0.34, dd + 0.36, { skip: "" }); if (detail && style !== "glass") box(0, base + hh - 0.42, 0, ww + 0.18, 0.16, dd + 0.18, { skip: "" });
      base += hh + 0.34; ww *= 0.72; dd *= 0.72;
      h += 0.34;
    }
    ww /= 0.72; dd /= 0.72;
    if (!roof) return;
    const kind = rand();
    if (kind < 0.35 && h < 40) waterTank(ww * 0.15, base, 0);
    else if (kind < 0.7) { paint(0.92); box(ww * 0.12, base, 0, ww * 0.4, 1.6, dd * 0.35); paint(0.82); box(-ww * 0.25, base, dd * 0.2, 1.1, 0.8, 1.1); lathe(-ww * 0.25, base + 0.8, dd * 0.2, [[0.4, 0], [0.4, 0.12], [0, 0.13]], 10); }
    else if (h > 16) { paint(0.75); pipe([[0, base, 0], [0, base + 5, 0]], [0.12, 0.03], 5); }
  }));
}
// A narrow town house with a front door and steps. Faces +Z before yaw.
function townHouse(x, z, yaw, w, h, roof, tone = rand(0.86, 1)) {
  gently(0.7, () => put(x, z, yaw, () => {
    const D = 7, detail = far(x, z) < 17 ? 2 : far(x, z) < 32 ? 1 : 0;
    inside({ z: -D / 2 }, () => {
      paint(tone); box(0, 0, 0, w, h, D, { foot: 0.88 });
      inside({ z: D / 2 }, () => {
        const bays = 3, step = w / bays, floors = Math.round(h / 3), up = h / floors;
        for (let f = 0; f < floors; f++) for (let b = 0; b < bays; b++) {
          const bx = (b - 1) * step, y = f * up + (f ? 0.75 : 1.1), ph = f ? up * 0.56 : 1.65;
          if (!f && b === 0) { // the door
            paint(0.66); box(bx, 0.6, 0.02, 1, 2.1, 0.04, { skip: "bk" }); paint(1); box(bx, 2.7, 0.12, 1.35, 0.16, 0.28, { skip: "k" }); for (const s of [-0.59, 0.59]) box(bx + s, 0.6, 0.06, 0.14, 2.1, 0.12, { skip: "bk" });
            paint(0.9); for (let i = 0; i < 4; i++) box(bx, 0, 0.25 + i * 0.28, 1.3, 0.6 - i * 0.15, 0.28); paint(0.62); for (const s of [-0.62, 0.62]) pipe([[bx + s, 1.5, 0.12], [bx + s, 0.95, 1.2], [bx + s, 0, 1.22]], 0.02, 4);
            continue;
          }
          paint(rand(0.63, 0.74)); box(bx, y, 0.01, step * 0.5, ph, 0.03, { skip: "bk" });
          paint(1); box(bx, y - 0.12, 0.08, step * 0.5 + 0.24, 0.12, 0.18, { skip: "k" }); box(bx, y + ph, 0.06, step * 0.5 + 0.2, 0.16, 0.14, { skip: "k" });
          if (detail) { box(bx, y, 0.035, 0.05, ph, 0.03, { skip: "bk" }); box(bx, y + ph * 0.5, 0.035, step * 0.5, 0.05, 0.03, { skip: "k" }); }
          if (detail > 1 && f === 1 && b) { paint(0.72); box(bx, y - 0.1, 0.24, step * 0.5, 0.18, 0.2, { skip: "k" }); paint(0.95); count(4, (i) => blob(bx + (i - 1.5) * 0.17, y + 0.13, 0.25, 0.11, 0.1, 0.1, { level: 0, lump: 0.2 })); }
        }
        paint(1); box(0, h - 0.1, 0.14, w + 0.04, 0.3, 0.36, { skip: "k" }); if (detail) count(Math.round(w / 0.5), (i) => box(-w / 2 + 0.25 + i * 0.5, h - 0.32, 0.1, 0.14, 0.22, 0.2, { skip: "k" }));
      });
      if (roof === "gable") { paint(tone); cut([[-w / 2, h], [w / 2, h], [w / 2 * 0.45, h + 1.5], [0.6, h + 1.5], [0.4, h + 2.3], [-0.4, h + 2.3], [-0.6, h + 1.5], [-w / 2 * 0.45, h + 1.5]], 0.4, D / 2 - 0.2); painted(0.8, () => cut([[-w / 2, h], [w / 2, h], [0, h + 2.1]], D - 0.5, -0.1)); painted(0.64, () => box(0, h + 0.45, D / 2, 0.7, 0.9, 0.04, { skip: "bk" })); }
      if (roof === "mansard") { paint(0.8); lathe(0, h + 0.2, 0, [[1, 0]], 4); sheet([[[-w / 2, h + 0.2, D / 2], [w / 2, h + 0.2, D / 2]], [[-w / 2, h + 2, D / 2 - 0.8], [w / 2, h + 2, D / 2 - 0.8]], [[-w / 2, h + 2.2, 0], [w / 2, h + 2.2, 0]]], { solid: false }); for (const s of [-1, 1]) { const q = [[s * w / 2, h, -D / 2], [s * w / 2, h, D / 2], [s * w / 2, h + 2, D / 2 - 0.8], [s * w / 2, h + 2.2, 0], [s * w / 2, h + 2.2, -D / 2]]; face(s > 0 ? q.reverse() : q); } for (const b of [-1, 1]) { paint(0.97); box((b * w) / 4, h + 0.4, D / 2 - 0.35, 1.05, 1.35, 0.7); paint(0.64); box((b * w) / 4, h + 0.55, D / 2 + 0.005, 0.7, 0.95, 0.02, { skip: "bk" }); } }
      paint(0.86); box(w / 2 - 0.5, h, -1, 0.7, roof === "flat" ? 1.6 : 3.1, 0.9); paint(0.75); for (const k of [-0.2, 0.2]) tube(w / 2 - 0.5, h + (roof === "flat" ? 1.6 : 3.1), -1 + k, 0.11, 0.09, 0.35, 7);
    });
  }));
}
function clockTower(x, z, h = 21) {
  put(x, z, 0, () => {
    shadow(6, 6, { dark: 0.2, edge: 0.8 }); paint(0.93); box(0, 0, 0, 5.6, 5, 5.6, { foot: 0.88 }); paint(1); box(0, 5, 0, 6, 0.4, 6, { skip: "" }); paint(0.95); box(0, 5.4, 0, 4, h - 9, 4); paint(1); box(0, h - 3.6, 0, 4.6, 0.4, 4.6, { skip: "" }); paint(0.95); box(0, h - 3.2, 0, 4, 4, 4); paint(1); box(0, h + 0.8, 0, 4.7, 0.4, 4.7, { skip: "" });
    paint(0.8); lathe(0, h + 1.2, 0, [[2.9, 0], [1.2, 2.6], [0.9, 3.2], [0, 7]], 4);
    paint(0.6); box(0, 0, 2.8, 1.9, 3, 0.06, { skip: "bk" }); inside({ z: 2.8, y: 3, pitch: HALF }, () => lathe(0, -0.02, 0, [[0.95, 0], [0.95, 0.06], [0, 0.06]], 20));
    for (const s of [-1, 1]) { paint(0.66); for (const y of [6.5, 9.5, 12.5]) if (y < h - 5) box(s * 0.8, y, 2.0, 0.6, 1.8, 0.04, { skip: "bk" }); }
    inside({ y: h - 1.2, z: 2.0, pitch: HALF }, () => { paint(0.7); lathe(0, 0, 0, [[1.6, 0], [1.6, 0.14], [1.46, 0.16]], 28); paint(1); lathe(0, 0, 0, [[1.46, 0.12], [0, 0.121]], 28); paint(0.52); count(12, (i) => { const a = (i / 12) * TURN; inside({ yaw: a }, () => box(0, 0.12, 1.22, 0.08, 0.03, 0.26)); }); inside({ yaw: 2.2 }, () => box(0, 0.13, 0.4, 0.12, 0.03, 0.85)); inside({ yaw: 0.35 }, () => box(0, 0.14, 0.55, 0.09, 0.03, 1.15)); });
  });
}
// A long bridge with two towers, far down the street.
function hangingBridge(z) {
  inside({ z }, () => {
    paint(0.9); box(0, 5.4, 0, 90, 0.9, 4.4, { skip: "" });
    for (const s of [-1, 1]) {
      paint(0.94); for (const d of [-2, 2]) box(s * 13, 0, d, 2.2, 22, 1.2); for (const y of [9, 15, 21]) box(s * 13, y, 0, 2.4, 1.4, 5.4, { skip: "" });
    }
    const y = (x) => { const a = Math.abs(x); return a < 13 ? 7.2 + (a / 13) ** 2 * 14.6 : 6.4 + Math.max(0, 1 - (a - 13) / 26) ** 1.6 * 15.4; };
    for (const d of [-2, 2]) { paint(0.72); pipe(Array.from({ length: 53 }, (_, i) => { const x = -39 + i * 1.5; return [x, y(x), d]; }), 0.13, 5); for (let x = -37.5; x <= 37.5; x += 1.5) if (y(x) > 6.7) pipe([[x, 6.3, d], [x, y(x), d]], 0.035, 3); }
  });
}

// ---------------------------------------------------------------- streets
const ROAD = 0.9, WALK = 0.975;
// A road along Z or X with kerbs and a dashed line. from and to run along it.
function road(along, across, from, to, w = 7.4, y = 0.014) {
  const p = (a, b) => (along === "z" ? [across + b, a] : [a, across + b]);
  strip([p(from, 0), p(to, 0)], w, ROAD, y, 4);
  for (let a = Math.min(from, to) + 1; a < Math.max(from, to) - 1.5; a += 3.4) strip([p(a, 0), p(a + 1.6, 0)], 0.13, 1, y + 0.006);
  for (const s of [-1, 1]) for (let a = Math.min(from, to); a < Math.max(from, to); a += 4) {
    const l = Math.min(4, Math.max(from, to) - a), c = p(a + l / 2, s * (w / 2 + 0.1));
    paint(0.94); box(c[0], 0, c[1], along === "z" ? 0.2 : l, 0.12, along === "z" ? l : 0.2);
  }
}
function crossing(z, w = 7.4, y = 0.026) { for (let x = -w / 2 + 0.45; x < w / 2 - 0.2; x += 0.86) mark([[x, z - 1.1], [x + 0.46, z - 1.1], [x + 0.46, z + 1.1], [x, z + 1.1]], 1, y); }
function trafficLight(x, z, yaw, arm = 3.2) {
  put(x, z, yaw, () => {
    shadow(0.34, 0.34, { round: true }); paint(METAL); lathe(0, 0, 0, [[0.13, 0], [0.13, 0.2], [0.065, 0.3], [0.055, 4.6], [0, 4.62]], 8); pipe([[0, 4.3, 0], [arm * 0.4, 4.55, 0], [arm, 4.6, 0]], 0.04, 5);
    for (const [px, y] of [[arm, 3.75], [0.24, 2.7]]) { paint(0.6); soft(px, y, 0, 0.3, 0.86, 0.22, 0.05); inside({ x: px, y, z: 0.11, pitch: HALF }, () => [0.16, 0.42, 0.68].forEach((k, i) => { paint(i === 2 ? 1 : 0.8); lathe(0, 0, -k, [[0.09, 0], [0.09, 0.02], [0, 0.04]], 10); })); }
  });
}
function hydrant(x, z) {
  put(x, z, 0.4, () => { shadow(0.34, 0.34, { round: true }); paint(0.76); lathe(0, 0, 0, [[0.16, 0], [0.16, 0.05], [0.11, 0.07], [0.11, 0.5], [0.14, 0.51], [0.14, 0.56], [0.1, 0.66], [0.03, 0.7], [0.03, 0.75], [0, 0.75]], 12); for (const r of [HALF, -HALF]) inside({ y: 0.4, roll: r }, () => lathe(0, 0, 0, [[0.055, 0], [0.055, 0.15], [0.07, 0.15], [0.07, 0.19], [0, 0.19]], 8)); });
}
function mailbox(x, z, yaw) {
  put(x, z, yaw, () => { shadow(0.55, 0.5); paint(0.76); for (const a of [-0.2, 0.2]) for (const b of [-0.17, 0.17]) box(a, 0, b, 0.05, 0.2, 0.05); cut([[-0.27, 0.18], [0.27, 0.18], [0.27, 0.95], [0.24, 1.08], [0.14, 1.18], [0, 1.22], [-0.14, 1.18], [-0.24, 1.08], [-0.27, 0.95]], 0.46); paint(0.55); box(0, 0.98, 0.235, 0.34, 0.05, 0.01, { skip: "" }); paint(1); box(0, 0.6, 0.235, 0.26, 0.2, 0.01, { skip: "" }); });
}
function busStop(x, z, yaw) {
  put(x, z, yaw, () => {
    shadow(3, 1.3, { dark: 0.14 }); paint(METAL); for (const sx of [-1.45, 0, 1.45]) pipe([[sx, 0, -0.58], [sx, 2.35, -0.58]], 0.035, 5); pipe([[-1.45, 0, 0.5], [-1.45, 2.35, 0.5]], 0.035, 5); pipe([[1.45, 0, 0.5], [1.45, 2.35, 0.5]], 0.035, 5);
    paint(0.95); soft(0, 2.34, -0.02, 3.3, 0.12, 1.5, 0.05); paint(0.9); box(0, 0.3, -0.59, 2.84, 1.8, 0.02, { skip: "" }); box(-1.46, 0.3, -0.05, 0.02, 1.8, 0.95, { skip: "" });
    paint(0.8); box(1.46, 0.35, -0.05, 0.12, 1.75, 1.0, { skip: "" }); paint(1); box(1.39, 0.5, -0.05, 0.02, 1.45, 0.84, { skip: "" }); paint(0.74); blob(1.375, 1.3, -0.05, 0.005, 0.3, 0.26, { lump: 0, level: 2 }); box(1.375, 0.66, -0.05, 0.01, 0.1, 0.6, { skip: "" });
    paint(0.84); for (const sz of [-0.42, -0.28, -0.14]) box(-0.1, 0.45, sz, 2, 0.035, 0.11, { skip: "" }); paint(METAL); for (const sx of [-0.85, 0.65]) box(sx, 0, -0.28, 0.05, 0.45, 0.34);
  });
}
function cafeTable(x, z, shade = true) {
  put(x, z, rand(0, TURN), () => {
    shadow(1.5, 1.5, { round: true, dark: 0.14, edge: 0.35 }); paint(METAL); lathe(0, 0, 0, [[0.24, 0], [0.22, 0.03], [0.03, 0.07], [0.03, 0.7]], 10); paint(0.97); lathe(0, 0.7, 0, [[0, 0], [0.36, 0], [0.37, 0.02], [0.36, 0.035], [0, 0.035]].slice(1), 18);
    paint(0.9); tube(0.14, 0.735, 0.08, 0.03, 0.04, 0.08, 8);
    if (shade) { paint(0.8); pipe([[0, 0.7, 0], [0, 2.5, 0]], 0.022, 6); const rim = Array.from({ length: 16 }, (_, i) => [Math.cos((i / 16) * TURN) * 1.25, 2.1 - (i % 2 ? 0.05 : 0), -Math.sin((i / 16) * TURN) * 1.25]); count(8, (i) => { const [a, b, c] = [rim[i * 2], rim[i * 2 + 1], rim[(i * 2 + 2) % 16]]; for (const [p, q] of [[a, b], [b, c]]) { paint(i % 2 ? 0.84 : 1); face([p, q, [0, 2.6, 0]]); paint(0.76); face([q, p, [0, 2.6, 0]]); } }); }
    for (const a of [0.3, 2.3, 4.2]) inside({ x: Math.cos(a) * 0.78, z: Math.sin(a) * 0.78, yaw: -a - HALF }, () => cafeChair());
  });
}
function cafeChair() {
  paint(METAL); for (const s of [-0.17, 0.17]) { pipe([[s, 0, 0.18], [s, 0.45, 0.16]], 0.013, 4); pipe([[s * 1.05, 0, -0.22], [s, 0.45, -0.16], [s * 0.95, 0.86, -0.24]], 0.013, 4); }
  paint(0.88); lathe(0, 0.44, 0, [[0.2, 0], [0.21, 0.02], [0, 0.03]], 12); for (const y of [0.62, 0.74, 0.86]) pipe([[-0.17, y, -0.2], [0, y, -0.25], [0.17, y, -0.2]], 0.014, 4);
}
function planter(x, z, w = 1.3, tree = true) {
  put(x, z, 0, () => { shadow(w, w); paint(0.9); box(0, 0, 0, w, 0.46, w, { skip: "bt", foot: 0.86 }); paint(1); for (const [a, b, c, d] of [[0, w / 2 - 0.06, w + 0.08, 0.2], [0, -w / 2 + 0.06, w + 0.08, 0.2], [w / 2 - 0.06, 0, 0.2, w - 0.3], [-w / 2 + 0.06, 0, 0.2, w - 0.3]]) box(a, 0.44, b, c, 0.09, d, { skip: "" }); mark([[-w / 2, -w / 2], [w / 2, -w / 2], [w / 2, w / 2], [-w / 2, w / 2]], 0.72, 0.42); if (!tree) count(8, () => blob(rand(-w / 3, w / 3), 0.55, rand(-w / 3, w / 3), 0.24, 0.24, 0.24, { lump: 0.16, under: 0.8 })); });
  if (tree) inside({ y: 0.38 }, () => leafy(x, z, 0.9, "round", { ground: false }));
}
function streetTree(x, z, s = 1.15) { mark([[x - 0.6, z - 0.6], [x + 0.6, z - 0.6], [x + 0.6, z + 0.6], [x - 0.6, z + 0.6]], 0.74, 0.012); leafy(x, z, s, chance(0.7) ? "round" : "birch"); }
function newsStand(x, z, yaw) {
  put(x, z, yaw, () => { shadow(2.6, 1.7, { dark: 0.2, edge: 0.35 }); paint(0.84); box(0, 0, -0.1, 2.5, 2.4, 1.4, { foot: 0.88 }); paint(0.58); box(0, 1, 0.605, 2.1, 1.1, 0.02, { skip: "" }); paint(0.97); box(0, 0.86, 0.85, 2.4, 0.06, 0.6, { skip: "" }); count(7, (i) => { paint(i % 2 ? 0.8 : 1); box(-0.96 + i * 0.32, 0.92, 0.85, 0.24, 0.05 + (i % 3) * 0.03, 0.34); }); paint(0.78); lathe(0, 2.4, -0.1, [[1.95, 0], [1.95, 0.08], [0.4, 0.7], [0, 0.72]], 4); count(9, (i) => { paint(i % 2 ? 0.76 : 1); const a = -1.35 + i * 0.3; face([[a, 2.1, 1.35], [a + 0.3, 2.1, 1.35], [a + 0.3, 2.42, 0.6], [a, 2.42, 0.6]]); face([[a + 0.3, 2.1, 1.35], [a, 2.1, 1.35], [a, 2.42, 0.6], [a + 0.3, 2.42, 0.6]]); }); });
}

// The blocks behind the first row, and the skyline. gap is half the width of the avenue.
function skyline({ styles, low, high, gap = 7.2, from = -29, behind = true }) {
  for (const s of [-1, 1]) for (let row = 0; row < 3; row++) for (let i = 0; i < 4; i++) {
    const w = rand(7.5, 10), d = rand(8, 10), x = s * (gap + 5 + row * 11.5), z = from - i * 11 + (row ? 11 : 0);
    if (Math.hypot(x, z) > 52) continue;
    const h = Math.min(56, rand(low, high) * (1 + row * 0.3));
    building(x, z, w, d, h, pick(styles), { steps: h > 24 && chance(0.5) ? 2 : 0 });
  }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) building(s * rand(25, 31), -4 + i * 11, 9, 9, Math.min(50, rand(low, high) * 1.2), pick(styles));
  if (behind) for (let i = 0; i < 4; i++) building(-18 + i * 12, rand(26, 30), 9, 9, Math.min(50, rand(low, high) * 1.2), pick(styles));
}
const parked = (x, zs, yaw) => { for (const z of zs) car(x, z, yaw + rand(-0.02, 0.02), pick(["sedan", "hatch", "suv", "sedan", "van"]), { color: pick([1, 0.97, 0.9, 0.8, 0.74]) }); };

export const city = [
  // 1. Downtown: a square at the foot of an avenue
  () => {
    road("z", 0, -16.4, -52); road("x", -12, -44, 44, 7.4); mark([[-4.2, -16.2], [4.2, -16.2], [4.2, -15.5], [-4.2, -15.5]], ROAD, 0.014); crossing(-14.4);
    skyline({ styles: ["glass", "ribbon", "piers", "brick"], low: 18, high: 40 });
    for (const s of [-1, 1]) { building(s * 12, -20.5, 9, 8, s < 0 ? 26 : 34, s < 0 ? "piers" : "glass", { shops: true, steps: s > 0 ? 0 : 1 }); building(s * 15.6, -2, 8, 9, 16, "brick", { shops: true }); building(s * 15.6, 8, 8, 9, 22, "ribbon", { shops: true }); }
    building(-5.5, 15, 10, 8, 18, "brick", { shops: true }); building(5.5, 15.5, 10, 9, 28, "piers", { shops: true });
    car(-1.8, -20, Math.PI, "sedan", { taxi: true }); car(1.8, -27, 0, "suv", { color: 0.8 }); car(-1.8, -33, Math.PI, "van"); car(6.4, -10.2, HALF, "hatch"); car(-8.5, -13.8, -HALF, "sedan", { color: 0.76 }); bus(17, -13.8, -HALF);
    for (const s of [-1, 1]) { planter(s * 4.8, -5.2); planter(s * 5.2, 4.4); for (const z of [-19, -26, -33, -40]) lamp(s * 4.6, z, 4.6, "street", s > 0 ? Math.PI : 0); trafficLight(s * 4.5, -7.6, s > 0 ? Math.PI : 0); for (const z of [-22.5, -30]) streetTree(s * 5.4, z); }
    busStop(7.6, -6.9, 0); mailbox(-6.6, -6.8, 0.1); hydrant(-3.5, -6.9); bin(3.4, -6.7); bench(-6.4, -0.6, HALF); bench(6.6, 0.2, -HALF); newsStand(-7.8, -4, 0.9);
  },
  // 2. An old street of town houses that ends at a clock tower
  () => {
    road("z", 0, -6.6, -34, 5.6); crossing(-7.8, 5.6); disc(0, -39, 6, 0.93, 0.01, 30); clockTower(0, -40);
    for (const s of [-1, 1]) {
      let z = -4.4; for (let i = 0; i < 6; i++) { const w = rand(5, 6.2); townHouse(s * 6.4, z - w / 2, s * -HALF, w, pick([9, 9, 12]), pick(["gable", "mansard", "flat"])); z -= w; }
      let b = -4.2; for (let i = 0; i < 3; i++) { const w = rand(5, 6); townHouse(s * 10.4, b + w / 2, s * -HALF, w, pick([9, 12]), pick(["gable", "mansard", "flat"])); b += w; }
      for (const z2 of [-8.5, -15, -21.5, -28]) lamp(s * 3.5, z2, 3.2, "lantern"); for (const z2 of [-11.6, -18.4, -25]) streetTree(s * 4.3, z2, 0.95);
      for (let i = 0; i < 4; i++) building(s * 23, -34 + i * 11, 9, 9, rand(10, 15), "brick", { roof: false });
    }
    for (let i = 0, x = -14; i < 5; i++) { const w = rand(5, 6); townHouse(x + w / 2, 11.4, Math.PI, w, pick([9, 12]), pick(["gable", "mansard"])); x += w; }
    parked(-1.75, [-12.6, -24], Math.PI); parked(1.75, [-17, -22.4], 0); fountain(6.2, 5.8, 0.72); cafeTable(-5.4, -2.2); cafeTable(-6.8, 0.6); cafeTable(-5.6, 3.4); bench(4.6, -3.6, -0.7); bicycle(4.9, -6.3, 0.2); bicycle(5.3, -6.5, 0.24); planter(-4, -5.2, 0.9, false); planter(3.6, 7.6, 0.9, false); mailbox(-4.2, 6.6, 2.6); bin(6.6, 1.6);
  },
  // 3. A plaza with a fountain, among glass towers
  () => {
    for (const r of [8.4, 6.2]) ring(0, 0, r, r + 0.16, 0.9, 0.01, 40); count(12, (i) => { const a = (i / 12) * TURN + 0.13; strip([[Math.cos(a) * 6.3, Math.sin(a) * 6.3], [Math.cos(a) * 13, Math.sin(a) * 13]], 0.12, 0.92); });
    fountain(0, -9.4, 1.25); road("x", -19.5, -46, 46, 7.4);
    building(-9, -30, 11, 10, 46, "glass", { steps: 0, tone: 1 }); building(5, -31, 10, 10, 34, "ribbon"); building(18, -30, 11, 10, 52, "glass", { tone: 0.95 }); building(-22, -31, 11, 10, 30, "piers", { steps: 1 });
    for (const s of [-1, 1]) { building(s * 18.5, -8, 9, 11, s > 0 ? 38 : 26, s > 0 ? "piers" : "glass", { shops: true, steps: s > 0 ? 2 : 0 }); building(s * 18.5, 5, 9, 11, s > 0 ? 24 : 40, "ribbon", { shops: true }); building(s * 33, -31, 10, 10, 26, "brick"); building(s * 31, -8, 10, 10, 34, "glass"); building(s * 31, 5, 10, 10, 26, "piers"); building(s * 12, -44, 11, 9, 50, "ribbon"); }
    for (let i = 0; i < 4; i++) building(-18 + i * 12, 18.5, 11, 9, [22, 36, 28, 44][i], pick(["glass", "ribbon", "piers"]), { shops: true });
    count(8, (i) => { const a = (i / 8) * TURN + 0.39; if (Math.abs(a - 1.5 * Math.PI) > 0.5) planter(Math.cos(a) * 9.6, Math.sin(a) * 9.6, 1.6); });
    for (const [x, z, a] of [[-5.2, -3.6, 0.9], [5.2, -3.6, -0.9], [-5.8, 2.6, 1.9], [5.8, 2.6, -1.9]]) bench(x, z, a); for (const s of [-1, 1]) { lamp(s * 4.4, -6.6, 3.8); lamp(s * 6.6, 0, 3.8); lamp(s * 4.4, 6.4, 3.8); for (const x of [8, 16, 24]) lamp(s * x, -15.2, 4.6, "street", HALF * 1); }
    cafeTable(8.4, 5.4); cafeTable(10.6, 3.2); cafeTable(10.8, 6.4); car(-6, -17.7, HALF, "sedan"); car(4, -21.2, -HALF, "suv", { color: 0.78 }); car(11, -17.7, HALF, "hatch", { color: 0.9 }); car(-14, -21.2, -HALF, "sedan", { taxi: true }); bin(-3.8, -7.4); bin(4, 5);
  },
  // 4. The waterfront: a promenade, and a great bridge
  () => {
    strip([[-60, -30], [60, -30]], 40, 0.86, 0.01, 6); count(46, () => { const x = rand(-34, 34), z = rand(-46, -12.5), l = rand(0.8, 2.6); mark([[x - l, z], [x, z - 0.05], [x + l, z], [x, z + 0.05]], 0.99, 0.018); });
    hangingBridge(-34); paint(0.92); for (let x = -40; x < 40; x += 4) box(x + 2, 0, -9.8, 4, 0.34, 0.7);
    paint(METAL); for (let x = -24; x <= 24; x += 1.5) lathe(x, 0.34, -9.8, [[0.05, 0], [0.035, 0.1], [0.03, 0.74], [0.06, 0.78], [0, 0.86]], 6); for (const y of [0.62, 0.86, 1.1]) for (let x = -24; x < 24; x += 6) pipe([[x, y, -9.8], [x + 6, y, -9.8]], 0.02, 4);
    for (let i = 0; i < 9; i++) building(-44 + i * 11, -50 + Math.abs(i - 4) * 1.4, 9, 6, rand(10, 34), pick(["glass", "ribbon", "piers"]), { detail: 0 });
    put(-10, -20, 0.5, () => { // a sailing boat
      const rib = (z, w, h) => [-1, -0.8, -0.4, 0, 0.4, 0.8, 1].map((k) => [k * w, -0.1 + h * Math.abs(k) ** 1.5, z]); shadow(1.8, 5.6, { dark: 0.2 }); paint(0.98); const hull = [rib(-3.2, 0.05, 1.15), rib(-1.8, 0.75, 1), rib(0, 1.05, 0.92), rib(1.8, 0.95, 0.9), rib(2.8, 0.7, 0.94)]; sheet(hull, { solid: false }); face([...hull[4]].reverse()); face(hull[4]); paint(0.85); sheet(hull.map((r) => [r[6], r[0]]), { solid: false }); sheet(hull.map((r) => [r[0], r[6]]), { solid: false });
      soft(0, 0.85, 0.3, 1.1, 0.4, 1.9, 0.1); paint(0.75); pipe([[0, 0.8, -0.6], [0, 8, -0.6]], 0.05, 5); pipe([[0, 1.7, -0.6], [0, 1.6, 2.5]], 0.04, 5); paint(1); for (const q of [[[0.02, 1.8, -0.5], [0.12, 1.75, 2.4], [0.02, 7.8, -0.55]], [[0.02, 1.2, -3], [0.1, 1.4, -0.75], [0.02, 6.8, -0.68]]]) { face(q); face([...q].reverse()); }
    });
    for (const x of [-15, -8.6, 8.6, 15]) { lamp(x, -8.6, 3.6, "globe"); } lamp(-3.4, -8.6, 3.6); lamp(3.4, -8.6, 3.6); for (const x of [-6, 6, -11.8, 11.8]) bench(x, -7.8, Math.PI); for (const s of [-1, 1]) { streetTree(s * 7.6, -4.8); streetTree(s * 8.6, 1.4); streetTree(s * 13.4, -4.6); }
    road("x", 10, -44, 44, 7); for (let i = 0; i < 6; i++) building(-27.5 + i * 11, 20, 10.4, 9, rand(12, 30), pick(["brick", "piers", "brick"]), { shops: true }); car(-5, 8.4, HALF, "hatch"); car(4.6, 11.7, -HALF, "sedan", { color: 0.78 }); car(12, 8.4, HALF, "van"); for (const s of [-1, 1]) { building(s * 25, 0, 9, 9, 24, "ribbon", { shops: true }); }
    newsStand(5.8, 3.4, -2.3); cafeTable(-5.8, 3.6); cafeTable(-7.6, 5); bicycle(3.7, -9.1, HALF); bin(-4.4, -8.7); hydrant(3.8, 5.6);
  },
  // 5. A market street with shops, cafes and awnings
  () => {
    strip([[0, -5], [0, -40]], 6.4, 0.95, 0.01); for (let z = -5.5; z > -36; z -= 1.6) strip([[-3.2, z], [3.2, z]], 0.05, 0.88, 0.016);
    let z = -10; for (let i = 0; i < 3; i++) { for (const s of [-1, 1]) building(s * 10.4, z, 9, 9.6, rand(9, 16), pick(["brick", "piers"]), { shops: true, roof: i > 0 }); z -= 10; }
    for (const s of [-1, 1]) { building(s * 14, 1, 8, 10, 13, "brick", { shops: true }); building(s * 14, 11.5, 8, 9, 16, "piers", { shops: true }); for (let i = 0; i < 4; i++) building(s * 24, -36 + i * 12, 10, 10, rand(18, 36), pick(["ribbon", "glass", "brick"])); }
    building(-4.6, 16, 9, 8, 14, "brick", { shops: true }); building(4.8, 16, 9, 8, 17, "piers", { shops: true }); building(0, -47, 15, 9, 40, "piers", { steps: 2 });
    paint(0.7); for (const lz of [-9, -14.5, -20, -25.5]) { const y = (x) => 4.3 + (x / 5.8) ** 2 * 0.9; pipe(Array.from({ length: 9 }, (_, i) => [-5.8 + i * 1.45, y(-5.8 + i * 1.45), lz]), 0.012, 3); painted(1, () => { for (let x = -5; x <= 5; x += 1) blob(x, y(x) - 0.12, lz, 0.075, 0.09, 0.075, { level: 1, lump: 0 }); }); }
    const stall = (x, sz, yaw, n) => put(x, sz, yaw, () => { shadow(2.4, 1.4, { dark: 0.18, edge: 0.3 }); paint(METAL); for (const a of [-1.1, 1.1]) for (const [b, h] of [[-0.6, 2.5], [0.6, 2.2]]) pipe([[a, 0, b], [a, h, b]], 0.03, 5); paint(0.85); inside({ y: 0.72, z: 0.15, pitch: 0.2 }, () => box(0, 0, 0, 2.3, 0.08, 1, { skip: "" })); box(0, 0, 0.1, 2.2, 0.7, 0.8); count(9, (i) => { const a = -1.35 + i * 0.3; paint(i % 2 ? 0.78 : 1); const q = [[a, 2.15, 0.85], [a + 0.3, 2.15, 0.85], [a + 0.3, 2.6, -0.75], [a, 2.6, -0.75]]; face(q); face([...q].reverse()); }); count(4, (c) => { const cx = -0.84 + c * 0.56; paint(0.76); inside({ x: cx, y: 0.8, z: 0.2, pitch: 0.2 }, () => { box(0, 0, 0, 0.5, 0.12, 0.72); paint(rand(0.86, 1)); count(n, (i) => blob(-0.17 + (i % 3) * 0.17, 0.15, -0.24 + Math.floor(i / 3) * 0.16, 0.085, 0.08, 0.085, { level: 0, lump: 0.04 })); }); }); });
    stall(-4.7, -4.4, 0.5, 12); stall(4.8, -4.4, -0.5, 12); stall(6.3, 0.4, -HALF, 12); stall(-1.9, -17.5, HALF, 9); stall(2, -23, -HALF, 9);
    cafeTable(-6.6, -1.2); cafeTable(-7.4, 1.8); cafeTable(-5.2, 4.2); cafeTable(3.6, -9.6, false); cafeTable(-3.7, -11, false); bicycle(4.6, 4.6, 0.8); bicycle(5, 4.9, 0.8); lamp(-3.9, -7.6, 3.4, "lantern"); lamp(3.9, -13, 3.4, "lantern"); lamp(-3.9, -21, 3.4, "lantern"); lamp(5.4, 6.6, 3.4, "lantern"); for (const [x, pz] of [[-5, 7.6], [2.6, 7.8], [7.4, 4]]) planter(x, pz, 1.2); planter(3.9, -6.5, 0.9, false); planter(-3.9, -14.6, 0.9, false); bench(0.2, 6.2, Math.PI); bin(-2.6, 6.6);
  },
];
