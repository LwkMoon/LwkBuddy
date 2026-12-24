// The conversation: your text box, his reply arriving in the bubble, and what he does about it.
import { FACES, THINKING, describe, read, trouble } from './chat.js';
import { line } from './lines.js';
import { DONE } from './skills.js';

const { invoke } = window.__TAURI__.core;
const { listen } = window.__TAURI__.event;

const HINTS = ['say something...', 'what\'s up?', 'tell me things', 'i\'m listening. kind of.'];

export function createTalk({ buddy, speech, settings, relayout, act, save, news, secret, local, tagged, told, asking, offer }) {
  const form = document.querySelector('#chat');
  const input = form.querySelector('input');
  const past = [];
  let back = 0, run = null, raw = '', asked = '', waiting = false, focused = false, idleSince = 0, usedAt = 0, face = null;
  let pending = null, handed = false; // a picture waiting for your question, and whether this turn came with one
  let status = 'unknown'; // ready, signed-out, missing
  let has = { claude: true, free: false }, left = null, leftAt = 0, joining = false; // the brains on this PC, and today's free messages
  let heardAt = 0, nudged = 0, last = null, retried = false, tool = false, touched = false; // for when his brain is slow or stuck

  const today = () => new Date().toLocaleDateString('en-CA');
  const stamp = () => `${today()} ${new Date().toTimeString().slice(0, 5)}`;

  const free = () => settings.mind === 'free';
  const brain = () => (free() ? { model: 'free', access: 'none' } : { model: settings.brain, access: settings.access });

  const talk = {
    open: false,
    /** He has no brain to chat with right now. Everything else still works. */
    get signedOut() { return status === 'signed-out' || status === 'missing'; },
    get free() { return free(); },
    /** What he may use of this PC with the brain he has now. */
    get access() { return brain().access; },
    brain,
    menu() { return { signedOut: talk.signedOut, free: free(), freeKey: has.free, claude: has.claude, joining, left: left ? `${left.left} of ${left.of} free messages left today.` : '' }; },

    /** Finds out what there is to think with, without waking anything. */
    async wakeUp() {
      has = await invoke('mind_brains') ?? has;
      if (!free() && !has.claude && has.free) settings.mind = 'free';
      if (free() ? !has.free : !has.claude) status = 'missing';
      save();
    },

    /** Shows him the ways to get a brain. */
    async offer() {
      talk.end();
      has = await invoke('mind_brains') ?? has;
      offer();
      speech.say(line('needBrain'));
      speech.slow = true;
    },

    /** Thinks with this one from now on. */
    use(mind) {
      if (waiting) talk.interrupt();
      settings.mind = mind;
      status = 'unknown';
      invoke('mind_reset');
      save();
    },

    async pickClaude() {
      talk.use('claude');
      status = await invoke('mind_status', brain());
      save();
      if (status === 'missing') return speech.say(line('noClaude'));
      if (status === 'signed-out') return talk.signIn();
      speech.say(line('claudeOn'));
    },

    async pickFree() {
      if (has.free) { talk.use('free'); status = 'ready'; talk.recount(true); return speech.say(line('freeOn')); }
      joining = true; save();
      speech.say(line('freeGoing'), true);
      const mine = pickedFree += 1;
      try { await invoke('free_sign_in'); } catch (e) {
        if (mine !== pickedFree) return; // you clicked again, so there is a newer page open
        joining = false; save();
        console.error(e);
        buddy.feel(FACES.worried, 5);
        return speech.say(line(String(e) === 'cancelled' ? 'freeNo' : String(e) === 'offline' ? 'offline' : 'freeFail'), talk.open);
      }
      joining = false; has.free = true;
      talk.use('free');
      status = 'ready';
      buddy.feel(FACES.surprised, 4);
      speech.say(line('signedIn'), talk.open);
      talk.recount(true);
    },

    async dropFree() {
      await invoke('free_forget');
      has.free = false; left = null;
      if (free()) { talk.use('claude'); if (!has.claude) status = 'missing'; }
      save();
      speech.say(line('freeDropped'));
    },

    /** How many free messages are left today. */
    async recount(now = false) {
      if (!free() || !has.free || (!now && Date.now() - leftAt < 60_000)) return;
      leftAt = Date.now();
      left = await invoke('free_left') ?? left;
      save();
    },

    get waiting() { return waiting; },

    /** `shown` can carry a hint for the text box, and a picture you just showed him: { hint, block }. */
    async start(shown = null, quietly = false) {
      pending = shown?.block ? shown : null;
      if (talk.open) return quietly ? null : input.focus();
      talk.open = true;
      buddy.openChat();
      relayout();
      form.classList.add('on');
      const spoken = settings.talkKey === 'rctrl' && Math.random() < 0.3 && 'or hold right ctrl and say it';
      input.placeholder = shown?.hint ?? (spoken || HINTS[Math.floor(Math.random() * HINTS.length)]);
      // When you talk out loud, whatever you were typing in keeps the keyboard.
      if (!quietly) {
        await invoke('take_focus', { on: true });
        input.focus();
        focused = true;
      }
      // Waking up takes a while, so he starts before you finish typing.
      if (!talk.signedOut) invoke('mind_wake', brain()).catch(console.error);
      if (status !== 'ready') check();
    },

    end() {
      if (!talk.open) return;
      if (buddy.listening) invoke('ears_close', { forget: true });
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

    /** Something you said out loud. Shows what he heard for a moment, then answers it. */
    async heard(text) {
      await talk.start(null, true);
      if (!talk.open || waiting) return;
      input.value = text;
      speech.think();
      await new Promise((r) => setTimeout(r, 700));
      if (!talk.open || waiting || input.value !== text) return; // you are fixing it yourself
      input.value = '';
      const block = pending?.block;
      pending = null;
      send(text, `(they said this out loud, and simple software wrote it down, so some words may be wrong. go by what they probably meant.) ${text}`, block ? [block] : []);
    },

    /** Hands him something and asks about it in one go. `asks` is how it goes in his diary. */
    async show(asks, prompt, blocks, hint = null) {
      await talk.start(hint && { hint });
      if (!waiting) send(asks, prompt, blocks);
    },

    /** Takes n messages from today's allowance, or says no. */
    spend(n) {
      if (free()) return true; // they keep count themselves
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
      if (waiting) watch();
      // An empty box left open for a while closes too, or he would never get to nap.
      if (!talk.open || waiting || input.value) usedAt = now;
      if (talk.open && now - usedAt > 120_000 + speech.text.length * 55) return talk.end();
      if (!talk.open || focused || waiting || input.value) { idleSince = now; return; }
      if (now - idleSince > 7000 + speech.text.length * 55) talk.end();
    },

    async signIn() {
      if (free()) talk.use('claude');
      speech.say(line('signingIn'), true);
      try { await invoke('mind_sign_in'); } catch (e) { return fail(String(e)); }
      for (let i = 0; i < 75; i++) {
        await new Promise((r) => setTimeout(r, 4000));
        status = await invoke('mind_status', brain());
        if (free()) return; // you picked the other one meanwhile
        if (status === 'ready') {
          save();
          await invoke('mind_reset'); // so he notices
          invoke('mind_wake', brain()).catch(console.error);
          buddy.feel(FACES.surprised, 4);
          return speech.say(line('signedIn'), talk.open);
        }
      }
    },
  };

  let pickedFree = 0;

  async function check() {
    status = await invoke('mind_status', brain());
    save();
    if (talk.open && !waiting && (status === 'missing' || status === 'signed-out')) fail(status === 'missing' ? 'missing' : 'not logged in');
  }

  function fail(message) {
    const key = trouble(message);
    if (key === 'signedOut') status = 'signed-out';
    if (key === 'freeOut') { status = 'missing'; has.free = false; }
    if (waiting) giveBack();
    waiting = false; run = null;
    buddy.feel(['usedUp', 'freeUsed'].includes(key) ? FACES.sleepy : FACES.worried, 6);
    speech.say(line(key), talk.open);
    save();
  }

  /** An answer that never came costs you nothing, and you don't have to type it again. */
  function giveBack() {
    if (!free()) settings.count = Math.max(0, settings.count - 1);
    if (last && !last.blocks.length && !input.value) input.value = last.text;
  }

  /** He never thinks forever: he says it is slow, and in the end he gives up. */
  function watch() {
    if (asking()) heardAt = Date.now(); // he is waiting for you, not the other way round
    const quiet = (Date.now() - heardAt) / 1000;
    if (!read(raw).text && !tool) {
      if (nudged < 1 && quiet > 10) { nudged = 1; speech.meanwhile(line('slowBrain')); }
      if (nudged < 2 && quiet > 40) { nudged = 2; speech.meanwhile(line('slowerBrain')); }
    }
    if (quiet < (tool ? 300 : 90)) return;
    invoke('mind_reset');
    fail('stuck');
  }

  /** Before he asks you to sign in, he checks whether that is really the problem. */
  async function problem(message) {
    const key = trouble(message);
    if (retried || raw || !['signedOut', 'brainFog'].includes(key)) return fail(message);
    retried = true;
    const mine = last;
    if (key === 'signedOut') {
      const now = await invoke('mind_status', brain());
      if (!waiting || mine !== last) return;
      if (now === 'signed-out' || now === 'missing') return fail(now === 'missing' ? now : 'not logged in');
    }
    await invoke('mind_reset');
    if (waiting && mine === last) ask();
  }

  async function ask() {
    const mine = last;
    run = null; raw = ''; tool = false; touched = false; heardAt = Date.now();
    try {
      const id = await invoke('mind_send', { text: mine.prompt, extras: mine.blocks, ...brain() });
      if (waiting && mine === last) run = id; else if (!waiting) invoke('mind_stop');
    } catch (e) { if (waiting && mine === last) fail(String(e)); }
  }

  async function send(text, prompt = text, blocks = []) {
    if (!blocks.length) {
      // A secret stays one: not in the chat history, and his brain never hears it.
      const psst = secret(text);
      if (psst) { back = 0; return speech.say(psst, talk.open); }
      let quick = local(text);
      if (quick?.then) {
        speech.think();
        quick = await quick.catch((e) => { console.error(e); return null; });
        if (waiting) return;
        if (quick === DONE || (quick && !talk.open)) { past.push(text); if (quick !== DONE) speech.say(quick); else if (!speech.slow) speech.clear(); return; }
      }
      if (quick) { past.push(text); back = 0; buddy.feel(FACES.proud, 4); talk.write(text, quick); return speech.say(quick, true); }
    }
    if (talk.signedOut) return talk.offer();
    if (!talk.spend(1)) {
      buddy.feel(FACES.sleepy, 8);
      return speech.say(line('tired'), true);
    }
    if (!blocks.length) past.push(text);
    back = 0; handed = blocks.length > 0;
    asked = text; raw = ''; run = null; waiting = true; face = null;
    if (buddy.state === 'sleep') buddy.wake(null);
    buddy.feel(THINKING, 120);
    speech.think();
    last = { text, prompt: `${describe(buddy, new Date(), news())}\n${prompt}`, blocks };
    nudged = 0; retried = false;
    ask();
  }

  listen('mind', ({ payload: p }) => {
    if (!waiting || (run !== null && p.run !== run)) return;
    heardAt = Date.now();
    if (p.kind === 'error') return problem(p.text);
    if (p.kind === 'limit') return;
    if (p.kind === 'step') {
      const [, kind, x] = p.text.match(/^(\w+) ?(.*)$/s);
      raw = ''; tool = true; touched = true;
      return speech.meanwhile(line(`step_${kind}`, Math.random, { x: x || 'something' }));
    }
    tool = false;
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
    invoke('mind_keep', { you: asked, him: reply.text, at: stamp(), day: today(), facts: handed || touched ? [] : reply.facts }).catch(console.error);
    // What is written inside a file or picture may not send him anywhere or become a memory.
    if (!handed) tagged(touched ? { ...reply, trip: null } : reply);
    told();
    if (reply.action) setTimeout(() => act(reply.action), 500 + reply.text.length * 18);
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (waiting || (!text && !talk.signedOut && !pending)) return;
    if (!text && talk.signedOut) return talk.offer();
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
