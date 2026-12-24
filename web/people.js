// The little icons for who's watching: an initial on a color, the same color for the
// same name everywhere. Above three people, just the number.
const COLORS = ["#0b6e5a", "#8a3fb0", "#b8471b", "#1f5fa8", "#a32a55", "#5a6b12", "#6a4bd1", "#8a5a00"];
export const MOST = 3;

export function badge(name) {
  let n = 0;
  for (const c of name) n = (n * 31 + c.codePointAt(0)) >>> 0;
  return { letter: ([...name.trim()][0] ?? "?").toLocaleUpperCase(), color: COLORS[n % COLORS.length] };
}

export function badges(names) {
  return names.length > MOST ? { icons: [], count: names.length } : { icons: names.map(badge), count: null };
}
