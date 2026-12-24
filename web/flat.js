// Draws a white space without 3D graphics, for browsers and computers where WebGL is
// missing or switched off. It works out the view itself and paints it on an ordinary
// 2D canvas: floor dots, then scenery from back to front, then the ink on top.
import { SIDES } from "./ink.js";
import { TINTS, inksIn, rgb } from "./tints.js";

const NEAR = 0.06;
const FLOATS = SIDES * 3;
const SLOW_MS = 90; // if frames still take longer than this, leave the scenery out
const LIGHT = [0.45, 0.8, 0.4].map((v) => v / Math.hypot(0.45, 0.8, 0.4));

export class FlatRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
    if (!this.ctx) throw new Error("This browser can't draw.");
    this.ratio = 1;
    this.meshes = new Set();
    this.faces = null; // scenery: { model, pos, centre, normal, tone, count }
    this.cost = 0;
    this.skipScenery = false;
    this.figure = null; // { head: {p, q}, hands: [{p, q} | null] }
    this.setTint(TINTS.white);
  }

  setTint(tint) {
    this.tint = tint;
    this.inks = inksIn(tint).map((i) => i.ink);
    this.colors = Object.fromEntries(["space", "ink", "shade", "lit"].map((k) => [k, rgb(tint[k])]));
    if (this.faces) this.setFaces(this.faces.model);
  }

  // Everything is painted by the processor, so extra sharpness isn't worth its cost.
  setPixelRatio(ratio) { this.ratio = Math.min(ratio, 1.5); }
  setSize(w, h) {
    this.canvas.width = Math.round(w * this.ratio);
    this.canvas.height = Math.round(h * this.ratio);
  }

  // ---- ink: the buffers that InkBatches fills. Each ring becomes a point and a width.
  create(rings) {
    const mesh = { rings, pos: new Float32Array(rings * FLOATS), nor: new Float32Array(rings * FLOATS), col: new Float32Array(rings * SIDES), line: new Float32Array(rings * 4), drawn: 0 };
    this.meshes.add(mesh);
    return mesh;
  }
  update(mesh, from, to, drawn) {
    const { pos, line } = mesh;
    for (let r = from; r < to; r++) {
      let x = 0, y = 0, z = 0;
      const o = r * FLOATS;
      for (let i = o; i < o + FLOATS; i += 3) { x += pos[i]; y += pos[i + 1]; z += pos[i + 2]; }
      x /= SIDES; y /= SIDES; z /= SIDES;
      line[r * 4] = x; line[r * 4 + 1] = y; line[r * 4 + 2] = z;
      line[r * 4 + 3] = Math.hypot(pos[o] - x, pos[o + 1] - y, pos[o + 2] - z);
    }
    mesh.drawn = drawn;
  }
  remove(mesh) { this.meshes.delete(mesh); }

  // ---- scenery, as unpack() in scenery.js gives it, or null. Without its soft shadows.
  setFaces(model) {
    this.skipScenery = false;
    this.cost = 0;
    if (!model) { this.faces = null; return; }
    const count = model.solid / 3, pos = new Float32Array(count * 9);
    model.index.subarray(0, model.solid).forEach((c, i) => { for (let k = 0; k < 3; k++) pos[i * 3 + k] = model.pos[c * 3 + k]; });
    const centre = new Float32Array(count * 3), normal = new Float32Array(count * 3), tone = new Array(count);
    for (let f = 0; f < count; f++) {
      const o = f * 9, p = (i) => pos[o + i];
      const a = [p(3) - p(0), p(4) - p(1), p(5) - p(2)], b = [p(6) - p(0), p(7) - p(1), p(8) - p(2)];
      const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      const l = Math.hypot(...n) || 1;
      for (let k = 0; k < 3; k++) { normal[f * 3 + k] = n[k] / l; centre[f * 3 + k] = (p(k) + p(k + 3) + p(k + 6)) / 3; }
      // The same shading as stage.js, with one tone for the whole face.
      const own = [0, 1, 2].map((i) => model.index[f * 3 + i] * 4);
      const dark = own.reduce((s, i) => s + model.look[i + 3] / 381, 0);
      const mark = own.every((i) => !model.look[i] && !model.look[i + 1] && !model.look[i + 2]);
      const lit = (n.reduce((s, v, k) => s + (v / l) * LIGHT[k], 0)) * 0.5 + 0.5;
      const t = Math.min(1, Math.max(0, (Math.hypot(centre[f * 3], centre[f * 3 + 2]) - 10) / 36));
      const away = t * t * (3 - 2 * t) * 0.85;
      tone[f] = `rgb(${this.colors.shade.map((v, k) => { const c = (mark ? this.colors.space[k] : v + (this.colors.lit[k] - v) * lit) * dark; return Math.round((c + (this.colors.space[k] - c) * away) * 255); }).join(" ")})`;
    }
    this.faces = { model, pos, centre, normal, tone, count };
  }

  render(_scene, camera) {
    const started = performance.now();
    const { ctx, canvas: { width: W, height: H } } = this;
    camera.updateMatrixWorld();
    const p = camera.projectionMatrix.elements, v = camera.matrixWorldInverse.elements;
    const m = new Float64Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) m[c * 4 + r] += p[k * 4 + r] * v[c * 4 + k];
    const view = { m, W, H, eye: camera.position, scale: p[5] * H };
    ctx.fillStyle = this.tint.space;
    ctx.fillRect(0, 0, W, H);
    this.#dots(view);
    if (this.faces && !this.skipScenery) this.#scenery(view);
    this.#ink(view);
    if (this.figure) this.#person(view);
    this.cost += (performance.now() - started - this.cost) * 0.1;
    if (this.cost > SLOW_MS) this.skipScenery = true;
  }

  #dots({ m, W, H, scale }) {
    const { ctx } = this;
    for (let i = -14; i < 14; i++) {
      for (let k = -14; k < 14; k++) {
        const x = i / 2 + 0.25, z = k / 2 + 0.25, far = Math.hypot(x, z);
        const w = m[3] * x + m[11] * z + m[15];
        if (w < NEAR || far > 7) continue;
        const sx = ((m[0] * x + m[8] * z + m[12]) / w * 0.5 + 0.5) * W, sy = (0.5 - (m[1] * x + m[9] * z + m[13]) / w * 0.5) * H;
        if (sx < 0 || sy < 0 || sx > W || sy > H) continue;
        const r = Math.max(0.011 * scale / w / 2, 0.5);
        ctx.fillStyle = `rgb(${this.colors.space.map((v, k) => Math.round((v + (this.colors.ink[k] - v) * 0.23 * (1 - far / 7)) * 255)).join(" ")})`;
        ctx.beginPath();
        ctx.ellipse(sx, sy, r, Math.max(r * 0.4, 0.4), 0, 0, 7);
        ctx.fill();
      }
    }
  }

  #scenery({ m, W, H, eye }) {
    const { pos, centre, normal, tone, count } = this.faces;
    const { ctx } = this;
    const seen = [];
    for (let f = 0, c = 0; f < count; f++, c += 3) {
      const dx = eye.x - centre[c], dy = eye.y - centre[c + 1], dz = eye.z - centre[c + 2];
      if (dx * normal[c] + dy * normal[c + 1] + dz * normal[c + 2] <= 0) continue; // facing away
      seen.push([dx * dx + dy * dy + dz * dz, f]);
    }
    seen.sort((a, b) => b[0] - a[0]);
    const corners = [];
    for (const [, f] of seen) {
      corners.length = 0;
      let before = null;
      for (let i = 0; i <= 3; i++) { // cut the face where it passes behind the eye
        const o = f * 9 + (i % 3) * 3, x = pos[o], y = pos[o + 1], z = pos[o + 2];
        const now = [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[3] * x + m[7] * y + m[11] * z + m[15]];
        if (before && before[2] < NEAR !== now[2] < NEAR) {
          const t = (NEAR - before[2]) / (now[2] - before[2]);
          corners.push(before.map((v, k) => v + (now[k] - v) * t));
        }
        if (i < 3 && now[2] >= NEAR) corners.push(now);
        before = now;
      }
      if (corners.length < 3) continue;
      if (corners.every((c) => c[0] < -c[2]) || corners.every((c) => c[0] > c[2]) || corners.every((c) => c[1] < -c[2]) || corners.every((c) => c[1] > c[2])) continue;
      let mx = 0, my = 0, area = 0;
      for (const c of corners) {
        c[0] = (c[0] / c[2] * 0.5 + 0.5) * W;
        c[1] = (0.5 - c[1] / c[2] * 0.5) * H;
        mx += c[0] / corners.length;
        my += c[1] / corners.length;
      }
      for (let i = 0; i < corners.length; i++) { const a = corners[i], b = corners[(i + 1) % corners.length]; area += a[0] * b[1] - a[1] * b[0]; }
      if (Math.abs(area) < 3) continue; // too small to see
      ctx.fillStyle = tone[f];
      ctx.beginPath();
      for (const [x, y] of corners) { // a touch bigger, which hides the hairline gaps between faces
        const l = Math.hypot(x - mx, y - my) || 1;
        ctx.lineTo(x + (x - mx) / l * 0.7, y + (y - my) / l * 0.7);
      }
      ctx.fill();
    }
  }

  // Neighbouring pieces of nearly the same width are painted in one go.
  #ink({ m, W, H, scale }) {
    const { ctx } = this;
    ctx.lineCap = ctx.lineJoin = "round";
    for (const { line, col, drawn } of this.meshes) {
      let open = 0, lx = 0, ly = 0, lr = 0, usable = false;
      const finish = () => { if (open) ctx.stroke(); open = 0; };
      for (let i = 0; i < drawn * 4; i += 4) {
        const x = line[i], y = line[i + 1], z = line[i + 2], r = line[i + 3];
        const w = m[3] * x + m[7] * y + m[11] * z + m[15];
        const ok = w > NEAR;
        const sx = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * 0.5 + 0.5) * W, sy = (0.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * 0.5) * H;
        // Two closed ends in a row are where one stroke stops and the next begins.
        if (usable && ok && (r > 1e-5 || lr > 1e-5)) {
          const width = Math.max(Math.max(r, lr) * scale / w, 0.9);
          if (!open || Math.abs(width - open) > open * 0.12) {
            finish();
            open = width;
            ctx.lineWidth = width;
            ctx.strokeStyle = this.inks[col[i / 4 * SIDES]];
            ctx.beginPath();
            ctx.moveTo(lx, ly);
          }
          ctx.lineTo(sx, sy);
        } else {
          finish();
        }
        lx = sx; ly = sy; lr = r; usable = ok;
      }
      finish();
    }
  }

  // The artist, as a few round shapes.
  #person({ m, W, H, scale }) {
    const { ctx, figure: { head, hands }, tint } = this;
    const spot = ({ p, q }, x, y, z, r, color) => {
      // Turn the offset by the quaternion, then add the position.
      const s = 2 * (q.y * z - q.z * y), t = 2 * (q.z * x - q.x * z), u = 2 * (q.x * y - q.y * x);
      const a = p.x + x + q.w * s + q.y * u - q.z * t, b = p.y + y + q.w * t + q.z * s - q.x * u, c = p.z + z + q.w * u + q.x * t - q.y * s;
      const w = m[3] * a + m[7] * b + m[11] * c + m[15];
      if (w < NEAR) return;
      ctx.beginPath();
      ctx.arc(((m[0] * a + m[4] * b + m[8] * c + m[12]) / w * 0.5 + 0.5) * W, (0.5 - (m[1] * a + m[5] * b + m[9] * c + m[13]) / w * 0.5) * H, (r * scale) / w / 2, 0, 7);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = Math.max(1, (0.008 * scale) / w / 2);
      ctx.strokeStyle = tint.ink;
      ctx.stroke();
    };
    spot({ p: head.p, q: { x: 0, y: 0, z: 0, w: 1 } }, 0, -0.42, 0, 0.19, tint.lit);
    spot(head, 0, 0, 0.07, 0.12, tint.lit);
    spot(head, 0, 0, -0.04, 0.07, tint.ink);
    for (const h of hands) if (h) spot(h, 0, 0, 0.02, 0.035, tint.ink);
  }
}
