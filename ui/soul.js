// His life of his own: dreams and the diary, the weather, his plant, outfits, music, games and small worries.
import { FACES } from './chat.js';
import { play, round, breath, Ears } from './games.js';
import { Life, Stamina, WARDROBE, opens, readDream, special } from './life.js';
import { line } from './lines.js';
import { scrapbook } from './scrapbook.js';
import { ask, dress, findCity, lookOutside, report } from './weather.js';
import { took } from './work.js';

const { invoke } = window.__TAURI__.core;
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const GIFT = { prop: 'star', eyes: 'happy', mouth: 'laugh', blush: 1, lhx: -14, rhx: 14, lhy: -34, rhy: -34, glow: 1 };
const DREAM_COST = 3;

/** `hands` and `sidekick` are functions, because they are all made at the same time. */
export function createSoul({ buddy, speech, talk, settings, effects, hands, sidekick, save, wear }) {
  const started = Date.now(), ears = new Ears(), stamina = new Stamina();
  let life = new Life(null), diary = [], loaded = false, wakes = false;
  let sky = null, skyAt = 0, skyTry = 0, showSky = 0;
  let health = null, healthAt = 0, lowTold = false;
  let soon = [], lastSoft = started, lastTick = started, before = { ...buddy.today };
  let dreaming = false, breathWords = '', musicTold = 0, askedCode = 0;

  const keep = () => invoke('store_save', { name: 'life', value: life.save() }).catch(console.error);
  const face = (name, seconds = 5) => buddy.feel(FACES[name], seconds);
  const say = (text) => { speech.say(text, talk.open); speech.slow = true; };
  /** Something small to mention when there is a quiet moment. Forgotten if none comes in time. */
  const later = (text, pose, minutes = 60) => soon.push({ text, pose, until: Date.now() + minutes * MIN });

  const soul = {
    get life() { return life; },
    get busy() { return buddy.breathing !== null; },
    get ready() { return loaded; },

    async start() {
      const [l, d, w] = await Promise.all([invoke('store_load', { name: 'life' }), invoke('store_load', { name: 'diary' }), invoke('wakes_with_windows')]);
      life = new Life(l);
      if (!l) {
        // You two already talked before he started keeping count.
        const past = await invoke('mind_past');
        if (past?.chats) { life.count('chats', past.chats); if (/^\d{4}-\d\d-\d\d$/.test(past.since)) life.born = past.since; }
      }
      diary = Array.isArray(d) ? d.filter((p) => typeof p?.day === 'string' && typeof p.entry === 'string') : [];
      wakes = !!w;
      loaded = true;
      save();
    },

    menu() {
      return {
        outfits: life.wardrobe(), plant: life.plantLine,
        sky: sky && settings.city ? `Outside: ${sky.temp}\u00b0 and ${sky.words}` : 'Weather: tell him "my city is ..."',
        music: !!settings.music, mumble: !!settings.mumble, wakes,
      };
    },

    /** One line about him, for the top of his menu. */
    about() {
      const n = life.stats.days;
      return `${n > 1 ? `day ${n} together` : 'we just met'}${life.stats.streak > 2 ? `, ${life.stats.streak} in a row` : ''}. ${buddy.state === 'sleep' ? 'shh.' : dreaming ? 'dreaming.' : buddy.music ? 'nice song.' : buddy.guard ? 'on guard.' : 'what.'}`;
    },

    /** Something small to mention when there is a quiet moment. */
    later,
    keep,
    heard(song) { life.count('songs'); life.heard(song); keep(); },
    /** The first try at a quiz question. */
    quizzed(right) { life.tally('asked'); if (right) life.tally('right'); keep(); },

    /** Something his brain decided to do. He already said something about it himself. */
    perform(type) { game({ type }); },

    chose(kind, value) {
      if (kind === 'play') {
        if (value === 'rps') talk.start({ hint: 'rock, paper or scissors?' });
        else { const said = game({ type: value }); if (said) say(said); }
      } else if (kind === 'secret') { askedCode = Date.now(); talk.start({ hint: 'what\'s the code?' }); }
      else if (kind === 'scrapbook') say(open());
      else if (kind === 'dance') { settings.music = !settings.music; if (settings.music) say(line('music')); }
      else if (kind === 'mumble') { settings.mumble = !settings.mumble; say(line(settings.mumble ? 'mumbleOn' : 'mumbleOff')); }
      else if (kind === 'wakes') wake(!wakes);
      else if (kind === 'quit') { talk.end(); buddy.settle(); buddy.feel({ eyes: 'happy', mouth: 'cat', blush: 0.9, rhx: 46, rhy: -74, tilt: 0.1 }, 9); speech.say(line('goodnight'), true); keep(); }
      else return false;
      save();
      return true;
    },

    /** A code for one of the outfits you can't earn. Null when this was not about that. */
    secret(text) {
      const guess = Date.now() - askedCode < 2 * MIN && text.trim().split(/\s+/).length < 4;
      askedCode = 0;
      const id = opens(text);
      if (id) {
        const first = life.unlock(id);
        if (first) { keep(); effects.add('confetti'); }
        wear(id); save();
        buddy.feel(first ? GIFT : FACES.proud, 7);
        if (!first) return line(id);
        return id === 'special' ? line('unlocked') : line('codeYes', Math.random, { x: WARDROBE.find((w) => w.id === id).name.toLowerCase() });
      }
      if (!guess) return null;
      askedCode = Date.now();
      face('smug');
      return line('codeNo');
    },

    /** Things he can answer or do without his brain. Null when it was something else. */
    local(text) {
      const g = play(text);
      if (g) return game(g);
      const w = ask(text);
      if (w) return weather(w);
      const t = text.trim().toLowerCase().replace(/[?.!]+$/, '');
      if (/^(?:open |show me )?(?:your |the )?(?:diary|scrapbook)$/.test(t)) return open();
      if (/^(?:how(?:'?s| is) )?(?:the |your )?plant(?: doing)?$/.test(t)) return life.plantLine.toLowerCase();
      if (/^(?:battery|disk space|pc health|how(?:'?s| is) (?:the |my )?(?:pc|computer|laptop|battery))$/.test(t) && health) return doctor();
      return null;
    },

    /** Something new he thought of, if there is anything left. */
    idea() { const said = life.idea(); if (said) keep(); return said; },

    summary() { return life.summary() + (sky && settings.city ? ` outside: ${report(sky, settings.city.name)}` : ''); },
    forecast() { return sky && settings.city ? report(sky, settings.city.name) : ''; },

    // Told about things as they happen.
    chatted() { life.count('chats'); keep(); },
    worked() { life.count('works'); keep(); },
    travelled() { life.count('trips'); keep(); },
    fed(n) { life.count('meals', n); keep(); },
    /** Focus time ended. Returns something to add to what he says about it. */
    focused(minutes) {
      const what = life.water(minutes);
      keep(); save();
      if (what === 'bloom') { effects.add('confetti'); return `\n${line('bloom', Math.random, { x: life.plant.kind })}`; }
      return what === 'grew' ? `\n${line('grew', Math.random, { x: life.stage })}` : '';
    },

    found(seconds) {
      const g = life.games, best = !g.best || seconds < g.best;
      g.found += 1; life.tally('found'); if (best) g.best = seconds;
      keep();
      face(best ? 'surprised' : 'laugh');
      say(line(best && g.found > 1 ? 'hideBest' : 'hideFound', Math.random, { x: String(seconds) }));
    },
    hidden() { life.games.hid += 1; keep(); face('smug', 6); say(line('hideWon')); },

    /** What to draw around him. */
    get plant() { return life.plant && (buddy.guard || buddy.state === 'home') ? { kind: life.plant.kind, grown: life.growth, thirsty: life.thirsty() } : null; },
    get dream() {
      if (buddy.state !== 'sleep') return null;
      if (dreaming) return ['cloud', 'moon', 'star'];
      return life.dream && Date.now() - life.dream.at < 14 * HOUR ? life.dream.pictures : null;
    },

    /** A few times a second. */
    async tick() {
      if (!loaded) return;
      const now = Date.now(), idle = buddy.world.idle_ms, here = idle < MIN, dt = Math.min(2, (now - lastTick) / 1000);
      lastTick = now;
      if (here && life.seen(now)) {
        const day = special(now, life.born);
        if (day) later(line(day), GIFT, 600);
        else if (life.thirsty(now)) later(line('thirsty'), FACES.worried, 300);
        keep();
      }
      count();
      breathing();
      if (settings.music) {
        const had = buddy.music;
        buddy.music = ears.hear(await invoke('hear', { on: true }) ?? 0, dt);
        if (buddy.music && !had && buddy.state === 'idle' && !buddy.lively && !buddy.guard && !buddy.hiding) buddy.dance(7);
        if (buddy.music && now - musicTold > 45 * MIN) { musicTold = now; later(line('music'), { eyes: 'happy', mouth: 'cat' }, 2); }
      } else if (buddy.music || ears.heard) { buddy.music = false; ears.heard = 0; ears.playing = false; invoke('hear', { on: false }); }
      outside(now, here);
      if (now - healthAt > 2 * MIN) { healthAt = now; health = await invoke('health'); worry(now); }
      const long = stamina.tick(now, idle);
      if (long) later(line('break', Math.random, { x: took(long * MIN).replace(' 0s', '') }), { mouth: 'yawn', eyes: 'shut', lhx: -20, lhy: -58 }, 40);
      if (buddy.state === 'sleep' && idle > 5 * MIN) sleepDeep(now);
      if (here) mention(now);
    },
  };

  // ---- Counting what you do together -----------------------------------------

  function count() {
    let any = false;
    for (const k of ['pokes', 'pets', 'throws']) {
      const more = buddy.today[k] - before[k];
      if (more > 0) { life.count(k, more); any = true; }
    }
    if (any) { before = { ...buddy.today }; keep(); }
    const things = life.furnished();
    if (things.length) { keep(); later(line('furnished', Math.random, { x: things.map((t) => t.name.toLowerCase()).join(', ') }), GIFT, 600); }
    for (const w of life.earned()) {
      keep(); save();
      const did = { cat: 'petted me 40 times', ghost: 'threw me 25 times', frog: 'sent me on 3 trips', bee: 'finished 15 jobs', stars: 'focused for 5 hours', royal: 'came back 7 days in a row', snow: 'showed up in winter' }[w.id];
      hands().show({ ring: true, party: true, pose: GIFT, text: `${line('earned', Math.random, { x: w.name.toLowerCase(), y: did })}\n(poke me and i'll put it on)`, done: () => wear(w.id) });
    }
  }

  // ---- Small things to mention -----------------------------------------------

  const free = () => !buddy.meeting && !buddy.quiet && !buddy.guard && !buddy.hiding && !soul.busy && !talk.open && !speech.active && !hands().busy && !hands().looking
    && !sidekick().asking && ['idle', 'walk', 'peek'].includes(buddy.state);

  function mention(now) {
    soon = soon.filter((s) => s.until > now);
    if (now - started < 25_000 || now - lastSoft < 75_000 || !free()) return;
    const d = life.dream;
    if (d && !d.told) {
      d.told = true; keep();
      if (now - d.at < 20 * HOUR) { lastSoft = now; face('sleepy', 9); return say(line('dreamt', Math.random, { x: d.text })); }
    }
    const s = soon.shift();
    if (!s) return;
    lastSoft = now;
    buddy.feel(s.pose, 7);
    say(s.text);
  }

  function worry(now) {
    if (!health) return;
    if (health.plugged || health.battery === null || health.battery > 25) lowTold = false;
    else if (health.battery <= 15 && !lowTold && !talk.open && !hands().busy) {
      lowTold = true; // Useful enough for quiet mode too.
      face('worried', 9);
      say(line('battery', Math.random, { x: String(health.battery) }));
    }
    if (health.free_gb < 3 && now - (settings.diskTold ?? 0) > 3 * DAY) {
      settings.diskTold = now; save();
      later(line('disk', Math.random, { x: String(health.free_gb) }), FACES.worried, 300);
    }
  }

  function doctor() {
    const power = health.battery === null ? '' : `${health.battery}% battery${health.plugged ? ', plugged in' : ''}. `;
    return `${power}${health.free_gb} gb free out of ${Math.round(health.total_gb)}. ${health.free_gb < 5 ? 'that\'s tight. like my hoodie.' : 'you\'re fine.'}`;
  }

  async function wake(on) {
    if (await invoke('wake_with_windows', { on })) { wakes = on; say(line(on ? 'autoOn' : 'autoOff')); } else say(line('autoFail'));
    save();
  }

  function open() {
    invoke('scrapbook_open', { page: scrapbook(life, diary) }).catch(console.error);
    face('shy');
    return line('scrapbook');
  }

  // ---- Dreams ----------------------------------------------------------------

  async function sleepDeep(now) {
    if (dreaming || talk.signedOut || talk.waiting || !life.sleepy(now)) return;
    life.tried = now;
    if (!talk.spend(DREAM_COST)) return;
    dreaming = true;
    try {
      const date = new Date(now - 5 * HOUR).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
      const notes = `Your notes about ${date}:${life.summary(now)}${hands().dayNote()}`;
      const raw = await invoke('dream', { notes, chats: Math.min(40, Math.max(6, life.fresh)), model: talk.free ? 'free' : settings.brain === 'opus' ? 'sonnet' : settings.brain });
      const d = readDream(raw), page = life.dreamed(d, now);
      if (page) { diary = [...diary, page].slice(-400); invoke('store_save', { name: 'diary', value: diary }).catch(console.error); }
      if (d?.memory.length) await invoke('memory_tidy', { facts: d.memory });
      keep();
    } catch (e) { console.error(e); } // A dreamless night. He tries again later.
    dreaming = false;
  }

  // ---- The weather -----------------------------------------------------------

  function outside(now, here) {
    if (settings.city && here && now - skyAt > 40 * MIN && now - skyTry > 5 * MIN) { skyTry = now; look().catch(console.error); }
    if (!sky) return;
    const wet = ['rain', 'storm', 'snow'].includes(sky.kind);
    // A short show now and then. Constant rain would only waste battery.
    if (wet && now - showSky > 6 * MIN && free()) showSky = now;
    const on = wet && now - showSky < 20_000 && buddy.state === 'idle' && !buddy.guard && !buddy.lively;
    const worn = dress(sky);
    buddy.sky = { ...worn, umbrella: worn.umbrella && on && !speech.active };
    if (on && !talk.open) effects.add(sky.kind === 'snow' ? 'flakes' : 'rain');
  }

  async function look() {
    const was = sky?.kind;
    sky = await lookOutside(settings.city);
    if (!sky) return;
    skyAt = Date.now();
    if (sky.kind !== was) {
      const key = { rain: 'rain', storm: 'storm', snow: 'snowing' }[sky.kind];
      if (key) { showSky = 0; later(line(key), FACES[key === 'storm' ? 'worried' : 'proud'], 30); }
    }
    save();
  }

  function weather(w) {
    if (w.off) { settings.city = null; sky = null; buddy.sky = {}; save(); return line('cityOff'); }
    if (w.city) {
      findCity(w.city).then(async (city) => {
        if (!city) return say(line('cityLost', Math.random, { x: w.city.toLowerCase() }));
        settings.city = city; sky = null;
        await look();
        say(line('cityFound', Math.random, { x: report(sky, city.name) }));
        save();
      }).catch((e) => { console.error(e); say(line('skyLost')); });
      return line('cityFinding');
    }
    if (!settings.city) return line('cityNone');
    return sky ? report(sky, settings.city.name) : line('skyLost');
  }

  // ---- Games -----------------------------------------------------------------

  function game(g) {
    if (g.type === 'hide') {
      setTimeout(() => {
        if (talk.waiting) return;
        talk.end();
        speech.clear();
        if (!buddy.hide()) say(line('hideBusy'));
      }, 2600);
      return line('hideStart');
    }
    if (g.type === 'breathe') {
      setTimeout(() => { if (talk.waiting) return; talk.end(); if (!sidekick().asking && !hands().busy) buddy.breathe(); }, 2200);
      return line('breatheStart');
    }
    if (g.type === 'dance') { setTimeout(() => { if (talk.waiting) return; talk.end(); buddy.dance(12); }, 1500); return line('dance'); }
    if (g.type === 'coin') return line('coin', Math.random, { x: Math.random() < 0.5 ? 'heads' : 'tails' });
    if (g.type === 'dice') return line('dice', Math.random, { x: String(1 + Math.floor(Math.random() * g.sides)), n: String(g.sides) });
    if (g.type !== 'rps') return null;
    if (!g.hand) return line('rpsAsk');
    const { his, result } = round(g.hand);
    life.games[result] += 1; keep();
    return line({ win: 'rpsWin', lose: 'rpsLose', draw: 'rpsDraw' }[result], Math.random, { x: his, s: `${life.games.win} to ${life.games.lose}` });
  }

  function breathing() {
    if (buddy.breathing === null) {
      if (!breathWords) return;
      const finished = breathWords === 'and out...';
      breathWords = '';
      if (finished && !talk.open && !hands().busy) say(line('breatheEnd')); else if (!hands().busy) speech.clear();
      return;
    }
    const { words } = breath(buddy.clock - buddy.breathing);
    if (words && words !== breathWords) { breathWords = words; speech.say(words, true); }
  }

  return soul;
}
