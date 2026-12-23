import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LINES, line, greeting } from '../ui/lines.js';
import { desk, screen, win, DT } from './desk.js';

test('falls and settles on the taskbar', () => {
  const { b } = desk().run(2);
  assert.equal(b.y, 728);
  assert.ok(b.ground.floor);
});

test('lands on a window, rides along when it moves, falls when it closes', () => {
  const d = desk({ windows: [win(7, 400, 400, 500, 300)] });
  d.b.stay = true;
  d.run(1.5);
  assert.equal(d.b.ground.id, 7);
  assert.equal(d.b.y, 400);
  const x = d.b.x;
  d.windows[0].x += 90; d.windows[0].y += 50; d.run(0.1);
  assert.ok(Math.abs(d.b.x - x - 90) < 1);
  assert.equal(d.b.y, 450);
  d.windows.length = 0; d.run(2);
  assert.equal(d.b.y, 728);
});

test('ignores an edge hidden behind another window, and a maximised window', () => {
  const covered = desk({ windows: [win(1, 300, 350, 700, 200), win(2, 400, 400, 500, 300)] });
  covered.b.y = 380;
  covered.run(2);
  assert.equal(covered.b.y, 728);
  const max = desk({ windows: [win(1, 0, 0, 1366, 728)] }).run(2);
  assert.equal(max.b.y, 728);
});

test('holding him still means listen, a drag still picks him up', () => {
  const d = desk().run(2), { b } = d, ears = () => d.fx.filter((n) => n === 'ear').length;
  d.cursor = { x: b.x, y: b.y - 60 }; d.run(0.1);
  d.down = true; b.pointerDown(d.cursor); d.run(0.4);
  assert.equal(ears(), 0);
  d.run(0.4);
  assert.equal(ears(), 1);
  d.cursor = { x: d.cursor.x + 12, y: d.cursor.y }; d.run(0.2); // a shaky hand
  assert.notEqual(b.state, 'held');
  d.down = false; d.run(0.2);
  assert.equal(ears(), 2);
  assert.ok(!d.said.includes('poke'));
  d.cursor = { x: b.x, y: b.y - 60 }; d.run(0.1);
  d.down = true; b.pointerDown(d.cursor); d.run(0.8);
  d.cursor = { x: d.cursor.x + 200, y: d.cursor.y - 100 }; d.run(0.1);
  assert.equal(b.state, 'held');
  assert.equal(ears(), 4);
});

test('a click is a poke, a drag picks him up', () => {
  const d = desk().run(2);
  d.cursor = { x: d.b.x, y: d.b.y - 60 }; d.run(DT);
  d.down = true; d.b.pointerDown(d.cursor); d.run(0.1);
  d.down = false; d.run(DT);
  assert.ok(d.said.includes('poke'));
  assert.notEqual(d.b.state, 'held');

  d.cursor = { x: d.b.x, y: d.b.y - 60 };
  d.down = true; d.b.pointerDown(d.cursor); d.run(DT);
  d.cursor = { x: 500, y: 300 }; d.run(0.2);
  assert.equal(d.b.state, 'held');
  assert.equal(d.b.x, 500);
});

test('a gentle drop is fine, a hard throw makes him dizzy, then he recovers', () => {
  const soft = desk().run(2);
  soft.drag([[500, 500], [500, 500], [500, 500], [500, 500], [500, 500], [500, 500], [500, 500], [500, 500]]).run(1.5);
  assert.ok(!soft.said.includes('dizzy'));

  const hard = desk().run(2);
  hard.drag([[300, 600], [360, 520], [440, 430], [530, 340]]);
  assert.equal(hard.b.state, 'air');
  hard.run(4);
  assert.ok(hard.said.includes('dizzy'));
  hard.run(5);
  assert.notEqual(hard.b.state, 'dizzy');
});

test('a stale "mouse is up" right after the press does not end the drag', () => {
  const d = desk().run(2);
  d.cursor = { x: d.b.x, y: d.b.y - 60 }; d.run(DT);
  d.b.pointerDown(d.cursor); d.run(DT * 2);
  d.down = true; d.run(DT);
  d.cursor = { x: 500, y: 300 }; d.run(0.1);
  assert.equal(d.b.state, 'held');
  assert.ok(!d.said.includes('poke'));
});

test('a flick that starts and ends within one frame still throws him', () => {
  const d = desk().run(2);
  d.cursor = { x: d.b.x, y: d.b.y - 60 }; d.run(DT);
  d.b.pointerDown(d.cursor);
  d.b.pointerUp();
  d.cursor = { x: d.b.x - 40, y: d.b.y - 110 }; d.run(DT);
  assert.equal(d.b.state, 'air');
  assert.ok(d.b.vx < 0 && d.b.vy < 0);
});

test('rubbing the cursor on him counts as petting', () => {
  const d = desk().run(2);
  d.b.stay = true;
  d.run(1.5, (i) => { d.cursor = { x: d.b.x + Math.sin(i / 4) * 25, y: d.b.y - 80 }; });
  assert.ok(d.fx.includes('hearts'));
});

test('comes when called, even from on top of a window', () => {
  const d = desk({ windows: [win(7, 300, 400, 600, 300)] }).run(1.5);
  assert.equal(d.b.ground.id, 7);
  d.cursor = { x: 1200, y: 600 }; d.run(DT);
  d.b.command('call'); d.run(6);
  assert.ok(d.b.ground.floor);
  assert.ok(Math.abs(d.b.x - 1200) < 70, `ended at ${d.b.x}`);
});

test('called from another monitor he drops in over there', () => {
  const right = { full: { x: 1366, y: 0, w: 1920, h: 1080 }, work: { x: 1366, y: 0, w: 1920, h: 1040 } };
  const d = desk({ monitors: [screen, right] }).run(2);
  d.b.stay = true;
  d.cursor = { x: 2300, y: 500 }; d.run(DT);
  d.b.command('call'); d.run(3);
  assert.ok(Math.abs(d.b.x - 2300) < 70);
  assert.equal(d.b.y, 1040);
});

test('goes home to the tent and comes out again', () => {
  const d = desk().run(2);
  d.b.command('home'); d.run(7);
  assert.equal(d.b.state, 'home');
  assert.ok(d.b.tent > 0.95);
  assert.ok(d.b.x + 88 * d.b.k <= 1366);
  d.b.command('home'); d.run(1);
  assert.notEqual(d.b.state, 'home');
  assert.equal(d.b.tent, 0);
});

test('naps when you are away and notices you return, but an asked-for nap lasts', () => {
  const d = desk().run(2);
  d.idle = 400_000; d.run(40);
  assert.equal(d.b.state, 'sleep');
  d.idle = 0; d.run(1);
  assert.ok(d.said.includes('back'));

  d.b.go('idle'); d.b.command('sleep'); d.run(20);
  assert.equal(d.b.state, 'sleep');
});

test('stay put means he does not wander', () => {
  const d = desk().run(2);
  d.b.command('stay');
  const x = d.b.x;
  d.run(200);
  assert.equal(d.b.x, x);
});

test('driving: arrows move him, up jumps, he never leaves the screen', () => {
  const d = desk().run(2);
  d.b.command('drive');
  d.b.keys.right = true; d.run(10);
  assert.ok(d.b.x > 1250 && d.b.x < 1366);
  d.b.keys.right = false; d.b.keys.up = true; d.run(0.2);
  assert.ok(d.b.y < 728);
  d.run(2);
  assert.equal(d.b.state, 'drive');
  d.b.command('drive');
  assert.equal(d.b.state, 'idle');
});

test('every line he can be asked to say exists', () => {
  const src = readFileSync(new URL('../ui/brain.js', import.meta.url), 'utf8');
  const keys = [...src.matchAll(/this\.say\(([^;]*?)\)/g)].flatMap((m) => [...m[1].matchAll(/'(\w+)'/g)].map((x) => x[1]));
  assert.ok(keys.length > 15);
  for (const key of keys) if (key !== 'none') assert.ok(LINES[key]?.length, `missing lines for ${key}`);
  for (let h = 0; h < 24; h++) assert.ok(line(greeting(h)));
  assert.ok(!JSON.stringify(LINES).includes('\u2014'));
});

test('he walks off on a trip, leaves a sign, and comes back where he was', () => {
  const d = desk(); d.run(3); const { b } = d, x = b.x;
  b.trip = true; b.depart();
  d.run(12);
  assert.equal(b.state, 'away');
  assert.ok(b.x > 0 && b.x < 1366, 'the sign is on screen');
  assert.equal(b.look().bag > 0.9, true);
  b.arrive(); d.run(6);
  assert.ok(d.fx.includes('card'));
  assert.ok(Math.abs(b.x - x) < 5 || b.state === 'walk');
});

test('needed during a trip, he is there at once and nothing is lost', () => {
  const d = desk(); d.run(3); const { b } = d;
  b.trip = true; b.depart(); d.run(12);
  b.openChat(); d.run(0.5);
  assert.equal(b.state, 'idle');
  b.arrive(); d.run(DT);
  assert.ok(d.fx.includes('card'));
});

test('dragging the sign does nothing', () => {
  const d = desk(); d.run(3); const { b } = d;
  b.depart(); d.run(12);
  d.drag([[600, 300], [400, 200]]);
  assert.equal(b.state, 'away');
});

test('an alarm wakes him, stays through waiting, and ends with one poke', () => {
  const d = desk(); d.run(3); const { b } = d;
  b.command('sleep'); d.run(2);
  b.ring({ prop: 'note', eyes: 'happy' }); d.run(60);
  assert.equal(b.state, 'idle');
  assert.equal(b.look().prop, 'note');
  d.cursor = { x: b.x, y: b.y - 50 }; d.run(DT);
  b.pointerDown(d.cursor); d.down = true; d.run(0.1); d.down = false; b.pointerUp(); d.run(0.1);
  assert.equal(b.alert, false);
  assert.ok(d.fx.includes('dismiss'));
});

test('during focus time he stays where he is', () => {
  const d = desk(); d.run(3); const { b } = d, x = b.x;
  b.guard = true; b.goal = null; d.run(300);
  assert.equal(b.x, x);
  assert.equal(d.said.length, 0);
});

test('hide and seek: hides, can be found with a click, and wins if you give up', () => {
  const d = desk({ windows: [win(4, 300, 420, 600, 250)] }).run(3), { b } = d;
  assert.ok(b.hide());
  d.run(5);
  assert.equal(b.state, 'peek');
  assert.ok(b.sink > 90, 'only the tip of his hood shows');
  d.cursor = { x: b.x, y: b.y - 10 };
  assert.ok(b.hit(d.cursor));
  b.pointerDown(d.cursor); d.down = true; d.run(0.1); d.down = false; d.run(0.1);
  assert.ok(d.fx.includes('found'));
  assert.equal(b.hiding, null);
  assert.equal(b.today.pokes, 0);
  d.cursor = { x: 5, y: 5 };
  assert.ok(b.hide());
  d.run(62);
  assert.ok(d.fx.includes('hidden') && d.said.includes('hideHint'));
  b.ring({ prop: 'note' });
  assert.ok(!b.hide(), 'not while he is telling you something');
});

test('breathing ends by itself, music brings the headphones', () => {
  const d = desk().run(3), { b } = d;
  b.breathe(); d.run(3.9);
  assert.ok(b.look().sy > 1.06);
  d.run(58);
  assert.equal(b.breathing, null);
  b.music = true; b.stay = true; d.run(60);
  assert.ok(b.look().phones > 0.9 && d.fx.includes('note'));
  b.music = false; d.run(3);
  assert.ok(b.look().phones < 0.05);
});

test('hangs from the notch, knocks on it, and lets go when it opens or leaves', () => {
  const notch = { x: 588, y: 0, w: 190, h: 32 };
  const make = () => { const d = desk({ seed: 4 }); d.b.k = 0.78; d.notch = notch; d.run(3); return d; };
  const up = () => { const d = make(); d.b.go('idle'); assert.ok(d.b.visit(3)); for (let i = 0; i < 12 && d.b.state !== 'hang'; i++) d.run(1); assert.equal(d.b.state, 'hang'); return d; };
  let d = up();
  assert.ok(Math.abs(d.b.x - 683) < 1 && Math.abs(d.b.y - (32 + 154 * 0.78)) < 1);
  d.run(3);
  assert.equal(d.fx.filter((f) => f === 'knock').length, 3);
  assert.ok(Math.abs(d.b.look().rot - Math.PI) < 0.4, 'upside down');
  d.cursor = { x: 680, y: 10 }; d.run(1);
  assert.ok(d.said.includes('notchOpen') && d.b.state !== 'hang');
  d = up(); d.notch = null; d.run(2);
  assert.ok(d.said.includes('notchGone') && d.b.state === 'idle');
  for (const [name, after] of [['call', ['walk', 'idle']], ['home', ['walk', 'home']], ['sleep', ['sleep']], ['drive', ['drive']]]) { d = up(); d.b.command(name); d.run(2.5); assert.ok(after.includes(d.b.state), `${name} ended in ${d.b.state}`); }
  d = up(); d.b.openChat(); d.run(2); assert.equal(d.b.state, 'idle');
  d = up(); d.b.ring({ prop: 'note' }); d.run(2); assert.ok(d.b.alert && ['idle', 'walk'].includes(d.b.state));
  d = up(); d.drag([[600, 300], [500, 400]]); d.run(3); assert.notEqual(d.b.state, 'hang');
  d = up(); d.run(60); assert.notEqual(d.b.state, 'held');
  d = make(); d.notch = null; d.run(0.1); assert.equal(d.b.visit(), false);
});
