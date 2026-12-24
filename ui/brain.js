// His body logic: physics, what he decides to do, and the pose that goes with it.
// No drawing and no Windows calls in here, so tests can run hours of his life in seconds.
// Positions are real screen pixels. `k` is how many pixels one drawing unit takes up.

import { REST } from './draw.js';
import { breath } from './games.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;

export const TALL = 150;       // units, feet to hood tip
const HALF = 46;               // units, half his width for walls and edges
const GRAVITY = 2300;          // units per second squared
const WALK = 62;
const RUN = 330;
const MAX_THROW = 2600;
const HIDDEN = 156, PEEKING = 60; // how far he sinks behind an edge
const NAP_AFTER = 5 * 60_000;

export const MOODS = {
  love: [255, 158, 196],
  dizzy: [255, 222, 120],
  scared: [140, 200, 255],
  sleepy: [120, 150, 215],
};

export class Buddy {
  constructor({ random = Math.random } = {}) {
    this.random = random;
    this.k = 1;
    this.x = 0; this.y = 0; this.vx = 0; this.vy = 0;
    this.state = 'air';
    this.t = 0;                // seconds in this state
    this.clock = 0;
    this.ground = null;        // { id, off } when on a window, { floor: true } on the taskbar
    this.goal = null;          // { x, then, run }
    this.spin = 0; this.angle = 0;
    this.shock = 0;            // how hard the last throw was
    this.squash = 0; this.squashV = 0;
    this.swing = 0; this.swingV = 0;
    this.sink = 0;
    this.tent = 0;
    this.wait = 3;
    this.emote = null;         // { pose, mood, until }
    this.feltAt = -1;          // when his face last changed
    this.stay = false; this.quiet = false; this.drive = false;
    this.napAsked = false;
    this.keys = {};
    this.world = { monitors: [], windows: [], idle_ms: 0 };
    this.cursor = { x: 0, y: 0 };
    this.press = null;
    this.petting = 0; this.petCool = 0;
    this.pokes = 0; this.pokeCool = 0;
    this.nextChat = 25;
    this.blink = 2; this.blinkT = 0;
    this.pose = { ...REST };
    this.mood = null;
    this.events = [];
    this.chatting = false;
    this.attentive = false;    // his menu is open, so he stays where he is
    this.working = 0;          // Claude Code sessions he is watching right now
    this.asking = false;       // holding up a permission request
    this.nextTap = 4;
    this.trip = false;         // on a research trip, so he wears his backpack
    this.guard = false;        // focus time: sits still with his sword
    this.timing = null;        // { left, dial } while he carries a timer, in seconds and 0 to 1
    this.hungry = false;       // a file is being held over him
    this.fullAt = 0;           // chewing until then
    this.alert = false;        // telling you something that stays until you poke him
    this.music = false;        // something is playing, so the headphones are on
    this.danceUntil = 0;
    this.sky = {};             // what he wears for the weather: { umbrella, scarf, shades }
    this.hiding = null;        // { at } during hide and seek
    this.sleuth = false;       // looking for what eats the disk, hat and all
    this.listening = false;    // you are holding the key and talking
    this.rest = null;          // when he gets tired of hanging from the notch
    this.knocks = 0;           // times he still wants to knock on it
    this.breathing = null;     // when the breathing exercise started
    this.today = { pokes: 0, pets: 0, throws: 0 };
    this.meeting = false;      // you two are just getting to know each other
    this.carried = false;      // the window he sits on is being moved right now
  }

  // ---- Small helpers ------------------------------------------------------

  pick(list) { return list[Math.floor(this.random() * list.length)]; }
  range(a, b) { return a + (b - a) * this.random(); }
  say(key, force = true) { this.events.push({ type: 'say', key, force }); }
  fx(name) { this.events.push({ type: 'fx', name }); }
  go(state) { this.state = state; this.t = 0; }
  feel(pose, seconds, mood = null) { this.feltAt = this.clock; this.emote = { pose, mood, until: this.clock + seconds }; }
  get grounded() { return ['idle', 'walk', 'sleep', 'dizzy', 'peek', 'home', 'drive', 'away'].includes(this.state); }

  monitorAt(x, y) {
    const inside = (m) => x >= m.full.x && x < m.full.x + m.full.w && y >= m.full.y && y < m.full.y + m.full.h;
    return this.world.monitors.find(inside) ?? null;
  }

  monitor() {
    const x = this.x, y = this.y - 20 * this.k;
    const found = this.monitorAt(x, y);
    if (found) return found;
    let best = null, bestD = Infinity;
    for (const m of this.world.monitors) {
      const dx = x - clamp(x, m.full.x, m.full.x + m.full.w);
      const dy = y - clamp(y, m.full.y, m.full.y + m.full.h);
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = m; }
    }
    return best ?? { full: { x: 0, y: 0, w: 1366, h: 768 }, work: { x: 0, y: 0, w: 1366, h: 728 } };
  }

  floor() { const w = this.monitor().work; return w.y + w.h; }

  /** Is this point on a window's top edge actually visible, not covered by a window in front? */
  edgeShows(index, x) {
    const w = this.world.windows[index];
    if (!w || x < w.x + 6 || x > w.x + w.w - 6) return false;
    for (let i = 0; i < index; i++) {
      const o = this.world.windows[i];
      if (x >= o.x && x <= o.x + o.w && w.y >= o.y && w.y < o.y + o.h) return false;
    }
    return true;
  }

  /** Room to stand up there without his head leaving the screen. */
  standable(w) {
    const m = this.monitorAt(w.x + w.w / 2, w.y + 1);
    if (!m) return false;
    return w.y - m.full.y > (TALL + 8) * this.k && w.y < m.work.y + m.work.h - 40 * this.k && w.w > 160 * this.k;
  }

  hit(c = this.cursor) {
    const dx = (c.x - this.x) / this.k, dy = (c.y - this.y) / this.k;
    if (this.state === 'hang') return dy < 4 && dy > -TALL && Math.abs(dx) < 58;
    if (this.state === 'home') return dy < 2 && dy > -150 && Math.abs(dx) < mix(88, 8, -dy / 150);
    if (this.state === 'away') return dy < 4 && dy > -92 && Math.abs(dx) < 42;
    if (this.state === 'peek') return dy < 4 && dy > this.sink - TALL && Math.abs(dx) < 52;
    const half = dy > -50 ? 48 : dy > -115 ? 58 : 34;
    return dy < 4 && dy > -TALL && Math.abs(dx) < half;
  }

  // ---- Things you do to him -----------------------------------------------

  pointerDown(c) {
    this.press = { x: c.x, y: c.y, at: this.clock, trail: [{ x: c.x, y: c.y, t: this.clock }] };
  }

  pointerUp() { if (this.press) this.press.up = true; }

  grab() {
    if (this.hiding) this.found();
    if (this.state === 'home') this.fx('poof');
    this.go('held');
    this.ground = null; this.goal = null; this.emote = null;
    this.napAsked = false; this.tent = 0; this.sink = 0; this.angle = 0; this.spin = 0;
    this.shakes = 0; this.lastDir = 0;
    this.say(this.random() < 0.5 ? 'held' : 'none', false);
  }

  drop() {
    const trail = this.press?.trail ?? [];
    const last = trail[trail.length - 1];
    const first = trail.find((p) => last && last.t - p.t < 0.09) ?? last;
    let vx = 0, vy = 0;
    if (last && first && last.t > first.t) {
      vx = (last.x - first.x) / (last.t - first.t);
      vy = (last.y - first.y) / (last.t - first.t);
    }
    const cap = MAX_THROW * this.k, speed = Math.hypot(vx, vy);
    if (speed > cap) { vx *= cap / speed; vy *= cap / speed; }
    this.vx = vx; this.vy = vy;
    this.shock = Math.min(speed, cap) / this.k + (this.shakes ?? 0) * 220;
    this.spin = this.shock > 700 ? clamp(vx / this.k / 150, -11, 11) : 0;
    this.go('air');
    if (this.shock > 1100) { this.today.throws += 1; this.say('thrown'); }
  }

  poke() {
    this.squashV -= 5;
    if (this.hiding) return this.found();
    this.pokes += 1; this.pokeCool = 5; this.today.pokes += 1;
    if (this.alert) { this.alert = false; this.emote = null; this.events.push({ type: 'dismiss' }); return; }
    if (this.state === 'away') { this.events.push({ type: 'sign' }); return; }
    if (this.chatting) { this.events.push({ type: 'interrupt' }); return; }
    if (this.state === 'sleep') { this.wake('woken'); return; }
    if (this.state === 'home') { this.say('tentPoke'); this.feel({ lid: 0.05, wide: 0.5, mouth: 'o' }, 1.6); return; }
    if (this.state === 'dizzy') return;
    if (this.state === 'hang') { this.swingV += this.pick([-1, 1]) * 3; this.say('hangPoke'); return; }
    if (this.pokes >= 6) {
      this.pokes = 0;
      this.say('annoyed');
      this.feel({ eyes: 'tight', mouth: 'wobble', blush: 1 }, 2);
      if (!this.stay && !this.drive && this.ground) this.hop(this.pick([-1, 1]) * 260, 620);
      return;
    }
    this.say('poke');
    this.feel(this.pick([
      { lid: 0.02, wide: 0.7, mouth: 'o' },
      { eyes: 'happy', mouth: 'cat' },
      { lid: 0.42, mouth: 'smirk' },
    ]), 1.8);
  }

  pet() {
    this.today.pets += 1;
    this.fx('hearts');
    this.feel({ eyes: 'happy', mouth: this.pick(['cat', 'laugh']), blush: 1, glow: 1, tilt: this.pick([-0.09, 0.09]) }, 2.6, 'love');
    if (this.state === 'sleep') return; // Petting him asleep is allowed. He smiles.
    this.say('pet', false);
  }

  command(name) {
    if (name === 'call') return this.call();
    if (name === 'home') return this.state === 'home' ? this.leaveHome('out') : this.goHome();
    if (name === 'sleep') return this.state === 'sleep' ? this.wake('woken') : this.nap(true);
    if (name === 'drive') return this.setDrive(!this.drive);
    if (name === 'stay') { this.stay = !this.stay; this.goal = null; this.say(this.stay ? 'stay' : 'unstay'); }
    if (name === 'quiet') { this.quiet = !this.quiet; if (!this.quiet) this.say('unquiet'); }
  }

  /** Sits still and listens. */
  openChat() {
    this.chatting = true;
    this.popIn();
    if (this.drive) this.setDrive(false);
    if (this.state === 'home') this.leaveHome(null);
    if (this.state === 'sleep') this.wake(null);
    if (this.state === 'hang') this.letGo();
    if (this.state === 'walk' || this.state === 'peek') this.go('idle');
    this.goal = null; this.sink = 0;
  }

  /** Hide and seek: vanishes, and only the tip of his hood shows somewhere. */
  hide() {
    if (['held', 'air', 'hang'].includes(this.state) || this.asking || this.alert) return false;
    this.settle();
    if (this.drive) this.setDrive(false);
    const w = this.monitor().work;
    const perch = this.random() < 0.65 ? this.findPerch(9999) : null;
    if (perch) { this.x = perch.x; this.y = perch.y; this.ground = { id: perch.id, off: perch.off }; this.newGround = this.clock + 0.3; }
    else {
      // Somewhere along the taskbar, but not right where he was, and not in the corners:
      // Windows puts notifications and other things there that would take your click.
      const from = this.x;
      for (let i = 0; i < 12 && Math.abs(this.x - from) < w.w * 0.2; i++) this.x = this.range(w.x + w.w * 0.16, w.x + w.w * 0.7);
      this.ground = { floor: true }; this.y = this.floor();
    }
    this.go('peek');
    this.sink = HIDDEN; this.peekFor = 60;
    this.hiding = { at: this.clock };
    return true;
  }

  found() {
    const seconds = Math.max(1, Math.round(this.clock - this.hiding.at));
    this.hiding = null; this.sink = 0;
    this.go('idle');
    this.fx('bell');
    this.events.push({ type: 'found', seconds });
  }

  breathe() { this.settle(); this.breathing = this.clock; }

  dance(seconds) { this.settle(); this.danceUntil = this.clock + seconds; }

  get dancing() { return this.clock < this.danceUntil && this.state === 'idle' && !this.chatting && !this.asking && !this.alert && !this.guard && this.breathing === null; }

  /** Moving on the spot, so he needs smoother drawing than when he just sits. */
  get lively() { return this.dancing || this.breathing !== null; }

  // ---- The notch at the top of the screen ----------------------------------

  /** Where he would hang from it, or null when it is not showing here. */
  hook() {
    const n = this.world.notch;
    if (!n || !this.monitorAt(n.x + n.w / 2, n.y + 2)) return null;
    return { x: n.x + n.w / 2, y: n.y + n.h + 154 * this.k, n };
  }

  /** Runs over, jumps up and hangs upside down from it. `knocks` is how often he knocks when he gets there. */
  visit(knocks = 0) {
    const h = this.hook();
    if (!h || h.n !== this.world.notch || this.monitorAt(h.x, h.y) !== this.monitor()) return false;
    if (this.state === 'hang') { this.knocks = knocks; this.t = 0; return true; }
    if (!['idle', 'walk', 'peek'].includes(this.state) || this.stay || this.guard || this.hiding || this.asking || this.alert || this.chatting || this.drive) return false;
    this.sink = 0; this.emote = null; this.knocks = knocks;
    this.goal = { x: h.x + this.range(-30, 30) * this.k, run: true, then: 'notch', floor: true };
    this.go('walk');
    return true;
  }

  leapUp() {
    const h = this.hook();
    if (!h) return;
    const g = GRAVITY * this.k, up = Math.max(this.y - h.y, 1), time = Math.sqrt((2 * up) / g);
    this.vx = (h.x - this.x) / time; this.vy = -g * time;
    this.ground = null; this.shock = 0; this.spin = 0;
    this.go('air');
    this.reaching = true;
    this.squash = 0.2;
  }

  letGo(line = null) {
    this.go('air');
    this.vx = 0; this.vy = 0; this.shock = 0; this.spin = 0; this.angle = 0; this.ground = null; this.knocks = 0;
    if (line) this.say(line);
  }

  dangle(dt) {
    const h = this.hook();
    if (!h) return this.letGo('notchGone');
    this.x = h.x; this.y = h.y;
    this.swingV += (-this.swing * 22 - this.swingV * 1.1) * dt;
    this.swing = clamp(this.swing + this.swingV * dt, -0.6, 0.6);
    // It opens when your cursor goes there, and there is no room for him then.
    const c = this.cursor, near = c.y < h.n.y + h.n.h + 4 && c.x > h.n.x - 40 * this.k && c.x < h.n.x + h.n.w + 40 * this.k;
    this.crowded = near ? (this.crowded ?? 0) + dt : 0;
    if (this.crowded > 0.25) return this.letGo('notchOpen');
    if (this.knocks && this.t > 0.7) {
      const beat = Math.floor((this.t - 0.7) / 0.42);
      if (beat !== this.beat) { this.beat = beat; this.fx('knock'); this.knocks -= 1; if (!this.knocks) this.beat = null; }
    }
    if (this.t > this.rest && !this.knocks) this.letGo();
  }

  /** Something needs your answer: stop whatever he is doing and hold it up. */
  holdUp(on) {
    this.asking = on;
    if (!on) return;
    this.settle();
  }

  /** Drops whatever he was up to and gives you his attention. */
  settle() {
    if (this.state === 'held' || this.state === 'air') return;
    this.popIn();
    if (this.state === 'home') this.leaveHome(null);
    if (this.state === 'sleep') this.wake(null);
    if (this.state === 'hang') this.letGo();
    if (this.state === 'walk' || this.state === 'peek') this.go('idle');
    this.goal = null; this.sink = 0; this.emote = null;
  }

  /** Rings you: a reminder, a finished timer, or something he brought back. Stays until you poke him. */
  ring(pose, mood = null, come = true) {
    this.settle();
    if (come && !this.stay && !this.chatting && !this.asking && this.state === 'idle') this.call(true);
    this.alert = true;
    this.feel(pose, 3600, mood);
  }

  /** A side of the screen with no other screen behind it: -1 or 1. The nearest one if both are free. */
  openSide() {
    const m = this.monitor(), probe = this.floor() - 30 * this.k;
    const free = [-1, 1].filter((s) => !this.monitorAt(s < 0 ? m.full.x - 5 : m.full.x + m.full.w + 5, probe)), near = this.x - m.work.x < m.work.w / 2 ? -1 : 1;
    return free.includes(near) ? near : free[0] ?? near;
  }

  /** Comes walking in from the side, for the first time. */
  enter() {
    const m = this.monitor(), side = this.openSide(), to = clamp(this.x, m.work.x + m.work.w * 0.3, m.work.x + m.work.w * 0.7);
    this.x = side < 0 ? m.full.x - 70 * this.k : m.full.x + m.full.w + 70 * this.k;
    this.ground = { floor: true }; this.y = this.floor();
    this.vx = 0; this.vy = 0; this.shock = 0; this.sink = 0; this.emote = null;
    this.goal = { x: to, floor: true, out: true, brisk: true };
    this.go('walk');
  }

  /** Packs his bag and walks off the nearest side of the screen. */
  depart() {
    if (this.state === 'held') return;
    this.settle();
    this.leftFrom = this.x;
    const m = this.monitor();
    this.side = this.openSide();
    if (this.state === 'hang') this.letGo();
    this.goal = { x: this.side < 0 ? m.full.x - 80 * this.k : m.full.x + m.full.w + 80 * this.k, then: 'away', floor: true, out: true, brisk: true };
    if (this.state !== 'air') this.go('walk');
  }

  /** Back from a trip. Walks in from where he left, then shows what he found. */
  arrive() {
    if (this.state !== 'away') { this.events.push({ type: 'card' }); return; }
    const m = this.monitor();
    this.x = this.side < 0 ? m.full.x - 70 * this.k : m.full.x + m.full.w + 70 * this.k;
    this.goal = { x: this.leftFrom ?? this.x, then: 'card', floor: true, run: true, out: true };
    this.go('walk');
  }

  /** You need him while he is away: he is suddenly just there. */
  popIn() {
    if (this.state !== 'away') return;
    this.fx('poof');
    this.go('idle');
    this.wait = this.range(5, 9);
  }

  eat(seconds) { this.hungry = false; this.fullAt = this.clock + seconds; this.settle(); }

  get tapping() { return !this.guard && this.state === 'idle' && this.working > 0 && this.clock < (this.tapUntil ?? 0) && !this.asking && !this.chatting; }

  /** Something he decided to do in a conversation. */
  act(name) {
    if (this.state === 'held') return;
    if (name === 'nap') this.nap(true);
    else if (name === 'home') { if (this.state !== 'home') this.goHome(); }
    else if (name === 'come') this.call();
    else if (name === 'hop') { if (this.ground && this.state !== 'home') this.hop(0, 640); }
    else if (name === 'stay' || name === 'wander') this.stay = name === 'stay';
    else if (name === 'hearts') { this.fx('hearts'); this.feel({ eyes: 'happy', mouth: 'cat', blush: 1 }, 4, 'love'); }
    else if (name === 'star') this.feel({ prop: 'star', eyes: 'happy', lhx: -14, rhx: 14, lhy: -32, rhy: -32, glow: 0.9 }, 5);
  }

  call(quietly = false) {
    if (this.state === 'held') return;
    this.popIn();
    if (this.state === 'hang') this.letGo();
    this.napAsked = false; this.emote = null; this.sink = 0;
    if (this.drive) this.setDrive(false);
    const m = this.monitorAt(this.cursor.x, this.cursor.y) ?? this.monitor();
    if (m !== this.monitor()) {
      // Too far to run: drop in from above on the screen you are using.
      this.fx('poof');
      this.x = clamp(this.cursor.x, m.work.x + HALF * this.k, m.work.x + m.work.w - HALF * this.k);
      this.y = m.full.y + (TALL + 10) * this.k;
      this.vx = 0; this.vy = 0; this.shock = 0; this.ground = null;
      this.go('air');
      if (!quietly) this.say('call');
      return;
    }
    this.goal = { x: this.cursor.x + this.pick([-60, 60]) * this.k, run: true, then: 'arrived', floor: true };
    if (!quietly) this.say('call');
    if (this.state !== 'air') this.go('walk');
  }

  goHome() {
    if (this.state === 'held') return;
    this.popIn();
    if (this.state === 'hang') this.letGo();
    if (this.drive) this.setDrive(false);
    this.napAsked = false; this.emote = null; this.sink = 0;
    const w = this.monitor().work;
    this.goal = { x: w.x + w.w - 100 * this.k, run: true, then: 'home', floor: true };
    this.say('home');
    if (this.state !== 'air') this.go('walk');
  }

  leaveHome(line) {
    this.go('idle');
    this.wait = this.range(4, 8);
    if (line) this.say(line);
  }

  nap(asked) {
    if (this.state === 'hang') { this.letGo(); this.tired = { asked }; return; }
    if (this.state === 'held' || this.state === 'air') return;
    this.popIn();
    if (this.drive) this.setDrive(false);
    this.napAsked = asked;
    this.goal = null; this.sink = 0;
    this.go('sleep');
    if (asked) this.say('sleep');
  }

  wake(line) {
    this.napAsked = false;
    this.go('idle');
    this.wait = this.range(5, 10);
    this.feel({ lid: 0.6, mouth: 'yawn', lhx: -20, lhy: -58 }, 1.5);
    if (line) this.say(line);
  }

  setDrive(on) {
    if (on) this.popIn();
    this.drive = on;
    this.keys = {};
    this.goal = null; this.sink = 0;
    this.events.push({ type: 'drive', on });
    if (on) {
      if (this.state === 'hang') this.letGo();
      if (this.state !== 'air' && this.state !== 'held') this.go('drive');
      this.say('drive');
    } else if (this.state === 'drive') this.go('idle');
  }

  // ---- Movement -----------------------------------------------------------

  hop(vx, up) {
    this.vx = vx * this.k; this.vy = -up * this.k;
    this.ground = null; this.shock = 0; this.spin = 0;
    this.go('air');
    this.squash = 0.12;
  }

  dropThrough() {
    // Step off a window: ignore everything until he is clear of the edge.
    this.passUntil = this.y + 12 * this.k;
    this.hop(0, 240);
  }

  leapTo(x, y) {
    const g = GRAVITY * this.k, rise = Math.max(this.y - y, 0) + 46 * this.k;
    const vy = Math.sqrt(2 * g * rise);
    const time = vy / g + Math.sqrt((2 * Math.max(rise - (this.y - y), 0)) / g);
    this.vx = (x - this.x) / time; this.vy = -vy;
    this.ground = null; this.shock = 0; this.spin = 0;
    this.go('air');
    this.squash = 0.16;
  }

  land(ground, y) {
    const hard = this.vy / this.k;
    this.y = y;
    this.squashV -= clamp(hard / 260, 0.8, 7);
    if (hard > 500) this.fx('dust');
    if (hard > 760 && this.shock > 900) {
      this.vy = -this.vy * 0.42; this.vx *= 0.62; this.spin *= 0.55;
      this.shock *= 0.72;
      return;
    }
    this.vx = 0; this.vy = 0; this.ground = ground; this.angle = 0; this.spin = 0;
    this.passUntil = null;
    if (this.drive) return this.go('drive');
    if (this.shock > 620) { this.shock = 0; this.go('dizzy'); this.say('dizzy'); return; }
    this.shock = 0;
    this.go(this.goal ? 'walk' : 'idle');
    this.wait = this.range(3, 7);
    const tired = this.tired;
    this.tired = null;
    if (tired) this.nap(tired.asked);
  }

  fly(dt) {
    const k = this.k, oldY = this.y;
    this.vy = Math.min(this.vy + GRAVITY * k * dt, 2900 * k);
    if (this.drive) {
      const dir = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
      this.vx = mix(this.vx, dir * 240 * k, 1 - Math.exp(-6 * dt));
    }
    let nx = this.x + this.vx * dt;
    const ny = this.y + this.vy * dt;
    const m = this.monitor();
    const edge = nx + Math.sign(this.vx) * HALF * k;
    const probeY = clamp(ny - 30 * k, m.full.y, m.full.y + m.full.h - 1);
    if (this.vx && !this.monitorAt(edge, probeY)) {
      nx = this.vx > 0 ? m.full.x + m.full.w - HALF * k : m.full.x + HALF * k;
      if (Math.abs(this.vx) > 300 * k) { this.fx('bonk'); this.squashV -= 3; }
      this.vx *= -0.55; this.spin *= -0.6;
    }
    this.x = nx; this.y = ny;
    if (this.y - TALL * k < m.full.y && this.vy < 0) {
      this.y = Math.max(this.y, m.full.y + TALL * k);
      if (this.y === m.full.y + TALL * k) this.vy = 0;
    }
    this.angle += this.spin * dt;
    if (this.reaching && this.vy >= 0) {
      this.reaching = false;
      const h = this.hook();
      if (h && Math.hypot(h.x - this.x, h.y - this.y) < 60 * k) {
        this.go('hang'); this.rest = this.range(14, 34); this.swing = clamp(this.vx / k / 900, -0.4, 0.4); this.swingV = 0; this.beat = null; this.crowded = 0;
        if (!this.knocks) this.say('hang', false);
        return;
      }
    }

    if (this.vy > 0) {
      if (this.passUntil != null && this.y > this.passUntil + 4 * k) this.passUntil = null;
      if (this.passUntil == null && !this.goal?.floor) {
        const list = this.world.windows;
        for (let i = 0; i < list.length; i++) {
          const w = list[i];
          if (oldY <= w.y + 2 && this.y >= w.y && this.standable(w) && this.edgeShows(i, this.x)) {
            return this.land({ id: w.id, off: this.x - w.x }, w.y);
          }
        }
      }
      const floor = this.floor();
      if (this.y >= floor) this.land({ floor: true }, floor);
    }
  }

  /** Keeps him attached to whatever he is standing on, or drops him when it goes away. */
  hold(ride) {
    if (!this.ground) { this.go('air'); return false; }
    if (this.ground.floor) { this.y = this.floor(); return true; }
    const index = this.world.windows.findIndex((w) => w.id === this.ground.id);
    // Right after hiding, the last reading is still about the place he left.
    const rect = (this.clock < (this.newGround ?? 0) ? this.world.windows[index] : ride) ?? null;
    const lost = !rect || index < 0 || !this.standable(rect);
    if (rect && index >= 0) Object.assign(this.world.windows[index], rect);
    if (!lost) {
      this.x = rect.x + this.ground.off; this.y = rect.y;
      if (this.edgeShows(index, this.x)) { this.uncovered = this.clock; return true; }
      if (this.clock - (this.uncovered ?? 0) < 0.35) return true; // brief overlap, ignore
    }
    this.sink = 0;
    this.hop(0, 150);
    this.shock = 0;
    this.feel({ lid: 0, wide: 1, mouth: 'o' }, 1.2);
    this.say('floorGone', false);
    return false;
  }

  slide(dx) {
    this.x += dx;
    if (this.ground?.id != null) this.ground.off += dx;
  }

  walk(dt) {
    if (!this.goal) return this.go('idle');
    const k = this.k, w = this.monitor().work;
    if (this.goal.floor && !this.ground.floor) return this.dropThrough();
    // Only trips may leave the screen.
    const tx = this.goal.out ? this.goal.x : clamp(this.goal.x, w.x + HALF * k, w.x + w.w - HALF * k);
    const left = tx - this.x, dir = Math.sign(left);
    const speed = (this.goal.run ? RUN : this.goal.brisk ? 150 : WALK) * k;
    if (Math.abs(left) <= speed * dt + 1) {
      this.slide(left);
      const then = this.goal.then;
      this.goal = null;
      this.go('idle');
      this.wait = this.range(5, 12);
      if (then === 'home') { this.go('home'); this.fx('poof'); }
      else if (then === 'away') { this.x = clamp(this.x, w.x + 54 * k, w.x + w.w - 54 * k); this.go('away'); }
      else if (then === 'notch') this.leapUp();
      else if (then === 'card') this.events.push({ type: 'card' });
      else if (then === 'arrived' && !this.alert) this.feel({ lid: 0.05, mouth: 'cat', lookY: -0.6 }, 2);
      return;
    }
    if (this.ground.id != null) {
      const i = this.world.windows.findIndex((o) => o.id === this.ground.id);
      if (!this.edgeShows(i, this.x + dir * (HALF * 0.6 * k + speed * dt))) {
        this.goal = null; this.go('idle'); this.wait = this.range(3, 8);
        return;
      }
    }
    this.vx = dir * speed;
    this.slide(dir * speed * dt);
  }

  driveStep(dt) {
    const k = this.k, w = this.monitor().work;
    const dir = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
    if (this.keys.up) { this.keys.up = false; return this.hop(dir * 240, 880); }
    if (this.keys.down) { this.keys.down = false; if (!this.ground.floor) return this.dropThrough(); }
    this.vx = dir * 240 * k;
    if (!dir) return;
    const nx = clamp(this.x + this.vx * dt, w.x + HALF * k, w.x + w.w - HALF * k);
    this.slide(nx - this.x);
    if (this.ground.id != null) {
      const o = this.world.windows.find((v) => v.id === this.ground.id);
      if (o && (this.x < o.x + 6 || this.x > o.x + o.w - 6)) this.hop(dir * 200, 120);
    }
  }

  // ---- What he feels like doing -------------------------------------------

  decide() {
    this.wait = this.range(7, 18);
    const late = this.hour != null && (this.hour >= 23 || this.hour < 5);
    if (this.nextChat <= 0 && !this.guard) {
      this.nextChat = this.range(150, 420);
      this.say(late ? 'late' : 'idle', false);
      this.feel({ lid: 0.34, mouth: this.pick(['smirk', 'cat', 'flat']) }, 3);
      return;
    }
    if (this.music && !this.guard && this.random() < 0.5) {
      this.danceUntil = this.clock + this.range(4, 8);
      return;
    }
    if (this.world.notch && !this.stay && !this.guard && this.random() < 0.14 && this.visit()) return;
    const roll = this.random();
    if (this.stay || this.guard || roll < 0.34) {
      this.feel(this.pick([
        { tilt: 0.12, lookX: 0.8, lid: 0.2 },
        { tilt: -0.12, lookX: -0.8, lid: 0.2 },
        { mouth: 'yawn', eyes: 'shut', lhx: -20, lhy: -58, glow: 0.3 },
        { prop: 'star', eyes: 'happy', lhx: -14, rhx: 14, lhy: -32, rhy: -32, glow: 0.9 },
        { eyes: 'shut', mouth: 'cat', tilt: 0.07 },
        { lookY: -1, lid: 0.1, mouth: 'o' },
      ]), this.range(2.2, 4));
      return;
    }
    if (roll < 0.52) { this.go('peek'); this.peekFor = this.range(5, 10); return; }
    if (roll < 0.74) {
      const spot = this.findPerch();
      if (spot) { this.leapTo(spot.x, spot.y); return; }
    }
    if (roll > 0.92 && !this.ground.floor) return this.dropThrough();
    this.goal = { x: this.x + this.pick([-1, 1]) * this.range(90, 380) * this.k };
    this.go('walk');
  }

  findPerch(reach = 620) {
    const k = this.k, spots = [];
    const m = this.monitor();
    this.world.windows.forEach((w, i) => {
      if (w.id === this.ground?.id || !this.standable(w)) return;
      if (this.monitorAt(w.x + w.w / 2, w.y + 1) !== m) return;
      for (let n = 0; n < 5; n++) {
        const x = this.range(w.x + 30 * k, w.x + w.w - 30 * k);
        const inside = x > m.work.x + HALF * k && x < m.work.x + m.work.w - HALF * k;
        if (inside && Math.abs(x - this.x) < reach * k && this.edgeShows(i, x)) { spots.push({ x, y: w.y, id: w.id, off: x - w.x }); break; }
      }
    });
    return spots.length ? this.pick(spots) : null;
  }

  // ---- One frame ----------------------------------------------------------

  /** s: { cursor, down, ride, world?, hour } */
  step(dt, s) {
    dt = clamp(dt, 0.001, 0.05);
    this.clock += dt; this.t += dt;
    if (s.world) this.world = s.world;
    this.hour = s.hour;
    const moved = Math.hypot(s.cursor.x - this.cursor.x, s.cursor.y - this.cursor.y);
    const cursorVX = (s.cursor.x - this.cursor.x) / dt;
    this.cursor = s.cursor;

    // Press, drag, release.
    if (this.press) {
      this.press.trail.push({ ...s.cursor, t: this.clock });
      if (this.press.trail.length > 24) this.press.trail.shift();
      // A hand on a touchpad drifts while you talk, so holding him still allows for more.
      const far = Math.hypot(s.cursor.x - this.press.x, s.cursor.y - this.press.y) > (this.press.ear ? 60 * this.k : 6);
      // Even a flick so quick that it is already over still counts as a throw.
      if (this.state !== 'held' && this.state !== 'away' && far) {
        if (this.press.ear) this.events.push({ type: 'ear', on: false, forget: true });
        this.press.ear = false;
        this.grab();
      }
      // The first reading after a press can be from just before it, so "not down" only
      // means let go once the press has been seen, or the release itself was reported.
      if (s.down) this.press.seen = true;
      // Holding him without moving means you want to tell him something.
      if (s.down && !far && !this.press.ear && this.clock - this.press.at > 0.55 && !this.asking && !this.alert && !this.hiding && !this.listening
        && ['idle', 'walk', 'sleep', 'home', 'peek', 'hang'].includes(this.state)) {
        this.press.ear = true;
        this.events.push({ type: 'ear', on: true });
      }
      if (!s.down && (this.press.seen || this.press.up || this.clock - this.press.at > 0.4)) {
        if (this.press.ear) this.events.push({ type: 'ear', on: false }); else if (this.state === 'held') this.drop(); else this.poke();
        this.press = null;
      }
    } else if (this.state === 'held') this.drop();

    // Petting: rubbing the cursor over him without clicking.
    this.petCool -= dt;
    if (!s.down && moved > 1 && !this.hiding && this.hit() && ['idle', 'sleep', 'home', 'peek', 'drive'].includes(this.state)) {
      this.petting += moved / this.k;
      if (this.petting > 340 && this.petCool <= 0) { this.petting = 0; this.petCool = 3.5; this.pet(); }
    } else this.petting = Math.max(0, this.petting - 160 * dt);
    this.pokeCool -= dt;
    if (this.pokeCool <= 0) this.pokes = 0;
    this.nextChat -= dt;

    if (this.grounded && !this.hold(s.ride)) { /* he is falling now */ }
    if (this.hiding && this.state !== 'peek') this.hiding = null; // his window moved, or you needed him
    if (this.breathing !== null && (this.state !== 'idle' || this.asking || this.alert || breath(this.clock - this.breathing).done)) this.breathing = null;
    // Called back while halfway out of the screen: step inside again.
    if (this.ground?.floor && !this.goal?.out) {
      const w = this.monitor().work;
      this.x = clamp(this.x, w.x + HALF * this.k, w.x + w.w - HALF * this.k);
    }

    switch (this.state) {
      case 'held': {
        this.x = s.cursor.x; this.y = s.cursor.y + 128 * this.k;
        this.swingV += (-this.swing * 90 - this.swingV * 7 - clamp(cursorVX / this.k, -2600, 2600) * 0.018) * dt;
        this.swing = clamp(this.swing + this.swingV * dt, -1, 1);
        const dir = Math.abs(cursorVX) > 700 * this.k ? Math.sign(cursorVX) : 0;
        if (dir && this.lastDir && dir !== this.lastDir) this.shakes += 1;
        if (dir) this.lastDir = dir;
        this.shakes = Math.max(0, this.shakes - dt * 0.8);
        break;
      }
      case 'air': this.fly(dt); break;
      case 'hang': this.dangle(dt); break;
      case 'walk': this.walk(dt); break;
      case 'drive': this.driveStep(dt); break;
      case 'dizzy': if (this.t > 3.2) { this.go('idle'); this.wait = 4; this.say('undizzy', false); } break;
      case 'sleep':
        if (!this.napAsked && this.world.idle_ms < 1500 && this.t > 2) this.wake('back');
        else if (Math.floor(this.t / 1.9) !== Math.floor((this.t - dt) / 1.9)) this.fx('zzz');
        break;
      case 'peek':
        if (this.hiding) {
          // Slowly gets braver, so nobody has to search forever.
          this.sink = mix(this.sink, this.t < 1.5 ? HIDDEN : 121 - Math.min(26, this.t * 0.5) + Math.sin(this.t * 2.2) * 3, 1 - Math.exp(-6 * dt));
          if ((this.t > 20 && this.t < 58) && Math.floor(this.t / 12) !== Math.floor((this.t - dt) / 12)) this.say('hideHint');
          if (this.t > this.peekFor) { this.hiding = null; this.sink = 0; this.go('idle'); this.fx('poof'); this.events.push({ type: 'hidden' }); }
          break;
        }
        if (this.t < 0.45) this.sink = mix(0, HIDDEN, this.t / 0.45);
        else if (this.t < 1.3) this.sink = HIDDEN;
        else if (this.t < this.peekFor) this.sink = mix(this.sink, PEEKING, 1 - Math.exp(-9 * dt));
        else { this.sink = mix(this.sink, 0, 1 - Math.exp(-10 * dt)); if (this.sink < 1) { this.sink = 0; this.go('idle'); } }
        break;
      case 'idle':
        this.wait -= dt;
        if (this.chatting || this.attentive || this.meeting || this.listening || this.sleuth || this.asking || this.alert || this.lively || this.hungry || this.clock < this.fullAt) break;
        if (this.working && !this.emote && (this.nextTap -= dt) <= 0) {
          this.nextTap = this.range(9, 20);
          this.tapUntil = this.clock + this.range(1.6, 2.6);
        }
        if (this.world.idle_ms > NAP_AFTER) this.nap(false);
        else if (this.wait <= 0 && !this.press && !(this.emote && this.clock < this.emote.until)) this.decide();
        break;
      case 'home':
        if (Math.floor(this.t / 40) !== Math.floor((this.t - dt) / 40)) this.say('tent', false);
        break;
    }
    this.tent = mix(this.tent, this.state === 'home' ? 1 : 0, 1 - Math.exp(-(this.state === 'home' ? 9 : 16) * dt));
    if (this.state !== 'home' && this.tent < 0.03) this.tent = 0;
    this.animate(dt);
  }

  /** True when nothing is moving much, so drawing can slow right down. */
  get calm() {
    const pitching = this.tent > 0.001 && this.tent < 0.99;
    if (this.press || pitching || this.tapping) return 0;
    if (this.state === 'sleep' || this.state === 'home' || this.state === 'away') return 2;
    return this.state === 'idle' || this.state === 'hang' || (this.state === 'drive' && !this.vx) ? 1 : 0;
  }

  animate(dt) {
    const want = { ...REST };
    const headY = this.y - 90 * this.k;
    const dx = (this.cursor.x - this.x) / this.k, dy = (this.cursor.y - headY) / this.k;
    const far = Math.hypot(dx, dy) || 1, pull = Math.min(1, far / 160);
    want.lookX = (dx / far) * pull; want.lookY = (dy / far) * pull;
    want.turn = want.lookX * 0.45;
    if (far < 200) want.lid = 0.16;
    if (this.chatting) { want.lid = 0.14; want.turn *= 0.5; }
    let mood = null, rate = 11;
    const breathe = Math.sin(this.clock * 2.1);
    want.sy = 1 + breathe * 0.012; want.sx = 1 - breathe * 0.007;
    want.tip = Math.sin(this.clock * 1.3) * 0.8;

    switch (this.state) {
      case 'walk': case 'drive': {
        const v = this.vx / this.k, run = Math.abs(v) > 140;
        if (this.state === 'drive' && !this.vx) { want.sit = 0; break; }
        want.sit = 0; want.stride = 1;
        this.pose.step += dt * (run ? 17 : 8.5);
        want.turn = Math.sign(v) * 0.85; want.lookX = Math.sign(v) * 0.6; want.lookY = 0;
        want.rot = Math.sin(this.pose.step) * (run ? 0.05 : 0.035) + Math.sign(v) * (run ? 0.09 : 0.02);
        want.tip = -Math.sign(v) * (run ? 9 : 4); want.sway = -Math.sign(v) * (run ? 6 : 3);
        want.lhy = -26 - Math.sin(this.pose.step) * 5; want.rhy = -26 + Math.sin(this.pose.step) * 5;
        want.mouth = run ? 'o' : 'smile'; want.lid = run ? 0.05 : 0.24;
        break;
      }
      case 'held':
        Object.assign(want, { sit: 0, dangle: 1, pivot: -128, rot: this.swing, sy: 1.07, sx: 0.95, lid: 0, wide: 0.9, lhx: -50, rhx: 50, lhy: -68, rhy: -68 });
        want.mouth = this.shakes > 2 ? 'wobble' : 'o'; want.sway = -this.swing * 16; want.tip = 0;
        if (this.shakes > 4) want.eyes = 'dizzy';
        mood = this.shakes > 4 ? 'dizzy' : 'scared'; rate = 20;
        break;
      case 'air': {
        const v = this.vy / this.k;
        Object.assign(want, { sit: 0, dangle: 0.7, pivot: -70, rot: this.angle + clamp(this.vx / this.k / 3200, -0.25, 0.25), lid: 0, wide: 0.6 });
        want.sy = 1 + clamp(Math.abs(v) / 9000, 0, 0.14); want.sx = 2 - want.sy;
        want.lhx = -48; want.rhx = 48; want.lhy = want.rhy = v > 0 ? -70 : -40;
        want.tip = clamp(-v / 90, -10, 10); want.mouth = this.shock > 620 ? 'wobble' : 'o';
        if (this.shock > 620) { want.eyes = 'tight'; mood = 'scared'; }
        rate = 22;
        break;
      }
      case 'hang': {
        // Upside down, like a bat. His feet hold on and everything else follows.
        Object.assign(want, { pivot: -75, rot: Math.PI + this.swing * 0.35 + Math.sin(this.clock * 1.4) * 0.03, lid: 0.3, mouth: 'cat', lhx: -34, rhx: 34, lhy: -30, rhy: -30, tip: 5 + this.swing * 10, sway: this.swing * 8 });
        want.lookX = -want.lookX; want.lookY = -want.lookY; want.turn = -want.turn; // the world is the other way around
        if (this.knocks && this.t > 0.3) { const hit = Math.abs(Math.sin(((this.t - 0.7) / 0.42) * Math.PI)); Object.assign(want, { rhx: 40, rhy: -4 - hit * 20, lid: 0.12, mouth: 'o' }); rate = 26; }
        break;
      }
      case 'dizzy':
        Object.assign(want, { eyes: 'dizzy', mouth: 'wobble', tilt: Math.sin(this.clock * 5) * 0.14, headX: Math.sin(this.clock * 5) * 3 });
        mood = 'dizzy';
        break;
      case 'sleep':
        Object.assign(want, { eyes: 'shut', mouth: 'o', tilt: 0.22, headY: 12 + breathe * 1.6, headX: 5, turn: 0.1, lookX: 0, lookY: 0, glow: 0.18, blush: 0.8 });
        mood = 'sleepy';
        break;
      case 'peek': want.lid = 0.08; want.mouth = 'cat'; want.wide = 0.2; break;
      case 'home': want.lid = 0.22; want.mouth = 'cat'; break;
    }

    if (this.working && this.state !== 'sleep' && this.state !== 'home') want.hat = 1;
    if (this.tapping) {
      const beat = (this.clock * 2.6) % 1, lift = beat < 0.7 ? Math.sin((beat / 0.7) * Math.PI * 0.5) : 1 - (beat - 0.7) / 0.3;
      Object.assign(want, { hammer: 1, rhx: 36, rhy: -22 - lift * 26, lookX: 0.8, lookY: 0.9, turn: 0.4, lid: 0.3, mouth: 'flat' });
      rate = 30;
      if (beat < (this.beat ?? 0)) { this.fx('spark'); this.squashV -= 0.7; }
      this.beat = beat;
    }
    if (this.asking && this.state === 'idle') {
      Object.assign(want, { lhx: -40, rhx: 40, lhy: -72, rhy: -72, lid: 0.04, wide: 0.3, mouth: 'o', glow: 1 });
      mood = 'dizzy';
    }

    if (this.trip) want.bag = 1;
    if (this.sleuth && !['sleep', 'home', 'held', 'air', 'away'].includes(this.state)) {
      want.sleuth = 1; want.hat = 0;
      const sweep = Math.sin(this.clock * 1.5);
      if (this.state === 'idle') Object.assign(want, { rhx: 40 + sweep * 9, rhy: -30 - Math.abs(sweep) * 12, lookX: 0.5 + sweep * 0.5, lookY: 0.7, turn: 0.2 + sweep * 0.3, lid: 0.3, mouth: 'flat' });
    }
    const free = this.state === 'idle' && !this.asking && !this.tapping;
    if (this.guard && free) Object.assign(want, { sword: 1, rhx: 38, rhy: -36, lid: Math.max(want.lid, 0.22), mouth: 'flat' });
    if (this.timing && free) {
      const { left, dial } = this.timing;
      Object.assign(want, { watch: 1, dial, lhx: -36, lhy: -42 });
      if (left < 60) Object.assign(want, { lookX: -0.7, lookY: 0.8, turn: -0.35, lid: 0.12, mouth: 'flat' });
      if (left < 11) {
        Object.assign(want, { lid: 0, wide: 0.6, mouth: 'wobble', headX: Math.sin(this.clock * 34) * 1.4, lhy: -58 });
        mood = 'scared'; rate = 24;
      }
    }

    if (this.state !== 'sleep' && this.state !== 'home') { want.scarf = this.sky.scarf ? 1 : 0; want.shades = this.sky.shades && !this.chatting ? 1 : 0; }
    if (this.sky.umbrella && free && !this.guard && !this.dancing && this.breathing === null) Object.assign(want, { umbrella: 1, rhx: 47, rhy: -52 });
    if (this.music && !['sleep', 'held', 'air', 'away'].includes(this.state)) {
      want.phones = 1; want.hat = 0;
      if (this.state === 'idle' && !this.asking) {
        const beat = this.clock * 6;
        want.tilt = Math.sin(beat / 2) * 0.05; want.headY = Math.abs(Math.sin(beat / 2)) * 2;
      }
    }
    if (this.dancing) {
      const beat = this.clock * 7.5, side = Math.sin(beat / 2), up = Math.abs(Math.sin(beat));
      Object.assign(want, { sit: 0, eyes: 'happy', mouth: 'cat', blush: 0.9, glow: 0.9, umbrella: 0, sway: side * 9, tilt: side * 0.13, rot: side * 0.07, headX: side * 5, headY: -up * 3, turn: side * 0.4,
        lhx: -40 + side * 8, rhx: 40 + side * 8, lhy: -46 - side * 24, rhy: -46 + side * 24, sy: 1 + up * 0.045, sx: 1 - up * 0.03 });
      rate = 24;
      const bar = Math.floor(beat / Math.PI);
      if (bar !== this.bar) { this.bar = bar; if (bar % 2) this.fx('note'); }
    }

    if (this.emote && this.clock >= this.emote.until) this.emote = null;
    if (this.listening) { Object.assign(want, { lid: 0.02, wide: 0.35, mouth: 'smile', tilt: 0.13, rhx: 47, rhy: -58, lhx: -16, lhy: -26, umbrella: 0, phones: 0, sleuth: 0 }); if (this.state === 'hang') want.rhy = -40; }
    if (this.emote?.pose.prop && free) { want.sword = 0; want.watch = 0; want.umbrella = 0; }
    if (this.emote && !this.listening && !['held', 'air', 'walk', 'hang'].includes(this.state)) {
      Object.assign(want, this.emote.pose);
      mood = this.emote.mood ?? mood;
    }

    if (this.hungry && this.state !== 'held') Object.assign(want, { mouth: 'yawn', eyes: 'open', lid: 0, wide: 0.5, lhx: -44, rhx: 44, lhy: -62, rhy: -62, headY: -3, sword: 0, watch: 0, prop: '' });
    else if (this.clock < this.fullAt && this.state === 'idle') {
      const chew = Math.sin(this.clock * 19);
      Object.assign(want, { mouth: chew > 0 ? 'cat' : 'o', eyes: 'happy', blush: 1, headY: chew * 2.4, lhx: -15, rhx: 15, lhy: -38, rhy: -38, sword: 0, watch: 0, prop: '' });
      rate = 26;
      if (chew > 0 && !this.chewed) this.fx('crumbs');
      this.chewed = chew > 0;
    }

    if (this.breathing !== null) {
      const { full } = breath(this.clock - this.breathing);
      Object.assign(want, { eyes: 'shut', mouth: full > 0.5 ? 'smile' : 'o', tilt: 0, turn: 0, sword: 0, watch: 0, prop: '', sy: 0.97 + full * 0.13, sx: 0.98 + full * 0.09, lhx: -20, rhx: 20, lhy: -34 - full * 5, rhy: -34 - full * 5, glow: 0.25 + full * 0.9 });
      rate = 7;
    }

    // Everything eases, except the rotation of a tumble, which must track exactly.
    const ease = 1 - Math.exp(-rate * dt), p = this.pose;
    for (const key in want) {
      if (key === 'step') continue;
      if (typeof want[key] === 'number') p[key] = mix(p[key], want[key], ease); else p[key] = want[key];
    }
    if (this.state === 'air' && this.spin) p.rot = want.rot;
    p.pivot = want.pivot;

    // Blinks.
    this.blink -= dt;
    if (this.blink <= 0) { this.blinkT = 0.16; this.blink = this.random() < 0.18 ? 0.3 : this.range(2.2, 6); }
    this.blinkT -= dt;
    this.drawLid = this.blinkT > 0 ? Math.max(p.lid, Math.sin((this.blinkT / 0.16) * Math.PI) * 1.05) : p.lid;

    // Jelly squash after landings and pokes.
    this.squashV += (-this.squash * 420 - this.squashV * 17) * dt;
    this.squash = clamp(this.squash + this.squashV * dt, -0.34, 0.3);
    this.mood = mood;
  }

  get blinking() { return this.blinkT > 0; }

  /** The finished pose to draw. */
  look() {
    const p = this.pose;
    return { ...p, lid: this.drawLid ?? p.lid, sy: p.sy * (1 + this.squash), sx: p.sx * (1 - this.squash * 0.75) };
  }
}
