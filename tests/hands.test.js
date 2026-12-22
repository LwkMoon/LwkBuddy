import test from 'node:test';
import assert from 'node:assert/strict';
import { Clock, fromTag, moment, span, understand, when } from '../ui/clock.js';
import { html, page, unpack } from '../ui/postcard.js';

const MIN = 60_000, now = new Date(2026, 11, 23, 14, 10).getTime(); // 2:10 pm
const at = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime();

test('lengths of time', () => {
  for (const [s, ms] of [['5m', 5], ['1h 30m', 90], ['an hour and 15 minutes', 75], ['half an hour', 30], ['2 hours and a half', 150], ['1.5 hours', 90], ['a minute', 1]]) assert.equal(span(s), ms * MIN, s);
});

test('times of day pick the next one that makes sense', () => {
  assert.equal(moment('at 5', now), at(23, 17));
  assert.equal(moment('at 1', now), at(24, 1));
  assert.equal(moment('at 2:30', now), at(23, 14, 30));
  assert.equal(moment('at 9am', now), at(24, 9));
  assert.equal(moment('at 12', now), at(24, 0));
  assert.equal(moment('at noon', now), at(24, 12));
  assert.equal(moment('at midnight', now), at(24, 0));
  assert.equal(moment('tomorrow', now), at(24, 9));
  assert.equal(moment('tomorrow at 3', now), at(24, 15));
  assert.equal(moment('tonight', now), at(23, 20));
  assert.equal(moment('tonight at 8', now), at(23, 20));
  assert.equal(moment('at 25', now), null);
});

test('plain requests are understood without his brain', () => {
  const u = (s) => understand(s, now);
  assert.deepEqual(u('remind me in 10 min to check the oven'), { type: 'remind', at: now + 10 * MIN, text: 'check the oven' });
  assert.deepEqual(u('Remind me to call mum at 5pm.'), { type: 'remind', at: at(23, 17), text: 'call mum' });
  assert.deepEqual(u('remind me tomorrow at 9 to send it'), { type: 'remind', at: at(24, 9), text: 'send it' });
  assert.deepEqual(u('can you remind me about the exam tomorrow'), { type: 'remind', at: at(24, 9), text: 'the exam' });
  assert.deepEqual(u('timer 5m'), { type: 'timer', at: now + 5 * MIN, text: '' });
  assert.deepEqual(u('set a timer for 1 hour and 10 minutes for laundry'), { type: 'timer', at: now + 70 * MIN, text: 'laundry' });
  assert.deepEqual(u('10 minute timer'), { type: 'timer', at: now + 10 * MIN, text: '' });
  assert.deepEqual(u('focus'), { type: 'focus', ms: 25 * MIN, on: '' });
  assert.deepEqual(u('focus 45'), { type: 'focus', ms: 45 * MIN, on: '' });
  assert.deepEqual(u('focus on lwkmoon for 1 hour'), { type: 'focus', ms: 60 * MIN, on: 'lwkmoon' });
  assert.deepEqual(u('stop focusing'), { type: 'focus', ms: 0 });
  assert.deepEqual(u('go find me the best budget mic'), { type: 'trip', text: 'the best budget mic' });
});

test('ordinary chat is left to his brain', () => {
  for (const s of ['i cannot focus today', 'remind me why i like you', 'what is a timer', 'research is hard', 'focus is overrated honestly', 'how do i set a timer in js', 'go to sleep']) {
    assert.equal(understand(s, now), null, s);
  }
});

test('reminders from his brain', () => {
  assert.deepEqual(fromTag('20m | tea', now), { type: 'remind', at: now + 20 * MIN, text: 'tea' });
  assert.equal(fromTag('2026-12-24 09:00 | call mum', now).at, at(24, 9));
  assert.equal(fromTag('2020-01-01 09:00 | no', now), null);
  assert.equal(fromTag('whenever | no', now), null);
});

test('reminders come due once, in order, and survive a restart', () => {
  const c = new Clock(null, null);
  c.add({ type: 'remind', at: now + 2 * MIN, text: 'b' }, now);
  c.add({ type: 'timer', at: now + MIN, text: 'a' }, now);
  const again = new Clock(JSON.parse(JSON.stringify(c.items)), null);
  assert.equal(again.timer.text, 'a');
  assert.deepEqual(again.due(now + 5 * MIN).map((r) => r.text), ['a', 'b']);
  assert.deepEqual(again.due(now + 5 * MIN), []);
  assert.deepEqual(new Clock([null, { at: 'x' }, 3], []).items, []);
});

test('focus time counts only what was done', () => {
  const c = new Clock();
  c.begin(25 * MIN, 'x', now);
  assert.equal(c.finish(now + 10 * MIN), 10);
  c.begin(25 * MIN, '', now);
  assert.equal(c.finish(now + 500 * MIN), 25);
  assert.equal(c.today(now).focus, 35);
});

test('daily notes say something useful or nothing', () => {
  const c = new Clock();
  assert.equal(c.morning(now), null);
  assert.equal(c.evening(now), null);
  c.worked('LwkMoon', 'C:/a', 50 * MIN, now); c.worked('LwkMoon', 'C:/a', 20 * MIN, now); c.worked('moon', 'C:/b', 5 * MIN, now);
  c.today(now).focus = 50;
  c.add({ type: 'remind', at: at(24, 9), text: 'dentist' }, now);
  assert.equal(c.evening(now), '1h 15m of claude work on LwkMoon and moon and 50m of focus.\ntomorrow: dentist at 9:00 am.');
  assert.match(c.morning(at(24, 8)), /^today: dentist at 9:00 am\.\nyesterday: 1h 15m of claude work/);
  assert.equal(when(at(24, 9), now), 'tomorrow 9:00 am');
});

test('old days are forgotten', () => {
  const c = new Clock();
  for (let i = 0; i < 40; i++) c.today(now + i * 86_400_000);
  assert.equal(Object.keys(c.days).length, 21);
});

test('postcards show the answer and cannot carry code', () => {
  const raw = 'SUMMARY: get the **sm58**. it never dies.\n\n## Pick\n- **SM58** is [cheap](https://a.b/x?y=1&z=2)\n- <img src=x onerror=alert(1)>\n\n[bad](javascript:alert(1)) "quoted" \u2014 done';
  const { summary, body } = unpack(raw);
  assert.equal(summary, 'get the sm58. it never dies.');
  const h = html(body);
  assert.match(h, /<ul>\n<li><b>SM58<\/b> is <a href="https:\/\/a\.b\/x\?y=1&amp;z=2"/);
  assert.ok(!/<img|href="javascript|\u2014/.test(h), h);
  assert.match(page('<script>x</script>', body), /&lt;script&gt;/);
  assert.equal(unpack('just an answer').summary, 'just an answer');
});
