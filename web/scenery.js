// Returns a function that loads a scene by name and passes its corners to show(), or
// null for a blank space. If a scene can't load, the space stays blank.
// "room" is the artist's own room. It stays private, so it's a blank space here.
export function sceneryLoader(show) {
  let wanted = "blank";
  return async (name) => {
    if (name === "room") name = "blank";
    if (name === wanted) return;
    wanted = name;
    let pos = null;
    if (/^[a-z]+$/.test(name) && name !== "blank") {
      try {
        const res = await fetch(`/static/scenes/${name}.bin`);
        // See tools/make-scenes.mjs: x y z in units of 2 mm, three corners per triangle.
        if (res.ok) pos = Float32Array.from(new Int16Array(await res.arrayBuffer()), (v) => v * 0.002);
      } catch { /* offline: play on without it */ }
    }
    if (wanted === name) show(pos); // unless it changed again meanwhile
  };
}
