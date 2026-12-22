// Reminders, timers, focus time and the daily notes. No drawing and no Windows calls in here.
import { took } from './work.js';

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const UNIT = { s: 1000, m: MIN, h: HOUR };
const LONG = '(?:\\d+(?:\\.\\d+)?|an?|half an?)\\s*(?:hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\\b';
const SPAN = `${LONG}(?:\\s*(?:and\\s+)?${LONG})*(?:\\s+and\\s+a\\s+half)?`;
const TIME = '(?:noon|midnight|\\d{1,2}(?::\\d{2})?\\s*(?:am|pm|a\\.m\\.|p\\.m\\.)?)';
const WHEN = `(?:in\\s+${SPAN}|(?:tomorrow|today|tonight)(?:\\s+at\\s+${TIME})?|at\\s+${TIME}(?:\\s+(?:tomorrow|today|tonight))?)`;

/** "1h 30m", "an hour and 15 minutes", "half an hour" in milliseconds. */
export function span(text) {
  let total = 0, last = 0;
  for (const [, n, unit] of text.toLowerCase().matchAll(/(\d+(?:\.\d+)?|half an?|an?)\s*(h(?:ours?|rs?)?|m(?:in(?:ute)?s?)?|s(?:ec(?:ond)?s?)?)\b/g)) {
    last = UNIT[unit[0]];
    total += (/^half/.test(n) ? 0.5 : /^a/.test(n) ? 1 : Number(n)) * last;
  }
  return total + (/and a half$/.test(text.trim().toLowerCase()) ? last / 2 : 0);
}

/** "in 10 min", "at 5", "tomorrow at 9:30am" as a time. Null when it makes no sense. */
export function moment(text, now) {
  const t = text.toLowerCase().trim();
  if (t.startsWith('in ')) { const ms = span(t.slice(3)); return ms > 0 ? now + ms : null; }
  const d = new Date(now), tomorrow = /tomorrow/.test(t);
  let h = /tonight/.test(t) ? 20 : 9, m = 0, guess = false;
  const clock = t.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?/);
  if (/noon/.test(t)) h = 12;
  else if (/midnight/.test(t)) h = 24;
  else if (clock) {
    h = Number(clock[1]); m = Number(clock[2] ?? 0);
    if (h > 23 || m > 59 || (clock[3] && (h < 1 || h > 12))) return null;
    if (clock[3]) h = (h % 12) + (clock[3][0] === 'p' ? 12 : 0);
    else if (/tonight/.test(t) && h < 12) h += 12;
    else guess = h >= 1 && h <= 12;
  } else if (!tomorrow && !/tonight/.test(t)) return null;
  d.setHours(h, m, 0, 0);
  if (tomorrow) { d.setDate(d.getDate() + 1); if (guess && h < 7) d.setHours(h + 12); return d.getTime(); }
  // "at 5" means whichever 5 o'clock comes next.
  if (guess && d.getTime() <= now) d.setTime(new Date(now).setHours(h === 12 ? 24 : h + 12, m, 0, 0));
  if (d.getTime() <= now) { d.setHours(h, m, 0, 0); d.setDate(d.getDate() + 1); }
  return d.getTime();
}

/** Understands the plain ways of asking, so these cost nothing. Null means: let his brain handle it. */
export function understand(text, now = Date.now()) {
  const t = text.trim().replace(/[.!]+$/, '').replace(/^(?:hey|ok|okay|lwk|please|pls|can you|could you)[, ]+/i, '');
  let m;
  if (/^(?:stop|end|cancel|quit)\s+(?:focus(?:ing)?|focus time|focus mode)$/i.test(t)) return { type: 'focus', ms: 0 };
  if ((m = t.match(new RegExp(`^(?:start\\s+)?focus(?:\\s+(?:time|mode))?(?:\\s+on\\s+(.+?))?(?:\\s+for)?(?:\\s+(${SPAN}|\\d{1,3}))?$`, 'i')))) {
    const ms = m[2] ? (/^\d+$/.test(m[2]) ? Number(m[2]) * MIN : span(m[2])) : 25 * MIN;
    return ms >= MIN && ms <= 4 * HOUR ? { type: 'focus', ms, on: m[1] ?? '' } : null;
  }
  if ((m = t.match(new RegExp(`^(?:set\\s+|start\\s+)?(?:an?\\s+)?(?:timer|alarm)\\s+(?:for\\s+|of\\s+)?(${SPAN})(?:\\s+(?:for|to|called)\\s+(.+))?$`, 'i')))
    || (m = t.match(new RegExp(`^(?:set\\s+|start\\s+)?(?:an?\\s+)?(${SPAN})\\s+timer(?:\\s+(?:for|to|called)\\s+(.+))?$`, 'i')))) {
    const ms = span(m[1]);
    return ms > 0 && ms <= DAY ? { type: 'timer', at: now + ms, text: m[2] ?? '' } : null;
  }
  if ((m = t.match(new RegExp(`^remind\\s+me\\s+(${WHEN})\\s+(?:(?:to|about|that)\\s+)?(.+)$`, 'i')))) {
    const at = moment(m[1], now);
    return at ? { type: 'remind', at, text: m[2] } : null;
  }
  if ((m = t.match(new RegExp(`^remind\\s+me\\s+(?:(?:to|about|that)\\s+)?(.+?)\\s+(${WHEN})$`, 'i')))) {
    const at = moment(m[2], now);
    return at ? { type: 'remind', at, text: m[1] } : null;
  }
  if ((m = t.match(/^(?:go\s+(?:find|research|look\s+up|find\s+out))\s+(?:me\s+|out\s+)?(.{4,})$/i))) return { type: 'trip', text: m[1] };
  return null;
}

/** The same requests when his brain makes them: "20m | tea" or "2026-12-24 09:00 | call mum". */
export function fromTag(value, now = Date.now()) {
  const i = value.indexOf('|');
  const when = (i < 0 ? value : value.slice(0, i)).trim(), text = i < 0 ? '' : value.slice(i + 1).trim();
  const date = when.match(/^(\d{4})-(\d\d)-(\d\d)[ T](\d\d?):(\d\d)$/);
  const at = date ? new Date(+date[1], date[2] - 1, +date[3], +date[4], +date[5]).getTime() : now + span(when);
  return at > now && at < now + 400 * DAY ? { type: 'remind', at, text } : null;
}

export const day = (at) => new Date(at).toLocaleDateString('en-CA');
export const hhmm = (at) => new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase();

/** "5:00 pm", "tomorrow 9:00 am" or "dec 28 9:00 am". */
export function when(at, now = Date.now()) {
  if (day(at) === day(now)) return hhmm(at);
  if (day(at) === day(now + DAY)) return `tomorrow ${hhmm(at)}`;
  return `${new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toLowerCase()} ${hhmm(at)}`;
}

const list = (items) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);

export class Clock {
  constructor(reminders, days) {
    this.items = (Array.isArray(reminders) ? reminders : []).filter((r) => r && Number.isFinite(r.at));
    this.days = days && typeof days === 'object' && !Array.isArray(days) ? days : {};
    this.focus = null; // { from, until, on, slips }
  }

  add({ type, at, text }, now = Date.now()) {
    if (this.items.length >= 40) return null;
    const item = { id: now.toString(36) + Math.floor(Math.random() * 1e6).toString(36), type, at, text: text.slice(0, 200), from: now };
    this.items.push(item);
    this.items.sort((a, b) => a.at - b.at);
    return item;
  }

  drop(id) { this.items = this.items.filter((r) => r.id !== id); }

  /** Takes out everything that is due. */
  due(now = Date.now()) {
    const out = this.items.filter((r) => r.at <= now);
    if (out.length) this.items = this.items.filter((r) => r.at > now);
    return out;
  }

  /** The timer he carries around, if there is one. */
  get timer() { return this.items.find((r) => r.type === 'timer') ?? null; }

  begin(ms, on, now = Date.now()) { this.focus = { from: now, until: now + ms, on, slips: 0 }; }

  /** Ends focus time and writes it down. Returns the minutes that counted. */
  finish(now = Date.now()) {
    const f = this.focus;
    this.focus = null;
    if (!f) return 0;
    const minutes = Math.floor((Math.min(now, f.until) - f.from) / MIN);
    if (minutes) this.today(now).focus += minutes;
    return minutes;
  }

  today(now = Date.now()) {
    const key = day(now);
    this.days[key] ??= { focus: 0, work: [], done: 0, trips: 0 };
    for (const old of Object.keys(this.days).sort().slice(0, -21)) delete this.days[old];
    return this.days[key];
  }

  /** Adds a finished Claude Code session to the day. */
  worked(project, folder, ms, now = Date.now()) {
    const d = this.today(now), w = d.work.find((x) => x.folder === folder);
    if (w) { w.ms += ms; w.last = now; } else d.work.push({ project, folder, ms, last: now });
  }

  tell(d) {
    const bits = [];
    if (d.work?.length) {
      const names = [...d.work].sort((a, b) => b.ms - a.ms);
      bits.push(`${took(names.reduce((n, w) => n + w.ms, 0)).replace(' 0s', '')} of claude work on ${list(names.slice(0, 3).map((w) => w.project))}`);
    }
    if (d.focus) bits.push(`${took(d.focus * MIN).replace(' 0s', '')} of focus`);
    if (d.done) bits.push(`${d.done} reminder${d.done > 1 ? 's' : ''} done`);
    if (d.trips) bits.push(`${d.trips} research trip${d.trips > 1 ? 's' : ''}`);
    return bits;
  }

  /** The note for the start of the day, or null when there is nothing worth a note. */
  morning(now = Date.now()) {
    const bits = [], before = Object.keys(this.days).filter((k) => k < day(now)).sort().at(-1);
    const soon = this.items.filter((r) => day(r.at) === day(now));
    if (soon.length) bits.push(`today: ${list(soon.slice(0, 3).map((r) => `${r.text || 'a timer'} at ${hhmm(r.at)}`))}${soon.length > 3 ? ` plus ${soon.length - 3} more` : ''}.`);
    const last = before ? this.tell(this.days[before]) : [];
    if (last.length) bits.push(`${before === day(now - DAY) ? 'yesterday' : 'last time'}: ${list(last)}.`);
    return bits.length ? bits.join('\n') : null;
  }

  evening(now = Date.now()) {
    const bits = this.tell(this.days[day(now)] ?? {});
    if (!bits.length) return null;
    const next = this.items.filter((r) => day(r.at) === day(now + DAY));
    return `${list(bits)}.${next.length ? `\ntomorrow: ${list(next.slice(0, 2).map((r) => `${r.text || 'a timer'} at ${hhmm(r.at)}`))}.` : ''}`;
  }

  /** What he knows about all this while chatting. */
  summary(now = Date.now()) {
    const out = [];
    if (this.focus) out.push(`they are in focus time until ${hhmm(this.focus.until)}${this.focus.on ? ` for ${this.focus.on}` : ''}`);
    if (this.items.length) out.push(`you are holding these reminders for them: ${this.items.slice(0, 5).map((r) => `${r.text || 'timer'} (${when(r.at, now)})`).join(', ')}`);
    const bits = this.tell(this.days[day(now)] ?? {});
    if (bits.length) out.push(`today so far: ${list(bits)}`);
    return out.length ? ` ${out.join('. ')}.` : '';
  }
}
