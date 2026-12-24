import test from 'node:test';
import assert from 'node:assert/strict';
import { read, trouble, describe, FACES } from '../ui/chat.js';
import { LINES } from '../ui/lines.js';
import { readFileSync } from 'node:fs';

test('tags become a face, an action and memories, and never show', () => {
  const r = read('[mood smug] fine. going.[do home]\n[remember they are called sam]');
  assert.deepEqual(r, { text: 'fine. going.', mood: 'smug', action: 'home', facts: ['they are called sam'], reminders: [], trip: null, focus: 0, pc: null, show: null, quiz: null });
  const h = read('[mood proud] on it.[remind 20m | tea][trip best mic under 50][focus 25]');
  assert.deepEqual([h.text, h.reminders, h.trip, h.focus], ['on it.', ['20m | tea'], 'best mic under 50', 25]);
});

test('nothing flickers while a reply is still arriving', () => {
  const full = '[mood happy] hi. a[0] = 1 is code [remember likes tea][remind 5m | x][trip a b c] ok';
  for (let i = 0; i <= full.length; i++) {
    const { text } = read(full.slice(0, i));
    assert.ok(!/\[(mood|do|rem|trip)/i.test(text), text);
    assert.ok(!/\[$/.test(text), text);
  }
  assert.equal(read(full).text, 'hi. a[0] = 1 is code  ok');
});

test('unknown moods and actions are ignored', () => {
  const r = read('[mood feral] [do format c] hey');
  assert.equal(r.text, 'hey'); assert.equal(r.mood, null); assert.equal(r.action, null);
});

test('problems map to something he can say', () => {
  assert.equal(trouble('Not logged in · Please run /login'), 'signedOut');
  assert.equal(trouble("You've hit your limit · resets 3pm"), 'usedUp');
  assert.equal(trouble('missing'), 'missing');
  assert.equal(trouble('???'), 'brainFog');
  assert.equal(trouble('stuck'), 'stuckBrain');
  for (const k of ['signedOut', 'usedUp', 'missing', 'offline', 'busy', 'brainFog', 'stuckBrain', 'slowBrain', 'slowerBrain', 'tired', 'signedIn', 'signingIn']) assert.ok(LINES[k]?.length, k);
});

test('every mood and action in his persona is one the app knows', () => {
  const persona = readFileSync(new URL('../src-tauri/src/persona.md', import.meta.url), 'utf8');
  const moods = [...persona.matchAll(/\[mood (\w+)\]/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(moods)].sort(), Object.keys(FACES).sort());
  for (const [, a] of persona.matchAll(/\[do (\w+)\]/g)) assert.equal(read(`[do ${a}]`).action, a);
});

test('he knows the time and what he has been through', () => {
  const s = describe({ state: 'idle', ground: { id: 4 }, today: { pokes: 3, pets: 0, throws: 1 } }, new Date(2026, 11, 22, 23, 40));
  assert.match(s, /December 22/); assert.match(s, /on top of one of their windows/); assert.match(s, /poked 3x, thrown 1x/);
});

test('he can ask for one thing on the PC per reply', () => {
  const r = read('ok. one sec. [mood proud] [pc open spotify] [pc volume 90]');
  assert.equal(r.pc, 'open spotify');
  assert.equal(r.text, 'ok. one sec.');
  assert.equal(read('hm [pc op').text, 'hm');
});

test('a file he found for you is shown by its full path, and the tag stays hidden', () => {
  const r = read('[mood proud] found it. downloads, of course.[show C:\\Users\\me\\Downloads\\the reason we give.pdf]');
  assert.equal(r.show, 'C:\\Users\\me\\Downloads\\the reason we give.pdf');
  assert.equal(r.text, 'found it. downloads, of course.');
  assert.equal(read('look.[show C:\\Us').text, 'look.');
});
