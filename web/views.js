// What a watcher looks at: through the artist's eyes, the whole drawing from a steady
// camera, or the artist at work. Each view keeps its own zoom.
import * as THREE from "/vendor/three/build/three.module.js";
import { wideShot, chaseShot, Zoom, FOV } from "./shots.js";

export const VIEWS = ["eyes", "wide", "camera"];
const EASE = 16; // higher follows the artist more tightly
const BOX_MS = 400; // how often the drawing is measured

const place = () => ({ p: new THREE.Vector3(0, 1.6, 0.6), q: new THREE.Quaternion() });
const copy = (to, from) => { to.p.copy(from.p); to.q.copy(from.q); };
const ease = (to, goal, k) => { to.p.lerp(goal.p, k); to.q.slerp(goal.q, k); };
const apart = (a, b) => a.p.distanceToSquared(b.p) > 1e-8 || a.q.angleTo(b.q) > 1e-4;

export function createViews({ ink, camera, figure }) {
  const zooms = Object.fromEntries(VIEWS.map((v) => [v, new Zoom()]));
  // Poses arrive 15 times a second. Easing twice hides the steps between them.
  const goal = place(), eased = place(), eyes = place();
  const hands = [place(), place()], handGoals = [null, null];
  const shots = { wide: null, camera: null }; // { p, target }, gliding toward the best place
  let stirred = false; // something moved in any view
  let current = "eyes", seen = false, pose = { p: [0, 1.6, 0.6], q: [0, 0, 0, 1] };
  let width = 1, height = 1, box = null, measured = -Infinity, from = null;
  const lens = new THREE.Matrix4();

  function setPose(next) {
    if (!next) return;
    pose = next;
    goal.p.fromArray(next.p);
    goal.q.fromArray(next.q).normalize();
    // Jump the first time, and when the artist teleports.
    const jump = !seen || goal.p.distanceTo(eyes.p) > 1;
    if (jump) for (const v of [eased, eyes]) copy(v, goal);
    next.h?.forEach((h, i) => {
      if (h) {
        const to = place();
        to.p.fromArray(h);
        to.q.fromArray(h, 3).normalize();
        if (jump || !handGoals[i]) copy(hands[i], to);
        handGoals[i] = to;
      } else handGoals[i] = null;
    });
    if (!next.h) handGoals.fill(null);
    seen = true;
  }

  function aim(name, best, k) {
    const s = shots[name];
    if (!s) { shots[name] = { p: new THREE.Vector3(...best.p), target: new THREE.Vector3(...best.target) }; return true; }
    const p = new THREE.Vector3(...best.p), target = new THREE.Vector3(...best.target);
    if (s.p.distanceTo(p) + s.target.distanceTo(target) < 0.004) return false;
    s.p.lerp(p, k);
    s.target.lerp(target, k);
    return true;
  }

  // Moves everything along. Returns true if the picture in the current view changed.
  function step(dt, now = performance.now()) {
    const moving = { eyes: apart(eyes, goal), wide: false, camera: false };
    const k = 1 - Math.exp(-EASE * dt);
    if (moving.eyes) { ease(eased, goal, k); ease(eyes, eased, k); }
    let waving = false;
    handGoals.forEach((g, i) => { if (g && apart(hands[i], g)) { ease(hands[i], g, k); waving = true; } });
    if (now - measured > BOX_MS) {
      measured = now;
      const next = ink.bounds();
      // The artist's side is the side the first line was drawn from.
      if (!next) from = null; else from ??= [...pose.p];
      // It only grows, so the steady view stays steady. A cleared page starts over.
      box = next && box ? { min: next.min.map((v, i) => Math.min(v, box.min[i])), max: next.max.map((v, i) => Math.max(v, box.max[i])) } : next;
    }
    const slow = 1 - Math.exp(-2.5 * dt);
    moving.wide = aim("wide", wideShot(box, from ?? pose.p, width / height), slow);
    moving.camera = aim("camera", chaseShot(pose, box, width / height), slow) || moving.eyes || waving;
    stirred = moving.eyes || moving.wide || moving.camera;
    return moving[current];
  }

  // Sets a camera up for a view. `zoomed` is off for the thumbnails.
  function point(cam, name, w, h, zoomed) {
    cam.aspect = w / h;
    if (name === "eyes") {
      // An upright phone would see only a sliver of what the artist sees, so widen it.
      cam.fov = Math.min(95, Math.max(70, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(Math.PI / 6) / cam.aspect))));
      cam.position.copy(eyes.p);
      cam.quaternion.copy(eyes.q);
    } else {
      const s = shots[name];
      cam.fov = FOV;
      cam.position.copy(s.p);
      cam.quaternion.setFromRotationMatrix(lens.lookAt(s.p, s.target, cam.up));
    }
    const z = zooms[name];
    if (zoomed && z.size !== 1) cam.setViewOffset(w, h, z.x * w, z.y * h, z.size * w, z.size * h);
    else { cam.clearViewOffset(); cam.updateProjectionMatrix(); }
    figure.show(name === "camera" && seen, eyes, hands.map((v, i) => (handGoals[i] ? v : null)));
  }

  return {
    camera, setPose, step, zooms,
    get current() { return current; },
    get stirred() { return stirred; },
    get zoomed() { return zooms[current].size !== 1; },
    choose(name) { if (VIEWS.includes(name)) current = name; },
    resize(w, h) { width = w; height = h; shots.wide = shots.camera = null; step(0); },
    forget() { box = from = null; measured = -Infinity; }, // the page was cleared
    aimMain() { point(camera, current, width, height, true); },
    aimThumb(cam, name, w, h) { point(cam, name, w, h, false); },
    zoomBy(factor, x, y) { zooms[current].by(factor, x, y); },
    panBy(dx, dy) { zooms[current].pan(dx, dy); },
    reset() { zooms[current].reset(); },
  };
}

// Pinch, mouse wheel, drag while zoomed in, and double-tap to go back.
export function listenForZoom(el, views, changed) {
  const touching = new Map(); // pointer id -> [x, y], as fractions of the picture
  let lastTap = 0, travelled = 0;
  const at = (e) => { const b = el.getBoundingClientRect(); return [(e.clientX - b.left) / (b.width || 1), (e.clientY - b.top) / (b.height || 1)]; };
  const spread = () => {
    const [a, b] = [...touching.values()], shape = el.clientWidth / (el.clientHeight || 1) || 1;
    return { gap: Math.hypot((a[0] - b[0]) * shape, a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 };
  };
  el.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    el.setPointerCapture?.(e.pointerId);
    if (touching.size === 0) travelled = 0;
    touching.set(e.pointerId, at(e));
  });
  el.addEventListener("pointermove", (e) => {
    if (!touching.has(e.pointerId) || touching.size > 2) return;
    const before = touching.size === 2 ? spread() : null, was = touching.get(e.pointerId), now = at(e);
    touching.set(e.pointerId, now);
    travelled += Math.hypot(now[0] - was[0], now[1] - was[1]);
    if (before) {
      const after = spread();
      if (before.gap > 0.01 && after.gap > 0.01) views.zoomBy(after.gap / before.gap, after.x, after.y);
      views.panBy(after.x - before.x, after.y - before.y);
      travelled = 1; // lifting off after a pinch isn't a tap
    } else {
      views.panBy(now[0] - was[0], now[1] - was[1]);
    }
    changed();
  });
  const lift = (e) => {
    if (!touching.delete(e.pointerId) || touching.size || e.type === "pointercancel" || travelled > 0.02) return;
    const now = performance.now();
    if (now - lastTap < 350) { views.reset(); changed(); }
    lastTap = now;
  };
  el.addEventListener("pointerup", lift);
  el.addEventListener("pointercancel", lift);
  el.addEventListener("wheel", (e) => {
    e.preventDefault();
    views.zoomBy(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), ...at(e));
    changed();
  }, { passive: false });
  // Safari would otherwise zoom the whole page.
  for (const type of ["gesturestart", "gesturechange"]) document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
}
