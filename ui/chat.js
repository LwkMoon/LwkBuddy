// Understands his replies: hides the tags, and turns them into faces, actions and memories.
import { WARDROBE } from './life.js';

export const FACES = {
  happy: { eyes: 'happy', mouth: 'cat', blush: 0.9 },
  laugh: { eyes: 'happy', mouth: 'laugh', blush: 1, glow: 0.9 },
  love: { eyes: 'happy', mouth: 'cat', blush: 1, glow: 1, prop: 'heart', lhx: -13, rhx: 13, lhy: -32, rhy: -32, mood: 'love' },
  smug: { lid: 0.42, mouth: 'smirk', tilt: 0.07 },
  shy: { lid: 0.3, mouth: 'wobble', blush: 1, lookX: -0.8, lookY: 0.6, tilt: -0.1, mood: 'love' },
  sad: { lid: 0.4, mouth: 'frown', lookY: 0.8, headY: 4, glow: 0.2, mood: 'sleepy' },
  worried: { lid: 0.02, mouth: 'wobble', tilt: -0.08, lhx: -14, rhx: 14, lhy: -36, rhy: -36, mood: 'scared' },
  surprised: { lid: 0, wide: 1, mouth: 'o' },
  sleepy: { lid: 0.62, mouth: 'flat', tilt: 0.12, glow: 0.25, mood: 'sleepy' },
  annoyed: { lid: 0.5, mouth: 'frown', tilt: -0.06 },
  proud: { eyes: 'shut', mouth: 'cat', tilt: 0.08, glow: 1 },
  neutral: { lid: 0.27, mouth: 'smile' },
};

export const THINKING = { lookX: 0.6, lookY: -1, lid: 0.12, mouth: 'flat', lhx: -16, lhy: -52, tilt: 0.08 };

const ACTIONS = new Set(['nap', 'home', 'come', 'hop', 'stay', 'wander', 'hearts', 'star', 'hide', 'breathe', 'dance', ...WARDROBE.map((w) => w.id).filter((id) => id !== 'stars'), 'starry']);
const KINDS = ['mood', 'do', 'remember', 'remind', 'trip', 'focus', 'pc', 'show', 'quiz'];
const TAG = /\[(?:(mood|do|remember|remind|trip|focus|pc|show|quiz)\s*:?\s+([^\]]*)|(quiz))\]/gi;

/** Reads a reply, finished or still arriving. */
export function read(raw) {
  let mood = null, action = null, trip = null, focus = 0, pc = null, show = null, quiz = null;
  const facts = [], reminders = [];
  let text = raw.replace(TAG, (_, some, value = '', bare) => {
    const kind = some ?? bare, v = value.trim(), word = v.toLowerCase(), k = kind.toLowerCase();
    if (k === 'mood' && FACES[word]) mood = word;
    if (k === 'do' && !action && ACTIONS.has(word)) action = word;
    if (k === 'remember' && v) facts.push(v);
    if (k === 'remind' && v && reminders.length < 3) reminders.push(v);
    if (k === 'trip' && v.length > 3) trip ??= v;
    if (k === 'pc' && v) pc ??= v.slice(0, 120);
    if (k === 'show' && v) show ??= v.slice(0, 400);
    if (k === 'focus') focus = parseInt(v, 10) || 0;
    if (k === 'quiz') quiz ??= v.slice(0, 120);
    return '';
  });
  // A tag that has only half arrived must not flash up on screen.
  text = text.replace(/\[([a-z]*)(\s*:?\s[^\]]*)?$/i, (all, k, rest) => (KINDS.some((x) => (rest ? x === k.toLowerCase() : x.startsWith(k.toLowerCase()))) ? '' : all));
  text = text.replace(/\s*\u2014\s*/g, ', ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return { text, mood, action, facts, reminders, trip, focus, pc, show, quiz };
}

/** What went wrong, in his words. */
export function trouble(message) {
  const m = message.toLowerCase();
  if (m.startsWith('free:')) return { out: 'freeOut', owes: 'freeOwes', used: 'freeUsed', busy: 'freeBusy', private: 'freePrivate', heavy: 'freeHeavy' }[m.slice(5)] ?? 'brainFog';
  if (/log ?in|logged|auth|oauth|credential|401/.test(m)) return 'signedOut';
  if (m === 'missing') return 'missing';
  if (m === 'stuck') return 'stuckBrain';
  if (/limit|quota|429|resets/.test(m)) return 'usedUp';
  if (/network|connect|offline|enotfound|timed? ?out|fetch/.test(m)) return 'offline';
  if (/overloaded|529|503|500/.test(m)) return 'busy';
  return 'brainFog';
}

export function describe(buddy, now = new Date(), work = '') {
  const when = now.toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const where = buddy.state === 'held' ? 'being carried by the cursor'
    : buddy.ground?.id != null ? 'sitting on top of one of their windows' : 'sitting on the taskbar';
  const t = buddy.today;
  const done = [t.pokes && `poked ${t.pokes}x`, t.pets && `petted ${t.pets}x`, t.throws && `thrown ${t.throws}x`].filter(Boolean);
  return `<now>${when}. you are ${where}.${done.length ? ` since you woke up you were ${done.join(', ')}.` : ''}${work}</now>`;
}
