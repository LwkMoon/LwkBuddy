// Little games and other small things you can do together. All free: his brain is not involved.

const BEATS = { rock: 'scissors', paper: 'rock', scissors: 'paper' };

/** Understands the plain ways of asking to play. Null means it was something else. */
export function play(text) {
  const t = text.trim().toLowerCase().replace(/[?.!]+$/, '').replace(/^(?:(?:hey|ok|okay|lwk|please|let'?s|lets|can we|wanna|want to|do you want to)[, ]+)+/, '').replace(/^play (?:a (?:game|round) of )?/, '');
  if (BEATS[t]) return { type: 'rps', hand: t };
  if (/^(?:rps|rock,? ?paper,? ?scissors)$/.test(t)) return { type: 'rps', hand: null };
  if (/^(?:flip|toss) (?:a |the )?coin$|^(?:coin ?flip|heads or tails)$/.test(t)) return { type: 'coin' };
  const d = t.match(/^(?:roll|throw) (?:a |the |some )?(?:dice|die|d(\d{1,3}))$/);
  if (d) return { type: 'dice', sides: Math.min(999, Math.max(2, Number(d[1] ?? 6))) };
  if (/^(?:hide|hide ?(?:and|n|&) ?seek|go hide)$/.test(t)) return { type: 'hide' };
  if (/^(?:breathe|breathe with me|breathing|help me (?:calm down|breathe|relax)|calm me down)$/.test(t)) return { type: 'breathe' };
  if (/^(?:dance|dance with me|dance for me)$/.test(t)) return { type: 'dance' };
  return null;
}

/** One round. `result` is from his side. */
export function round(hand, random = Math.random) {
  const his = Object.keys(BEATS)[Math.floor(random() * 3)];
  return { his, result: his === hand ? 'draw' : BEATS[his] === hand ? 'win' : 'lose' };
}

/** One minute: in for 4, hold for 2, out for 6. */
export const BREATHS = 5;
export function breath(t) {
  const n = Math.floor(t / 12), s = t - n * 12;
  if (n >= BREATHS) return { done: true, full: 0, words: '' };
  if (s < 4) return { full: Math.sin((s / 4) * Math.PI / 2), words: 'breathe in...' };
  if (s < 6) return { full: 1, words: 'hold it.' };
  return { full: Math.cos(((s - 6) / 6) * Math.PI / 2), words: 'and out...' };
}

/** Decides whether what is playing is music or video sound, from its loudness a few times a second. */
export class Ears {
  constructor() { this.heard = 0; this.playing = false; }

  /** level: 0 to 1, where quiet music is about 0.01 and silence is 0. dt: seconds since the last one. */
  hear(level, dt) {
    this.heard = level > 0.002 ? Math.min(8, this.heard + dt) : Math.max(0, this.heard - dt * 1.2);
    if (!this.playing && this.heard > 4) this.playing = true;
    if (this.playing && this.heard <= 1) this.playing = false;
    return this.playing;
  }
}
