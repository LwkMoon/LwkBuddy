// The first time you two meet. He walks in, shows you what he can take, and helps you get him a brain.
// Only the order of things is in here: `Meeting` knows nothing about the screen.
import { line } from './lines.js';

const NUDGE = 40_000, GIVE_UP = 150_000;
export const STEPS = ['hello', 'pet', 'throw', 'dress', 'brain'];

export class Meeting {
  constructor() { this.i = -1; this.at = 0; this.from = null; this.nudged = false; this.held = false; }

  get step() { return STEPS[this.i] ?? null; }

  /**
   * Told a few times a second how things are: { pets, throws, pokes, outfit, held, ready }. `ready` is when he
   * sits there and nothing else is going on. Returns the line he should say next, 'end', 'bye' when you are
   * clearly busy, or null.
   */
  look(s, now) {
    if (this.i < 0) return s.ready ? this.go(0, s, now) : null;
    if (s.held) { this.held = true; return null; }
    const poked = s.pokes > this.from.pokes, waited = now - this.at;
    const did = { hello: waited > 5200, pet: s.pets > this.from.pets, throw: s.throws > this.from.throws, dress: s.outfit !== this.from.outfit, brain: false }[this.step];
    if (did || poked) {
      if (!s.ready) return null; // let him land first
      // Clicking him is an answer too: on to the next thing.
      const how = did ? '' : 'Skip', was = this.step;
      const next = this.go(this.i + 1, s, now);
      return was === 'hello' || next === 'end' ? next : { say: next.say, after: `met_${was}${how}` };
    }
    if (this.held && s.ready) {
      this.held = false;
      if (this.step === 'throw') { this.at = now; return { say: 'meet_drop' }; }
    }
    if (waited > GIVE_UP) return 'bye';
    if (waited > NUDGE && !this.nudged && s.ready) { this.nudged = true; return { say: `meet_${this.step}`, again: true }; }
    return null;
  }

  go(i, s, now) {
    this.i = i; this.at = now; this.from = { ...s }; this.nudged = false; this.held = false;
    return i < STEPS.length ? { say: `meet_${STEPS[i]}` } : 'end';
  }
}

/** The others are functions, because they are all made at the same time. */
export function createMeet({ buddy, speech, talk, settings, menu, save }) {
  let meeting = null, words = '', over = () => {};

  const talking = (text) => { words = text; speech.say(text, true); speech.slow = true; };

  function end(text) {
    meeting = null; words = '';
    buddy.meeting = false;
    settings.met = true;
    save();
    speech.say(text);
    speech.slow = true;
    over();
  }

  return {
    get on() { return meeting !== null; },

    /** `then` is called when it is over. */
    start(then = () => {}) {
      meeting = new Meeting();
      over = then; words = '';
      buddy.meeting = true;
      buddy.enter();
    },

    chose(kind) {
      if (kind !== 'meet') return false;
      talk.end();
      speech.clear();
      buddy.settle();
      this.start();
      return true;
    },

    tick(now = Date.now()) {
      if (!meeting) return;
      const busy = talk.open || !!menu().screen, t = buddy.today;
      const ready = !busy && buddy.state === 'idle' && !buddy.press;
      const next = meeting.look({ pets: t.pets, throws: t.throws, pokes: t.pokes, outfit: settings.outfit, held: buddy.state === 'held', ready }, now);
      if (next === 'bye') return end(line('meet_bye'));
      if (next?.say === 'meet_brain') {
        // The last thing: with a brain he only says how to talk to him, without one he offers to get it.
        const first = next.after ? `${line(next.after)}\n` : '';
        settings.askedBrain = true;
        if (!talk.signedOut) return end(`${first}${line('meet_done')}`);
        talking(`${first}${line('meet_brain')}`);
      } else if (next === 'end') {
        end(line('meet_end'));
        return talk.offer();
      } else if (next?.after) talking(`${line(next.after)}\n${line(next.say)}`);
      else if (next) talking(line(next.say));
      // Something else had the bubble for a moment.
      else if (ready && words && !speech.active) talking(words);
    },
  };
}
