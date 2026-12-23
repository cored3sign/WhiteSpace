const $ = (id) => document.getElementById(id);

function item(text, className = "") {
  return Object.assign(document.createElement("li"), { textContent: text, className });
}

// Hears who is in the room. Sends nothing.
function follow(viewerId) {
  const ws = new WebSocket(`${location.origin.replace("http", "ws")}/ws?role=host&room=${viewerId}`);
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.t === "error") return fail(m.msg);
    if (m.t !== "room") return;
    $("quest").textContent = m.quest ? "Headset connected" : "Waiting for the headset…";
    $("quest-dot").classList.toggle("on", m.quest);
    $("viewers").replaceChildren(...(m.viewers.length ? m.viewers.map((n) => item(n)) : [item("Nobody yet", "muted")]));
  };
  ws.onclose = (ev) => { if (ev.code !== 4000) setTimeout(() => follow(viewerId), 2000); };
}

function fail(text) {
  $("error").textContent = text;
  $("error").hidden = false;
}

$("create").addEventListener("click", async () => {
  $("create").disabled = true;
  $("error").hidden = true;
  try {
    const res = await fetch("/api/rooms", { method: "POST" });
    const made = await res.json();
    if (!res.ok) throw new Error(made.error);
    $("code").textContent = `${made.code.slice(0, 3)} ${made.code.slice(3)}`;
    $("qr").innerHTML = made.qr; // an SVG from our own server
    $("link").textContent = made.joinUrl;
    $("link").href = made.joinUrl;
    $("start").hidden = true;
    $("room").hidden = false;
    follow(made.joinUrl.split("/").pop());
  } catch (err) {
    fail(`Couldn’t create a room. ${err.message}`);
    $("create").disabled = false;
  }
});
