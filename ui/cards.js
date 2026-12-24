// What he remembers about your studying: the questions, and when to ask each one again.
// No drawing and no Windows calls in here.

const HOUR = 3_600_000;
/** Days until a question comes back, by how often in a row you got it right. */
const GAPS = [1, 1, 3, 7, 16, 35, 90];
const ROUND = 10, MOST = 120, DECKS = 30;

const tidy = (t, max) => (typeof t === 'string' ? t.replace(/\s*\u2014\s*/g, ', ').replace(/\s+/g, ' ').trim().slice(0, max) : '');
const same = (a, b) => a.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '') === b.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '') && a.length === b.length;

/** Mornings start at five, so studying past midnight still counts as today. */
function morning(now, days) {
  const d = new Date(now - 5 * HOUR);
  d.setHours(5, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d.getTime();
}

/** Understands the plain ways of asking. `on` is what about, or empty. Null means it was something else. */
export function wantsQuiz(text) {
  const t = text.trim().replace(/[?.!]+$/, '').replace(/^(?:(?:hey|ok|okay|lwk|please|pls|can you|could you|let'?s|now)[, ]+)+/i, '');
  if (/^(?:study|study (?:with me|time|buddy)|help me study)$/i.test(t)) return { open: true, on: '' };
  const m = t.match(/^(?:(?:quiz|test) me|(?:(?:make|give|start|do)(?: me)? )?(?:a |another |the )?(?:quiz|test)(?: me)?)(?: again)?(?: (?:on|about|from|with) (.{2,120}))?$/i);
  if (!m || (/^(?:a |the )?test$/i.test(t))) return null;
  const on = (m[1] ?? '').trim();
  return { open: false, on: /^(?:this|that|it|these|those|(?:my|the|this|that|these|those) (?:notes?|files?|pdf|document|doc|page|pages|slides|stuff|picture))$/i.test(on) ? '' : on };
}

/** Reads what his brain wrote. Only questions that make sense survive. */
export function readQuiz(raw, random = Math.random) {
  let v;
  try { v = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)); } catch { return null; }
  const cards = [];
  for (const c of Array.isArray(v?.questions) ? v.questions : []) {
    const q = tidy(c?.q, 260), right = tidy(c?.right, 140);
    const wrong = (Array.isArray(c?.wrong) ? c.wrong : []).map((w) => tidy(w, 140)).filter(Boolean).filter((w, i, all) => !same(w, right) && all.findIndex((x) => same(x, w)) === i).slice(0, 3);
    if (q.length < 6 || !right || wrong.length < 2 || cards.some((x) => same(x.q, q))) continue;
    // He tends to put the right one first, so it gets a random place.
    const options = [...wrong];
    options.splice(Math.floor(random() * (wrong.length + 1)), 0, right);
    cards.push({ q, options, answer: options.indexOf(right), why: tidy(c.why, 280), step: 0, due: 0, seen: 0, missed: 0 });
    if (cards.length === 20) break;
  }
  return cards.length ? { title: tidy(v.title, 48) || 'my notes', cards } : null;
}

const fine = (c) => typeof c?.q === 'string' && Array.isArray(c.options) && c.options.length > 1 && c.options.every((o) => typeof o === 'string') && Number.isInteger(c.answer) && c.answer >= 0 && c.answer < c.options.length;

export class Cards {
  constructor(saved) {
    this.decks = (Array.isArray(saved?.decks) ? saved.decks : []).map((d) => ({
      id: String(d?.id ?? ''), title: String(d?.title ?? 'my notes'), topic: d?.topic ? String(d.topic) : '', paths: Array.isArray(d?.paths) ? d.paths.filter((p) => typeof p === 'string') : [], at: Number(d?.at) || 0,
      cards: (Array.isArray(d?.cards) ? d.cards : []).filter(fine).map((c) => ({ q: c.q, options: c.options, answer: c.answer, why: String(c.why ?? ''), step: Number(c.step) || 0, due: Number(c.due) || 0, seen: Number(c.seen) || 0, missed: Number(c.missed) || 0 })),
    })).filter((d) => d.id && d.cards.length);
    this.last = typeof saved?.last?.q === 'string' ? saved.last : null;
  }

  save() { return { decks: this.decks, last: this.last }; }

  /** New questions. They join the ones that came from the same place. */
  add({ title, cards }, { paths = [], topic = '' }, now = Date.now()) {
    const from = (d) => (topic ? d.topic.toLowerCase() === topic.toLowerCase() : d.paths.length > 0 && d.paths.join('|') === paths.join('|'));
    let deck = this.decks.find(from);
    if (deck) deck.cards = [...deck.cards, ...cards.filter((c) => !deck.cards.some((x) => same(x.q, c.q)))].slice(-MOST);
    else this.decks.unshift(deck = { id: `${now}${Math.floor(Math.random() * 1000)}`, title, topic, paths, cards });
    deck.at = now;
    this.decks = this.decks.sort((a, b) => b.at - a.at).slice(0, DECKS);
    return deck;
  }

  drop(id) { this.decks = this.decks.filter((d) => d.id !== id); }
  find(id) { return this.decks.find((d) => d.id === id) ?? null; }

  /** The deck you probably mean by this. */
  about(words) {
    const w = words.toLowerCase().trim();
    return this.decks.find((d) => d.title.toLowerCase() === w || d.topic.toLowerCase() === w) ?? (w.length > 3 ? this.decks.find((d) => d.title.toLowerCase().includes(w)) ?? null : null);
  }

  /** Seen before and ready to come back. */
  due(now = Date.now(), id = null) {
    return this.decks.filter((d) => !id || d.id === id).flatMap((d) => d.cards).filter((c) => c.seen && c.due <= now).length;
  }

  fresh(id) { return this.find(id)?.cards.filter((c) => !c.seen).length ?? 0; }

  /** What to ask now: first what has to come back, the shakiest ones in front, then new ones. */
  round(id = null, now = Date.now()) {
    const all = this.decks.filter((d) => !id || d.id === id).flatMap((d) => d.cards);
    const back = all.filter((c) => c.seen && c.due <= now).sort((a, b) => a.step - b.step || a.due - b.due), fresh = all.filter((c) => !c.seen);
    const pick = [...back, ...(id || !back.length ? fresh : [])].slice(0, ROUND);
    // Nothing is waiting, but you want to practise anyway.
    return pick.length ? pick : [...all].sort((a, b) => a.due - b.due).slice(0, ROUND);
  }

  /** Your answer. `again` is the second try in the same round, which can't undo a mistake. */
  mark(card, right, again = false, now = Date.now()) {
    if (again) return;
    // Knowing it before it was due says little about knowing it later.
    const early = card.seen > 0 && card.due > now;
    card.seen += 1;
    if (!right) { card.missed += 1; card.step = 0; this.last = { q: card.q, right: card.options[card.answer], at: now }; }
    else if (!early) card.step = Math.min(GAPS.length - 1, card.step + 1);
    if (!right || !early) card.due = morning(now, GAPS[card.step]);
  }

  /** How well you know one, from 0 to 1. */
  known(id) {
    const d = this.find(id);
    return d ? d.cards.reduce((n, c) => n + Math.min(1, c.step / 3), 0) / d.cards.length : 0;
  }

  /** What his brain should know about it while you chat. */
  summary(now = Date.now()) {
    if (!this.decks.length) return '';
    const due = this.due(now), l = this.last;
    return ` you quiz them on: ${this.decks.slice(0, 4).map((d) => d.title).join(', ')}.${due ? ` ${due} question${due > 1 ? 's are' : ' is'} ready to come back.` : ''}${l && now - l.at < 2 * HOUR ? ` the last one they got wrong: "${l.q}" (right answer: ${l.right}).` : ''}`;
  }
}
