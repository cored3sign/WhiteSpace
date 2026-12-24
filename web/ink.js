// Turns the points of a pen stroke into one smooth, continuous tube.
//
// The path is a quadratic B-spline: it runs from midpoint to midpoint, with each
// pen point as the curve's control. That removes jitter, and each new point only
// adds geometry; nothing already drawn changes. Repeating a point makes a sharp corner.
//
// The headset does the same in quest/scripts/ink_tube.gd. Keep the two in step.

export const SIDES = 8;
export const MAX_RADIUS = 0.005; // metres, for a point with width 100
export const TAPER = 0.014; // metres over which each end narrows
const TAPER_MIN = 0.2;
const STEP_ANGLE = 0.21; // radians of turn per ring, about 12 degrees
const JOINT_ANGLE = 0.35;
const EPS = 1e-6;

const RING = Array.from({ length: SIDES }, (_, i) => [Math.cos((i * 2 * Math.PI) / SIDES), Math.sin((i * 2 * Math.PI) / SIDES)]);
const FLOATS = SIDES * 3;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const l = len(a); return l < EPS ? null : [a[0] / l, a[1] / l, a[2] / l]; };
const angle = (a, b) => Math.acos(Math.min(1, Math.max(-1, dot(a, b))));

// Every tube starts and ends with a zero-size ring, so tubes placed one after
// another in the same buffer stay visually separate and share this one index list.
export function ringIndices(rings) {
  const out = new Uint16Array(Math.max(rings - 1, 0) * SIDES * 6);
  let k = 0;
  for (let r = 0; r + 1 < rings; r++) {
    for (let i = 0; i < SIDES; i++) {
      const a = r * SIDES + i, b = r * SIDES + ((i + 1) % SIDES), c = a + SIDES, d = b + SIDES;
      out.set([a, b, c, b, d, c], k);
      k += 6;
    }
  }
  return out;
}
export const INDICES_PER_RING = SIDES * 6;

export class InkTube {
  constructor() {
    this.pos = new Float32Array(32 * FLOATS);
    this.nor = new Float32Array(32 * FLOATS);
    this.rings = 0;
    this.info = []; // per ring: [centre, radius, distance along the stroke]
    this.length = 0;
    this.count = 0; // pen points so far
    this.tangent = null;
    this.u = null;
  }

  // Adds a pen point: p = [x, y, z, radius] in metres.
  add(p) {
    if (this.count === 0) {
      this.last = p;
      this.count = 1;
      return;
    }
    if (this.count === 1) {
      const dir = unit(sub(p, this.last));
      if (!dir) return;
      this.mid = mix(this.last, p, 0.5);
      this.#ring(this.last, dir, 0);
      this.#ring(this.last, dir, this.last[3]);
      this.#ring(this.mid, dir, this.mid[3]);
    } else {
      const next = mix(this.last, p, 0.5);
      this.#curve(this.mid, this.last, next);
      this.mid = next;
    }
    this.last = p;
    this.count += 1;
  }

  // Ends the stroke: draws the last piece, narrows the end and closes it.
  finish() {
    if (this.count === 0 || this.done) return;
    this.done = true;
    if (this.count === 1) return this.#dot();
    this.#line(this.mid, this.last);
    for (let i = this.rings - 1; i >= 0; i--) {
      const [c, r, at] = this.info[i];
      const left = this.length - at;
      if (left >= TAPER) break;
      const f = taper(left);
      for (let k = i * FLOATS; k < (i + 1) * FLOATS; k++) this.pos[k] = c[k % 3] + this.nor[k] * r * f;
    }
    this.#ring(this.last, this.tangent, 0);
  }

  // Closes the open end of an unfinished stroke for drawing now. Returns the ring
  // count to draw; the next add() overwrites the extra ring.
  capped() {
    if (this.done || this.rings === 0) return this.rings;
    const n = this.rings;
    this.#ring(this.mid, this.tangent, 0);
    this.rings = n;
    this.info.length = n;
    return n + 1;
  }

  #line(a, b) {
    const dir = unit(sub(b, a));
    if (!dir) return;
    this.#joint(a, dir);
    this.#ring(b, dir, b[3]);
  }

  #curve(a, ctrl, b) {
    const d0 = unit(sub(ctrl, a)), d1 = unit(sub(b, ctrl));
    if (!d0 && !d1) return;
    if (!d0 || !d1) return this.#line(a, b);
    this.#joint(a, d0);
    const n = Math.min(8, Math.max(1, Math.ceil(angle(d0, d1) / STEP_ANGLE)));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const p = mix(mix(a, ctrl, t), mix(ctrl, b, t), t);
      const dir = unit(mix(sub(ctrl, a), sub(b, ctrl), t)) ?? d1;
      this.#ring(p, dir, p[3]);
    }
  }

  // Rounds off a sharp corner with extra rings at the same spot.
  #joint(p, dir) {
    const turn = angle(this.tangent, dir);
    if (turn < JOINT_ANGLE) return;
    const from = this.tangent;
    const n = Math.ceil(turn / 0.5);
    for (let i = 1; i <= n; i++) this.#ring(p, unit(mix(from, dir, i / n)) ?? dir, p[3]);
  }

  #ring(c, dir, radius) {
    const prev = this.info[this.rings - 1];
    if (prev) this.length += len(sub(c, prev[0]));
    // Carry the previous ring's orientation along, so the tube doesn't twist.
    let u = this.u && unit(sub(this.u, dir.map((v) => v * dot(this.u, dir))));
    if (!u) u = unit(cross(Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], dir));
    const v = cross(dir, u);
    this.u = u;
    this.tangent = dir;
    const r = radius * (this.ball ? 1 : taper(this.length));
    if ((this.rings + 1) * FLOATS > this.pos.length) {
      for (const k of ["pos", "nor"]) { const big = new Float32Array(this[k].length * 2); big.set(this[k]); this[k] = big; }
    }
    let k = this.rings * FLOATS;
    for (const [cu, sv] of RING) {
      for (let a = 0; a < 3; a++, k++) {
        const n = u[a] * cu + v[a] * sv;
        this.nor[k] = n;
        this.pos[k] = c[a] + n * r;
      }
    }
    this.info[this.rings] = [c, r, this.length];
    this.rings += 1;
  }

  // A tap without movement leaves a round dot.
  #dot() {
    this.ball = true;
    const [x, y, z, r] = this.last;
    for (let i = 0; i <= 6; i++) {
      const a = (i / 6) * Math.PI;
      this.#ring([x, y - Math.cos(a) * r, z, 0], [0, 1, 0], i % 6 === 0 ? 0 : Math.sin(a) * r);
    }
  }
}

function taper(distance) {
  const t = Math.min(distance / TAPER, 1);
  return TAPER_MIN + (1 - TAPER_MIN) * Math.sin((t * Math.PI) / 2);
}

// Moves points in the network format: turns them by the quaternion q, then shifts by p (metres).
export function moveWire(wire, [px, py, pz], [qx, qy, qz, qw]) {
  const out = new Array(wire.length);
  for (let i = 0; i < wire.length; i += 4) {
    const x = wire[i], y = wire[i + 1], z = wire[i + 2];
    const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
    out[i] = Math.round(x + qw * tx + qy * tz - qz * ty + px * 10000);
    out[i + 1] = Math.round(y + qw * ty + qz * tx - qx * tz + py * 10000);
    out[i + 2] = Math.round(z + qw * tz + qx * ty - qy * tx + pz * 10000);
    out[i + 3] = wire[i + 3];
  }
  return out;
}

// Converts a point from the network format: tenths of a millimetre, and width in percent.
export const fromWire = (p, i) => [p[i] / 10000, p[i + 1] / 10000, p[i + 2] / 10000, (p[i + 3] / 100) * MAX_RADIUS];
