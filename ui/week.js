// Your week with him: every Sunday he holds up a card with what you two did, ready for your story.
// The numbers come from Life and never leave your PC. Only you can share the picture.
import { drawBuddy, moonPath, OUTFITS, REST, starPath } from './draw.js';
import { line } from './lines.js';

const { invoke } = globalThis.window?.__TAURI__?.core ?? {};
const HOLD = { prop: 'postcard', eyes: 'happy', mouth: 'cat', blush: 0.9, lhx: -14, rhx: 14, lhy: -34, rhy: -34, glow: 1 };
const DAY = 24 * 3_600_000;

const many = (n, one, more = `${one}s`) => (n === 1 ? one : more);
const long = (m) => (m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`);

/** What the card says: { dates, song, tiles: [[big, small]], words }. */
export function story(w) {
  const from = new Date(`${w.from}T12:00`), show = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toLowerCase();
  const [top] = Object.entries(w.songs).sort((a, b) => b[1] - a[1]), name = top?.[0] ?? '', cut = name.lastIndexOf(' by ');
  const title = cut > 0 ? name.slice(0, cut) : name, artist = cut > 0 ? name.slice(cut + 4) : '';
  const score = w.asked ? Math.round((100 * w.right) / w.asked) : 0, focus = Math.round(w.focus);
  const tiles = [
    focus && [long(focus), 'of focus'],
    w.asked > 2 && [`${score}%`, 'of quiz questions right'],
    w.throws && [`${w.throws}`, `${many(w.throws, 'time', 'times')} you threw me`],
    w.pets && [`${w.pets}`, `${many(w.pets, 'pet')}. i noticed`],
    w.chats && [`${w.chats}`, `${many(w.chats, 'thing')} you told me`],
    w.works && [`${w.works}`, `coding ${many(w.works, 'job')} done`],
    w.pokes && [`${w.pokes}`, `${many(w.pokes, 'poke')}. rude`],
    w.meals && [`${w.meals}`, `${many(w.meals, 'file')} i ate`],
    [`${w.days}`, `${many(w.days, 'day')} together`],
  ].filter(Boolean).slice(0, 4);
  const words = w.throws >= 15 ? `you threw me ${w.throws} times. i counted every one.`
    : w.asked >= 10 && score >= 85 ? 'you know things now. it\'s getting annoying.'
      : focus >= 300 ? 'you worked. i held the sword. good team.'
        : top?.[1] >= 10 ? 'i know every word of that song now. help.'
          : w.pets >= 20 ? 'that was a lot of pets. i\'m not complaining.'
            : !focus && !w.works ? 'we did nothing this week. perfect.' : 'same time next week.';
  return { dates: `${show(from)} to ${show(new Date(from.getTime() + 6 * DAY))}`, song: top ? { title, artist, plays: top[1] } : null, tiles, words };
}

const FONT = '"Segoe UI Variable Display", "Segoe UI", sans-serif';
export const CARD = { w: 1080, h: 1920 };

/** Paints the card. Everything important stays clear of where a story puts its own buttons. */
export function drawWeek(ctx, w, outfit) {
  const s = story(w), theme = OUTFITS[outfit] ?? OUTFITS.moon, [r, g, b] = theme.glow, glow = (a) => `rgba(${r},${g},${b},${a})`;
  const { w: W, h: H } = CARD, mid = W / 2;
  const deep = (k) => `rgb(${theme.glow.map((c) => Math.round(12 + c * k))})`;
  const text = (words, x, y, size, weight, color, most = W - 160, align = 'center') => {
    ctx.textAlign = align; ctx.fillStyle = color;
    do ctx.font = `${weight} ${size}px ${FONT}`; while (ctx.measureText(words).width > most && (size -= 2) > 26);
    // Too long even when small: cut it.
    let out = words;
    while (out.length > 4 && ctx.measureText(out).width > most) out = `${out.slice(0, -4).trimEnd()}...`;
    ctx.fillText(out, x, y);
  };

  ctx.save();
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, deep(0.03)); sky.addColorStop(0.5, deep(0.15)); sky.addColorStop(1, deep(0.04));
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  // The same stars every time, but they look scattered.
  for (let i = 0; i < 90; i++) {
    const odd = (n) => Math.abs(Math.sin(i * n + n) * 43758.5453) % 1, x = odd(12.9898) * W, y = odd(78.233) * H * 0.62, d = 1 + odd(39.425) * 2.4;
    ctx.fillStyle = `rgba(255,248,225,${0.18 + ((i * 13) % 10) * 0.055})`;
    if (i % 11 === 0) ctx.fill(starPath(x, y, d * 5, 4, 0.3)); else { ctx.beginPath(); ctx.arc(x, y, d, 0, 7); ctx.fill(); }
  }
  // The moon behind him.
  const halo = ctx.createRadialGradient(mid, 800, 150, mid, 800, 560);
  halo.addColorStop(0, glow(0.4)); halo.addColorStop(0.55, glow(0.12)); halo.addColorStop(1, glow(0));
  ctx.fillStyle = halo; ctx.fillRect(0, 200, W, 1200);
  const moon = ctx.createLinearGradient(0, 480, 0, 1120);
  moon.addColorStop(0, glow(0.5)); moon.addColorStop(1, glow(0.1));
  ctx.fillStyle = moon; ctx.beginPath(); ctx.arc(mid, 800, 318, 0, 7); ctx.fill();

  text('my week with lwk', mid, 300, 92, 800, '#fffaf0');
  text(s.dates, mid, 366, 40, 600, glow(0.95));

  // The ground he stands on, and him.
  ctx.save();
  ctx.translate(mid, 1082); ctx.scale(1, 0.16);
  const floor = ctx.createRadialGradient(0, 0, 20, 0, 0, 330);
  floor.addColorStop(0, 'rgba(0,0,0,.6)'); floor.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = floor; ctx.beginPath(); ctx.arc(0, 0, 330, 0, 7); ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(mid, 1082); ctx.scale(3.75, 3.75);
  drawBuddy(ctx, { ...REST, eyes: 'happy', mouth: 'laugh', blush: 1, glow: 1, prop: 'star', lhx: -14, rhx: 14, lhy: -32, rhy: -32, tilt: 0.05, lid: 0.1 }, outfit);
  ctx.restore();

  const box = (x, y, bw, bh) => {
    ctx.beginPath(); ctx.roundRect(x, y, bw, bh, 38);
    ctx.fillStyle = 'rgba(10,10,16,.5)'; ctx.fill();
    ctx.strokeStyle = glow(0.32); ctx.lineWidth = 2.5; ctx.stroke();
  };
  let y = 1132;
  if (s.song) {
    box(80, y, W - 160, 132);
    ctx.fillStyle = glow(1);
    for (const [i, h] of [34, 62, 44, 74, 38].entries()) { ctx.beginPath(); ctx.roundRect(118 + i * 17, y + 66 - h / 2, 9, h, 5); ctx.fill(); }
    text(s.song.title.toLowerCase(), 226, y + 62, 44, 750, '#fffaf0', W - 160 - 180, 'left');
    text(`${s.song.artist ? `${s.song.artist.toLowerCase()}, ` : ''}${s.song.plays} ${many(s.song.plays, 'time')}`, 226, y + 104, 32, 550, 'rgba(255,250,240,.72)', W - 160 - 180, 'left');
    y += 154;
  }
  const rows = Math.ceil(s.tiles.length / 2), th = s.song ? 152 : 180;
  s.tiles.forEach(([big, small], i) => {
    const alone = i === s.tiles.length - 1 && i % 2 === 0, tw = alone ? W - 160 : (W - 182) / 2, x = i % 2 ? 80 + tw + 22 : 80, top = y + Math.floor(i / 2) * (th + 22);
    box(x, top, tw, th);
    text(big, x + tw / 2, top + th / 2 + 8, 68, 800, '#fffaf0', tw - 50);
    text(small, x + tw / 2, top + th / 2 + 52, 31, 600, glow(0.95), tw - 40);
  });
  y += rows * (th + 22);
  text(s.words, mid, y + 48, 40, 600, '#fffaf0', W - 180);
  ctx.fillStyle = glow(0.9); ctx.fill(moonPath(mid - 178, y + 104, 13, -0.5));
  text('buddy.lwkmoon.dev', mid + 14, y + 115, 32, 600, 'rgba(255,250,240,.6)');
  ctx.restore();
}

/** The others are functions, because they are all made at the same time. */
export function createWeek({ buddy, speech, talk, settings, menu, soul, hands, skills }) {
  let kept = null; // the picture you saved: { key, id }
  const say = (text) => { speech.say(text, talk.open); speech.slow = true; };

  function paint(w) {
    const c = Object.assign(document.createElement('canvas'), { width: CARD.w, height: CARD.h });
    drawWeek(c.getContext('2d'), w, settings.outfit);
    return c;
  }

  async function keep(w, key) {
    try {
      const blob = await new Promise((r) => paint(w).toBlob(r, 'image/png'));
      kept = { key, ...await skills().store('card', blob) };
      say(line('weekSaved'));
    } catch (e) { console.error(e); say(line('weekFail')); }
    if (menu().page === 'week') menu().refresh();
  }

  return {
    chose(kind) {
      if (kind !== 'week') return false;
      talk.end();
      menu().open('week');
      return true;
    },

    /** Now and then: is there a week to show? */
    tick(now = Date.now()) {
      if (!soul().ready || buddy.quiet || buddy.meeting || buddy.world.idle_ms > 60_000) return;
      const w = soul().life.weekDue(now);
      if (!w) return;
      w.told = true;
      soul().keep();
      const late = w !== soul().life.current(now);
      hands().show({ party: true, pose: HOLD, text: `${line(late ? 'weekLate' : 'weekCard')}\n(poke me to see it)`, done: () => { talk.end(); menu().open('week', w.from); } });
    },

    pages: {
      week: (_, from, { el, note, row, group }) => {
        const { life } = soul(), w = life.past?.from === from ? life.past : life.weekNow(), key = `${settings.outfit} ${JSON.stringify(w)}`;
        const c = paint(w);
        c.className = 'story'; c.setAttribute('role', 'img');
        const s = story(w);
        c.setAttribute('aria-label', [s.dates, s.song && `top song ${s.song.title}`, ...s.tiles.map((t) => t.join(' ')), s.words].filter(Boolean).join('. '));
        const done = kept?.key === key;
        return ['Your week with him', [
          c,
          done ? group(row('open', 'Show me the picture', () => invoke('found_open', { id: kept.id, folder: true }))) : el('button', { className: 'next', textContent: 'Save the picture', onclick: (e) => { e.target.disabled = true; keep(w, key); } }),
          note(done ? 'It is in your Pictures, in the LwkBuddy folder.' : 'Made for a story. He wears what he is wearing now. It stays on this PC until you share it.')]];
      },
    },
  };
}
