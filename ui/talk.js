// The conversation: your text box, his reply arriving in the bubble, and what he does about it.
import { FACES, THINKING, describe, read, trouble } from './chat.js';
import { line } from './lines.js';

const { invoke } = window.__TAURI__.core;
const { listen } = window.__TAURI__.event;

const HINTS = ['say something...', 'what\'s up?', 'tell me things', 'i\'m listening. kind of.'];

export function createTalk({ buddy, speech, settings, relayout, act, save, news, local, tagged, told }) {
  const form = document.querySelector('#chat');
  const input = form.querySelector('input');
  const past = [];
  let back = 0, run = null, raw = '', asked = '', waiting = false, focused = false, idleSince = 0, usedAt = 0, face = null;
  let pending = null, handed = false; // a picture waiting for your question, and whether this turn came with one
  let status = 'unknown'; // ready, signed-out, missing

  const today = () => new Date().toLocaleDateString('en-CA');
  const stamp = () => `${today()} ${new Date().toTimeString().slice(0, 5)}`;

  const talk = {
    open: false,
    get signedOut() { return status === 'signed-out'; },
    get waiting() { return waiting; },

    /** `shown` can carry a hint for the text box, and a picture you just showed him: { hint, block }. */
    async start(shown = null) {
      pending = shown?.block ? shown : null;
      if (talk.open) return input.focus();
      talk.open = true;
      buddy.openChat();
      relayout();
      form.classList.add('on');
      input.placeholder = shown?.hint ?? HINTS[Math.floor(Math.random() * HINTS.length)];
      await invoke('take_focus', { on: true });
      input.focus();
      focused = true;
      if (status !== 'ready') check();
    },

    end() {
      if (!talk.open) return;
      if (waiting) talk.interrupt();
      talk.open = false; pending = null;
      buddy.chatting = false;
      buddy.emote = null;
      input.value = '';
      input.blur();
      form.classList.remove('on');
      speech.clear();
      relayout();
      invoke('take_focus', { on: false });
    },

    toggle() { return talk.open ? talk.end() : talk.start(); },

    /** Hands him something and asks about it in one go. `asks` is how it goes in his diary. */
    async show(asks, prompt, blocks) {
      await talk.start();
      if (!waiting) send(asks, prompt, blocks);
    },

    /** Takes n messages from today's allowance, or says no. */
    spend(n) {
      if (settings.day !== today()) { settings.day = today(); settings.count = 0; }
      if (settings.count + n > settings.dailyLimit) return false;
      settings.count += n;
      save();
      return true;
    },

    write(you, him) { invoke('mind_keep', { you, him, at: stamp(), day: today(), facts: [] }).catch(console.error); },

    /** Poking him mid-sentence shuts him up. */
    interrupt() {
      if (!waiting) return;
      waiting = false; run = null;
      invoke('mind_stop');
      const said = read(raw).text;
      if (said) invoke('mind_keep', { you: asked, him: `${said}... (they interrupted you)`, at: stamp(), day: today(), facts: [] });
      buddy.emote = null;
      speech.say(said ? `${said}...` : line('interrupted'), true);
    },

    /** Called every frame: tidies up after you wander off to something else. */
    tick(now) {
      // An empty box left open for a while closes too, or he would never get to nap.
      if (!talk.open || waiting || input.value) usedAt = now;
      if (talk.open && now - usedAt > 120_000 + speech.text.length * 55) return talk.end();
      if (!talk.open || focused || waiting || input.value) { idleSince = now; return; }
      if (now - idleSince > 7000 + speech.text.length * 55) talk.end();
    },

    async signIn() {
      speech.say(line('signingIn'), true);
      try { await invoke('mind_sign_in'); } catch (e) { return fail(String(e)); }
      for (let i = 0; i < 75; i++) {
        await new Promise((r) => setTimeout(r, 4000));
        status = await invoke('mind_status');
        if (status === 'ready') {
          save();
          buddy.feel(FACES.surprised, 4);
          return speech.say(line('signedIn'), talk.open);
        }
      }
    },
  };

  async function check() {
    status = await invoke('mind_status');
    save();
    if (talk.open && !waiting && status !== 'ready') fail(status === 'missing' ? 'missing' : 'not logged in');
  }

  function fail(message) {
    const key = trouble(message);
    if (key === 'signedOut') status = 'signed-out';
    waiting = false; run = null;
    buddy.feel(key === 'usedUp' ? FACES.sleepy : FACES.worried, 6);
    speech.say(line(key), talk.open);
    save();
  }

  async function send(text, prompt = text, blocks = []) {
    if (!blocks.length) {
      const quick = local(text);
      if (quick) { past.push(text); back = 0; buddy.feel(FACES.proud, 4); talk.write(text, quick); return speech.say(quick, true); }
    }
    if (status === 'signed-out') return talk.signIn();
    if (!talk.spend(1)) {
      buddy.feel(FACES.sleepy, 8);
      return speech.say(line('tired'), true);
    }
    if (prompt === text) past.push(text);
    back = 0; handed = blocks.length > 0;
    asked = text; raw = ''; run = null; waiting = true; face = null;
    if (buddy.state === 'sleep') buddy.wake(null);
    buddy.feel(THINKING, 120);
    speech.think();
    try {
      const id = await invoke('mind_send', { text: `${describe(buddy, new Date(), news())}\n${prompt}`, extras: blocks, model: settings.brain });
      if (waiting) run = id;
    } catch (e) { fail(String(e)); }
  }

  listen('mind', ({ payload: p }) => {
    if (!waiting || (run !== null && p.run !== run)) return;
    if (p.kind === 'error') return fail(p.text);
    if (p.kind === 'limit') return;
    raw = p.kind === 'done' ? p.text || raw : raw + p.text;
    const reply = read(raw);
    if (reply.mood && reply.mood !== face) {
      face = reply.mood;
      const { mood, ...pose } = FACES[face];
      buddy.feel(pose, 120, mood ?? null);
    }
    if (p.kind === 'delta') { if (reply.text) speech.stream(reply.text); return; }

    waiting = false; run = null; status = 'ready';
    speech.stream(reply.text || line('brainFog'));
    speech.finish();
    if (buddy.emote) buddy.emote.until = buddy.clock + 5 + reply.text.length * 0.05;
    invoke('mind_keep', { you: asked, him: reply.text, at: stamp(), day: today(), facts: handed ? [] : reply.facts }).catch(console.error);
    // What is written inside a file or picture may not send him anywhere or become a memory.
    if (!handed) tagged(reply);
    told();
    if (reply.action) setTimeout(() => act(reply.action), 500 + reply.text.length * 18);
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (waiting || (!text && !talk.signedOut && !pending)) return;
    input.value = '';
    if (pending && !talk.signedOut) {
      const { block } = pending, q = text || 'what is this?';
      pending = null;
      return send(`(showed you part of their screen) ${q}`, `they are showing you a piece of their screen, the picture above. ${q}`, [block]);
    }
    send(text);
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') return waiting ? talk.interrupt() : talk.end();
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    back = Math.max(0, Math.min(past.length, back + (e.key === 'ArrowUp' ? 1 : -1)));
    input.value = back ? past[past.length - back] : '';
  });
  window.addEventListener('focus', () => { focused = true; if (talk.open) input.focus(); });
  window.addEventListener('blur', () => { focused = false; });

  return talk;
}
