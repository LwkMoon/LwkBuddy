// Study buddy: he turns your notes into questions, asks them, and brings back what you got wrong.
// His brain is only used once, to write the questions.
import { Cards, readQuiz, wantsQuiz } from './cards.js';
import { FACES, trouble } from './chat.js';
import { line } from './lines.js';

const { invoke } = window.__TAURI__.core;
const MIN = 60_000;
const PENCIL = { prop: 'note', lookY: 0.7, lid: 0.18, mouth: 'flat', lhx: -14, rhx: 14, lhy: -34, rhy: -34 };
const READY = { prop: 'note', eyes: 'happy', mouth: 'cat', blush: 0.9, lhx: -14, rhx: 14, lhy: -34, rhy: -34, glow: 1 };

/** The others are functions, because they are all made at the same time. */
export function createStudy({ buddy, speech, talk, settings, effects, menu, soul, hands, save }) {
  let cards = new Cards(null), loaded = false, making = '', run = null, going = false;
  const started = Date.now();
  const say = (text) => { speech.say(text, talk.open); speech.slow = true; };
  const keep = () => invoke('store_save', { name: 'study', value: cards.save() }).catch(console.error);
  const plural = (n) => `${n} question${n === 1 ? '' : 's'}`;

  const study = {
    async start() {
      cards = new Cards(await invoke('store_load', { name: 'study' }));
      loaded = true;
      save();
    },

    menu() { return { studying: making ? 'writing...' : run && !run.over ? `${run.i + 1}/${run.list.length}` : cards.due() ? `${cards.due()} due` : '' }; },
    summary() { return cards.summary(); },

    chose(kind) {
      if (kind !== 'study') return false;
      talk.end();
      menu().open('study');
      return true;
    },

    /** "quiz me", "quiz me on the french revolution". His answer, or null for his brain. */
    local(text) {
      const w = wantsQuiz(text);
      if (!w) return null;
      going = false;
      if (w.open) { soon(() => menu().open('study')); return line('studyOpen'); }
      if (w.on) {
        const deck = cards.about(w.on);
        if (deck) { soon(() => begin(deck.id)); return line('quizGo'); }
        return make({ topic: w.on });
      }
      const food = hands().eaten;
      if (food && !cards.decks.some((d) => d.paths.join('|') === food.paths.join('|'))) return make({ paths: food.paths, names: food.names });
      if (!cards.decks.length) return line('quizFeed');
      soon(() => begin(food ? cards.decks.find((d) => d.paths.join('|') === food.paths.join('|'))?.id : null));
      return line('quizGo');
    },

    /** His brain decided to quiz you. */
    tagged({ quiz }) {
      if (typeof quiz !== 'string') return;
      const said = study.local(quiz ? `quiz me on ${quiz}` : 'quiz me');
      // He already said yes in his own words, so only a no is worth hearing.
      if (!going) say(said);
    },

    /** A few times a second. Once a day he mentions what is waiting. */
    tick() {
      const now = Date.now();
      if (!loaded || now - started < 3 * MIN || buddy.world.idle_ms > MIN || settings.quizDay === today()) return;
      const n = cards.due(now);
      if (!n) return;
      settings.quizDay = today();
      save();
      soul().later(line('quizDue', Math.random, { x: plural(n), n: n === 1 ? 'it' : 'them' }), READY, 240);
    },

    pages: {
      study: (_, __, { row, group, note, turn, el, menu: m }) => {
        const food = hands().eaten, has = food && cards.decks.some((d) => d.paths.join('|') === food.paths.join('|')), due = cards.due();
        return ['Study buddy', [
          making ? note(`He is writing questions about ${making}. He will tell you when they are ready.`) : null,
          run && !run.over ? group(row('go', 'Keep going', turn('quiz'), { side: `${run.i + 1}/${run.list.length}`, more: true })) : null,
          due ? group(row('bell', 'What you should practise today', () => begin(null, m), { side: plural(due), more: true })) : null,
          food && !has && !making ? group(row('cap', `Quiz me on ${food.names}`, () => { m.close(); say(make({ paths: food.paths, names: food.names })); })) : null,
          cards.decks.length ? group(...cards.decks.map((d) => {
            const b = row('book', d.title, turn('deck', d.id), { side: plural(d.cards.length), more: true }), bar = el('u');
            bar.style.setProperty('--full', `${Math.round(cards.known(d.id) * 100)}%`);
            b.append(bar);
            return b;
          })) : note('Drop your notes on him, a PDF, a photo of the page or a text file, and say "quiz me". Or just say "quiz me on photosynthesis".'),
          cards.decks.length ? note('The line under each one shows how well you know it.') : null]];
      },

      deck: (_, id, { row, group, note, turn, menu: m }) => {
        const d = cards.find(id);
        if (!d) return ['Gone', [note('He threw this one away.')]];
        const due = cards.due(Date.now(), id), fresh = cards.fresh(id);
        return [d.title, [
          note(`You know ${Math.round(cards.known(id) * 100)}% of it. ${[due && `${due} to repeat`, fresh && `${fresh} new`].filter(Boolean).join(', ') || 'Nothing is waiting, but you can practise anyway'}.`),
          group(row('go', 'Start', () => begin(id, m)),
            making ? null : row('cap', 'Write more questions', () => { m.close(); say(make(d.topic ? { topic: d.topic } : { paths: d.paths, names: d.title }, d)); }, { side: talk.free ? 'uses 1 message' : '' }),
            row('bye', 'Throw it away', turn('drop', id), { more: true }))]];
      },

      drop: (_, id, { row, group, note, menu: m }) => ['Are you sure?', [
        note(`He forgets all questions about "${cards.find(id)?.title}" and how well you knew them. Your own files stay where they are.`),
        group(row('go', 'Yes, throw it away', () => { cards.drop(id); if (run?.id === id) run = null; keep(); save(); m.close(); say(line('quizDropped')); }), row('back', 'No, keep it', () => m.close()))]],

      quiz: (_, __, { el, note, group, row, turn, menu: m }) => {
        if (!run) return ['Quiz', [note('No quiz right now.'), group(row('book', 'Pick one', turn('study')))]];
        if (run.over) {
          const n = run.first, all = run.asked;
          return ['Done', [el('div', { className: 'score' }, el('b', { textContent: `${n}/${all}` }), el('span', { textContent: n === all ? 'all of them. ok. show off.' : n / all >= 0.7 ? 'solid. i barely had to pretend.' : 'they come back tomorrow. so do i.' })),
            group(row('go', 'Another round', () => begin(run.id, m)), row('bye', 'Enough for now', () => m.close()))]];
        }
        const { card, again } = run.list[run.i], done = run.picked !== null;
        const next = el('button', { className: 'next', textContent: run.i + 1 === run.list.length ? 'Finish' : 'Next', onclick: () => { step(); m.refresh(); m.focus('.answer, .group button'); } });
        return [`${run.i + 1} of ${run.list.length}`, [
          el('div', { className: 'question', textContent: `${again ? 'Again: ' : ''}${card.q}` }),
          el('div', { className: 'answers' }, ...card.options.map((o, i) => el('button', {
            className: `answer${done && i === card.answer ? ' right' : done && i === run.picked ? ' wrong' : ''}`, textContent: o, disabled: done, onclick: () => { answer(i); m.refresh(); m.focus('.next'); },
          }))),
          done ? note(`${run.picked === card.answer ? 'Right.' : `It is: ${card.options[card.answer]}.`} ${card.why}`) : null,
          done ? next : null]];
      },
    },
  };

  const today = () => new Date().toLocaleDateString('en-CA');

  /** After he has said something about it. */
  function soon(what) { going = true; setTimeout(() => { if (talk.waiting) return; talk.end(); what(); }, 1300); }

  // ---- Asking ----------------------------------------------------------------

  function begin(id = null, m = menu()) {
    const list = cards.round(id);
    if (!list.length) return m.open('study');
    run = { id, list: list.map((card) => ({ card, again: false })), i: 0, picked: null, first: 0, asked: list.length, over: false };
    m.open('quiz');
  }

  function answer(i) {
    if (!run || run.picked !== null) return;
    const { card, again } = run.list[run.i], right = i === card.answer;
    run.picked = i;
    cards.mark(card, right, again);
    if (!again) soul().quizzed(right);
    if (right && !again) run.first += 1;
    // What you got wrong comes around once more before the end.
    if (!right && !again) run.list.push({ card, again: true });
    keep(); save();
    buddy.feel(right ? FACES.proud : FACES.worried, 4);
    say(line(right ? 'quizRight' : 'quizWrong'));
  }

  function step() {
    run.picked = null;
    run.i += 1;
    if (run.i < run.list.length) return save();
    run.over = true;
    speech.clear();
    if (run.first / run.asked >= 0.8) { effects.add('confetti'); buddy.feel(FACES.laugh, 6); } else buddy.feel(FACES.happy, 5);
    save();
  }

  // ---- Writing the questions ---------------------------------------------------

  /** Returns what he says about it. The questions arrive a little later. */
  function make({ paths = [], names = '', topic = '' }, deck = null) {
    if (making) return line('quizBusy');
    if (talk.signedOut) { soon(() => talk.offer()); return line('needBrain'); }
    if (!talk.spend(2)) return line('tired');
    going = true;
    making = topic || names || 'your notes';
    save();
    buddy.feel(PENCIL, 20);
    write(paths, topic, deck).catch((e) => {
      console.error(e);
      const key = trouble(String(e));
      hands().show({ pose: FACES.worried, text: line(key === 'brainFog' ? 'quizFailed' : key) });
    }).finally(() => { making = ''; save(); if (menu().page === 'study') menu().refresh(); });
    return line('quizMaking', Math.random, { x: making });
  }

  async function write(paths, topic, deck) {
    const extras = paths.length ? (await hands().chew(paths)).blocks : [];
    if (paths.length && !extras.length) return hands().show({ pose: FACES.worried, text: line('quizLost', Math.random, { x: making }) });
    const old = deck?.cards.slice(-40).map((c) => `- ${c.q}`).join('\n');
    const text = `${topic ? `The topic: ${topic}` : 'These are their notes. Write the questions about them.'}${old ? `\n\nThey already have these, so write different ones:\n${old}` : ''}`;
    const quiz = readQuiz(await invoke('study_make', { text, extras, model: talk.brain().model }));
    if (!quiz) return hands().show({ pose: FACES.worried, text: line('quizNothing') });
    const d = cards.add(quiz, { paths, topic });
    keep(); save();
    hands().show({ ring: true, pose: READY, text: `${line('quizReady', Math.random, { x: d.title.toLowerCase(), n: plural(quiz.cards.length) })}\n(poke me to start)`, done: () => { talk.end(); begin(d.id); } });
  }

  return study;
}
