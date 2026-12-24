// Past games, kept in this browser only. A game is one room, from its first round to
// its last; it's saved again after every round.
const KEY = "ws-games";
export const MOST_GAMES = 10;

export function pastGames() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(list) ? list.filter((g) => g && Array.isArray(g.rounds) && Array.isArray(g.players)) : [];
  } catch {
    return [];
  }
}

export function saveGame(id, log, players) {
  if (!log?.rounds?.length) return;
  const list = pastGames();
  const before = list.find((g) => g.id === id);
  const game = { id, at: log.startedAt, level: log.level, rounds: log.rounds, players: [...new Set([...(before?.players ?? []), ...players])] };
  try {
    localStorage.setItem(KEY, JSON.stringify([game, ...list.filter((g) => g !== before)].sort((a, b) => b.at - a.at).slice(0, MOST_GAMES)));
  } catch { /* storage is full or switched off: play on */ }
}

export function forgetGames() {
  try { localStorage.removeItem(KEY); } catch { /* nothing kept */ }
}

export function summary({ rounds }) {
  const won = rounds.filter((r) => r.result === "won");
  const counts = new Map();
  for (const { by } of won) if (by) counts.set(by, (counts.get(by) ?? 0) + 1);
  const best = Math.max(0, ...counts.values());
  return {
    rounds: rounds.length, won: won.length, fastest: won.length ? Math.min(...won.map((r) => r.secs)) : null,
    topGuessers: [...counts].filter(([, n]) => n === best).map(([name]) => name),
  };
}
