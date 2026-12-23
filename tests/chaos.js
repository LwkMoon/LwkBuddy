import test from 'node:test';
import assert from 'node:assert/strict';
import { TALL } from '../ui/brain.js';
import { desk, screen, win, rng } from './desk.js';

export const chaos = (seed) => test(`20 chaotic minutes stay on screen and never break (seed ${seed})`, () => {
  const r = rng(seed * 99);
  const right = { full: { x: 1366, y: -200, w: 1920, h: 1080 }, work: { x: 1366, y: -200, w: 1920, h: 1040 } };
  const d = desk({ seed, monitors: seed % 2 ? [screen] : [screen, right], windows: [win(1, 200, 300, 500, 300), win(2, 600, 420, 600, 250)] });
  const seen = new Set();
  let bad = 0;
  d.run(1200, () => {
    const b = d.b;
    if (r() < 0.004) d.cursor = { x: r() * 3000, y: r() * 760 };
    if (r() < 0.002) d.windows = r() < 0.3 ? [] : [win(1, r() * 700, 150 + r() * 400, 200 + r() * 600, 300), win(2, r() * 900, 150 + r() * 400, 300, 200)];
    if (r() < 0.0015) b.command(['call', 'home', 'sleep', 'stay', 'quiet', 'drive'][Math.floor(r() * 6)]);
    if (r() < (b.trip ? 0.0006 : 0.001)) { b.trip = !b.trip; if (b.trip) b.depart(); else b.arrive(); }
    if (r() < 0.0002 && !b.alert) b.ring({ prop: 'note' });
    if (r() < 0.0002) b.eat(2);
    if (r() < 0.0004) b.hide(); else if (r() < 0.0002) b.breathe(); else if (r() < 0.0004) b.dance(5);
    if (r() < 0.0005) d.notch = d.notch ? null : { x: 588, y: 0, w: 190, h: 32 };
    if (r() < 0.002) b.visit(r() < 0.5 ? 3 : 0);
    if (r() < 0.0004) b.sleuth = !b.sleuth;
    if (r() < (b.listening ? 0.02 : 0.0003)) b.listening = !b.listening;
    if (r() < 0.0005) b.music = !b.music;
    if (r() < 0.0005) b.sky = { umbrella: r() < 0.5, scarf: r() < 0.5, shades: r() < 0.5 };
    if (b.alert && r() < 0.01) b.alert = false;
    if (r() < (b.guard ? 0.004 : 0.0002)) b.guard = !b.guard;
    if (r() < 0.0002) b.openChat(); else if (r() < 0.004) b.chatting = false;
    b.timing = r() < 0.3 ? { left: r() * 90, dial: r() } : b.timing;
    if (r() < 0.002 && !b.press) { d.cursor = { x: b.x, y: b.y - 50 }; d.down = true; b.pointerDown(d.cursor); }
    if (d.down) { d.cursor = { x: d.cursor.x + (r() - 0.5) * 160, y: d.cursor.y + (r() - 0.5) * 160 }; if (r() < 0.05) d.down = false; }
    if (b.drive) b.keys = { left: r() < 0.4, right: r() < 0.4, up: r() < 0.02, down: r() < 0.02 };
    seen.add(b.state);
    const values = [b.x, b.y, b.vx, b.vy, b.tent, b.sink, ...Object.values(b.look()).filter((v) => typeof v === 'number')];
    assert.ok(values.every(Number.isFinite), `broken number in ${b.state}`);
    if (b.state !== 'held' && b.state !== 'air') {
      const m = b.monitor();
      const off = b.x < m.full.x || b.x > m.full.x + m.full.w || b.y > m.full.y + m.full.h || b.y - TALL * b.k < m.full.y - 1;
      bad = off ? bad + 1 : 0;
      // Walking off on a trip is the one time he may leave, and it takes a moment.
      assert.ok(bad < (b.goal?.out ? 400 : 60), `stuck off screen at ${b.x},${b.y} in ${b.state}`);
    }
  });
  for (const s of ['idle', 'walk', 'air', 'held', 'peek', 'sleep', 'home', 'drive', 'away', 'hang']) assert.ok(seen.has(s), `never saw ${s}`);
});
