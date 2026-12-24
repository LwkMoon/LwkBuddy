import test from 'node:test';
import assert from 'node:assert/strict';
import { Life, monday } from '../ui/life.js';
import { story } from '../ui/week.js';

const at = (s) => new Date(s).getTime();

test('a week runs from Monday to Sunday', () => {
  assert.equal(monday(at('2026-12-25T23:59')), '2026-12-21');
  assert.equal(monday(at('2026-12-21T00:01')), '2026-12-21');
  assert.equal(monday(at('2026-12-27T23:59')), '2026-12-21');
  assert.equal(monday(at('2026-12-28T00:00')), '2026-12-28');
  assert.equal(monday(at('2027-01-01T10:00')), '2026-12-28');
});

test('he shows the week once, on Sunday from noon, or later if you missed it', () => {
  const l = new Life(null);
  l.seen(at('2026-12-22T10:00'));
  l.tally('throws', 3, at('2026-12-22T10:00'));
  assert.equal(l.weekDue(at('2026-12-27T15:00')), null, 'one day is not a week');
  l.seen(at('2026-12-24T10:00'));
  l.heard('Song by Someone', at('2026-12-24T10:00'));
  l.water(50, at('2026-12-24T12:00'));
  assert.equal(l.weekDue(at('2026-12-26T15:00')), null, 'Saturday is too early');
  assert.equal(l.weekDue(at('2026-12-27T11:00')), null, 'so is Sunday morning');
  // Missed it, and he was closed in between.
  const late = new Life(JSON.parse(JSON.stringify(l.save())));
  const missed = late.weekDue(at('2026-12-29T09:00'));
  assert.equal(missed.from, '2026-12-21');
  assert.equal(late.weekNow(at('2026-12-29T09:00')).from, '2026-12-21', 'the new week is still empty');
  missed.told = true;
  assert.equal(new Life(JSON.parse(JSON.stringify(late.save()))).weekDue(at('2026-12-29T09:10')), null);

  const w = l.weekDue(at('2026-12-27T12:01'));
  assert.deepEqual([w.days, w.throws, w.focus, w.songs['Song by Someone']], [2, 3, 50, 1]);
  w.told = true;
  assert.equal(l.weekDue(at('2026-12-27T18:00')), null);
  assert.equal(l.weekDue(at('2026-12-28T18:00')), null, 'and not again on Monday');
  assert.equal(l.current(at('2026-12-28T18:00')).throws, 0, 'Monday starts over');
  assert.equal(new Life({ past: { from: '2026-10-05', days: 4, pets: 2 } }).weekDue(at('2026-12-28T18:00')), null, 'old news');
});

test('everything you do together lands in the week', () => {
  const l = new Life(null);
  for (const k of ['pokes', 'pets', 'throws', 'works', 'chats', 'meals', 'trips']) l.count(k, 2);
  l.count('songs');
  l.tally('asked'); l.tally('right');
  const w = l.current();
  for (const k of ['pokes', 'pets', 'throws', 'works', 'chats', 'meals', 'trips']) assert.equal(w[k], 2, k);
  assert.deepEqual([w.asked, w.right], [1, 1]);
  for (const junk of [{ week: 5 }, { week: { from: 'x', songs: 3 } }, { week: { from: '2026-12-21', throws: -4, pets: 'many', songs: { a: 'b', c: 2 } }, past: [] }]) {
    const j = new Life(junk);
    story(j.weekNow(at('2026-12-22T10:00')));
    assert.ok(j.week.throws >= 0);
  }
});

test('what the card says', () => {
  const none = { from: '2026-12-21', days: 2, focus: 0, pokes: 0, pets: 0, throws: 0, works: 0, chats: 0, meals: 0, trips: 0, found: 0, right: 0, asked: 0, songs: {} };
  const s = story({ ...none, focus: 400, throws: 23, pets: 1, asked: 7, right: 6, songs: { 'Stand by Me by Ben E. King': 4, 'Humming': 9, 'Other by X': 1 } });
  assert.equal(s.dates, 'dec 21 to dec 27');
  assert.deepEqual(s.song, { title: 'Humming', artist: '', plays: 9 });
  assert.deepEqual(s.tiles, [['6h 40m', 'of focus'], ['86%', 'of quiz questions right'], ['23', 'times you threw me'], ['1', 'pet. i noticed']]);
  assert.match(s.words, /23 times/);
  const by = story({ ...none, songs: { 'Stand by Me by Ben E. King': 4 } });
  assert.deepEqual([by.song.title, by.song.artist], ['Stand by Me', 'Ben E. King']);
  assert.deepEqual(by.tiles, [['2', 'days together']]);
  assert.equal(story({ ...none, asked: 2 }).tiles.length, 1, 'two questions say nothing');
  assert.equal(story({ ...none, focus: 60 }).tiles[0][0], '1h');
  assert.equal(story({ ...none, focus: 44.6 }).tiles[0][0], '45m');
  assert.ok(story(none).words);
});
