// Camera placement for the watchers' views, as plain math.

const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const forward = ([x, y, z, w]) => [-2 * (x * z + w * y), -2 * (y * z - w * x), -1 + 2 * (x * x + y * y)];

export const FOV = 50; // degrees, top to bottom
const MARGIN = 1.15;

export const corners = ({ min, max }) => Array.from({ length: 8 }, (_, i) => [0, 1, 2].map((k) => ((i >> k) & 1 ? max : min)[k]));

// The closest camera in direction `back` from the middle of a box that sees all of it.
function fit(box, back, aspect, nearest) {
  back = unit(back);
  const right = unit(cross([0, 1, 0], back)), up = cross(back, right);
  const target = box.min.map((v, k) => (v + box.max[k]) / 2);
  const v = Math.tan((FOV * Math.PI) / 360) / MARGIN, h = v * aspect;
  let far = nearest;
  for (const c of corners(box)) {
    const r = sub(c, target);
    far = Math.max(far, dot(r, back) + Math.max(Math.abs(dot(r, right)) / h, Math.abs(dot(r, up)) / v));
  }
  const p = target.map((t, k) => t + back[k] * Math.min(far, 30));
  p[1] = Math.max(p[1], 0.3); // stay above the floor
  return { p, target };
}

// The whole drawing, from the side the artist drew it.
export function wideShot(bounds, from, aspect) {
  const box = bounds ?? { min: [-0.6, 1, -1.6], max: [0.6, 1.8, -0.9] };
  const mid = box.min.map((v, k) => (v + box.max[k]) / 2);
  let [x, , z] = sub(from, mid);
  if (Math.hypot(x, z) < 0.1) [x, z] = [0, 1];
  const l = Math.hypot(x, z);
  return fit(box, [x / l, 0.22, z / l], aspect, 1.6);
}

// The artist and the drawing together, from behind and to one side.
export function chaseShot(pose, bounds, aspect) {
  const ahead = forward(pose.q);
  const l = Math.hypot(ahead[0], ahead[2]) || 1;
  const spot = [pose.p[0] + (ahead[0] / l) * 0.9, pose.p[1] - 0.1, pose.p[2] + (ahead[2] / l) * 0.9];
  const drawn = bounds ?? { min: spot.map((v) => v - 0.3), max: spot.map((v) => v + 0.3) };
  const person = { min: [pose.p[0] - 0.3, pose.p[1] - 0.8, pose.p[2] - 0.3], max: [pose.p[0] + 0.3, pose.p[1] + 0.2, pose.p[2] + 0.3] };
  const box = { min: drawn.min.map((v, k) => Math.min(v, person.min[k])), max: drawn.max.map((v, k) => Math.max(v, person.max[k])) };
  const mid = drawn.min.map((v, k) => (v + drawn.max[k]) / 2);
  let [x, , z] = sub(pose.p, mid);
  if (Math.hypot(x, z) < 0.25) [x, z] = [-ahead[0], -ahead[2]];
  const turn = 0.85, c = Math.cos(turn), s = Math.sin(turn), n = Math.hypot(x, z) || 1;
  return fit(box, [(x * c + z * s) / n, 0.3, (z * c - x * s) / n], aspect, 2);
}

// Which part of the picture is shown: x and y are its top left corner and `size` its
// width, all as fractions of the whole.
export class Zoom {
  constructor() { this.reset(); }
  get level() { return 1 / this.size; }
  reset() { this.size = 1; this.x = this.y = 0; }

  // Zooms while keeping the point under the fingers in place.
  by(factor, x, y) {
    const size = Math.min(1 / 0.6, Math.max(1 / 8, this.size / factor));
    this.x += x * (this.size - size);
    this.y += y * (this.size - size);
    this.size = size;
    this.#hold();
  }
  pan(dx, dy) {
    this.x -= dx * this.size;
    this.y -= dy * this.size;
    this.#hold();
  }
  #hold() {
    const room = 1 - this.size;
    for (const k of ["x", "y"]) this[k] = room <= 0 ? room / 2 : Math.min(room, Math.max(0, this[k]));
  }
}
