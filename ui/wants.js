// Understands the plain ways of asking for things on this PC, typed or spoken, so they cost nothing.
// Null means it was something else. No Windows calls in here.

const DAY = 86_400_000;
const KINDS = {
  pdf: ['pdf'], word: ['docx', 'doc'], document: ['pdf', 'docx', 'doc', 'txt', 'md', 'odt', 'rtf'], spreadsheet: ['xlsx', 'xls', 'csv'], excel: ['xlsx', 'xls', 'csv'],
  presentation: ['pptx', 'ppt'], powerpoint: ['pptx', 'ppt'], picture: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'heic'], screenshot: ['png', 'jpg'],
  video: ['mp4', 'mov', 'mkv', 'webm', 'avi'], recording: ['mp4', 'mkv', 'm4a', 'wav', 'mp3'], zip: ['zip', 'rar', '7z'], book: ['pdf', 'epub', 'mobi', 'azw3'], song: ['mp3', 'wav', 'flac', 'm4a'], file: [],
};
const SAME = { doc: 'document', docs: 'document', docx: 'word', photo: 'picture', image: 'picture', pic: 'picture', slides: 'presentation', slideshow: 'presentation', ppt: 'presentation', sheet: 'spreadsheet', movie: 'video', clip: 'video', mp4: 'video', mp3: 'song', ebook: 'book', novel: 'book', png: 'picture', jpg: 'picture' };
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DATE = new RegExp(`\\b(?:from |on |in |of )?(today|yesterday|(?:this|last|the past) (?:week|month|year)|(?:last |on )?(?:${DAYS.join('|')})|(\\d+|a|two|three|four|five|six) (day|week|month)s? ago)\\b`);
const FILLER = /\b(?:the|that|this|my|a|an|me|i|for|file|files|called|named|with|about|from|on|in|of|we|you|made|saved|took|taken|downloaded|got|sent|had|was|is|it|some|one|all|please|pc|computer|laptop)\b/g;
const SMALL = { a: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };

/** Out loud, thirty is a word. */
const TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'], ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const digits = (t) => t.replace(/\b(?:a |one )?hundred\b/g, '100').replace(/\bhalf\b/g, '50')
  .replace(new RegExp(`\\b(${TENS.join('|')})(?:[ -](${ONES.slice(1, 10).join('|')}))?\\b`, 'g'), (_, a, b) => String((TENS.indexOf(a) + 2) * 10 + (b ? ONES.indexOf(b) : 0)))
  .replace(new RegExp(`\\b(${ONES.join('|')})\\b`, 'g'), (w) => String(ONES.indexOf(w)));

export const SITES = {
  youtube: 'www.youtube.com', gmail: 'mail.google.com', google: 'www.google.com', github: 'github.com', instagram: 'www.instagram.com', whatsapp: 'web.whatsapp.com', claude: 'claude.ai',
  chatgpt: 'chatgpt.com', twitter: 'x.com', reddit: 'www.reddit.com', netflix: 'www.netflix.com', tiktok: 'www.tiktok.com', pinterest: 'www.pinterest.com', linkedin: 'www.linkedin.com', 'google drive': 'drive.google.com', 'google docs': 'docs.google.com',
};

/** Without the politeness, the capitals and the full stop at the end. */
export function plain(text) {
  let t = text.toLowerCase().replace(/[\u2018\u2019]/g, '\'').replace(/[?.!,]+(?=\s|$)/g, '').replace(/\s+/g, ' ').trim();
  for (let was = ''; was !== t;) {
    was = t;
    t = t.replace(/^(?:hey|hi|ok|okay|yo|lwk|please|pls|um|uh|so|can you|could you|would you|will you|i want you to|go ahead and|just) /, '').replace(/ (?:please|pls|for me|real quick|quickly|now|thanks|thank you|lwk)$/, '');
  }
  return t;
}

/** "from yesterday", "last friday", "3 days ago" as [from, to] in milliseconds. */
function span(words, now) {
  const start = new Date(now).setHours(0, 0, 0, 0), t = words.replace(/^on /, '');
  const back = (n) => { const d = new Date(start); d.setDate(d.getDate() - n); return d.getTime(); };
  if (t === 'today') return [start, now + DAY];
  if (t === 'yesterday') return [back(1), start];
  const ago = t.match(/^(\S+) (day|week|month)s? ago$/);
  if (ago) {
    const n = Number(ago[1]) || SMALL[ago[1]] || 1, unit = { day: 1, week: 7, month: 30 }[ago[2]];
    return unit === 1 ? [back(n), back(n - 1)] : [back(n * unit + unit / 2), back(n * unit - unit / 2)];
  }
  const day = DAYS.findIndex((d) => t.endsWith(d));
  if (day >= 0) { const n = (new Date(now).getDay() - day + 7) % 7 || 7; return [back(n), back(n - 1)]; }
  const long = /week/.test(t) ? 7 : /month/.test(t) ? 31 : 366;
  return [back(/^last/.test(t) ? long * 2 : long), now + DAY];
}

function find(t, now) {
  const m = t.match(/^(?:find|look for|search for|where(?:'s| is| are| did i (?:put|save))|show me) (.+)$/);
  if (!m) return null;
  let rest = m[1];
  const date = rest.match(DATE);
  if (date) rest = rest.replace(date[0], ' ');
  let kind = null;
  rest = rest.replace(/\b[a-z0-9]+\b/g, (w) => {
    const one = SAME[w] ?? (KINDS[w] ? w : SAME[w.replace(/s$/, '')] ?? w.replace(/s$/, ''));
    if (!KINDS[one]) return w;
    // "my book pdf" says the same thing twice.
    if (kind) return ['pdf', 'book'].includes(one) && ['pdf', 'book', 'document', 'file'].includes(kind) ? ' ' : w;
    kind = one;
    return ' ';
  });
  // An essay is a document that is probably called essay.
  if (!kind && /\b(?:essay|homework|assignment|report|resume|cv)s?\b/.test(rest)) kind = 'document';
  // "find a good restaurant" is a question for his brain, not a file.
  if (!kind) return null;
  // "it's somewhere on my pc, the name is x": only x matters.
  const title = rest.match(/\b(?:name|title)(?:'s| is|:) (.+)$/) ?? rest.match(/\b(?:called|named|titled) (.+)$/);
  if (title) rest = title[1];
  rest = rest.replace(/\bsome ?where\b/g, ' ');
  const words = rest.replace(FILLER, ' ').replace(/['"]/g, '').split(/\s+/).filter((w) => w.length > 1).slice(0, 5);
  // Windows calls these "Screenshot (12)" and so on.
  if (kind === 'screenshot') words.push('screenshot');
  if (!words.length && !date && kind === 'file') return null;
  const [from, to] = date ? span(date[1], now) : [null, null];
  return { type: 'find', kind, words, exts: KINDS[kind], from, to, when: date ? date[1] : '' };
}

export function want(text, now = Date.now()) {
  const t = plain(text);
  let m;
  if (/^(?:what|which|name|who)(?:'s| is| are| sings| made)?(?: (?:the|this|that|name|of))* (?:song|track|music)(?: (?:is|called|that's|that|this|it|playing|right|now))*$/.test(t) || /^what(?:'s| is) playing$/.test(t) || /^what(?:'s| am i) (?:listening to|this called)$/.test(t)) return { type: 'song' };
  if (/^(?:skip|next)(?: (?:this|it|that|the))?(?: ?(?:song|track|one))?$/.test(t) || /^play the next (?:song|one|track)$/.test(t)) return { type: 'tune', act: 'next' };
  if (/^(?:previous|go back|last)(?: (?:a|the|one))? ?(?:song|track)$/.test(t) || /^play the (?:last|previous) (?:song|one|track)(?: again)?$/.test(t)) return { type: 'tune', act: 'prev' };
  if (/^(?:pause|stop)(?: (?:it|this|that|the|my))? ?(?:music|song|track|video|playback)$/.test(t) || t === 'pause') return { type: 'tune', act: 'pause' };
  if (/^(?:play|resume|unpause|continue)(?: (?:it|the|my|some))?(?: (?:music|song|track|playback))?$/.test(t)) return { type: 'tune', act: 'play' };
  if (/^(?:what(?:'s| is| are) )?my (?:top|favou?rite|most played) (?:songs?|tracks?|music)$/.test(t) || /^what do i listen to(?: the)?(?: most)?$/.test(t)) return { type: 'top' };
  if (/^i (?:really )?(?:love|like|adore) this (?:song|track|one)$/.test(t) || /^(?:this is |remember )?(?:my favou?rite song|this song)$/.test(t)) return { type: 'love' };

  if (/^(?:mute|be quiet pc|silence)(?: (?:it|the|my))?(?: ?(?:sound|volume|pc|computer|music))?$/.test(t)) return { type: 'volume', mute: true };
  if (/^(?:unmute|sound on)(?: .{0,12})?$/.test(t)) return { type: 'volume', mute: false };
  if ((m = digits(t).match(/^(?:(?:set|turn|put|make) )?(?:the |my )?(?:volume|sound)(?: up| down)? ?(?:to |at |on |2 )?(\d{1,3}) ?(?:%|percent)?$/))) return Number(m[1]) <= 100 ? { type: 'volume', level: Number(m[1]) } : null;
  if (/^(?:(?:turn|set) )?(?:the |my )?(?:volume|sound) (?:to )?(?:max|full|all the way up)$/.test(t)) return { type: 'volume', level: 100 };
  if (/^(?:turn (?:it|that|the (?:music|sound|volume)) up|(?:turn up )(?:the )?(?:music|sound|volume)|volume up|louder|make it louder)(?: a (?:bit|little))?$/.test(t)) return { type: 'volume', by: 10 };
  if (/^(?:turn (?:it|that|the (?:music|sound|volume)) down|(?:turn down )(?:the )?(?:music|sound|volume)|volume down|quieter|make it quieter|lower the (?:music|sound|volume))(?: a (?:bit|little))?$/.test(t)) return { type: 'volume', by: -10 };
  if (/^(?:what(?:'s| is) the )?volume$/.test(t)) return { type: 'volume' };

  if (/^(?:take (?:a |me a )?)?(?:screenshot|screen shot|screen capture)(?: (?:this|that|it|my screen|the screen|of (?:this|that|my screen|the screen)))?$/.test(t) || /^capture (?:this|my screen|the screen)$/.test(t)) return { type: 'shot' };
  if (/^(?:what(?:'s| is)|who(?:'s| is)) (?:eating|using|filling|taking|hogging)(?: up)?(?: all)?(?: of)? ?(?:my|the)?(?: disk| drive| storage| hard drive| c drive| c)?(?: space| up)?$/.test(t)
    || /^(?:why is my (?:disk|drive|storage|pc|laptop) (?:so )?full|disk detective|(?:check|clean|clean up|free up)(?: some)?(?: my| the)? ?(?:disk|drive|storage|space)(?: space)?)$/.test(t)) return { type: 'disk' };

  if ((m = t.match(/^(?:open|launch|start|run|go to)(?: up)? (?:the |my )?(.{2,40}?)(?: app| application| website)?$/)) && !/^(?:it|this|that|him|her|them|door|window|a .+)$/.test(m[1])) {
    const site = /^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[\w./~-]*)?$/.test(m[1]) ? m[1] : null;
    return { type: 'open', name: m[1], site, sure: /^(?:open|launch)/.test(t) };
  }
  return find(t, now);
}

const letters = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const apart = (a, b) => {
  let row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
};
const NICK = { chrome: 'google chrome', edge: 'microsoft edge', 'vs code': 'visual studio code', vscode: 'visual studio code', code: 'visual studio code', explorer: 'file explorer', files: 'file explorer', terminal: 'windows powershell', calc: 'calculator', word: 'word', settings: 'settings' };

/** Which app you meant. -1 when nothing is close enough, because opening the wrong thing is worse. */
export function bestApp(names, wanted) {
  const ask = letters(NICK[wanted] ?? wanted), tight = ask.replace(/ /g, '');
  if (tight.length < 2) return -1;
  let best = -1, score = 0;
  names.forEach((name, i) => {
    const n = letters(name), joined = n.replace(/ /g, '');
    if (!n || /\b(?:uninstall|remove|readme|help|documentation|website|release notes)\b/.test(n)) return;
    let s = 0;
    if (n === ask || joined === tight) s = 100;
    else if (n.startsWith(`${ask} `)) s = 80;
    else if (` ${n} `.includes(` ${ask} `)) s = 70;
    else if (tight.length > 3 && joined.startsWith(tight)) s = 60;
    else if (tight.length > 4 && apart(joined, tight) <= (tight.length > 8 ? 2 : 1)) s = 50;
    if (s) s -= Math.min(9, n.length / 8); // of two that fit, the shorter name is the real one
    if (s > score) { score = s; best = i; }
  });
  return best;
}

// ---- What you listen to ----------------------------------------------------

const today = (at) => new Date(at).toLocaleDateString('en-CA');
/** "Song (Official Music Video) [4K]" is just "Song". */
export const tidy = (title) => title.replace(/\s*[([][^)\]]*(?:official|lyrics?|video|audio|visuali[sz]er|remaster(?:ed)?|hd|4k|mv|m\/v)[^)\]]*[)\]]/gi, '').replace(/\s*[|\u2013-]\s*(?:official .*|lyrics?|topic|youtube)$/i, '').replace(/\s+/g, ' ').trim() || title.trim();

export class Taste {
  constructor(saved) {
    const s = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
    this.songs = (Array.isArray(s.songs) ? s.songs : []).filter((x) => typeof x?.title === 'string' && Number.isFinite(x.plays));
    this.now = null;  // { title, artist, playing }
    this.since = 0;
  }

  save() { return { songs: this.songs }; }

  /** Told what is playing every few seconds. Returns what kind of moment this is, once per listen: new, again, fav or null. */
  hear(song, at = Date.now()) {
    if (!song?.title) { this.now = null; return null; }
    const title = tidy(song.title), artist = tidy(song.artist ?? '').replace(/ - topic$/i, '');
    if (this.now?.title !== title || this.now.artist !== artist) { this.now = { title, artist }; this.since = at; this.counted = false; }
    this.now.playing = !!song.playing;
    if (!song.playing || this.counted || at - this.since < 20_000) return null; // skipped songs don't count
    this.counted = true;
    let s = this.songs.find((x) => x.title === title && x.artist === artist);
    if (!s) this.songs.push(s = { title, artist, plays: 0, day: '', today: 0, loved: false });
    if (s.day !== today(at)) { s.day = today(at); s.today = 0; }
    s.plays += 1; s.today += 1; s.last = at;
    if (this.songs.length > 400) this.songs = [...this.songs].sort((a, b) => (b.loved - a.loved) || b.plays - a.plays || b.last - a.last).slice(0, 300);
    if (s.today >= 3) return 'again';
    if (s.loved || s.plays >= 8) return 'fav';
    return s.plays === 1 ? 'new' : null;
  }

  get playing() { return this.now?.playing ? this.now : null; }
  get entry() { return this.now && this.songs.find((s) => s.title === this.now.title && s.artist === this.now.artist); }
  get name() { return this.now ? `${this.now.title}${this.now.artist ? ` by ${this.now.artist}` : ''}` : ''; }

  love() {
    if (!this.now) return false;
    let s = this.entry;
    if (!s) this.songs.push(s = { ...this.now, plays: 1, day: '', today: 0, last: Date.now() });
    delete s.playing;
    s.loved = true;
    return true;
  }

  top(n = 3) { return [...this.songs].filter((s) => s.loved || s.plays > 1).sort((a, b) => (b.plays + b.loved * 5) - (a.plays + a.loved * 5)).slice(0, n); }

  summary() {
    const out = [];
    if (this.playing) out.push(`they are listening to "${this.name}"${this.entry?.today > 1 ? `, time number ${this.entry.today} today` : ''}`);
    const top = this.top();
    if (top.length) out.push(`songs they play the most: ${top.map((s) => `"${s.title}"${s.artist ? ` by ${s.artist}` : ''}`).join(', ')}`);
    return out.length ? ` ${out.join('. ')}.` : '';
  }
}

const gb = (n) => (n >= 1 << 30 ? `${(n / 2 ** 30).toFixed(n >= 10 * 2 ** 30 ? 0 : 1)} GB` : `${Math.round(n / 2 ** 20)} MB`);
export const size = gb;

/** What a big thing on the disk is, in his words. Honest about not knowing. */
export function explain(hog) {
  const p = `${hog.path}\\`.toLowerCase(), n = hog.name.toLowerCase();
  if (hog.kind === 'temp') return 'leftovers from other programs. i can sweep out the ones older than a week.';
  if (hog.kind === 'bin') return 'things you already threw away. still here. still heavy.';
  if (n === 'hiberfil.sys') return 'where windows keeps its dreams. leave it.';
  if (n === 'pagefile.sys' || n === 'swapfile.sys') return 'spare memory for windows. leave it.';
  if (n === 'node_modules') return 'parts for a coding project. npm install brings them back.';
  if (n === 'target' || /\\(?:build|debug|release|deps|incremental)\\$/.test(p)) return 'pieces from building code. building again brings them back.';
  if (/\\(?:\.cargo|\.rustup|\.gradle|\.nuget|npm-cache|pip)\\/.test(p)) return 'tools and downloads for coding.';
  if (/\\(?:code )?cache|cacheddata|\\inetcache/.test(p)) return 'a cache. its program can make it again.';
  if (/steamapps|epic games|riot games|\\games\\/.test(p)) return 'a game. you decide who wins.';
  if (/\\users\\[^\\]+\\appdata\\|^~\\appdata\\/.test(p)) return 'something one of your apps keeps. clean it from inside that app.';
  if (/\\program files/.test(p)) return 'an installed program. uninstall it from settings if you don\'t use it.';
  if (/\.(?:mp4|mov|mkv|avi|webm)$/.test(n)) return 'a video. a long one.';
  if (/\.(?:iso|exe|msi|zip|rar|7z)$/.test(n)) return 'an installer or an archive. often only needed once.';
  if (/^~\\downloads\\/.test(p)) return 'your downloads. where files go to be forgotten.';
  return hog.kind === 'mine' ? 'one of your files. big one.' : 'a big folder. have a look before you touch it.';
}
