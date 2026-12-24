// The home page. Its background is a real white space: visitors can draw in it.
import * as THREE from "/vendor/three/build/three.module.js";
import { createStage } from "./stage.js";
import { savedName, saveName, savedRoom, saveRoom } from "./memory.js";
import { fullToday, isFull } from "./limit.js";
import { pastGames, forgetGames, summary } from "./past-games.js";

const $ = (id) => document.getElementById(id);

// ---------------------------------------------------------------- rooms
$("name").value = savedName();
const room = savedRoom();
if (room) {
  $("back").hidden = false;
  $("back").firstElementChild.href = `/r/${room.id}`;
  $("back").firstElementChild.textContent = room.code ? "Go back to your room" : "Go back to the room you were watching";
}

$("create").addEventListener("submit", async (e) => {
  e.preventDefault();
  const button = e.target.querySelector("button");
  button.disabled = true;
  $("error").hidden = true;
  try {
    const res = await fetch("/api/rooms", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ level: e.target.querySelector("[name=level]:checked").value }),
    });
    const made = await res.json().catch(() => ({}));
    if (made.why === "full-today" || (!res.ok && await isFull())) throw new Error(fullToday(made.until));
    if (!res.ok) throw new Error(made.error ?? "Try again in a moment.");
    const id = made.joinUrl.split("/").pop();
    saveName($("name").value.trim());
    saveRoom({ id, ...made });
    location.href = `/r/${id}`;
  } catch (err) {
    $("error").textContent = `Couldn’t create a room. ${err instanceof TypeError ? "Check your connection and try again." : err.message}`;
    $("error").hidden = false;
    button.disabled = false;
  }
});

// ---------------------------------------------------------------- past games
const el = (tag, text, ...children) => {
  const node = document.createElement(tag);
  node.append(text, ...children);
  return node;
};
const RESULTS = { won: "Guessed", over: "Time ran out", skipped: "Skipped" };
const LEVELS = { easy: "Easy", medium: "Medium", hard: "Hard" };

function showGames() {
  const games = pastGames();
  $("past").hidden = games.length === 0;
  $("games").replaceChildren(...games.map((g) => {
    const { rounds, won, fastest, topGuessers } = summary(g);
    const facts = [
      `${LEVELS[g.level] ?? "Medium"} words. ${won} of ${rounds} guessed${fastest === null ? "." : `, the fastest in ${fastest} s.`}`,
      topGuessers.length ? `Most typed answers: ${topGuessers.join(" and ")}.` : "",
      `Players: ${g.players.join(", ")}.`,
    ];
    const when = new Date(g.at).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
    const words = el("table", "", ...g.rounds.map((r) => el("tr", "", el("td", r.word), el("td", r.by ? `${r.by} got it` : RESULTS[r.result] ?? ""), el("td", `${r.secs} s`))));
    const game = el("details", "", el("summary", "", el("strong", when), el("span", facts.filter(Boolean).join(" "))), words);
    game.className = "game";
    return game;
  }));
}
showGames();
$("forget").addEventListener("click", () => {
  if (!confirm("Delete all past games from this browser?")) return;
  forgetGames();
  showGames();
});

// ---------------------------------------------------------------- the page as a white space
const canvas = $("page");
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const CENTRE = new THREE.Vector3(0.02, 1.42, -1.25);
const mine = []; // ids of the visitor's own lines
const plane = new THREE.Plane();
const ray = new THREE.Raycaster();
let stage, nextId = 1000, line = null, angle = 0.35, clock = 0, shown = true, dirty = true;

function resize() {
  const { clientWidth: w, clientHeight: h } = canvas;
  stage.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  stage.renderer.setSize(w, h, false);
  const { camera } = stage;
  const wide = w > 860;
  camera.aspect = w / h;
  camera.fov = wide ? 42 : 52;
  // Leave room for the words: they're on the left of a wide screen, and below on a phone.
  if (wide) camera.setViewOffset(w, h, -w * 0.2, 0, w, h); else camera.clearViewOffset();
  camera.updateProjectionMatrix();
  dirty = true;
}

function look() {
  const far = stage.camera.aspect < 1.1 ? 2.6 : 2.35;
  stage.camera.position.set(CENTRE.x + Math.sin(angle) * far, 1.62, CENTRE.z + Math.cos(angle) * far);
  stage.camera.lookAt(CENTRE);
}

// The point in space under the pointer, on an upright plane through the drawing.
function pointAt(e) {
  const box = canvas.getBoundingClientRect();
  const at = new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2);
  ray.setFromCamera(at, stage.camera);
  return ray.ray.intersectPlane(plane, new THREE.Vector3());
}

function addPoint(e) {
  const p = pointAt(e);
  if (!p || (line.last && p.distanceTo(line.last) < 0.005)) return;
  const speed = line.last ? p.distanceTo(line.last) / Math.max(e.timeStamp - line.time, 1) : 0;
  const width = e.pointerType === "pen" && e.pressure ? 0.3 + 0.7 * e.pressure : 1 / (1 + speed * 0.35); // quick lines are thinner
  line.width += (width - line.width) * 0.25;
  line.last = p;
  line.time = e.timeStamp;
  stage.ink.points(line.id, [...p.toArray().map((v) => Math.round(v * 10000)), Math.round(Math.min(1, Math.max(0.25, line.width)) * 100)]);
}

function startDrawing() {
  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || line) return;
    canvas.setPointerCapture(e.pointerId);
    // Each line sits a little nearer or further, so turning shows real depth.
    const facing = stage.camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
    plane.setFromNormalAndCoplanarPoint(facing, CENTRE.clone().addScaledVector(facing, -0.22 + 0.11 * (mine.length % 4)));
    line = { id: nextId++, width: 0.7, last: null, time: e.timeStamp, pointer: e.pointerId };
    stage.ink.begin(line.id);
    addPoint(e);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (line?.pointer !== e.pointerId) return;
    for (const p of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) addPoint(p);
  });
  const lift = (e) => {
    if (line?.pointer !== e.pointerId) return;
    stage.ink.end(line.id);
    mine.push(line.id);
    line = null;
    tools();
  };
  canvas.addEventListener("pointerup", lift);
  canvas.addEventListener("pointercancel", lift);
  $("undo").addEventListener("click", () => { stage.ink.remove(mine.pop()); tools(); });
  $("clear").addEventListener("click", () => { stage.ink.clear(); mine.length = 0; tools(); });
}

function tools() {
  $("hint").hidden = mine.length > 0;
  $("undo").hidden = $("clear").hidden = mine.length === 0;
  dirty = true;
}

// Draws the sailboat once, line by line, as the page opens.
async function drawBoat() {
  const lines = await (await fetch("/static/demo.json")).json();
  if (still) { lines.forEach((wire, id) => stage.ink.load(id, wire)); dirty = true; return; }
  const total = lines.reduce((n, wire) => n + wire.length / 4, 0);
  const perFrame = Math.max(1, Math.ceil(total / 200));
  for (const [id, wire] of lines.entries()) {
    if (mine.length || line) { stage.ink.load(id, wire); continue; } // the visitor has taken over
    stage.ink.begin(id);
    for (let i = 0; i < wire.length; i += perFrame * 4) {
      stage.ink.points(id, wire.slice(i, i + perFrame * 4));
      await new Promise(requestAnimationFrame);
    }
    stage.ink.end(id);
  }
}

let before = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - before) / 1000, 0.1);
  before = now;
  if (!shown) return;
  const drew = stage.ink.advance(dt);
  const turning = !still && !line; // hold still while someone draws
  if (turning) {
    clock += dt;
    angle = 0.35 * Math.cos(clock * 0.22);
    look();
  }
  if (turning || drew || dirty) stage.renderer.render(stage.scene, stage.camera);
  dirty = false;
}

try {
  stage = createStage(canvas);
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([e]) => { shown = e.isIntersecting; dirty = true; }).observe(canvas);
  resize();
  look();
  startDrawing();
  stage.setScenery("park").then(() => { dirty = true; });
  drawBoat().catch(() => {});
  requestAnimationFrame(frame);
} catch (err) { // no WebGL here; the rest of the page still works
  console.warn(err);
  canvas.hidden = true;
  document.querySelector(".tools").hidden = true;
}
