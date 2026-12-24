// The colors a white space can have. quest/scripts/tints.gd holds the same numbers.
//   space       sky and floor       ink, light   the line, and its lit side
//   shade, lit  the dark and lit sides of the scenery
export const TINTS = {
  white: { title: "White", space: "#ffffff", ink: "#090909", light: "#45454a", shade: "#bfc3cc", lit: "#fbfbfb" },
  butter: { title: "Butter", space: "#fff3b8", ink: "#1b1f6b", light: "#52527d", shade: "#bfba93", lit: "#fbefb5" },
  blush: { title: "Blush", space: "#ffdce2", ink: "#0b4a43", light: "#466d69", shade: "#bfa8b5", lit: "#fbd9df" },
  mint: { title: "Mint", space: "#d3f5e1", ink: "#6b1030", light: "#84475a", shade: "#9ebbb4", lit: "#d0f1de" },
  sky: { title: "Sky", space: "#d3ecff", ink: "#6b2c08", light: "#845a43", shade: "#9eb5cc", lit: "#d0e8fb" },
  lilac: { title: "Lilac", space: "#e8defc", ink: "#3c4708", light: "#656b43", shade: "#aeaaca", lit: "#e5dbf8" },
  night: { title: "Night", space: "#141a33", ink: "#ffe9b0", light: "#fffaf0", shade: "#1b2344", lit: "#36437a" },
};

export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

// The colors a stroke can have: one for light spaces, and one for night.
export const STROKES = {
  red: { title: "Red", day: "#c4161c", night: "#ff7a73" },
  orange: { title: "Orange", day: "#b04a00", night: "#ffa04d" },
  gold: { title: "Gold", day: "#7d6000", night: "#ffd84a" },
  green: { title: "Green", day: "#14702e", night: "#6fdc8c" },
  blue: { title: "Blue", day: "#1550c0", night: "#7fb2ff" },
  purple: { title: "Purple", day: "#7a2bb5", night: "#c99bff" },
  pink: { title: "Pink", day: "#c2187a", night: "#ff8ccb" },
};
const ORDER = Object.keys(STROKES);

// Lines carry a number instead of a color, so they follow the space without being
// rebuilt. 0 is the ink of the space, and the rest are in the order above.
export const strokeIndex = (name) => ORDER.indexOf(name) + 1;

const lighter = (hex) => `#${rgb(hex).map((v) => Math.round((v + (1 - v) * 0.25) * 255).toString(16).padStart(2, "0")).join("")}`;

// Every ink in a space, by number, as { ink, light }.
export function inksIn(tint) {
  const set = tint === TINTS.night ? "night" : "day";
  return [{ ink: tint.ink, light: tint.light }, ...ORDER.map((name) => ({ ink: STROKES[name][set], light: lighter(STROKES[name][set]) }))];
}

export const inkOf = (tint, stroke) => inksIn(TINTS[tint])[strokeIndex(stroke)];
