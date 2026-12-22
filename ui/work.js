// Keeps track of your Claude Code sessions from the news he gets. No drawing in here.

const LONG = 60_000, SHORT = 6_000, STALE = 45 * 60_000;

// Characters that can disguise what a command really says.
const TRICKY = /[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]|[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g;
export const plain = (s) => s.replace(/\r\n/g, '\n').replace(TRICKY, (c) => `<U+${c.charCodeAt(0).toString(16).padStart(4, '0')}>`);

export function took(ms) {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  return m < 60 ? `${m}m ${s % 60}s` : `${Math.floor(m / 60)}h ${m % 60}m`;
}

/** The first useful bit of a longer message, short enough for his bubble. */
export function gist(text, max = 150) {
  const clean = text.replace(/```[\s\S]*?(```|$)/g, ' ').replace(/^#+ .*$/gm, ' ').replace(/^\s*[>|\-*]+\s*/gm, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`]/g, '').replace(/\s*\u2014\s*/g, ', ').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max), stop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '));
  return stop > max * 0.4 ? cut.slice(0, stop + 1) : `${cut.slice(0, cut.lastIndexOf(' '))}...`;
}

export class Work {
  constructor() {
    this.sessions = new Map(); // id -> { project, since, seen }
    this.asks = [];
    this.last = null;
  }

  /** Sessions working right now, newest first. */
  get active() { return [...this.sessions.values()].reverse(); }

  /** Takes in one piece of news. Returns what he should do about it, if anything. */
  hear(n, now = Date.now()) {
    const s = this.sessions.get(n.session);
    if (s) s.seen = now;
    const project = n.project || 'claude code';
    switch (n.event) {
      case 'UserPromptSubmit':
        this.settle(n.session);
        this.sessions.delete(n.session);
        this.sessions.set(n.session, { id: n.session, project, folder: n.folder ?? '', since: s?.background ? s.since : now, seen: now });
        return s ? null : { type: 'start', project };
      case 'PermissionRequest':
        if (!s) this.sessions.set(n.session, { id: n.session, project, folder: n.folder ?? '', since: now, seen: now });
        if (!n.ask) return { type: 'question', project };
        this.asks.push({ ...n.ask, detail: plain(n.ask.detail), session: n.session, project });
        return { type: 'ask' };
      case 'Notification':
        return ['agent_needs_input', 'elicitation_dialog', 'elicitation_url_dialog'].includes(n.kind) ? { type: 'question', project } : null;
      case 'Stop': {
        this.settle(n.session);
        if (!s) return null;
        // It paused, but something it started is still running. Not done yet.
        if (n.busy) { s.background = true; return null; }
        this.sessions.delete(n.session);
        const ms = now - s.since;
        this.last = { project, ms, at: now, message: n.message };
        return ms < SHORT ? null : { type: 'done', project, folder: n.folder ?? s.folder, ms, long: ms > LONG, message: gist(n.message) };
      }
      case 'StopFailure':
        this.settle(n.session);
        this.sessions.delete(n.session);
        return { type: 'failed', project, limit: n.kind === 'rate_limit' };
      case 'Interrupt':
      case 'SessionEnd':
        this.settle(n.session);
        this.sessions.delete(n.session);
        return null;
    }
    return null;
  }

  isActive(folder) { return this.active.some((s) => s.folder === folder); }

  /** That session has moved on, so its old questions no longer matter. */
  settle(session) { this.asks = this.asks.filter((a) => a.session !== session); }

  answered(id) { this.asks = this.asks.filter((a) => a.id !== id); }

  /** Forgets sessions that went silent, for example because the PC slept. */
  sweep(now = Date.now()) {
    for (const [id, s] of this.sessions) if (now - s.seen > STALE && !this.asks.some((a) => a.session === id)) this.sessions.delete(id);
  }

  /** One line for his own awareness while chatting. */
  summary(now = Date.now()) {
    const parts = this.active.slice(0, 3).map((s) => `their claude code has been working on "${s.project}" for ${took(now - s.since)}`);
    if (this.asks.length) parts.push(`"${this.asks[0].project}" is waiting for them to allow something`);
    if (this.last && now - this.last.at < 30 * 60_000) parts.push(`"${this.last.project}" finished ${took(now - this.last.at)} ago after ${took(this.last.ms)}`);
    return parts.length ? ` ${parts.join('. ')}.` : '';
  }
}
