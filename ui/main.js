// Joins his brain, his drawing and the real desktop together.
import { Buddy, MOODS, TALL } from './brain.js';
import { drawDream, drawPlant } from './extras.js';
import { drawBuddy, drawGround, drawLabel, drawPeek, drawSign, drawTent, setPhoto, OUTFITS } from './draw.js';
import { Effects } from './fx.js';
import { greeting, line } from './lines.js';
import { change, picture, rest } from './pace.js';
import { Speech } from './speech.js';
import { createTalk } from './talk.js';
import { createSidekick } from './sidekick.js';
import { createHands } from './hands.js';
import { createSoul } from './soul.js';
import { mumble } from './voice.js';
import { createMenu } from './menu.js';
import { createSkills } from './skills.js';
import { createStudy } from './study.js';
import { createNews } from './news.js';
import { createMeet } from './meet.js';
import { createTell } from './tell.js';
import { createWeek } from './week.js';

const { invoke } = window.__TAURI__.core;
const { listen } = window.__TAURI__.event;

const SIZES = { small: 0.58, medium: 0.78, large: 1.05 };
/** How wide his drawing is. */
const WIDE = 240;

const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const bubble = document.querySelector('#bubble');
const form = document.querySelector('#chat');

const buddy = new Buddy();
const effects = new Effects();
const settings = { outfit: 'moon', size: 'medium', stay: false, quiet: false, met: false, mind: 'claude', brain: 'sonnet', dailyLimit: 100, day: '', count: 0,
  access: 'none', talkKey: 'rctrl', music: true, songs: true, mumble: false, city: null, diskTold: 0,
  copies: false, updates: true, quizDay: '', morning: '', evening: '',
  distractions: ['youtube', 'netflix', 'tiktok', 'instagram', 'facebook', 'x', 'twitter', 'reddit', 'twitch', 'prime video', 'disney+', 'steam'] };

let scale = 1, width = 0, height = 0, dpr = 0;
const tint = [...OUTFITS.moon.glow];

// ---- Speech ---------------------------------------------------------------

const speech = new Speech(bubble, (letter) => { if (settings.mumble && !buddy.quiet) mumble(letter); });

function react(event) {
  if (event.type === 'fx') effects.add(event.name);
  if (event.type === 'drive') invoke('take_focus', { on: event.on });
  if (event.type === 'interrupt') talk.interrupt();
  if (event.type === 'ear') event.on ? skills.ear() : skills.unear(event.forget);
  if (event.type === 'dismiss') hands.dismiss();
  if (event.type === 'sign') hands.sign();
  if (event.type === 'card') hands.home();
  if (event.type === 'found') soul.found(event.seconds);
  if (event.type === 'hidden') soul.hidden();
  if (event.type === 'say') {
    if (talk.open || sidekick.asking || (speech.active && speech.slow)) return; // Real words come first.
    if (hands.busy || hands.looking || soul.busy || meet.on) return;
    if ((buddy.quiet || buddy.guard) && event.key !== 'drive') return;
    if (!event.force && Math.random() < 0.45) return;
    speech.say((event.key === 'idle' && soul.idea()) || line(event.key));
  }
}

function placeBubble() {
  sidekick.card.style.visibility = sidekick.asking ? '' : 'hidden';
  bubble.style.visibility = sidekick.asking ? 'hidden' : '';
  const box = sidekick.asking ? sidekick.card : bubble;
  const top = buddy.state === 'home' ? 164 : buddy.state === 'away' ? 92 : TALL - buddy.sink + 4;
  const m = buddy.monitor().full;
  // Slide sideways and down as needed so the words never run off the screen.
  const mid = buddy.x;
  const nudge = (half, over = false) => {
    let by = 0;
    if (mid - half * dpr < m.x) by = (m.x - mid) / dpr + half;
    else if (mid + half * dpr > m.x + m.w) by = (m.x + m.w - mid) / dpr - half;
    // Whatever happens, never past the side of his own window, which would slice the box off.
    const room = spread ? Infinity : Math.max(0, SIDE - half);
    // Words lean away from his menu.
    if (menu.screen && !over) by = -menu.side * Math.max(0, half - 58);
    return Math.max(-room, Math.min(room, by));
  };
  // The text box follows him even while he says nothing.
  const under = buddy.state === 'hang';
  if (talk.open) { form.style.marginLeft = `${nudge(131)}px`; form.style.setProperty('--drop', under ? '235px' : '19px'); }
  if (!speech.active && !sidekick.asking) return;
  const half = box.offsetWidth / 2 + 6, highest = (buddy.y - m.y) / dpr - box.offsetHeight - 4;
  let shift = nudge(half), low = top * scale + 6;
  // At the edge of the screen there is no room to lean, so the words go on top of his menu.
  const off = mid + (shift - half) * dpr < m.x || mid + (shift + half) * dpr > m.x + m.w, above = menu.screen ? feet.y - menu.top + 10 : 0;
  if (menu.screen && !under && off && above <= highest) { shift = nudge(half, true); low = Math.max(low, above); }
  box.classList.toggle('under', under);
  box.style.top = under ? 'calc(var(--fy) + 10px)' : '';
  box.style.bottom = under ? 'auto' : `calc(100% - var(--fy) + ${Math.min(low, highest)}px)`;
  box.style.marginLeft = `${shift}px`;
  box.style.setProperty('--tail', `${-Math.max(-half + 22, Math.min(half - 22, shift))}px`);
}

/** Is the cursor on his words or the text box? */
function overWords(winX, winY) {
  if (!talk.open && !sidekick.asking) return false;
  const x = (buddy.cursor.x - winX) / dpr, y = (buddy.cursor.y - winY) / dpr;
  return [form, bubble, sidekick.card].some((el) => {
    if (!el.classList.contains('on') || el.style.visibility === 'hidden') return false;
    const r = el.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  });
}

// ---- Settings and menu ----------------------------------------------------

/**
 * His feet stay on one spot inside his window, and the window has room for his words and his menu
 * on every side of it. When it grows it only grows downwards: if its corner moved, Windows would
 * show the old picture in the new place for a moment, and he would seem to jump.
 */
const SIDE = 380, UP = 660, PAD = 24;
const feet = { x: 0, y: 0 };
/** The screen his window covers while you pick a part of it. */
let spread = null, spreading = false;

/** How much window there is under his feet. */
function low() {
  const hang = buddy.state === 'hang' ? 240 : PAD;
  if (!menu.screen) return hang;
  const { work } = buddy.monitor();
  return Math.round(Math.max(hang, Math.min(UP, (work.y + work.h - buddy.y) / window.devicePixelRatio)));
}
const shape = () => `${settings.size} ${low()}`;
let shaped = '';

function fit() {
  scale = SIZES[settings.size] ?? SIZES.medium;
  shaped = shape();
  dpr = window.devicePixelRatio;
  width = spread ? spread.w / dpr : SIDE * 2;
  height = spread ? spread.h / dpr : UP + low();
  buddy.k = scale * dpr;
  // He is drawn on a fixed-size canvas around his feet, so resizing never stretches him.
  const tall = Math.round(TALL * scale + 96 + PAD);
  canvas.style.width = `${WIDE}px`;
  canvas.style.height = `${tall}px`;
  canvas.style.marginTop = `${PAD - tall}px`;
  canvas.width = Math.round(WIDE * dpr);
  canvas.height = Math.round(tall * dpr);
  const theme = OUTFITS[settings.outfit], light = ['hoodie', 'frog', 'bee', 'ghost', 'snow', 'berry', 'astro', 'dino'].includes(settings.outfit);
  document.body.classList.toggle('paper', light);
  document.body.classList.toggle('chat', talk.open);
  document.body.style.setProperty('--edge', light ? theme.cloth[2] : `rgba(${theme.glow}, .62)`);
  const at = corner();
  menu.place();
  drawn = '';
  draw(0.001);
  return invoke('resize', { x: at.x, y: at.y, w: Math.round(width * dpr), h: Math.round(height * dpr) });
}

/** Where his window goes so that his feet land on buddy.x, buddy.y. */
function corner() {
  const at = spread ? { x: spread.x, y: spread.y } : { x: Math.round(buddy.x - SIDE * dpr), y: Math.round(buddy.y - UP * dpr) };
  const x = spread ? (buddy.x - at.x) / dpr : SIDE, y = spread ? (buddy.y - at.y) / dpr : UP;
  if (x !== feet.x || y !== feet.y) {
    Object.assign(feet, { x, y });
    document.body.style.setProperty('--fx', `${x}px`);
    document.body.style.setProperty('--fy', `${y}px`);
  }
  return at;
}

/** Covering the whole screen does move the corner, so nothing is drawn while that happens. */
async function unfold() {
  spreading = true;
  document.body.classList.add('blink');
  await nextFrame(); await nextFrame();
  spread = hands.looking;
  await fit();
  for (let i = 0; i < 20 && Math.abs(innerWidth - width) > 1; i++) await sleep(16);
  await nextFrame(); await nextFrame();
  document.body.classList.remove('blink');
  spreading = false;
}

function wear(outfit) {
  if (!OUTFITS[outfit] || outfit === settings.outfit) return;
  settings.outfit = outfit;
  effects.add('poof');
  fit();
}

const talk = createTalk({
  buddy, speech, settings,
  relayout: fit,
  act: (name) => {
    const outfit = name === 'starry' ? 'stars' : name;
    if (OUTFITS[outfit]) { if (soul.life.has(outfit)) wear(outfit); } else if (name === 'hide' || name === 'breathe' || name === 'dance') soul.perform(name);
    else buddy.act(name);
  },
  save: () => { lastMenu = ''; syncMenu(); },
  news: () => sidekick.work.summary() + hands.summary() + soul.summary() + skills.summary() + study.summary(),
  secret: (text) => soul.secret(text),
  local: (text) => soul.local(text) ?? study.local(text) ?? hands.local(text) ?? skills.local(text),
  told: () => soul.chatted(),
  asking: () => sidekick.asking,
  tagged: (reply) => { hands.tagged(reply); skills.tagged(reply); study.tagged(reply); },
  offer: () => menu.open('mind'),
});

const sidekick = createSidekick({
  buddy, speech, talk,
  relayout: fit,
  save: () => { lastMenu = ''; syncMenu(); },
  hands: () => hands,
});

const hands = createHands({
  buddy, speech, talk, settings, effects,
  work: () => sidekick.work,
  save: () => { lastMenu = ''; syncMenu(); },
  soul: () => soul,
});

const soul = createSoul({
  buddy, speech, talk, settings, effects, wear,
  hands: () => hands, sidekick: () => sidekick,
  save: () => { lastMenu = ''; syncMenu(); },
});

const skills = createSkills({
  buddy, speech, talk, settings, effects,
  menu: () => menu, soul: () => soul, hands: () => hands, sidekick: () => sidekick,
  save: () => { lastMenu = ''; syncMenu(); },
});

const study = createStudy({
  buddy, speech, talk, settings, effects,
  menu: () => menu, soul: () => soul, hands: () => hands,
  save: () => { lastMenu = ''; syncMenu(); },
});

const news = createNews({
  buddy, speech, talk, settings,
  menu: () => menu, hands: () => hands,
  save: () => { lastMenu = ''; syncMenu(); },
});

const meet = createMeet({ buddy, speech, talk, settings, menu: () => menu, save: () => { lastMenu = ''; syncMenu(); } });
const week = createWeek({ buddy, speech, talk, settings, menu: () => menu, soul: () => soul, hands: () => hands, skills: () => skills });
const tell = createTell({ speech, talk, menu: () => menu });

let lastMenu = '';
const menuState = () => ({
    asleep: buddy.state === 'sleep', home: buddy.state === 'home', stay: buddy.stay,
    drive: buddy.drive, quiet: buddy.quiet, outfit: settings.outfit, size: settings.size,
    talking: talk.open, ...talk.menu(), brain: settings.brain, watching: sidekick.watching,
    ...hands.menu(), ...soul.menu(), ...skills.menu(), ...study.menu(), ...news.menu(),
});

function syncMenu() {
  const state = menuState();
  const key = JSON.stringify(state);
  if (key === lastMenu) return;
  lastMenu = key;
  invoke('sync_menu', { state });
  const keep = JSON.stringify({ ...settings, stay: buddy.stay, quiet: buddy.quiet });
  if (keep !== syncMenu.saved) {
    syncMenu.saved = keep;
    invoke('save_settings', { settings: JSON.parse(keep) }).catch(console.error);
  }
}

/** Something picked from a menu or a hotkey. */
function choose(payload) {
  wake();
  const at = payload.indexOf(':'), kind = at < 0 ? payload : payload.slice(0, at), value = payload.slice(at + 1);
  if (hands.chose(kind, value) || soul.chose(kind, value) || skills.chose(kind, value) || study.chose(kind) || news.chose(kind) || meet.chose(kind) || week.chose(kind) || tell.chose(kind)) return;
  if (kind === 'outfit') {
    wear(value);
    react({ type: 'say', key: value, force: true });
  } else if (kind === 'size') {
    settings.size = value;
    effects.add('poof');
    fit();
  } else if (kind === 'brain') { settings.brain = value; if (talk.free) talk.use('claude'); }
  else if (kind === 'free' || payload === 'mind:free') talk.pickFree();
  else if (kind === 'claude' || payload === 'mind:claude') talk.pickClaude();
  else if (kind === 'unfree') talk.dropFree();
  else if (kind === 'offer') talk.offer();
  else if (kind === 'talk') talk.toggle();
  else if (kind === 'signin') talk.signIn();
  else if (kind === 'watch') sidekick.toggle();
  else if (kind === 'memory') invoke('mind_open_memory');
  else {
    if (kind === 'drive' || kind === 'home' || kind === 'sleep') talk.end();
    buddy.command(kind);
  }
  syncMenu();
}
listen('menu', ({ payload }) => { menu.close(true); choose(payload); });

const menu = createMenu({ buddy, state: menuState, choose, relayout: fit, about: () => soul.about(), feet: () => feet, extras: { ...skills.pages, ...study.pages, ...news.pages, ...week.pages, ...tell.pages, opened: () => { skills.opened(); talk.recount().then(() => menu.refresh()); } } });

// ---- Input ----------------------------------------------------------------

canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  canvas.setPointerCapture(e.pointerId);
  buddy.pointerDown(buddy.cursor);
  wake();
});
canvas.addEventListener('pointerup', (e) => { if (e.button === 0) { buddy.pointerUp(); wake(); } });
canvas.addEventListener('dblclick', () => talk.start());
window.addEventListener('contextmenu', (e) => { e.preventDefault(); if (hands.looking || menu.screen || sidekick.asking) return; talk.end(); menu.open(); });

const KEYS = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowUp: 'up', w: 'up', ' ': 'up', ArrowDown: 'down', s: 'down' };
window.addEventListener('keydown', (e) => {
  if (!buddy.drive) return;
  if (e.key === 'Escape') return buddy.setDrive(false);
  const key = KEYS[e.key];
  if (key && !(e.repeat && (key === 'up' || key === 'down'))) buddy.keys[key] = true;
  e.preventDefault();
});
window.addEventListener('keyup', (e) => { const key = KEYS[e.key]; if (key) buddy.keys[key] = false; });
window.addEventListener('blur', () => { if (buddy.drive) buddy.setDrive(false); });

// ---- Drawing --------------------------------------------------------------

/** What is on the canvas right now, and when he last really moved. */
let drawn = '', shownPose = null, movedAt = 0;

function draw(dt) {
  const theme = OUTFITS[settings.outfit], glow = MOODS[buddy.mood] ?? theme.glow;
  tint.forEach((c, i) => { tint[i] = c + (glow[i] - c) * (1 - Math.exp(-6 * dt)); });
  const rgb = tint.map(Math.round), pose = buddy.look(), tag = hands.label();
  const plant = sidekick.work.active.length < 3 ? soul.plant : null, helpers = !['home', 'held', 'air', 'away', 'hang'].includes(buddy.state);
  // Leaves, lights and stars drift on their own, but slowly.
  const drift = pose.eyes === 'dizzy' ? 60 : helpers && sidekick.work.active.length > 1 ? 8 : plant || soul.dream || theme.sparkle || buddy.tent || buddy.state === 'away' ? 5 : 0;
  const seen = picture(pose, buddy.k), next = [seen, rgb, tag, buddy.state, Math.round(buddy.sink * buddy.k), !!buddy.ground, Math.round(buddy.tent * 200), Math.floor(buddy.clock * drift), setPhoto.count].join('|');
  if (next === drawn && !effects.busy) return;
  drawn = effects.busy ? '' : next;
  if (change(shownPose, seen) > 1) movedAt = performance.now();
  shownPose = seen;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(buddy.k, 0, 0, buddy.k, canvas.width / 2, canvas.height - PAD * dpr);
  if (plant) {
    ctx.save();
    ctx.translate(buddy.state === 'home' ? Math.min(106, 120 / scale - 18) : 80, 0);
    drawPlant(ctx, plant.kind, plant.grown, plant.thirsty, buddy.clock, theme.outline);
    ctx.restore();
  }
  if (buddy.tent > 0) drawTent(ctx, buddy.tent, pose, settings.outfit, rgb, buddy.clock);
  if (buddy.state === 'away') drawSign(ctx, buddy.clock, rgb);
  else if (buddy.state !== 'home') {
    if (buddy.sink > 0) drawPeek(ctx, pose, buddy.sink, settings.outfit, rgb);
    else {
      if (buddy.ground) drawGround(ctx, 54, 0.9, rgb);
      drawBuddy(ctx, pose, settings.outfit, rgb);
    }
  }
  if (tag) drawLabel(ctx, tag, scale, 13);
  if (helpers) sidekick.drawHelpers(ctx, scale, settings.outfit, buddy.clock);
  if (soul.dream) drawDream(ctx, soul.dream, buddy.clock, rgb);
  effects.draw(ctx, dt, rgb);
}

// ---- The loop -------------------------------------------------------------

const sense = { cursor: { x: 0, y: 0 }, down: false, ride: null, world: null, hour: new Date().getHours() };
const nextFrame = () => new Promise(requestAnimationFrame);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Ends his rest early: you did something. */
let wake = () => {};
const woken = () => new Promise((r) => { wake = () => r(null); });

/** How long he can hold still now. See pace.js. */
function pause() {
  return rest(buddy, {
    near: Math.hypot(buddy.cursor.x - buddy.x, buddy.cursor.y - buddy.y + 70 * buddy.k) < 170 * buddy.k,
    busy: effects.busy || speech.typing || !!hands.looking,
    close: !!menu.screen || talk.open || !!sidekick.asking,
    still: performance.now() - movedAt,
  });
}

async function watchDesktop() {
  for (;;) {
    try { sense.world = await invoke('world'); } catch (e) { console.error(e); }
    sense.hour = new Date().getHours();
    sidekick.tick();
    hands.tick();
    soul.tick().catch(console.error);
    skills.tick().catch(console.error);
    study.tick();
    news.tick();
    week.tick();
    meet.tick();
    syncMenu();
    // While nothing is going on there is little to look out for.
    await sleep(buddy.calm === 2 ? 800 : buddy.calm && !buddy.music && !buddy.emote && !speech.active && !talk.open && performance.now() - movedAt > 1000 ? 600 : 300);
  }
}

async function live() {
  let last = performance.now(), was = '', carriedAt = -1e9, idle = false;
  for (;;) {
    // In step with the screen while he moves. Not worth waking it up for a look around.
    if (!idle) await nextFrame();
    const now = performance.now();
    const dt = Math.min((now - last) / 1000, 0.25);
    last = now;
    if (hands.looking !== spread && !spreading) unfold();
    if (window.devicePixelRatio !== dpr || shape() !== shaped) fit();

    const steps = Math.max(1, Math.ceil(dt / 0.034));
    for (let i = 0; i < steps; i++) {
      buddy.step(dt / steps, sense);
      sense.world = null;
      if (sense.rideId !== buddy.ground?.id) sense.ride = lastSeen();
    }
    buddy.events.splice(0).forEach(react);

    draw(dt);
    talk.tick(now);
    speech.tick(now, dt);
    const { x, y } = corner();
    placeBubble();
    canvas.className = buddy.state === 'held' ? 'held' : '';

    const id = buddy.ground?.id ?? null, wait = pause(), at = `${x},${y}`;
    const solid = !!hands.looking || !!menu.screen || !!buddy.press || buddy.hit() || overWords(x, y);
    // Nothing to move, so Windows only tells him when the mouse does something or the time is up.
    idle = !!wait.max && at === was;
    const f = idle ? await Promise.race([invoke('rest', { solid, ride: id, min: Math.round(wait.min), max: Math.round(wait.max) }), woken()]) : await invoke('frame', { x, y, solid, ride: id });
    was = at;
    if (!f) { idle = false; continue; }
    if (sense.rideId === id && f.ride && sense.ride && (f.ride.x !== sense.ride.x || f.ride.y !== sense.ride.y)) carriedAt = now;
    buddy.carried = now - carriedAt < 400;
    sense.cursor = { x: f.cx, y: f.cy };
    sense.down = f.down;
    sense.ride = f.ride;
    sense.rideId = id;
    if (wait > 0) await sleep(wait);
  }
}

/** Just landed on a window: use its last known place until the next frame reports back. */
function lastSeen() {
  return buddy.world.windows.find((w) => w.id === buddy.ground?.id) ?? null;
}

async function start() {
  Object.assign(settings, await invoke('load_settings'));
  if (!OUTFITS[settings.outfit]) settings.outfit = 'moon';
  buddy.stay = !!settings.stay;
  buddy.quiet = !!settings.quiet;
  buddy.world = await invoke('world');
  scale = SIZES[settings.size] ?? SIZES.medium;
  buddy.k = scale * window.devicePixelRatio;
  const main = buddy.world.monitors.find((m) => m.full.x === 0 && m.full.y === 0) ?? buddy.world.monitors[0];
  buddy.x = main.work.x + main.work.w * (0.55 + Math.random() * 0.25);
  buddy.y = main.full.y + (TALL + 4) * buddy.k;
  if (!settings.met) meet.start();
  fit();
  await invoke('ready');
  sidekick.start();
  hands.start();
  soul.start();
  skills.start();
  study.start();
  news.start();
  talk.wakeUp().then(() => setTimeout(() => {
    // Only once, and never in the middle of saying hi. After that it waits in his menu.
    if (!talk.signedOut || settings.askedBrain || meet.on) return;
    settings.askedBrain = true;
    hands.show({ pose: { lid: 0.02, mouth: 'wobble', tilt: -0.08 }, text: `${line('noBrainYet')}\n(poke me to see how)`, done: () => talk.offer() });
  }, 40_000));
  watchDesktop();
  if (!meet.on) setTimeout(() => { if (!buddy.quiet && !talk.open && !speech.active) speech.say(line(greeting(sense.hour))); }, 1500);
  live();
}

start();
