// Decides whether a typed guess is right. It's forgiving, as a room of friends would
// be: capitals, accents, "the", "my" or "your", plurals, tenses, "3" for "three" and
// small typos don't matter.
import { CLUES, LEVELS } from "./clues.js";

export const MAX_GUESS = 60;
const SKIP = new Set(["a", "an", "the", "is", "its", "it", "my", "your", "his", "her", "their", "our", "someones"]);
const NUMBERS = new Map(`1 one, 2 two, 3 three, 4 four, 5 five, 6 six, 7 seven, 8 eight, 9 nine, 10 ten, 11 eleven, 12 twelve, 20 twenty, 80 eighty, 100 hundred, 1000 thousand,
1st first, 2nd second, 3rd third, 4th fourth, 5th fifth, 6th sixth, 7th seventh, 8th eighth, 9th ninth, 10th tenth`.split(",").map((pair) => pair.trim().split(" ")));

// Forms that the endings below don't cover.
const IRREGULAR = new Map(`
men man, women woman, children child, feet foot, teeth tooth, mice mouse, geese goose, people person, knives knife, wolves wolf, leaves leaf, halves half, thieves thief, lives life, shelves shelf, elves elf, oxen ox,
ran run, swam swim, swum swim, flew fly, flown fly, flies fly, ate eat, eaten eat, drove drive, driven drive, rode ride, ridden ride, wrote write, written write, drew draw, drawn draw, threw throw, thrown throw, caught catch, taught teach,
bought buy, brought bring, thought think, fought fight, sang sing, sung sing, rang ring, rung ring, drank drink, drunk drink, sank sink, sunk sink, slept sleep, kept keep, swept sweep, wept weep, felt feel, built build, sent send, spent spend, lost lose,
made make, took take, taken take, shook shake, shaken shake, woke wake, woken wake, broke break, broken break, spoke speak, spoken speak, stole steal, stolen steal, froze freeze, frozen freeze, rose rise, risen rise, fell fall, fallen fall,
held hold, told tell, sold sell, stood stand, sat sit, won win, hung hang, dug dig, stuck stick, struck strike, shot shoot, slid slide, hid hide, hidden hide, bit bite, bitten bite, blew blow, blown blow, grew grow, grown grow, knew know, known know,
went go, gone go, came come, became become, began begin, begun begin, gave give, given give, forgot forget, forgotten forget, got get, saw see, seen see, heard hear, met meet, led lead, read read, fed feed, bled bleed, left leave, wore wear, worn wear, tore tear, torn tear, spilt spill, burnt burn, leapt leap, learnt learn
`.split(",").map((pair) => pair.trim().split(" ")));

// Cuts a word to a rough stem. The same cut is made on both sides, so it needn't be
// a real word: "baking", "baked" and "bake" all become "bak".
function stem(w) {
  w = IRREGULAR.get(w) ?? w;
  if (w.length > 4 && w.endsWith("ies")) w = w.slice(0, -3) + "y";
  else if (w.length > 3 && w.endsWith("s") && !/(ss|us|is)$/.test(w)) w = w.slice(0, -1);
  const cut = w.replace(/(ing|ed)$/, "");
  if (cut !== w && cut.length > 2 && /[aeiouy]/.test(cut)) w = cut.replace(/([^aeiouls])\1$/, "$1");
  return w.length > 3 ? w.replace(/e$/, "").replace(/i$/, "y") : w;
}

function wordsOf(text) {
  return text.normalize("NFKD").replace(/(\p{L}{3}in)['’](?!\p{L})/gu, "$1g") // fallin’
    .replace(/(\d),(?=\d{3})/g, "$1") // 20,000
    .replace(/[\p{M}'’.]/gu, "").toLowerCase().replace(/ß/g, "ss").split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w && !SKIP.has(w)).map((w) => NUMBERS.get(w) ?? w);
}

// Words run together: "built a sand castle" and "building a sandcastle" are the same.
const joined = (words) => words.map(stem).join("");
const answersOf = (clue) => [clue.word, ...(clue.also ?? [])].map(wordsOf);

// Every word in the clues. A guess that is one of these isn't a typo for another.
const KNOWN = new Set(LEVELS.flatMap((l) => CLUES[l].flatMap((c) => [c.word, ...(c.also ?? [])].flatMap(wordsOf).map(stem))));
// Every whole answer. One of these is never a typo for another.
const ANSWERS = new Set(LEVELS.flatMap((l) => CLUES[l].flatMap(answersOf).map(joined)));

// Letters to add, drop, change or swap to get from a to b.
function edits(a, b) {
  const rows = [Array.from({ length: b.length + 1 }, (_, i) => i)];
  for (let i = 1; i <= a.length; i++) {
    rows.push([i]);
    for (let j = 1; j <= b.length; j++) {
      let n = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) n = Math.min(n, rows[i - 2][j - 2] + 1);
      rows[i][j] = n;
    }
  }
  return rows[a.length][b.length];
}
const slack = (w) => (w.length >= 9 ? 2 : w.length >= 5 ? 1 : 0);

// guess and answer are plain words, not yet stemmed.
function same(guess, answer, extra = 0) {
  const g = stem(guess), a = stem(answer);
  if (g === a) return true;
  const allowed = slack(answer) && slack(answer) + extra;
  return Math.abs(guess.length - answer.length) <= allowed && !KNOWN.has(g) && Math.min(edits(guess, answer), edits(g, a)) <= allowed;
}

export function judge(text, clue) {
  if (typeof text !== "string") return "wrong";
  const guess = wordsOf(text.slice(0, MAX_GUESS));
  if (guess.length === 0) return "wrong";
  const answers = answersOf(clue);
  if (answers.some((answer) => joined(answer) === joined(guess))) return "right";
  const other = ANSWERS.has(joined(guess));
  let close = false;
  for (const answer of answers) {
    if (!other && guess.length === answer.length && guess.every((w, i) => same(w, answer[i]))) return "right";
    if (!other && guess.length !== answer.length && same(guess.join(""), answer.join(""))) return "right"; // "snow man"
    const hits = answer.filter((w) => guess.some((g) => same(g, w))).length;
    if (hits * 2 >= answer.length || (answer.length === 1 && same(guess.join(""), answer[0], 1))) close = true;
  }
  return close ? "close" : "wrong";
}
