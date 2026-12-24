// Returns a function that loads one version of a scene and passes it to show(), or null
// for a blank space. If a scene can't load, the space stays blank.
// "room" is the artist's own room. It stays private, so it's a blank space here.
export function sceneryLoader(show) {
  let wanted = "blank";
  return async (name, look = 1) => {
    const id = /^[a-z]+$/.test(name) && name !== "blank" && name !== "room" ? `${name}-${Number(look)}` : "blank";
    if (id === wanted) return;
    wanted = id;
    let model = null;
    if (id !== "blank") {
      try {
        const res = await fetch(`/static/scenes/${id}.bin`);
        if (res.ok) model = unpack(await res.arrayBuffer());
      } catch { /* offline: play on without it */ }
    }
    if (wanted === id) show(model); // unless it changed again meanwhile
  };
}

// The format is described in tools/make-scenes.mjs. pos: corners in metres. look: four
// numbers per corner, its direction (or 0 0 0 for a mark on the floor) and its tone, all
// out of 127. index: three corners per triangle, for solid things first and then for the
// shadows under them.
export function unpack(buffer) {
  const [corners, , indices, solid] = new Uint32Array(buffer, 0, 4);
  return {
    pos: Float32Array.from(new Int16Array(buffer, 20, corners * 3), (v) => v * 0.002),
    look: new Int8Array(buffer, 20 + corners * 6, corners * 4),
    index: new Uint16Array(buffer, 20 + corners * 10, indices),
    solid,
  };
}
