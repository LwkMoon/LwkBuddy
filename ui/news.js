// News about himself: he looks for a newer version now and then, and only changes when you say yes.
import { FACES } from './chat.js';
import { line } from './lines.js';

const { invoke } = window.__TAURI__.core;
const { listen } = window.__TAURI__.event;
const HOUR = 3_600_000;
const LETTER = { prop: 'postcard', eyes: 'happy', mouth: 'cat', blush: 0.9, lhx: -14, rhx: 14, lhy: -34, rhy: -34, glow: 1 };

export function createNews({ buddy, speech, talk, settings, menu, hands, save }) {
  let mine = '', news = null, lookedAt = Date.now() - 12 * HOUR + 90_000, busy = '';
  const say = (text) => { speech.say(text, talk.open); speech.slow = true; };

  async function look(asked = false) {
    lookedAt = Date.now();
    try { news = await invoke('news_look'); } catch (e) { console.error(e); if (asked) say(line('offline')); return; }
    save();
    if (asked) { menu().refresh(); return news ? menu().open('news') : say(line('newsNone')); }
    if (!news || settings.newsTold === news.version) return;
    settings.newsTold = news.version;
    save();
    hands().show({ pose: LETTER, text: `${line('newsNew', Math.random, { x: news.version })}\n(poke me to see what's new)`, done: () => { talk.end(); menu().open('news'); } });
  }

  async function move() {
    if (busy) return;
    busy = '0%';
    menu().refresh();
    say(line('newsGo'));
    try { await invoke('news_get'); } catch (e) { console.error(e); buddy.feel(FACES.worried, 6); say(line('newsFail')); }
    busy = '';
    menu().refresh();
  }
  listen('news', ({ payload }) => { if (busy && busy !== `${payload}%`) { busy = `${payload}%`; menu().refresh(); } });

  return {
    async start() {
      mine = await invoke('version') ?? '';
      const was = settings.version;
      if (!mine || was === mine) return;
      settings.version = mine;
      save();
      if (was) hands().show({ party: true, pose: { ...FACES.proud, prop: 'star', lhx: -14, rhx: 14, lhy: -34, rhy: -34 }, text: line('newsDone', Math.random, { x: mine }) });
    },

    menu() { return { version: mine, news: news?.version ?? '', updates: settings.updates !== false }; },

    chose(kind) {
      if (kind === 'updates') settings.updates = settings.updates === false;
      else if (kind === 'version') look(true);
      else return false;
      save();
      return true;
    },

    tick() { if (settings.updates !== false && !buddy.quiet && Date.now() - lookedAt > 12 * HOUR) look().catch(console.error); },

    pages: {
      news: (_, __, { group, row, note, el, menu: m }) => (news
        ? [`Version ${news.version}`, [
          news.notes.length ? el('ul', {}, ...news.notes.map((n) => el('li', { textContent: n }))) : note('A newer version of him is out.'),
          group(row('go', busy ? 'Getting it...' : 'Update now', move, { side: busy || `${(news.size / 1e6).toFixed(1)} MB` }), busy ? null : row('back', 'Later', () => m.close())),
          note('He leaves for a few seconds and comes back as the new one. Everything he knows stays.')]]
        : ['Up to date', [note(`This is version ${mine}, the newest one.`)]]),
    },
  };
}
