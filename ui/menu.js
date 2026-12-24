// His own right-click menu. While it is open his window covers the whole screen, so a click
// anywhere else closes it, like any other menu.
import { drawBuddy, OUTFITS, REST } from './draw.js';
import { WARDROBE } from './life.js';

const { invoke } = window.__TAURI__.core;

const PATHS = {
  talk: 'M4 5.5h12a1.5 1.5 0 0 1 1.5 1.5v6a1.5 1.5 0 0 1-1.5 1.5H9.5L6 17.5v-3H4A1.5 1.5 0 0 1 2.5 13V7A1.5 1.5 0 0 1 4 5.5z',
  look: 'M9 15A6 6 0 1 0 9 3a6 6 0 0 0 0 12zM13.5 13.5 17.5 17.5',
  come: 'M10 3v10M5.5 9 10 13.5 14.5 9M4 17h12',
  tent: 'M10 3 2.5 16.5h15zM10 9l-3 7.5M10 9l3 7.5',
  nap: 'M16.5 12A7 7 0 1 1 8 3.5 5.6 5.6 0 0 0 16.5 12z',
  play: 'M6 7h8a4 4 0 0 1 3.9 4.7l-.5 2.5a1.9 1.9 0 0 1-3.3.8L12.5 13h-5l-1.6 2a1.9 1.9 0 0 1-3.3-.8l-.5-2.5A4 4 0 0 1 6 7zM6.5 9v2.5M5.250 10.250h2.5M13.5 10.250h.01',
  drive: 'M10 2.5v15M2.5 10h15M10 2.5 8 4.5M10 2.5l2 2M10 17.5l-2-2M10 17.5l2-2M2.5 10l2-2M2.5 10l2 2M17.5 10l-2-2M17.5 10l-2 2',
  clip: 'M3.5 5.5h9A1.5 1.5 0 0 1 14 7v6a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 13V7a1.5 1.5 0 0 1 1.5-1.5zM14 9l4-2.5v7L14 11z',
  focus: 'M10 17.5a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15zM10 6v4l2.7 1.7',
  bell: 'M5 13.5V9a5 5 0 0 1 10 0v4.5l1.5 1.5h-13zM8.5 17.5h3',
  pocket: 'M4 3.5h12V11a6 6 0 0 1-12 0zM4 7h12',
  heart: 'M10 16.500C3.500 12 2.500 9 3 7.200A3.600 3.600 0 0 1 10 6.500 3.600 3.600 0 0 1 17 7.200C17.500 9 16.500 12 10 16.500z',
  week: 'M4 4.500h12v12H4zM4 8.500h12M7.500 2.800v3M12.500 2.800v3M7.500 13.500l1.800-2 1.500 1.300 2-2.300',
  card: 'M3 5h14v10H3zM12 5v10M14 8h1.5M14 10.5h1.5',
  shirt: 'M7 3.5 2.5 6l1.5 3.5 2-.7v8h8v-8l2 .7L17.5 6 13 3.5a3 3 0 0 1-6 0z',
  room: 'M3 9.5 10 3.5l7 6M5 8.5v8h10v-8M8.5 16.5v-4h3v4',
  book: 'M4 3.5h10.5A1.5 1.5 0 0 1 16 5v11.5H5.5A1.5 1.5 0 0 1 4 15zM4 14.5h12M7.5 7h5',
  gear: 'M10 12.7a2.7 2.7 0 1 0 0-5.4 2.7 2.7 0 0 0 0 5.4zM10 2.5v2.3M10 15.2v2.3M2.5 10h2.3M15.2 10h2.3M4.7 4.7l1.6 1.6M13.7 13.7l1.6 1.6M4.7 15.3l1.6-1.6M13.7 6.3l1.6-1.6',
  disk: 'M3 11.5 5 4.5h10l2 7v4H3zM3 11.5h14M14 13.7h.01',
  bye: 'M8 3.5H4.5v13H8M12.5 6.5 16 10l-3.5 3.5M16 10H8',
  cap: 'M10 4 2 8l8 4 8-4zM5.5 10v3.700c2.600 1.900 6.400 1.900 9 0V10M18 8v4.500',
  spark: 'M10 3l1.700 4.800L16.500 9.500l-4.800 1.700L10 16l-1.700-4.800L3.500 9.500l4.800-1.700z',
  back: 'M12 4.5 6.5 10 12 15.5',
  next: 'M4 4.5 11.5 10 4 15.5zM15 4.5v11',
  prev: 'M16 4.5 8.5 10l7.5 5.5zM5 4.5v11',
  pause: 'M7 4.5v11M13 4.5v11',
  go: 'M6 4l10 6-10 6z',
  open: 'M8 5H4.5v10.5H15V12M11 4.5h4.5V9M15.5 4.5 9 11',
  mic: 'M10 12.5a2.5 2.5 0 0 0 2.5-2.5V5a2.5 2.5 0 0 0-5 0v5a2.5 2.5 0 0 0 2.5 2.5zM5 9.5a5 5 0 0 0 10 0M10 14.5v3',
};

const el = (tag, props = {}, ...children) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return e;
};
const icon = (name) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  s.setAttribute('viewBox', '0 0 20 20'); s.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', PATHS[name] ?? PATHS.go);
  s.append(p);
  return s;
};

/** `state` tells what to show, `choose` does what was clicked, `extras` are pages other parts add. */
export function createMenu({ buddy, state, choose, relayout, about, extras, feet }) {
  const panel = document.querySelector('#menu');
  let trail = [], tidy = null, opened = 0;

  const menu = {
    /** The screen it is on while it is open. */
    screen: null,

    open(page = 'main', data = null) {
      if (buddy.state === 'held') return;
      if (!menu.screen) {
        menu.screen = buddy.monitor().full;
        opened = performance.now();
        buddy.attentive = true;
        if (buddy.state === 'walk') { buddy.goal = null; buddy.go('idle'); }
        relayout();
        invoke('take_focus', { on: true });
      }
      trail = page === 'main' ? [] : [['main']];
      show(page, data);
      if (page === 'main') extras.opened?.();
    },

    /** `quietly` when something else is about to use the keyboard. */
    close(quietly = false) {
      if (!menu.screen) return;
      menu.screen = null;
      buddy.attentive = false;
      tidy?.(); tidy = null;
      panel.classList.remove('on');
      panel.replaceChildren();
      relayout();
      if (!quietly) invoke('take_focus', { on: false });
    },

    /** Something it shows has changed. */
    refresh() {
      if (!menu.screen || !menu.page || panel.querySelector('input:active, textarea:focus')) return;
      const spot = panel.querySelector('.body')?.scrollTop ?? 0, held = [...panel.querySelectorAll('button, input')].indexOf(document.activeElement);
      show(menu.page, menu.data, true);
      panel.querySelector('.body').scrollTop = spot;
      if (held >= 0) panel.querySelectorAll('button, input')[held]?.focus({ preventScroll: true });
    },

    /** Its upper edge, inside his window. */
    get top() { return panel.offsetTop; },
    /** Moves the keyboard to the first thing like this. */
    focus(what) { panel.querySelector(what)?.focus({ preventScroll: true }); },

    place,
    page: null, data: null,
    /** Which side of him it is on: 1 is right. */
    side: 1,
  };

  // ---- Building blocks ------------------------------------------------------

  /** Does something and closes the menu. With `keep` it stays open, for switches. */
  const act = (id, keep = false) => () => {
    if (keep) { choose(id); return setTimeout(menu.refresh, 60); }
    const typing = ['talk', 'look', 'drive', 'play:rps', 'secret'].includes(id);
    menu.close(typing);
    choose(id);
  };
  const turn = (page, data) => () => { trail.push([menu.page, menu.data]); show(page, data); };

  const tile = (name, label, does, hint = '') => el('button', { className: 'tile', title: hint, onclick: does }, icon(name), el('span', { textContent: label }));
  const row = (name, label, does, { side = '', more = false, on = null } = {}) => {
    const b = el('button', { className: `row${on ? ' on' : ''}`, onclick: does }, name && icon(name), el('span', { textContent: label }), side && el('small', { textContent: side }));
    if (more) b.append(el('i', { className: 'more' }));
    if (on !== null) { b.append(el('i', { className: 'switch' })); b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', String(!!on)); }
    return b;
  };
  const choice = (title, kind, now, options) => el('div', { className: 'choice' }, el('b', { textContent: title }),
    el('div', {}, ...options.map(([id, label]) => el('button', { className: id === now ? 'on' : '', textContent: label, onclick: act(`${kind}:${id}`, true) }))));
  const note = (text) => el('p', { textContent: text });
  const group = (...rows) => el('div', { className: 'group' }, ...rows);
  const listed = (name, items, none, more = false) => (items.length ? group(...items.map(([id, label]) => row(name, label, act(id, more)))) : note(none));

  // ---- Pages ----------------------------------------------------------------

  const count = (list) => (list.length ? String(list.length) : '');
  const PAGES = {
    main: (s, _, tools) => ['', [
      s.signedOut && group(row('spark', 'Get him a brain', turn('mind'), { side: s.joining ? 'waiting...' : 'free', more: true })),
      s.news && group(row('card', `There is a newer him: ${s.news}`, turn('news'), { more: true })),
      el('div', { className: 'tiles' },
        tile('talk', s.talking ? 'Stop' : 'Talk', act('talk'), 'Tap your talk key twice, or hold it and speak'),
        tile('look', 'Show him', act('look'), 'Ctrl+Alt+G'),
        tile('come', 'Come here', act('call'), 'Ctrl+Alt+B'),
        tile('tent', s.home ? 'Come out' : 'Go home', act('home'), 'Ctrl+Alt+H'),
        tile('play', 'Play', turn('play')),
        tile('nap', s.asleep ? 'Wake up' : 'Nap', act('sleep')),
        tile('drive', s.drive ? 'Let go' : 'Drive', act('drive'), 'Arrow keys, Esc to stop'),
        tile('clip', 'Clip', turn('clip'), 'Make a short video of him')),
      extras.player?.(tools),
      group(
        row('focus', 'Focus time', turn('focus'), { side: s.focus && `until ${s.focus}`, more: true }),
        row('cap', 'Study buddy', turn('study'), { side: s.studying, more: true }),
        row('bell', 'Reminders', turn('reminders'), { side: count(s.reminders), more: true }),
        row('pocket', 'Pockets', turn('pockets'), { side: count(s.pockets), more: true }),
        row('card', 'Postcards', turn('postcards'), { side: count(s.postcards), more: true })),
      group(
        row('shirt', 'Outfits', turn('outfits'), { side: `${s.outfits.filter((o) => o[2]).length}/${s.outfits.length}`, more: true }),
        row('room', 'His room', turn('room'), { more: true }),
        row('week', 'Your week with him', turn('week'), { more: true }),
        row('book', 'His scrapbook', act('scrapbook')),
        row('disk', 'What is eating my disk?', act('disk'))),
      group(
        row('gear', 'Habits and settings', turn('settings'), { more: true }),
        row('heart', 'Tell Moon something', turn('tell'), { more: true }),
        row('bye', 'Say goodnight', () => { menu.close(); invoke('goodnight'); })),
    ]],
    play: () => ['Play', [group(
      row('look', 'Hide and seek', act('play:hide')),
      row('play', 'Rock paper scissors', act('play:rps')),
      row('go', 'Dance', act('play:dance')),
      row('nap', 'Breathe with him', act('play:breathe'), { side: '1 minute' }))]],
    focus: (s) => ['Focus time', [s.focus
      ? group(row('focus', 'Stop focusing', act('focus:0'), { side: `until ${s.focus}` }))
      : group(...[25, 50, 90].map((n) => row('focus', `${n} minutes`, act(`focus:${n}`)))), note(s.plant || 'His plant grows while you focus.')]],
    reminders: (s) => ['Reminders', [listed('bell', s.reminders, 'None. Tell him: remind me in 20 min to...', true), s.reminders.length ? note('Click one to cancel it.') : null]],
    pockets: (s) => ['Pockets', [
      listed('pocket', s.pockets, 'Empty. Ctrl+Alt+P keeps your last copy.'),
      group(row('pocket', 'Keep my last copy', act('pocket:add', true)), row('', 'Hold my recent copies too', act('pocket:watch', true), { on: s.copies }),
        s.pockets.length ? row('', 'Empty his pockets', act('pocket:empty', true)) : null)]],
    postcards: (s) => ['Postcards', [listed('card', s.postcards, 'None. Tell him: go find the best...')]],
    settings: (s) => ['Habits and settings', [
      group(
        row('', 'Stay put', act('stay', true), { on: s.stay }), row('', 'Quiet mode', act('quiet', true), { on: s.quiet }),
        row('', 'Dance when music plays', act('dance', true), { on: s.music }), row('', 'Talk about my music', act('songs', true), { on: s.songs }),
        row('', 'Mumble when he types', act('mumble', true), { on: s.mumble }),
        row('', 'Watch my Claude Code', act('watch', true), { on: s.watching }), row('', 'Start with Windows', act('wakes', true), { on: s.wakes })),
      choice('Talk', 'key', s.key, [['rctrl', 'R. Ctrl'], ['f8', 'F8'], ['f9', 'F9'], ['off', 'Off']]),
      note(s.key === 'off' ? 'Pick a key to talk to him with.' : `Hold ${{ rctrl: 'the right Ctrl key', f8: 'F8', f9: 'F9' }[s.key]} and speak, or tap it twice to type.`),
      group(row('mic', 'Sharper ears', act('sharp', true), { side: s.sharp || 'get, 70 MB' })),
      choice('Size', 'size', s.size, [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']]),
      group(row('spark', 'His brain', turn('mind'), { side: s.free ? 'free' : 'Claude Code', more: true })),
      s.free ? note(s.left) : choice('Mode', 'brain', s.brain, [['haiku', 'Quick'], ['sonnet', 'Smart'], ['opus', 'Deep']]),
      s.free ? note('Using your PC for you takes Claude Code. With the free brain he only sees what you hand him.') : choice('PC', 'access', s.access, [['none', 'Off'], ['look', 'Look'], ['ask', 'Ask'], ['full', 'Full']]),
      s.free ? null : note({ none: 'He only sees what you hand him.', look: 'He can find and read your files, and change nothing.', ask: 'He can do anything here, and asks you before he changes something.', full: 'He can read, change and run anything you could, without asking.' }[s.access]),
      note(s.sky), group(row('book', 'Open his memory', act('memory')), row('come', 'Meet him again', act('meet'))),
      group(row('', 'Tell me about new versions', act('updates', true), { on: s.updates }), row('card', `Version ${s.version}`, act('version'), { side: 'look now' }))]],
    mind: (s) => ['His brain', [
      note('He needs one to chat. Reminders, music, files, games and everything else work without.'),
      s.freeKey ? group(row('spark', 'Free brain', act('free'), { side: s.free ? 'in use' : 'use it' }))
        : el('button', { className: 'next', textContent: s.joining ? 'Waiting for your browser. Open it again?' : 'Get a free brain', onclick: act('free') }),
      note(s.free && s.left ? s.left : 'Opens openrouter.ai in your browser. A free account there is enough, for about 50 messages a day.'),
      note('You have to be 18 or older. He asks for models that don\'t learn from your chats, but sometimes only others are free, so don\'t tell him secrets.'),
      group(row('talk', 'My Claude Code', act('claude'), { side: !s.claude ? 'not found' : s.free ? 'use it' : s.signedOut ? 'sign in' : 'in use' })),
      note(s.claude ? 'The smartest one. Only this one can go on research trips and use your PC for you. It uses your own Claude plan.' : 'The smartest one, but it needs a paid Claude plan and Claude Code on this PC.'),
      s.freeKey && group(row('bye', 'Sign out of the free brain', act('unfree')))]],
    outfits: (s) => ['Outfits', [el('div', { className: 'wardrobe' }, ...s.outfits.map(([id, label, earned]) => {
      const c = el('canvas', { width: 144, height: 144 }), g = c.getContext('2d');
      g.translate(72, 138); g.scale(0.84, 0.84);
      drawBuddy(g, { ...REST, lid: 0.1, mouth: earned ? 'cat' : 'flat' }, id, OUTFITS[id].glow);
      if (!earned) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = 'rgba(120,120,140,.38)'; g.fillRect(0, 0, 144, 144); }
      // Some of them ask for a code instead.
      const code = !earned && WARDROBE.some((w) => w.id === id && w.lock);
      return el('button', { className: s.outfit === id ? 'on' : '', disabled: !earned && !code, title: label, onclick: code ? act('secret') : act(`outfit:${id}`, true) }, c, el('span', { textContent: label.replace(/^\?+\s*/, '') }));
    })), note('Got a secret code? Click any of the ones that ask for it. New codes are hidden in Moon\'s reels.')]],
  };

  // ---- Showing --------------------------------------------------------------

  function show(page, data = null, still = false) {
    tidy?.(); tidy = null;
    const s = state(), build = PAGES[page] ?? extras[page];
    if (!build) return menu.close();
    const tools = { row, group, note, el, icon, act, turn, menu, onTidy: (f) => { tidy = f; } };
    const [title, parts] = build(s, data, tools);
    menu.page = page; menu.data = data;
    const head = title
      ? el('header', { className: 'sub' }, el('button', { className: 'back', title: 'Back', onclick: back }, icon('back')), el('b', { textContent: title }))
      : el('header', {}, face(s), el('div', {}, el('b', { textContent: 'lwk' }), el('small', { textContent: about() })));
    panel.replaceChildren(head, el('div', { className: 'body' }, ...parts.filter(Boolean)));
    panel.classList.toggle('still', still);
    panel.classList.add('on');
    place();
    if (!still) panel.focus({ preventScroll: true });
  }

  function face(s) {
    const c = el('canvas', { width: 88, height: 88, className: 'face' }), g = c.getContext('2d');
    g.translate(44, 128); g.scale(0.92, 0.92);
    drawBuddy(g, { ...REST, eyes: s.asleep ? 'shut' : 'open', lid: 0.1, mouth: 'cat', blush: 0.8 }, s.outfit, OUTFITS[s.outfit].glow);
    return c;
  }

  function back() {
    const [page, data] = trail.pop() ?? ['main'];
    show(page, data);
  }

  /** Beside him, on whichever side has room, and never off the screen. */
  function place() {
    if (!menu.screen || !panel.childElementCount) return;
    // Everything here is measured from his feet, which never move inside his window.
    const { full, work } = buddy.monitor(), d = window.devicePixelRatio, up = feet().y;
    const top = Math.max(4 - up, (work.y - buddy.y) / d + 8), bottom = Math.min(up, (work.y + work.h - buddy.y) / d - 8);
    panel.style.maxHeight = `${bottom - top}px`;
    const w = panel.offsetWidth, h = panel.offsetHeight, gap = 62 * buddy.k / d + 10;
    const right = gap + w < (full.x + full.w - buddy.x) / d - 8;
    menu.side = right ? 1 : -1;
    panel.style.left = `${feet().x + (right ? gap : -gap - w)}px`;
    panel.style.top = `${up + Math.max(top, Math.min(bottom - h, 6 - h))}px`;
    panel.style.transformOrigin = `${right ? 0 : 100}% 100%`;
  }

  window.addEventListener('keydown', (e) => {
    if (!menu.screen) return;
    if (document.activeElement?.tagName === 'TEXTAREA' && e.key !== 'Escape') return;
    const all = [...panel.querySelectorAll('button:enabled, input, textarea')], i = all.indexOf(document.activeElement);
    if (e.key === 'Escape' || (e.key === 'ArrowLeft' && document.activeElement?.type !== 'range')) { if (trail.length) back(); else if (e.key === 'Escape') menu.close(); }
    else if (e.key === 'ArrowDown') all[(i + 1) % all.length]?.focus();
    else if (e.key === 'ArrowUp') all[(i <= 0 ? all.length : i) - 1]?.focus();
    else return;
    e.preventDefault(); e.stopPropagation();
  }, true);
  window.addEventListener('pointerdown', (e) => { if (menu.screen && !panel.contains(e.target)) { e.stopPropagation(); e.preventDefault(); menu.close(); } }, true);
  // Taking the keyboard can report a blur of its own right at the start.
  window.addEventListener('blur', () => { if (menu.screen && performance.now() - opened > 400) menu.close(); });

  return menu;
}
