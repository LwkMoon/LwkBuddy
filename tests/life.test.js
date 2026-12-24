import test from 'node:test';
import assert from 'node:assert/strict';
import { Life, Stamina, WARDROBE, FLOWERS, fingerprint, monday, opens, readDream, special } from '../ui/life.js';
import { ask, dress, findCity, lookOutside, report, understand } from '../ui/weather.js';
import { BREATHS, Ears, breath, play, round } from '../ui/games.js';
import { scrapbook } from '../ui/scrapbook.js';
import { LINES } from '../ui/lines.js';

const at = (s) => new Date(s).getTime(), HOUR = 3_600_000;

test('counts days and streaks, and survives being saved or broken', () => {
  const l = new Life(null);
  assert.ok(l.seen(at('2026-12-23T10:00')));
  assert.ok(!l.seen(at('2026-12-23T23:00')));
  l.seen(at('2026-12-24T09:00')); l.seen(at('2026-12-25T09:00'));
  assert.equal(l.stats.streak, 3);
  l.seen(at('2026-12-28T09:00'));
  assert.deepEqual([l.stats.streak, l.stats.best, l.stats.days, l.born], [1, 3, 4, '2026-12-23']);
  assert.deepEqual(new Life(JSON.parse(JSON.stringify(l.save()))).save(), l.save());
  for (const junk of [null, 5, 'x', [], { stats: 'no', plant: { kind: 'constructor' }, garden: 4, lines: [1, 'ok'], games: null, dream: 3 }]) new Life(junk).summary();
});

test('outfits are earned once, and the menu shows how far along you are', () => {
  const l = new Life({ born: '2026-05-01' });
  l.seen(at('2026-05-02T10:00'));
  assert.deepEqual(l.earned(), []);
  l.count('pets', 12);
  assert.ok(l.wardrobe().some(([id, label, on]) => id === 'cat' && label.includes('12/40') && !on));
  l.count('pets', 30);
  assert.deepEqual(l.earned().map((w) => w.id), ['cat']);
  assert.deepEqual(l.earned(), []);
  assert.ok(l.has('cat') && l.has('moon') && !l.has('royal'));
  const winter = new Life(null); winter.seen(at('2026-12-23T10:00'));
  assert.deepEqual(winter.earned().map((w) => w.id), ['snow']);
  for (const w of WARDROBE) assert.ok(LINES[w.id]?.length, `${w.id} has nothing to say`);
});

test('some outfits can only be opened with a secret code', () => {
  const l = new Life(null);
  Object.assign(l.stats, { pets: 9999, throws: 9999, trips: 9999, works: 9999, focus: 99999, chats: 9999, days: 9999, best: 9999, winter: true });
  const coded = WARDROBE.filter((w) => w.lock);
  assert.ok(coded.length >= 5 && new Set(coded.map((w) => w.lock)).size === coded.length);
  assert.ok(!l.earned().some((w) => w.lock));
  for (const c of coded) assert.ok(l.wardrobe().some(([id, label, on]) => id === c.id && label.includes('secret code') && !label.includes(c.name) && !on));
  // Made up codes, because the real ones are not written down anywhere in here.
  const lock = [{ id: 'moon' }, { id: 'special', lock: fingerprint('pear7') }, { id: 'dino', lock: fingerprint('plum') }];
  assert.equal(opens('Plum!', lock), 'dino');
  for (const t of ['pear7', 'Pear 7.', ' PEAR-7 ', 'the code is pear7', 'the secret code is: pear 7', 'password pear7']) assert.equal(opens(t, lock), 'special', t);
  for (const t of ['', '...', 'pear', 'pear77', 'i ate pear7', 'pear7 please', 'x'.repeat(500)]) assert.equal(opens(t, lock), null, t);
  for (const t of ['', 'pear7', 'special', 'moon special', 'code', 'the code is', 'undefined', ...WARDROBE.flatMap((w) => [w.id, w.name])]) assert.equal(opens(t), null, t);
  assert.ok(l.unlock('special'));
  assert.ok(!l.unlock('special'));
  assert.ok(l.has('special') && l.summary().includes('headphones'));
  assert.ok(new Life(JSON.parse(JSON.stringify(l.save()))).has('special'));
});

test('focus grows the plant into a flower for the garden, then a new kind starts', () => {
  const l = new Life(null);
  assert.equal(l.water(0), null);
  assert.equal(l.water(25), 'grew');
  assert.equal(l.water(10), null);
  assert.ok(!l.thirsty());
  assert.ok(l.thirsty(Date.now() + 6 * 24 * HOUR));
  while (l.growth < 1) l.water(50);
  assert.equal(l.garden.length, 1);
  const first = l.plant.kind;
  l.water(5);
  assert.notEqual(l.plant.kind, first);
  for (let i = 0; i < 40; i++) l.water(50);
  assert.equal(new Set(l.garden.map((g) => g.kind)).size, Object.keys(FLOWERS).length);
});

test('dreams only when something happened, and not twice a day', () => {
  const l = new Life(null), now = at('2026-12-24T02:00');
  assert.ok(!l.sleepy(now));
  l.count('chats', 4);
  assert.ok(l.sleepy(now));
  const page = l.dreamed(readDream('sure! {"diary":"a day \u2014 a good one","dream":"a very big cursor","pictures":["cursor","gun"],"lines":["new line","new line","[mood x] hi there"],"memory":["- likes tea"]}'), now);
  assert.deepEqual(page, { day: '2026-12-23', entry: 'a day, a good one', dream: 'a very big cursor' });
  assert.deepEqual(l.dream.pictures, ['cursor']);
  assert.deepEqual(l.lines, ['new line', 'hi there']);
  l.count('chats', 9);
  assert.ok(!l.sleepy(now + HOUR));
  assert.ok(l.sleepy(now + 16 * HOUR));
  l.random = () => 0;
  assert.equal(l.idea(), 'new line'); assert.equal(l.idea(), 'hi there'); assert.equal(l.idea(), null);
  for (const bad of ['', 'no', '{"diary":5}', '{}', '[1]']) assert.equal(readDream(bad), null);
});

test('special days and breaks', () => {
  assert.equal(special(at('2027-01-01T09:00'), '2026-12-23'), 'newYear');
  assert.equal(special(at('2026-12-30T09:00'), '2026-12-23'), 'week');
  assert.equal(special(at('2027-12-23T09:00'), '2026-12-23'), 'birthday');
  assert.equal(special(at('2026-12-23T09:00'), '2026-12-23'), null);
  const s = new Stamina();
  let told = [];
  for (let m = 0; m < 200; m++) { const n = s.tick(m * 60_000, 0); if (n) told.push(n); }
  assert.deepEqual(told, [100, 160]);
  assert.equal(s.tick(200 * 60_000, 400_000), 0);
  assert.equal(s.tick(201 * 60_000, 0), 0);
});

const sky = (code, temp, extra = {}) => ({ current: { time: '2026-12-23T13:00', temperature_2m: temp, weather_code: code, is_day: 1, ...extra },
  hourly: { time: ['2026-12-23T12:00', '2026-12-23T13:00', '2026-12-23T14:00', '2026-12-23T16:00'], precipitation_probability: [90, 80, 10, 75] }, daily: { temperature_2m_max: [17.4], temperature_2m_min: [4] } });

test('weather: understands, dresses and answers', async () => {
  assert.equal(report(understand(sky(1, 12.4)), 'oslo'), '12\u00b0 in oslo, a few clouds. 17\u00b0 at most today. rain around 4 pm, probably.');
  assert.deepEqual([0, 3, 45, 53, 63, 73, 80, 85, 95].map((c) => understand(sky(c, 9)).kind), ['clear', 'cloud', 'fog', 'rain', 'rain', 'snow', 'rain', 'snow', 'storm']);
  assert.deepEqual(dress(understand(sky(63, 3))), { umbrella: true, scarf: true, shades: false });
  assert.deepEqual(dress(understand(sky(0, 33))), { umbrella: false, scarf: false, shades: true });
  assert.equal(understand({}), null); assert.deepEqual(dress(null), {});
  assert.deepEqual(ask('my city is New York'), { city: 'New York' });
  assert.deepEqual(ask("what's the weather in São Paulo?"), { city: 'São Paulo' });
  for (const t of ['weather', "what's the weather like today?", 'hows the weather', "how's it outside"]) assert.ok(ask(t)?.now, t);
  for (const t of ['i love this weather in my game', 'fix the weather code', 'my city is on fire & i need 3 trucks']) assert.equal(ask(t), null, t);
  let asked;
  const get = (body) => async (url) => { asked = url; return { ok: true, json: async () => body }; };
  assert.deepEqual(await findCity('Oslo&x=1', get({ results: [{ name: 'Oslo', latitude: 59.9127, longitude: 10.7461 }] })), { name: 'oslo', lat: 59.9, lon: 10.7 });
  assert.ok(asked.includes('Oslo%26x%3D1'));
  assert.equal(await findCity('zzz', get({})), null);
  assert.equal((await lookOutside({ lat: 1, lon: 2 }, get(sky(0, 20)))).temp, 20);
});

test('games', () => {
  assert.deepEqual(play("let's play rock paper scissors"), { type: 'rps', hand: null });
  assert.deepEqual(play('Rock!'), { type: 'rps', hand: 'rock' });
  assert.deepEqual(play('roll a d20'), { type: 'dice', sides: 20 });
  assert.equal(play('flip a coin').type, 'coin');
  assert.equal(play('wanna play hide and seek?').type, 'hide');
  assert.equal(play('breathe with me').type, 'breathe');
  for (const t of ['play some music', 'paper due tomorrow', 'how do i hide a div', 'roll back the commit']) assert.equal(play(t), null, t);
  const all = ['rock', 'paper', 'scissors'].flatMap((h) => [0, 0.4, 0.8].map((r) => round(h, () => r).result));
  for (const r of ['win', 'lose', 'draw']) assert.equal(all.filter((x) => x === r).length, 3);
  assert.ok(breath(0).full === 0 && breath(5).full === 1 && breath(11.99).full < 0.01 && breath(12 * BREATHS).done);
});

test('ears: music counts, a notification does not', () => {
  const e = new Ears();
  for (let i = 0; i < 6; i++) e.hear(0.3, 0.3);
  for (let i = 0; i < 10; i++) assert.ok(!e.hear(0, 0.3));
  for (let i = 0; i < 40; i++) e.hear(i % 6 ? 0.2 : 0, 0.3);
  assert.ok(e.playing);
  for (let i = 0; i < 30; i++) e.hear(0, 0.3);
  assert.ok(!e.playing);
  // Real music at a low volume, as measured on a real PC. A muted sound card hisses at about 0.0003.
  const quiet = new Ears(), hiss = new Ears();
  for (let i = 0; i < 40; i++) { quiet.hear(0.009 + (i % 5) * 0.001, 0.3); hiss.hear(0.0003, 0.3); }
  assert.ok(quiet.playing && !hiss.playing);
});

test('the scrapbook shows everything and lets nothing through', () => {
  const l = new Life(null); l.seen(); l.water(300); l.count('chats', 3);
  const html = scrapbook(l, [{ day: '2026-12-23', entry: 'hi <script>x</script>\nsecond', dream: '"><img src=x>' }]);
  assert.ok(html.includes('&lt;script&gt;') && !/<script|<img/.test(html));
  assert.ok(html.includes('days together') || html.includes('day together'));
  assert.ok(scrapbook(new Life(null), []).includes('i write when i sleep'));
});

test('no two things he says share a name', async () => {
  const { readFileSync } = await import('node:fs');
  const names = readFileSync(new URL('../ui/lines.js', import.meta.url), 'utf8').match(/^ {2}\w+(?=:)/gm);
  assert.ok(names.length > 100);
  assert.equal(new Set(names).size, names.length);
});
