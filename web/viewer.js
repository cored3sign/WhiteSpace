// The phones' view: redraws the artist's strokes in 3D from the artist's own viewpoint.
import * as THREE from "/vendor/three/build/three.module.js";
import { InkBatches, INDICES_PER_RING, SIDES, ringIndices } from "./ink-batches.js";

const $ = (id) => document.getElementById(id);
const viewerId = location.pathname.split("/").pop();
$("name").value = localStorage.getItem("ws-name") ?? "";

// ---------------------------------------------------------------- scene
// Godot and three.js share the same axes (right-handed, Y up, -Z forward), so
// positions and rotations from the headset are used as they are.
const canvas = $("view");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setClearColor(0xffffff);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, 1, 0.05, 60);
camera.position.set(0, 1.6, 0.6); // until the first head pose arrives

// Ink: near-black, with just enough shading to read as a solid line in space.
const inkMaterial = new THREE.ShaderMaterial({
  vertexShader: `
    varying float shade;
    void main() {
      shade = max(dot(normal, vec3(0.36, 0.86, 0.36)), 0.0);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    varying float shade;
    void main() { gl_FragColor = vec4(mix(vec3(0.035), vec3(0.27, 0.27, 0.29), shade * shade), 1.0); }`,
});

// A floor of faint dots that fades into the white, for a sense of up and down.
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(24, 24).rotateX(-Math.PI / 2),
  new THREE.ShaderMaterial({
    vertexShader: `
      varying vec2 at;
      void main() { at = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      varying vec2 at;
      void main() {
        vec2 cell = (fract(at * 2.0) - 0.5) * 0.5;
        float edge = fwidth(length(at)) + 0.001;
        float spot = 1.0 - smoothstep(0.011, 0.011 + edge, length(cell));
        gl_FragColor = vec4(vec3(1.0 - 0.22 * spot * (1.0 - smoothstep(2.0, 9.0, length(at)))), 1.0);
      }`,
  }),
);
scene.add(floor);

const ink = new InkBatches({
  create(rings) {
    const geometry = new THREE.BufferGeometry();
    const attribute = () => new THREE.BufferAttribute(new Float32Array(rings * SIDES * 3), 3).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("position", attribute());
    geometry.setAttribute("normal", attribute());
    geometry.setIndex(new THREE.BufferAttribute(ringIndices(rings), 1));
    const object = new THREE.Mesh(geometry, inkMaterial);
    object.frustumCulled = false; // the drawing is nearly always in view
    scene.add(object);
    return { rings, object, geometry, pos: geometry.attributes.position.array, nor: geometry.attributes.normal.array };
  },
  update({ geometry }, from, to, drawn) {
    for (const a of [geometry.attributes.position, geometry.attributes.normal]) {
      a.addUpdateRange(from * SIDES * 3, (to - from) * SIDES * 3);
      a.needsUpdate = true;
    }
    geometry.setDrawRange(0, Math.max(drawn - 1, 0) * INDICES_PER_RING);
  },
  remove({ object, geometry }) {
    scene.remove(object);
    geometry.dispose();
  },
});

// ---------------------------------------------------------------- camera
// Head poses arrive 15 times a second. Easing twice hides the steps between them.
const goal = { p: camera.position.clone(), q: camera.quaternion.clone(), seen: false };
const eased = { p: camera.position.clone(), q: camera.quaternion.clone() };
const EASE = 16; // higher follows the head more tightly

function setPose(pose) {
  if (!pose) return;
  goal.p.fromArray(pose.p);
  goal.q.fromArray(pose.q).normalize();
  if (goal.seen) return;
  goal.seen = true;
  for (const v of [eased, { p: camera.position, q: camera.quaternion }]) { v.p.copy(goal.p); v.q.copy(goal.q); }
  dirty = true;
}

function moveCamera(dt) {
  if (camera.position.distanceToSquared(goal.p) < 1e-8 && camera.quaternion.angleTo(goal.q) < 1e-4) return false;
  const k = 1 - Math.exp(-EASE * dt);
  eased.p.lerp(goal.p, k);
  eased.q.slerp(goal.q, k);
  camera.position.lerp(eased.p, k);
  camera.quaternion.slerp(eased.q, k);
  return true;
}

// ---------------------------------------------------------------- network
const say = (text) => { $("status").textContent = text; };

function connect(name) {
  const ws = new WebSocket(`${location.origin.replace("http", "ws")}/ws?role=viewer&room=${viewerId}&name=${encodeURIComponent(name)}`);
  ws.onmessage = (ev) => { for (const m of [JSON.parse(ev.data)].flat()) handle(m); };
  ws.onclose = (ev) => {
    if (ev.code === 4000) return; // the server told us why; don't retry
    say("Disconnected. Reconnecting…");
    setTimeout(() => connect(name), 1500);
  };
}

function handle(m) {
  switch (m.t) {
    case "snapshot":
      if (m.part === 0) {
        ink.clear();
        setPose(m.pose);
        setRound(m.round);
      }
      for (const s of m.strokes) ink.load(s.id, s.p);
      dirty = true;
      break;
    case "begin": ink.begin(m.id); break;
    case "pts": ink.points(m.id, m.p); break;
    case "end": ink.end(m.id); break;
    case "remove": for (const id of m.ids) ink.remove(id); dirty = true; break;
    case "clear": ink.clear(); dirty = true; break;
    case "pose": setPose(m); break;
    case "round": setRound(m.round); break;
    case "room": say(m.quest ? `${m.viewers.length} watching` : "Waiting for the artist…"); break;
    case "error": say(m.msg); break;
  }
}

// ---------------------------------------------------------------- round
let roundEnds = 0;
let bannerTimer;

function setRound(round) {
  roundEnds = round?.state === "on" ? performance.now() + round.left * 1000 : 0;
  $("clock").hidden = !roundEnds;
  clearTimeout(bannerTimer);
  const text = { won: "Got it!", over: "Time’s up!" }[round?.state];
  $("banner").hidden = !text;
  if (text) {
    $("banner").textContent = text;
    bannerTimer = setTimeout(() => { $("banner").hidden = true; }, 5000);
  }
  tick();
}

function tick() {
  if (!roundEnds) return;
  const left = Math.max(0, Math.ceil((roundEnds - performance.now()) / 1000));
  $("clock").textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  $("clock").classList.toggle("low", left <= 10);
}
setInterval(tick, 250);

// ---------------------------------------------------------------- drawing loop
let dirty = true;
let sharpness = Math.min(devicePixelRatio, 2);

function resize() {
  renderer.setPixelRatio(sharpness);
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  // An upright phone would see only a sliver of what the artist sees, so widen it.
  const wide = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(Math.PI / 6) / camera.aspect));
  camera.fov = Math.min(95, Math.max(70, wide));
  camera.updateProjectionMatrix();
  dirty = true;
}
addEventListener("resize", resize);

// If the phone can't keep up, lower the resolution a step at a time.
let frames = 0, slow = 0;
function watchSpeed(ms) {
  if (ms > 100) return; // a pause, not a slow frame
  frames += 1;
  if (ms > 21) slow += 1;
  if (frames < 90) return;
  if (slow > 45 && sharpness > 1) { sharpness = Math.max(1, sharpness * 0.75); resize(); }
  frames = slow = 0;
}

let before = 0, drewBefore = false;
function frame(now) {
  requestAnimationFrame(frame);
  const ms = now - before;
  before = now;
  const dt = Math.min(ms / 1000, 0.1);
  const moved = moveCamera(dt);
  const drew = ink.advance(dt);
  // Draw only when something changed, which spares the battery.
  const needed = moved || drew || dirty;
  if (needed) {
    dirty = false;
    renderer.render(scene, camera);
    if (drewBefore) watchSpeed(ms);
  }
  drewBefore = needed;
}

// Keep the screen on while watching. Browsers allow this only over https.
async function stayAwake() {
  try { await navigator.wakeLock?.request("screen"); } catch { /* not allowed; fine */ }
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible" || canvas.hidden) return;
  dirty = true;
  stayAwake();
});

$("name-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = $("name").value.trim();
  localStorage.setItem("ws-name", name);
  $("name").blur();
  $("name-form").hidden = true;
  canvas.hidden = false;
  $("hud").hidden = false;
  resize();
  connect(name);
  stayAwake();
  requestAnimationFrame(frame);
});
