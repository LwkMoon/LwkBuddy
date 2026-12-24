import test from 'node:test';
import assert from 'node:assert/strict';
import { Buddy } from '../ui/brain.js';
import { LINES } from '../ui/lines.js';
import { Meeting, STEPS } from '../ui/meet.js';

const calm = { pets: 0, throws: 0, pokes: 0, outfit: 'moon', held: false, ready: true };

/** Everything he said while you did these things, one per second. */
function play(...did) {
  const m = new Meeting(), said = [];
  let s = { ...calm }, now = 0;
  for (const d of did) {
    s = { ...s, ...(typeof d === 'function' ? d(s) : d) };
    const next = m.look(s, now += 1000);
    if (next) said.push(typeof next === 'string' ? next : [next.after, next.say].filter(Boolean).join('+'));
  }
  return said;
}
const wait = Array(6).fill({});

test('he goes through everything in order', () => {
  const said = play({}, ...wait, { pets: 1 }, { held: true, ready: false }, { held: false, ready: false, throws: 1 }, { ready: false }, { ready: true }, { ready: false }, { outfit: 'hoodie', ready: true }, {}, { pokes: 1 });
  assert.deepEqual(said, ['meet_hello', 'meet_pet', 'met_pet+meet_throw', 'met_throw+meet_dress', 'met_dress+meet_brain', 'end']);
  for (const k of said.flatMap((x) => x.split('+')).filter((x) => x !== 'end')) assert.ok(LINES[k]?.length, k);
});

test('clicking him moves on, and he never waits forever', () => {
  const poke = (s) => ({ pokes: s.pokes + 1 });
  const said = play({}, poke, poke, poke, poke, poke);
  assert.deepEqual(said, ['meet_hello', 'meet_pet', 'met_petSkip+meet_throw', 'met_throwSkip+meet_dress', 'met_dressSkip+meet_brain', 'end']);
  for (const k of said.flatMap((x) => x.split('+')).filter((x) => x !== 'end')) assert.ok(LINES[k]?.length, k);

  const quiet = play({}, ...Array(400).fill({}));
  assert.deepEqual(quiet.slice(0, 4), ['meet_hello', 'meet_pet', 'meet_pet', 'bye'], 'asks again once, then lets you be');
});

test('putting him down gently is not a throw', () => {
  const said = play({}, ...wait, { pets: 1 }, { held: true, ready: false }, { held: false, ready: false }, { ready: true }, {}, {});
  assert.deepEqual(said.slice(-1), ['meet_drop']);
});

test('he waits while you are in his menu or he is still falling', () => {
  assert.deepEqual(play({ ready: false }, ...Array(20).fill({})), []);
  assert.equal(STEPS.at(-1), 'brain');
});

test('he walks in from a side that has no other screen behind it, and stays for the talk', () => {
  for (const [monitors, side] of [
    [[{ full: { x: 0, y: 0, w: 1366, h: 768 }, work: { x: 0, y: 0, w: 1366, h: 728 } }], 1],
    [[{ full: { x: 0, y: 0, w: 1366, h: 768 }, work: { x: 0, y: 0, w: 1366, h: 728 } }, { full: { x: 1366, y: 0, w: 1920, h: 1080 }, work: { x: 1366, y: 0, w: 1920, h: 1040 } }], -1],
  ]) {
    const b = new Buddy({ random: () => 0.6 });
    b.k = 0.78; b.world = { monitors, windows: [], idle_ms: 0 }; b.x = 900; b.y = 300;
    b.meeting = true;
    b.enter();
    assert.ok(side > 0 ? b.x > 1366 : b.x < 0, `starts outside, at ${b.x}`);
    for (let i = 0; i < 60 * 12; i++) b.step(1 / 60, { cursor: { x: 5, y: 5 }, down: false, ride: null, hour: 12 });
    assert.equal(b.state, 'idle');
    assert.ok(b.x > 400 && b.x < 960, `ends up inside, at ${b.x}`);
    const x = b.x;
    for (let i = 0; i < 20 * 60; i++) b.step(0.05, { cursor: { x: 5, y: 5 }, down: false, ride: null, hour: 12 });
    assert.equal(b.x, x, 'does not wander off in the middle of it');
  }
});
