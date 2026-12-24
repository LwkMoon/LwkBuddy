import test from 'node:test';
import assert from 'node:assert/strict';
import { Cards, readQuiz, wantsQuiz } from '../ui/cards.js';
import { read, trouble } from '../ui/chat.js';
import { LINES } from '../ui/lines.js';

const DAY = 86_400_000, noon = new Date(2026, 11, 24, 12).getTime();
const quiz = (n, name = 'q') => readQuiz(JSON.stringify({ title: 'cells', questions: Array.from({ length: n }, (_, i) => ({ q: `what is ${name} number ${i}?`, right: `r${i}`, wrong: ['a', 'b', 'c'], why: 'because' })) }));

test('understands when you want to be quizzed, and only then', () => {
  const on = { 'quiz me': '', 'Quiz me!': '', 'hey lwk, quiz me on photosynthesis': 'photosynthesis', 'test me on this': '', 'quiz me on my notes': '', 'make me a quiz about the french revolution': 'the french revolution', 'give me a quiz': '', 'can you quiz me about world war 2?': 'world war 2', 'quiz me again': '' };
  for (const [t, x] of Object.entries(on)) assert.deepEqual(wantsQuiz(t), { open: false, on: x }, t);
  for (const t of ['study', 'study with me', "let's study"]) assert.equal(wantsQuiz(t)?.open, true, t);
  for (const t of ['i have a quiz tomorrow', 'test', 'the test went badly', 'how do i test my code', 'i need to study for biology', 'my quiz was fine', 'what is a quiz', 'open quizlet']) assert.equal(wantsQuiz(t), null, t);
});

test('only sensible questions survive', () => {
  const good = { q: 'what does a cell wall do?', right: 'keeps its shape', wrong: ['makes food', 'stores dna', 'nothing'], why: 'it is stiff \u2014 like a box' };
  const raw = `sure! here you go\n${JSON.stringify({ title: 'plant cells', questions: [good, good, { q: 'hm' }, null, { ...good, q: 'is one wrong answer enough?', wrong: ['x'] }, { ...good, q: 'is the right one also wrong?', wrong: ['Keeps its shape', 'b', 'c'] }] })}\nhave fun`;
  const r = readQuiz(raw, () => 0.99);
  assert.equal(r.title, 'plant cells');
  assert.deepEqual(r.cards.map((c) => c.q), ['what does a cell wall do?', 'is the right one also wrong?']);
  assert.equal(r.cards[0].why, 'it is stiff, like a box');
  for (const c of r.cards) { assert.equal(c.options[c.answer], 'keeps its shape'); assert.equal(new Set(c.options).size, c.options.length); }
  for (const bad of ['', 'no idea', '{"questions":[]}', '{"questions":"x"}', '[1]', '{']) assert.equal(readQuiz(bad), null, bad);
  // H2O and H2O2, or 1.5 and 15, are different answers.
  const close = readQuiz(JSON.stringify({ questions: [{ q: 'how much is it?', right: '1.5', wrong: ['15', '0.15', '150'], why: '' }] }));
  assert.equal(close.cards[0].options.length, 4);
});

test('the right answer is not always in the same place', () => {
  const at = new Set(Array.from({ length: 60 }, () => quiz(1).cards[0].answer));
  assert.equal(at.size, 4);
});

test('what you got wrong comes back tomorrow, what you know comes back later and later', () => {
  const c = new Cards(null), d = c.add(quiz(3), { topic: 'cells' }, noon), [a, b, x] = d.cards;
  assert.equal(c.due(noon), 0); assert.equal(c.fresh(d.id), 3);
  c.mark(a, true, false, noon); c.mark(b, false, false, noon); c.mark(b, true, true, noon);
  assert.equal(b.step, 0); assert.equal(b.missed, 1); assert.equal(b.seen, 1);
  assert.equal(c.due(noon), 0);
  assert.equal(c.due(new Date(2026, 11, 25, 6).getTime()), 2);
  let now = noon, last = 0;
  for (let i = 0; i < 6; i++) { now = a.due; c.mark(a, true, false, now); assert.ok(a.due - now > last); last = a.due - now - DAY / 12; }
  assert.ok(a.due - now > 80 * DAY);
  c.mark(a, false, false, a.due); assert.equal(a.step, 0);
  assert.equal(x.seen, 0);
  assert.match(c.summary(a.due - DAY), /cells/);
});

test('practising early does not make a question disappear for weeks', () => {
  const c = new Cards(null), card = c.add(quiz(1), { topic: 'x' }, noon).cards[0];
  c.mark(card, true, false, noon);
  const { step, due } = card;
  for (let i = 0; i < 20; i++) c.mark(card, true, false, noon + i * 1000);
  assert.deepEqual([card.step, card.due], [step, due]);
});

test('studying past midnight is still the same day', () => {
  const late = new Date(2026, 11, 25, 1, 30).getTime(), c = new Cards(null), card = c.add(quiz(1), { topic: 'x' }, late).cards[0];
  c.mark(card, false, false, late);
  assert.equal(new Date(card.due).getDate(), 25); assert.equal(new Date(card.due).getHours(), 5);
});

test('a round starts with the shaky ones and is never empty', () => {
  const c = new Cards(null), d = c.add(quiz(14), { paths: ['C:\\n.pdf'] }, noon);
  assert.equal(c.round(null, noon).length, 10);
  for (const x of d.cards) c.mark(x, true, false, noon);
  c.mark(d.cards[5], false, false, d.cards[5].due);
  const later = noon + 9 * DAY;
  assert.equal(c.round(null, later)[0], d.cards[5]);
  assert.equal(c.round(d.id, noon).length, 10);
  assert.deepEqual(new Cards(null).round(), []);
});

test('more questions join the ones from the same notes', () => {
  const c = new Cards(null), from = { paths: ['C:\\a.pdf'] };
  const d = c.add(quiz(4), from, noon);
  assert.equal(c.add(quiz(6), from, noon), d); assert.equal(d.cards.length, 6);
  c.add({ ...quiz(2, 'z'), title: 'the planets' }, { topic: 'Space' }, noon + 1);
  assert.equal(c.decks.length, 2);
  assert.equal(c.about('space').cards.length, 2); assert.equal(c.about('CELLS'), d); assert.equal(c.about('x'), null);
  for (let i = 0; i < 60; i++) c.add(quiz(20, `n${i}`), from, noon);
  assert.equal(d.cards.length, 120);
});

test('it survives a restart, and a broken file', () => {
  const c = new Cards(null), d = c.add(quiz(3), { topic: 'x' }, noon);
  c.mark(d.cards[0], false, false, noon);
  assert.deepEqual(new Cards(JSON.parse(JSON.stringify(c.save()))).save(), c.save());
  for (const odd of [null, 5, 'x', {}, { decks: 1 }, { decks: [null, {}, { id: 'a', cards: [null, { q: 'x' }, { q: 'x', options: ['a', 'b'], answer: 7 }] }] }]) assert.deepEqual(new Cards(odd).decks, [], JSON.stringify(odd));
});

test('his quiz tag never shows, also while it arrives', () => {
  assert.equal(read('[mood smug] ok. [quiz]').quiz, ''); assert.equal(read('ok [quiz cell biology]').quiz, 'cell biology'); assert.equal(read('i like a quiz').quiz, null);
  const full = '[mood smug] fine. [quiz cell biology]';
  for (let i = 0; i <= full.length; i++) assert.ok(!/\[|quiz/.test(read(full.slice(0, i)).text), full.slice(0, i));
  assert.ok(!/\[/.test(read('ok [quiz').text) && !/\[/.test(read('ok [quiz]').text));
});

test('every problem with the free brain has words', () => {
  for (const [m, key] of Object.entries({ 'free:out': 'freeOut', 'free:owes': 'freeOwes', 'free:used': 'freeUsed', 'free:busy': 'freeBusy', 'free:private': 'freePrivate', 'free:heavy': 'freeHeavy', 'free:empty': 'brainFog', offline: 'offline', missing: 'missing' })) {
    assert.equal(trouble(m), key); assert.ok(LINES[key]?.length, key);
  }
});
