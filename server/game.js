// One room's game: words, rounds, the clock, guesses and results. Pure logic with no
// networking. The artist's device sends commands; everyone is shown view().
import { CLUES, LEVELS } from "./clues.js";
import { judge } from "./guess.js";

export const ROUND_SECONDS = Number(globalThis.process?.env?.ROUND_SECONDS) || 90;
const ENDED = ["won", "over", "skipped"];

function randomInt(max) {
  return crypto.getRandomValues(new Uint32Array(1))[0] % max;
}

export class Game {
  constructor({ level = "medium", rand = randomInt, seconds = ROUND_SECONDS } = {}) {
    this.seconds = seconds;
    this.level = LEVELS.includes(level) ? level : "medium";
    this.rand = rand;
    this.state = "idle"; // "pick", "on", and then "won", "over" or "skipped"
    this.turn = 0;
    this.clue = null; // the round's
    this.next = null; // offered to the artist for the next round
    this.deadline = null;
    this.by = null;
    this.startedAt = null;
    this.rounds = [];
    this.deck = [];
  }

  // The relay's rooms sleep when nothing happens, so the whole game can be saved.
  save() {
    const { level, state, turn, clue, next, deadline, by, startedAt, rounds, deck } = this;
    return { level, state, turn, clue, next, deadline, by, startedAt, rounds, deck };
  }

  static load(saved, options) {
    return Object.assign(new Game({ ...options, level: saved.level }), saved);
  }

  #draw() {
    const last = (this.next ?? this.clue)?.word;
    if (this.deck.length === 0) {
      this.deck = CLUES[this.level].map((_, i) => i);
      for (let i = this.deck.length - 1; i > 0; i--) {
        const k = this.rand(i + 1);
        [this.deck[i], this.deck[k]] = [this.deck[k], this.deck[i]];
      }
      if (CLUES[this.level][this.deck.at(-1)].word === last) this.deck.reverse();
    }
    this.next = CLUES[this.level][this.deck.pop()];
  }

  // What the artist asked for. Returns true if anything changed.
  command(action, now = Date.now()) {
    const ticked = this.tick(now);
    const playing = this.state === "on";
    switch (action) {
      case "new":
        if (playing) break;
        this.state = "pick";
        if (!this.next) this.#draw();
        return true;
      case "shuffle":
        if (playing || this.state === "idle") break;
        this.#draw();
        return true;
      case "start":
        if (playing || this.state === "idle") break;
        this.state = "on";
        this.turn += 1;
        this.clue = this.next;
        this.next = this.by = null;
        this.startedAt ??= now;
        this.deadline = now + this.seconds * 1000;
        return true;
      case "won": if (playing) { this.#finish("won", now); return true; } break;
      case "skip": if (playing) { this.#finish("skipped", now); return true; } break;
      case "doodle":
        if (playing) break;
        this.state = "idle";
        return true;
    }
    return ticked;
  }

  // Returns the verdict, or null if no round is on.
  guess(text, name, now = Date.now()) {
    this.tick(now);
    if (this.state !== "on") return null;
    const verdict = judge(text, this.clue);
    if (verdict === "right") this.#finish("won", now, name);
    return verdict;
  }

  tick(now = Date.now()) {
    if (this.state !== "on" || now < this.deadline) return false;
    this.#finish("over", this.deadline);
    return true;
  }

  #finish(result, now, by) {
    const secs = this.seconds - Math.max(0, Math.round((this.deadline - now) / 1000));
    this.rounds.push({ turn: this.turn, cat: this.clue.cat, word: this.clue.word, result, secs, ...(by && { by }) });
    this.state = result;
    this.by = by ?? null;
    this.deadline = null;
    this.#draw();
  }

  // Watchers get the word only once the round has ended.
  view(forArtist = false, now = Date.now()) {
    const out = { state: this.state, turn: this.turn, level: this.level };
    const ended = ENDED.includes(this.state);
    if (ended || this.state === "on") out.cat = this.clue.cat;
    if (ended || (this.state === "on" && forArtist)) out.word = this.clue.word;
    if (this.state === "on") out.left = Math.max(0, Math.ceil((this.deadline - now) / 1000));
    if (this.by) out.by = this.by;
    if (forArtist && this.next && this.state !== "idle") out.next = { cat: this.next.cat, word: this.next.word };
    return out;
  }

  log() {
    return { level: this.level, startedAt: this.startedAt, rounds: this.rounds };
  }
}
