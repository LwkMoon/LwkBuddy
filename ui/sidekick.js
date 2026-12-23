// His day job: watching your Claude Code sessions, telling you when they finish,
// and holding up permission requests so you can answer from anywhere.
import { FACES } from './chat.js';
import { REST, drawBuddy, drawLabel } from './draw.js';
import { line } from './lines.js';
import { Work, plain, took } from './work.js';

const { invoke } = window.__TAURI__.core;
const { listen } = window.__TAURI__.event;

const NOTE = { prop: 'note', eyes: 'happy', mouth: 'cat', blush: 0.9, lhx: -14, rhx: 14, lhy: -34, rhy: -34, glow: 1 };

/** `hands` is a function, because the two of them are made at the same time. */
export function createSidekick({ buddy, speech, talk, relayout, save, hands }) {
  const work = new Work();
  const card = document.querySelector('#ask');
  const [who, detail] = ['#who', 'pre'].map((q) => card.querySelector(q));
  const [yes, no, later] = ['#yes', '#no', '#later'].map((q) => card.querySelector(q));
  let showing = null;

  const side = {
    work, card,
    watching: false,
    get asking() { return showing !== null; },

    async start() { side.watching = await invoke('work_watching'); save(); },

    async toggle() {
      const on = !side.watching;
      try {
        await invoke('work_watch', { on });
        side.watching = on;
        announce(on ? 'watching' : 'unwatching');
      } catch (e) {
        console.error(e);
        announce('watchFail');
      }
      save();
    },

    tick() {
      work.sweep();
      if (!talk.waiting) work.settle('lwk'); // you interrupted him, so his own question is over
      refresh();
    },

    /** Up to two mini buddies stand beside him, one for each extra session. */
    drawHelpers(ctx, scale, outfit, clock) {
      const extra = work.active.slice(1);
      extra.slice(0, 2).forEach((s, i) => {
        const x = (i ? 1 : -1) * (46 + 42 / scale), hop = -Math.abs(Math.sin(clock * 3.2 + i * 1.4)) * 5;
        ctx.save();
        ctx.translate(x, 0);
        ctx.save();
        ctx.translate(0, hop);
        ctx.scale(0.34, 0.34);
        drawBuddy(ctx, { ...REST, hat: 1, lid: 0.15, turn: i ? -0.5 : 0.5, glow: 0.3 }, outfit);
        ctx.restore();
        const more = i === 1 && extra.length > 2;
        const name = s.project.length > 11 ? `${s.project.slice(0, 10)}..` : s.project;
        drawLabel(ctx, more ? `+${extra.length - 1} more` : name, scale, -62);
        ctx.restore();
      });
    },
  };

  /** Work news is useful, so it comes through in quiet mode too. It never talks over a chat. */
  function announce(key, fill = {}, extra = '') {
    if (talk.open || showing || hands().busy || hands().looking) return;
    speech.say(line(key, Math.random, fill) + (extra ? `\n${extra}` : ''));
    speech.slow = true;
  }

  function react(r) {
    if (!r) return;
    const p = r.project;
    if (r.type === 'start') { if (!buddy.quiet && !buddy.guard && Math.random() < 0.6) announce('workStart', { p }); }
    if (r.type === 'question') { attend(); buddy.feel(FACES.surprised, 9); announce('workQuestion', { p }); }
    if (r.type === 'failed') { buddy.feel(r.limit ? FACES.sleepy : FACES.worried, 8); announce(r.limit ? 'workLimit' : 'workFailed', { p }); }
    if (r.type === 'done') {
      if (hands().worked(r)) return; // Focus time. He'll tell you after.
      // Quick jobs: he may run up to the notch and knock on it instead.
      if (r.long) attend(); else if (buddy.visit(3)) return announce('workDone', { p, t: took(r.ms) }, r.message);
      buddy.feel(NOTE, 14);
      announce(r.long ? 'workLong' : 'workDone', { p, t: took(r.ms) }, r.message);
    }
  }

  /** Runs over to your cursor, unless he was told to stay or is busy with something. */
  function attend() {
    if (!buddy.stay && !buddy.guard && !talk.open && !showing && !buddy.drive && ['idle', 'walk', 'peek'].includes(buddy.state)) buddy.call(true);
  }

  function refresh() {
    buddy.working = work.active.length;
    const next = work.asks[0] ?? null;
    if (next?.id === showing) return;
    showing = next?.id ?? null;
    buddy.holdUp(showing !== null);
    card.classList.toggle('on', showing !== null);
    if (next) {
      later.hidden = !!next.mine;
      who.textContent = next.mine ? `can i do this? (${next.tool})` : `${next.project} wants to use ${next.tool}${work.asks.length > 1 ? ` (+${work.asks.length - 1} more)` : ''}`;
      detail.textContent = next.detail;
      detail.scrollTop = 0;
      // A short pause, so a click meant for something else can't answer by accident.
      yes.disabled = no.disabled = true;
      const id = next.id;
      setTimeout(() => { if (showing === id) yes.disabled = no.disabled = false; }, 700);
    }
    relayout();
  }

  function answer(allow) {
    if (showing === null) return;
    if (work.asks.find((a) => a.id === showing)?.mine) invoke('mind_permit', { id: Number(showing.slice(5)), allow });
    else invoke('work_answer', { id: showing, allow });
    work.answered(showing);
    refresh();
    buddy.feel(allow ? FACES.happy : FACES.smug, 3);
    announce(allow ? 'allowed' : 'denied');
  }

  // Clicking a button leaves the keyboard in the text box, so you can go on typing.
  for (const b of [yes, no, later]) b.addEventListener('mousedown', (e) => e.preventDefault());
  yes.addEventListener('click', (e) => { if (e.isTrusted) answer(true); });
  no.addEventListener('click', (e) => { if (e.isTrusted) answer(false); });
  // Closes his side, so Claude Code asks in its own way.
  later.addEventListener('click', () => { invoke('work_answer', { id: showing, allow: null }); work.answered(showing); refresh(); });

  listen('work', ({ payload }) => { const r = work.hear(payload); refresh(); react(r); });
  // His own brain, when you let him do things here but want to be asked.
  listen('permit', ({ payload: p }) => { work.asks.push({ id: `mine-${p.id}`, mine: true, tool: p.tool, detail: plain(p.detail), session: 'lwk', project: 'lwk' }); refresh(); });
  listen('permit-gone', ({ payload }) => { work.answered(`mine-${payload}`); refresh(); });
  listen('work-answered', ({ payload }) => { work.answered(payload); refresh(); });

  return side;
}
