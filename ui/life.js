// His life so far: what you two did together, his plant, the outfits he earned, his diary and
// the fresh things he thought of to say. No drawing and no Windows calls in here.

const HOUR = 3_600_000, MIN = 60_000;
export const day = (at) => new Date(at).toLocaleDateString('en-CA');
const whole = (n) => (Number.isFinite(n) && n > 0 ? n : 0);

const CODE = { need: () => [0, 1], how: 'say the secret code' };

/** Outfits and what it takes to earn them. The first two are his from the start. */
export const WARDROBE = [
  { id: 'moon', name: 'Moon cloak' },
  { id: 'hoodie', name: 'Lavender hoodie' },
  { id: 'cat', name: 'Cat hoodie', need: (s) => [s.pets, 40], how: 'pet him 40 times' },
  { id: 'ghost', name: 'Ghost sheet', need: (s) => [s.throws, 25], how: 'throw him 25 times' },
  { id: 'frog', name: 'Frog hoodie', need: (s) => [s.trips, 3], how: 'send him on 3 trips' },
  { id: 'bee', name: 'Busy bee', need: (s) => [s.works, 15], how: 'finish 15 Claude Code jobs' },
  { id: 'stars', name: 'Starry cloak', need: (s) => [Math.floor(s.focus / 60), 5], how: 'focus for 5 hours' },
  { id: 'royal', name: 'Royal cloak', need: (s) => [s.best, 7], how: 'see him 7 days in a row' },
  { id: 'snow', name: 'Snow cloak', need: (s) => [s.winter ? 1 : 0, 1], how: 'be here in winter' },
  // These can't be earned, only opened. `lock` is the fingerprint of the code.
  { id: 'special', name: 'Moon Special', ...CODE, lock: '299tohraspx' },
  { id: 'berry', name: 'Strawberry hoodie', ...CODE, lock: '23dbp8we3iw' },
  { id: 'astro', name: 'Tiny astronaut', ...CODE, lock: '7sv2q4r3f5' },
  { id: 'dino', name: 'Dino hoodie', ...CODE, lock: '1wjsiy9ci8a' },
  { id: 'glitch', name: 'Glitch', ...CODE, lock: '1r8w25vonha' },
];

/** A fingerprint of a text, so a secret can be checked without being written down here. */
export function fingerprint(text) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (const c of `lwk:${text}`) {
    const n = c.codePointAt(0);
    a = Math.imul(a ^ n, 2654435761); b = Math.imul(b ^ n, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** Which outfit does this code open? Typed or said out loud, with or without "the code is". Null when it is no code. */
export function opens(text, outfits = WARDROBE) {
  const said = text.toLowerCase().replace(/^\s*(?:the |my )?(?:secret )?(?:code|password)(?: is)?:? /, '').replace(/[^\p{L}\p{N}]/gu, '');
  if (!said || said.length >= 40) return null;
  const print = fingerprint(said);
  return outfits.find((o) => o.lock === print)?.id ?? null;
}

export const FLOWERS = {
  daisy: ['#fffdf4', '#ffc53d'], poppy: ['#ff7a6b', '#3b2333'], bluebell: ['#8ab4ff', '#fff3c4'],
  moonflower: ['#c9f7dc', '#86f5b0'], tulip: ['#ff9ec4', '#ffe08a'], marigold: ['#ffb347', '#a8541b'],
};
/** Things for the room in his tent, and what it takes to get them. The first one was already there. */
export const THINGS = [
  { id: 'lights', name: 'Fairy lights' },
  { id: 'rug', name: 'Round rug', need: (s) => [s.days, 2], how: 'see him on 2 days' },
  { id: 'lamp', name: 'Moon lamp', need: (s) => [s.chats, 25], how: 'chat 25 times' },
  { id: 'pillows', name: 'Pillows', need: (s) => [s.pets, 20], how: 'pet him 20 times' },
  { id: 'map', name: 'Travel map', need: (s) => [s.trips, 2], how: 'send him on 2 trips' },
  { id: 'poster', name: 'Band poster', need: (s) => [s.songs, 15], how: 'play him 15 songs' },
  { id: 'radio', name: 'Old radio', need: (s) => [s.songs, 50], how: 'play him 50 songs' },
  { id: 'books', name: 'Bookshelf', need: (s) => [s.meals, 5], how: 'feed him 5 files' },
  { id: 'desk', name: 'Tiny laptop', need: (s) => [s.works, 10], how: 'finish 10 Claude Code jobs' },
  { id: 'trophy', name: 'Focus trophy', need: (s) => [Math.floor(s.focus / 60), 3], how: 'focus for 3 hours' },
  { id: 'fish', name: 'Fish, a fish', need: (s) => [s.best, 5], how: 'see him 5 days in a row' },
];

const GROWN = 240;                                  // focus minutes from seed to flower
const STAGES = [[240, 'in full bloom'], [150, 'has a bud'], [75, 'getting leafy'], [20, 'a tiny sprout'], [0, 'a seed']];

/** The Monday of the week this moment is in. */
export function monday(now) {
  const d = new Date(now);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return day(d);
}

const WEEKLY = ['days', 'focus', 'pokes', 'pets', 'throws', 'works', 'chats', 'meals', 'trips', 'found', 'right', 'asked'];

/** One week of numbers. Reads a saved one without trusting it. */
function week(from, saved = {}) {
  const w = { from, told: saved.told === true, songs: {} };
  for (const k of WEEKLY) w[k] = whole(saved[k]);
  if (saved.songs && typeof saved.songs === 'object') for (const [name, n] of Object.entries(saved.songs).slice(0, 300)) if (whole(n)) w.songs[name] = n;
  return w;
}
const readWeek = (w) => (/^\d{4}-\d\d-\d\d$/.test(w?.from) ? week(w.from, w) : null);
/** Is there anything to show for it? */
const worthIt = (w) => !!w && w.days > 1 && (WEEKLY.some((k) => k !== 'days' && w[k] > 0) || Object.keys(w.songs).length > 0);

export class Life {
  constructor(saved, random = Math.random) {
    const s = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
    this.random = random;
    this.born = typeof s.born === 'string' ? s.born : null;
    this.stats = { pokes: 0, pets: 0, throws: 0, trips: 0, works: 0, focus: 0, chats: 0, meals: 0, days: 0, streak: 0, best: 0, songs: 0, winter: false };
    for (const k in this.stats) if (typeof s.stats?.[k] === typeof this.stats[k]) this.stats[k] = s.stats[k];
    this.last = typeof s.last === 'string' ? s.last : '';
    this.owned = Array.isArray(s.owned) ? s.owned.filter((o) => WARDROBE.some((w) => w.id === o)) : [];
    this.plant = FLOWERS[s.plant?.kind] ? { kind: s.plant.kind, minutes: whole(s.plant.minutes), at: whole(s.plant.at) } : null;
    this.garden = Array.isArray(s.garden) ? s.garden.filter((g) => FLOWERS[g?.kind]) : [];
    this.games = { win: 0, lose: 0, draw: 0, found: 0, hid: 0, best: 0, ...(s.games ?? {}) };
    this.things = Array.isArray(s.things) ? s.things.filter((t) => THINGS.some((x) => x.id === t)) : [];
    this.away = Array.isArray(s.away) ? s.away.filter((t) => typeof t === 'string') : []; // put away for now
    this.lines = Array.isArray(s.lines) ? s.lines.filter((l) => typeof l === 'string').slice(0, 30) : [];
    this.dream = typeof s.dream?.text === 'string' ? s.dream : null; // { text, at, pictures, told }
    this.dreamt = whole(s.dreamt);                   // when he last dreamt
    this.tried = 0;
    this.fresh = whole(s.fresh);                     // things that happened since
    this.week = readWeek(s.week) ?? week('');        // this week in numbers, and the one before
    this.past = readWeek(s.past);
  }

  save() {
    const { born, stats, last, owned, plant, garden, games, things, away, lines, dream, dreamt, fresh, week: w, past } = this;
    return { born, stats, last, owned, plant, garden, games, things, away, lines, dream, dreamt, fresh, week: w, past };
  }

  /** You are here today. Returns true the first time each day. */
  seen(now = Date.now()) {
    const today = day(now);
    if (today === this.last) return false;
    this.born ??= today;
    this.stats.streak = this.last === day(now - 24 * HOUR) ? this.stats.streak + 1 : 1;
    this.stats.best = Math.max(this.stats.best, this.stats.streak);
    this.stats.days += 1;
    this.tally('days', 1, now);
    this.last = today;
    if ([11, 0, 1].includes(new Date(now).getMonth())) this.stats.winter = true;
    return true;
  }

  count(what, n = 1) {
    this.stats[what] += n;
    if (WEEKLY.includes(what)) this.tally(what, n);
    if (['chats', 'trips', 'works', 'meals'].includes(what)) this.fresh += n;
  }

  // ---- The week -------------------------------------------------------------

  /** This week. Starts over every Monday and keeps the one before. */
  current(now = Date.now()) {
    const from = monday(now);
    if (this.week.from !== from) {
      if (worthIt(this.week)) this.past = this.week;
      this.week = week(from);
    }
    return this.week;
  }

  tally(what, n = 1, now = Date.now()) { this.current(now)[what] += n; }

  heard(song, now = Date.now()) {
    const { songs } = this.current(now);
    songs[song] = (songs[song] ?? 0) + 1;
  }

  /** The week he should show you now: this one from Sunday noon on, or the last one if you missed it. */
  weekDue(now = Date.now()) {
    const w = this.current(now), d = new Date(now);
    if (d.getDay() === 0 && d.getHours() >= 12 && !w.told && worthIt(w)) return w;
    const p = this.past;
    return p && !p.told && now - new Date(`${p.from}T12:00`) < 14 * 24 * HOUR ? p : null;
  }

  /** The week to look at whenever you ask for it. */
  weekNow(now = Date.now()) {
    const w = this.current(now);
    return worthIt(w) || !this.past ? w : this.past;
  }

  // ---- Outfits --------------------------------------------------------------

  has(id) { return WARDROBE.some((w) => w.id === id && !w.need) || this.owned.includes(id); }

  /** Anything earned since last time. */
  earned() {
    const out = WARDROBE.filter((w) => w.need && !this.owned.includes(w.id) && w.need(this.stats)[0] >= w.need(this.stats)[1]);
    this.owned.push(...out.map((w) => w.id));
    return out;
  }

  /** For an outfit that is not earned but opened. Returns true the first time. */
  unlock(id) {
    if (this.has(id)) return false;
    this.owned.push(id);
    return true;
  }

  /** Lines for the menu: [id, label, can wear]. */
  wardrobe() {
    return WARDROBE.map((w) => {
      if (this.has(w.id)) return [w.id, w.name, true];
      const [have, goal] = w.need(this.stats);
      return [w.id, `??? (${w.how}${goal > 1 ? `, ${Math.min(have, goal)}/${goal}` : ''})`, false];
    });
  }

  // ---- His room -------------------------------------------------------------

  /** New things for his room since last time. */
  furnished() {
    const out = THINGS.filter((t) => t.need && !this.things.includes(t.id) && t.need(this.stats)[0] >= t.need(this.stats)[1]);
    this.things.push(...out.map((t) => t.id));
    return out;
  }

  /** Everything there is: { id, name, earned, out, how }. */
  room() {
    return THINGS.map((t) => {
      const earned = !t.need || this.things.includes(t.id), [have, goal] = t.need?.(this.stats) ?? [1, 1];
      return { id: t.id, name: t.name, earned, out: earned && !this.away.includes(t.id), how: earned ? '' : `${t.how}${goal > 1 ? `, ${Math.min(have, goal)}/${goal}` : ''}` };
    });
  }

  /** Puts something out or away. Returns true when it is out now. */
  arrange(id) {
    if (this.away.includes(id)) { this.away = this.away.filter((t) => t !== id); return true; }
    this.away.push(id);
    return false;
  }

  // ---- The plant ------------------------------------------------------------

  /** Focus time waters it. Returns 'bloom', 'grew' or null. */
  water(minutes, now = Date.now()) {
    if (minutes < 1) return null;
    if (!this.plant || this.plant.minutes >= GROWN) {
      const kinds = Object.keys(FLOWERS).filter((k) => k !== this.plant?.kind);
      const fresh = kinds.filter((k) => !this.garden.some((g) => g.kind === k)), from = fresh.length ? fresh : kinds;
      this.plant = { kind: from[Math.floor(this.random() * from.length)], minutes: 0, at: now };
    }
    const before = this.stage;
    this.plant.minutes += minutes; this.plant.at = now;
    this.stats.focus += minutes; this.fresh += 1;
    this.tally('focus', minutes, now);
    if (this.plant.minutes >= GROWN) { this.garden.push({ kind: this.plant.kind, day: day(now) }); return 'bloom'; }
    return this.stage !== before ? 'grew' : null;
  }

  get stage() { return this.plant ? STAGES.find(([m]) => this.plant.minutes >= m)[1] : ''; }

  /** 0 to 1, for drawing. */
  get growth() { return this.plant ? Math.min(1, this.plant.minutes / GROWN) : 0; }

  /** It droops when it hasn't had any focus time for a while. It never dies. */
  thirsty(now = Date.now()) { return !!this.plant && now - this.plant.at > 5 * 24 * HOUR; }

  get plantLine() {
    if (!this.plant) return 'No plant yet. Focus time grows one';
    const p = this.plant;
    return p.minutes >= GROWN ? `His ${p.kind} is in full bloom` : `Plant: ${p.minutes < 150 ? 'mystery flower' : p.kind}, ${this.stage} (${Math.round(this.growth * 100)}%)`;
  }

  // ---- Dreams ---------------------------------------------------------------

  /** Once in a while, when there is something to dream about. */
  sleepy(now = Date.now()) { return this.fresh >= 3 && now - this.dreamt > 15 * HOUR && now - this.tried > 2 * HOUR; }

  /** Keeps what came out of a dream. Returns the diary page, or null if there was nothing usable. */
  dreamed(d, now = Date.now()) {
    if (!d) return null;
    this.dreamt = now; this.fresh = 0;
    if (d.dream) this.dream = { text: d.dream, pictures: d.pictures, at: now, told: false };
    this.lines = [...d.lines, ...this.lines].slice(0, 30);
    return d.diary ? { day: day(now - 5 * HOUR), entry: d.diary, dream: d.dream } : null;
  }

  /** Something new to say, used once. Null when he should fall back on the old ones. */
  idea() { return this.lines.length && this.random() < 0.6 ? this.lines.splice(Math.floor(this.random() * this.lines.length), 1)[0] : null; }

  // ---- For his own awareness while chatting ---------------------------------

  summary(now = Date.now()) {
    const s = this.stats, out = [];
    if (s.days > 1) out.push(`you have known them for ${s.days} days`);
    const extra = this.owned.map((id) => ({ stars: 'starry', special: 'special (black and gold, with headphones, opened with a secret code)', berry: 'berry (strawberry hoodie, secret code)', astro: 'astro (tiny space suit, secret code)', dino: 'dino (green, spikes and teeth, secret code)', glitch: 'glitch (black with neon, secret code)' }[id] ?? id));
    if (extra.length) out.push(`outfits you earned: ${extra.join(', ')}`);
    if (this.plant) out.push(`your plant, fed by their focus time, is ${this.thirsty(now) ? 'droopy and thirsty' : this.stage}`);
    if (this.garden.length) out.push(`flowers in your garden: ${this.garden.length}`);
    if (this.dream && now - this.dream.at < 20 * HOUR) out.push(`last time you slept you dreamt: ${this.dream.text}`);
    const g = this.games;
    if (g.win + g.lose) out.push(`rock paper scissors score, you ${g.win}, them ${g.lose}`);
    return out.length ? ` ${out.join('. ')}.` : '';
  }
}

export const PICTURES = ['moon', 'star', 'fish', 'cake', 'cursor', 'heart', 'cloud', 'window', 'tent', 'flower', 'bug', 'rocket'];

/** Reads what his sleeping brain wrote. Trusts none of it: wrong shapes are dropped. */
export function readDream(raw) {
  const a = raw.indexOf('{'), b = raw.lastIndexOf('}');
  let d;
  try { d = JSON.parse(raw.slice(a, b + 1)); } catch { return null; }
  const clean = (t, max) => (typeof t === 'string' ? t.replace(/\s*\u2014\s*/g, ', ').replace(/\[[^\]]*\]/g, '').replace(/[ \t]+/g, ' ').trim().slice(0, max) : '');
  const list = (v) => (Array.isArray(v) ? v : []);
  const lines = [...new Set(list(d.lines).map((l) => clean(l, 200)).filter((l) => l.length > 3 && l.length <= 110 && !l.includes('\n')))].slice(0, 14);
  const out = {
    diary: clean(d.diary, 1200), dream: clean(d.dream, 170), lines,
    pictures: list(d.pictures).filter((p) => PICTURES.includes(p)).slice(0, 3),
    memory: list(d.memory).map((m) => clean(m, 240).replace(/\n/g, ' ').replace(/^-\s*/, '')).filter(Boolean),
  };
  return out.diary || out.dream || lines.length ? out : null;
}

/** Days worth noticing. */
export function special(now, born) {
  const d = new Date(now), md = `${d.getMonth() + 1}/${d.getDate()}`;
  if (md === '1/1') return 'newYear';
  if (md === '12/31') return 'lastDay';
  if (md === '10/31') return 'spooky';
  if (born && born.slice(5) === day(now).slice(5) && born !== day(now)) return 'birthday';
  const days = born ? Math.round((new Date(`${day(now)}T12:00`) - new Date(`${born}T12:00`)) / (24 * HOUR)) : 0;
  return days === 7 ? 'week' : days === 30 ? 'month' : days === 100 ? 'hundred' : null;
}

/** Notices when you have been going for too long without a pause. */
export class Stamina {
  constructor() { this.from = null; this.told = 0; }

  /** Returns the minutes you have been at it when it is time to say something. */
  tick(now, idle) {
    if (this.seen && now - this.seen > 5 * MIN) this.from = null; // the PC slept
    this.seen = now;
    if (idle > 5 * MIN) { this.from = null; this.told = 0; return 0; }
    this.from ??= now;
    const m = (now - this.from) / MIN;
    if (m < 100 || (this.told && now - this.told < 60 * MIN)) return 0;
    this.told = now;
    return Math.round(m);
  }
}
