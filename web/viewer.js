// A room, for everyone without the headset: the artist's drawing in 3D from the
// artist's own viewpoint, and the game around it.
import { PerspectiveCamera } from "/vendor/three/build/three.module.js";
import { createStage } from "./stage.js";
import { createViews, listenForZoom, VIEWS } from "./views.js";
import { TINTS } from "./tints.js";
import { keepAlive, retryDelay } from "./alive.js";
import { fullToday, isFull } from "./limit.js";
import { badges } from "./people.js";
import { saveGame } from "./past-games.js";
import { savedName, saveName, savedRoom, saveRoom, forgetRoom } from "./memory.js";

const $ = (id) => document.getElementById(id);
const viewerId = location.pathname.split("/").pop();
const known = savedRoom()?.id === viewerId ? savedRoom() : null;
const host = known?.code ? known : null; // this browser created the room

// ---------------------------------------------------------------- scene
// Godot and three.js share the same axes (right-handed, Y up, -Z forward), so
// positions and rotations from the headset are used as they are.
const canvas = $("view");
const { renderer, scene, camera, ink, setScenery, setTint, figure } = createStage(canvas);
const views = createViews({ ink, camera, figure });
let dirty = true; // the picture needs drawing again

function changeTint(name) {
  const tint = TINTS[name] ?? TINTS.white;
  setTint(name);
  // Words that sit straight on the picture take the color of the ink.
  document.body.style.setProperty("--on-space", tint.ink);
  document.body.style.setProperty("--space", tint.space);
  document.body.classList.toggle("night", name === "night");
  touched();
}

// ---------------------------------------------------------------- network
let socket, retry;
let misses = 0; // connections in a row that failed

function connect(name) {
  const ws = socket = new WebSocket(`${location.origin.replace("http", "ws")}/ws?role=viewer&room=${viewerId}&name=${encodeURIComponent(name)}`);
  socket.onopen = () => { misses = 0; if (host?.hostKey) tell({ t: "host", key: host.hostKey }); };
  socket.onmessage = (ev) => { for (const m of [JSON.parse(ev.data)].flat()) handle(m); };
  const closed = (ev) => {
    if (ev?.code === 4000) return; // the server told us why; don't retry
    $("turn").textContent = "Disconnected. Reconnecting…";
    misses += 1;
    if (misses % 4 === 2) isFull().then((full) => { if (full) { clearTimeout(retry); end(fullToday()); } });
    retry = setTimeout(() => connect(name), retryDelay(misses));
  };
  socket.onclose = closed;
  keepAlive(ws, () => {
    ws.onclose = ws.onmessage = null; // a dead connection can take minutes to say it has closed
    ws.close();
    closed();
  });
}

// Returns whether it could be sent.
function tell(m) {
  if (socket?.readyState !== WebSocket.OPEN) return false;
  socket.send(JSON.stringify(m));
  return true;
}

function handle(m) {
  switch (m.t) {
    case "snapshot":
      if (m.part === 0) {
        ink.clear();
        views.setPose(m.pose);
        changeScenery(m.scene, m.look);
        changeTint(m.tint);
        log = m.log;
        fresh = true;
        setRound(m.round);
        clearKnocks(); // the server repeats any that are still waiting
      }
      for (const s of m.strokes) ink.load(s.id, s.p, s.c);
      touched();
      break;
    case "begin": ink.begin(m.id, m.c); break;
    case "pts": ink.points(m.id, m.p); break;
    case "end": ink.end(m.id); break;
    case "drag": ink.move(m.ids, m.p, m.q, false); break;
    case "move": ink.move(m.ids, m.p, m.q, true); break;
    case "remove": for (const id of m.ids) ink.remove(id); touched(); break;
    case "clear": ink.clear(); views.forget(); touched(); break;
    case "pose": views.setPose(m); break;
    case "scene": changeScenery(m.name, m.look); break;
    case "tint": changeTint(m.name); break;
    case "round": setRound(m.round); break;
    case "log": log = m.log; keepGame(); break;
    case "verdict": showVerdict(m.verdict); break;
    case "knock": knocks.set(m.id, m.number); showKnock(); break;
    case "knock-over": knocks.delete(m.id); showKnock(); break;
    case "room": setRoom(m); break;
    case "error": end(m.why === "full-today" ? fullToday(m.until) : m.msg); break;
  }
}

function changeScenery(name, look) {
  setScenery(name || "blank", look).then(touched);
}

function end(text) {
  if (/ended/.test(text)) forgetRoom();
  $("game").hidden = $("name-form").hidden = true;
  $("ended-text").textContent = text;
  $("ended").hidden = false;
}

// ---------------------------------------------------------------- people
let headset = null; // unknown until the first message
const met = new Set(); // everyone seen in this room, for the list of past games

function setRoom({ quest, viewers }) {
  for (const n of viewers) met.add(n);
  const { icons, count } = badges(viewers);
  $("people").replaceChildren(...(count ? [Object.assign(document.createElement("b"), { textContent: count })] : icons.map(({ letter, color }) => {
    const i = Object.assign(document.createElement("i"), { textContent: letter });
    i.style.background = color;
    return i;
  })));
  const text = `Watching: ${viewers.join(", ")}`;
  $("people").setAttribute("aria-label", count ? `${count} watching` : text);
  $("watching").textContent = text;
  keepGame();
  if (quest === headset) return;
  headset = quest;
  if (!quest) ink.dropCarried();
  // The waiting card is in the way once there's something to watch.
  showLobby(!quest);
  showTurn();
}

function showLobby(on) {
  $("lobby").hidden = !on;
  $("close-lobby").hidden = !headset;
  $("lobby-title").textContent = headset ? "Invite people" : "Waiting for the headset";
  $("lobby-note").hidden = !!headset || !!host;
  if (on) showGuess(false);
  showResult();
}

if (host) {
  $("invite").hidden = $("keys").hidden = false;
  $("code").textContent = `${host.code.slice(0, 3)} ${host.code.slice(3)}`;
  $("qr").innerHTML = host.qr; // an SVG from our own server
  $("invite").addEventListener("click", () => { showMenu(false); showLobby(true); });
  $("close-lobby").addEventListener("click", () => showLobby(false));
  $("copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(host.joinUrl);
      $("copy").textContent = "Copied the link";
    } catch { // browsers allow copying only over https
      prompt("Copy this link:", host.joinUrl);
    }
    setTimeout(() => { $("copy").textContent = "Copy the link"; }, 2500);
  });
}

// ---------------------------------------------------------------- a headset asking to come in
const knocks = new Map(); // id -> number
function clearKnocks() { knocks.clear(); showKnock(); }
function showKnock() {
  const [first] = knocks;
  $("knock").hidden = !first;
  if (first) $("knock-number").textContent = first[1];
}
for (const [id, ok] of [["admit", true], ["refuse", false]]) {
  $(id).addEventListener("click", () => {
    const [knock] = knocks.keys();
    tell({ t: "admit", id: knock, ok });
    knocks.delete(knock);
    showKnock();
  });
}

// ---------------------------------------------------------------- menu
function showMenu(on) {
  $("menu").hidden = !on;
  $("menu-button").setAttribute("aria-expanded", String(on));
}
$("menu-button").addEventListener("click", () => showMenu($("menu").hidden));
document.addEventListener("pointerdown", (e) => { if (!e.target.closest?.("#menu, #menu-button")) showMenu(false); });
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (!$("menu").hidden) { showMenu(false); $("menu-button").focus(); } else showGuess(false);
});

$("leave").addEventListener("click", () => {
  clearTimeout(retry);
  if (socket) { socket.onclose = null; socket.close(1000); }
  location.href = "/";
});

// ---------------------------------------------------------------- turns
let round = null;
let roundEnds = 0;
let log = null;
let fresh = true; // the first news since arriving isn't worth a celebration

const HINTS = {
  Thing: "It’s a thing", Action: "It’s an action", Place: "It’s a place", Character: "It’s a character",
  Saying: "It’s a saying", Movie: "It’s a movie", Book: "It’s a book", Song: "It’s a song",
};
const RESULTS = { won: "They got it!", over: "Time’s up!", skipped: "Skipped." };

function setRound(next) {
  const before = round;
  round = next;
  roundEnds = round?.state === "on" ? performance.now() + round.left * 1000 : 0;
  $("clock").hidden = !roundEnds;
  if (round?.state === "won" && before?.state === "on" && !fresh) celebrate();
  if (round?.state === "on" && before?.state !== "on") { $("guess-text").value = ""; $("verdict").textContent = ""; }
  fresh = false;
  $("guess-text").disabled = !roundEnds;
  $("guess-label").textContent = roundEnds ? "What is it?" : "Wait for the next round to start";
  showResult();
  showTurn();
  tick();
}

function showResult() {
  const title = RESULTS[round?.state];
  if (title) {
    $("result-title").textContent = `${round.by ? `${round.by} got it!` : title} It was`;
    $("result-word").textContent = round.word ?? "";
  }
  $("result").hidden = !title || !$("lobby").hidden;
  $("game").classList.toggle("ended", !$("result").hidden);
}

function showTurn() {
  $("turn").textContent = !headset && round?.state !== "on" ? ""
    : round?.state === "pick" ? "The artist is choosing a word"
    : round?.state === "on" ? `Turn ${round.turn}. ${HINTS[round.cat] ?? "Guess out loud"}`
    : RESULTS[round?.state] ? "Pass the headset, or play on"
    : "Just doodling";
}

function keepGame() {
  saveGame(viewerId, log, met);
}

// Ink strokes bursting out from behind the word.
const RAYS = Array.from({ length: 14 }, (_, i) => {
  const a = (i / 14) * Math.PI * 2, from = 52, to = i % 2 ? 78 : 92;
  return `M${Math.cos(a) * from} ${Math.sin(a) * from * 0.7}L${Math.cos(a) * to} ${Math.sin(a) * to * 0.7}`;
}).join("");
const chime = new Audio("/static/correct.wav");
let party;
function celebrate() {
  chime.play()?.catch(() => {}); // browsers stay silent until the page has been touched
  $("rays").setAttribute("d", RAYS);
  $("correct").hidden = true;
  void $("correct").offsetWidth; // start the animation again
  $("correct").hidden = false;
  clearTimeout(party);
  party = setTimeout(() => { $("correct").hidden = true; }, 1700);
}

// ---------------------------------------------------------------- guessing
const VERDICTS = { right: "Correct!", close: "So close", wrong: "Not that" };
const WAIT = "One moment, then try again";
let asked = ""; // the guess waiting for an answer
let askedAt = -Infinity;

function showGuess(on) {
  $("guess").hidden = !on;
  $("game").classList.toggle("guessing", on);
  if (on && roundEnds) $("guess-text").focus();
}
$("open-guess").addEventListener("click", () => { showMenu(false); if (headset) showLobby(false); showGuess(true); });
$("close-guess").addEventListener("click", () => showGuess(false));
$("guess").addEventListener("submit", (e) => {
  e.preventDefault();
  const text = $("guess-text").value.trim();
  const now = performance.now();
  if (!text || !roundEnds) return;
  if (now - askedAt < 1050) { $("verdict").textContent = WAIT; return; }
  delete $("verdict").dataset.verdict;
  if (!tell({ t: "guess", text })) { $("verdict").textContent = "Reconnecting. Try again in a moment"; return; }
  askedAt = now;
  asked = text;
  $("verdict").textContent = "";
});
function showVerdict(verdict) {
  if (verdict === "wait") { $("verdict").textContent = WAIT; return; } // the guess stays in the box
  if ($("guess-text").value.trim() === asked) $("guess-text").value = "";
  $("verdict").textContent = verdict === "right" ? VERDICTS.right : `${asked}: ${VERDICTS[verdict]}`;
  $("verdict").dataset.verdict = verdict;
}

function tick() {
  if (!roundEnds) return;
  const left = Math.max(0, Math.ceil((roundEnds - performance.now()) / 1000));
  $("clock").textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  $("clock").classList.toggle("low", left <= 10);
}
setInterval(tick, 250);

// ---------------------------------------------------------------- views
const thumbs = new Map([...$("views").children].map((b) => [b.dataset.view, b]));
const thumbCamera = new PerspectiveCamera(70, 1, 0.05, 90);
const stale = new Set(VIEWS); // thumbnails that no longer match
let nextThumb = 0, thumbAt = 0;
let plainThumbs = !scene; // without 3D graphics, or on a slow phone, icons are enough

function choose(name) {
  views.choose(name);
  for (const [v, b] of thumbs) b.setAttribute("aria-pressed", String(v === name));
  dirty = true;
}
for (const [name, b] of thumbs) b.addEventListener("click", () => choose(name));
listenForZoom(canvas, views, () => { dirty = true; });

// Draws one small picture now and then, using a corner of the big canvas, which is
// painted over straight afterwards.
function drawThumb(now) {
  $("views").classList.toggle("plain", plainThumbs);
  if (plainThumbs || now - thumbAt < 330) return false;
  const name = VIEWS[nextThumb];
  nextThumb = (nextThumb + 1) % VIEWS.length;
  thumbAt = now;
  if (!stale.delete(name)) return false;
  const small = thumbs.get(name).querySelector("canvas");
  const w = small.clientWidth || 96, h = small.clientHeight || 64;
  const pw = Math.round(w * sharpness), ph = Math.round(h * sharpness);
  if (small.width !== pw || small.height !== ph) { small.width = pw; small.height = ph; }
  views.aimThumb(thumbCamera, name, w, h);
  renderer.setViewport(0, 0, w, h);
  renderer.setScissor(0, 0, w, h);
  renderer.setScissorTest(true);
  renderer.render(scene, thumbCamera);
  small.getContext("2d").drawImage(canvas, 0, canvas.height - ph, pw, ph, 0, 0, pw, ph);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, innerWidth, innerHeight);
  return true;
}

// ---------------------------------------------------------------- drawing loop
let sharpness = Math.min(devicePixelRatio, 2);

// Something in the space changed, so every view is out of date.
function touched() {
  dirty = true;
  for (const v of VIEWS) stale.add(v);
}

function resize() {
  renderer.setPixelRatio(sharpness);
  renderer.setSize(innerWidth, innerHeight, false);
  views.resize(innerWidth, innerHeight);
  touched();
}
addEventListener("resize", resize);

// If the phone can't keep up, lower the resolution a step at a time.
let frames = 0, slow = 0;
function watchSpeed(ms) {
  if (ms > 100) return; // a pause, not a slow frame
  frames += 1;
  if (ms > 21) slow += 1;
  if (frames < 90) return;
  if (slow > 45 && sharpness > 1) { sharpness = Math.max(1, sharpness * 0.75); plainThumbs = true; resize(); }
  frames = slow = 0;
}

let before = 0, drewBefore = false;
function frame(now) {
  requestAnimationFrame(frame);
  const ms = now - before;
  before = now;
  const dt = Math.min(ms / 1000, 0.1);
  const drew = ink.advance(dt);
  const moved = views.step(dt, now);
  if (drew || views.stirred) for (const v of VIEWS) stale.add(v);
  const thumb = !$("game").hidden && drawThumb(now);
  // Draw only when something changed, which spares the battery.
  const needed = moved || drew || dirty || thumb;
  if (needed) {
    dirty = false;
    views.aimMain();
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
  if (document.visibilityState !== "visible" || $("game").hidden) return;
  dirty = true;
  stayAwake();
});

// ---------------------------------------------------------------- coming in
function enter(name) {
  saveName(name);
  saveRoom(known ?? { id: viewerId });
  $("name-form").hidden = true;
  $("game").hidden = false;
  connect(name);
  stayAwake();
}

$("name-form").addEventListener("submit", (e) => {
  e.preventDefault();
  $("name").blur();
  enter($("name").value.trim());
});

resize();
requestAnimationFrame(frame);
if (known && savedName()) {
  enter(savedName()); // you've already said who you are
} else {
  $("name").value = savedName();
  $("name-form").hidden = false;
}
