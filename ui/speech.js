// The bubble. Types things out at reading speed, including replies that are still arriving.
export class Speech {
  /** `onLetter` hears every letter as it appears. */
  constructor(bubble, onLetter = () => {}) {
    this.onLetter = onLetter;
    this.bubble = bubble;
    this.words = bubble.querySelector('#words');
    [this.shown, this.rest] = this.words.children;
    this.clear();
  }

  clear() {
    this.text = ''; this.n = 0; this.live = false; this.keep = false; this.until = 0; this.aside = false;
    this.bubble.classList.remove('on', 'thinking', 'hearing');
  }

  /** `keep` leaves it up until something else happens, instead of timing out. */
  say(text, keep = false) {
    if (!text) return;
    this.text = text; this.n = 0; this.live = false; this.keep = keep; this.until = 0; this.slow = false; this.aside = false;
    this.bubble.classList.remove('thinking', 'hearing');
    this.bubble.classList.add('on');
  }

  /** Shows how loud you are instead of words. */
  listen() {
    this.say(' ', true);
    this.live = true; this.slow = true;
    this.bubble.classList.add('hearing');
  }

  get hearing() { return this.bubble.classList.contains('hearing'); }

  think() {
    this.say(' ', true);
    this.live = true;
    this.bubble.classList.add('thinking');
  }

  /** Something to read while he is still thinking. The answer replaces it. */
  meanwhile(text) {
    this.say(text, true);
    this.live = true; this.aside = true;
  }

  stream(text) {
    if (this.aside) { this.aside = false; this.n = 0; }
    if (this.bubble.classList.contains('thinking')) { this.bubble.classList.remove('thinking'); this.n = 0; }
    this.bubble.classList.remove('hearing');
    this.text = text;
  }

  finish() { this.live = false; }

  get active() { return this.bubble.classList.contains('on'); }
  get typing() { return this.active && (this.live || this.n < this.text.length); }

  tick(now, dt) {
    if (!this.active) return;
    const left = this.text.length - this.n;
    if (left > 0) {
      const near = this.words.scrollHeight - this.words.scrollTop - this.words.clientHeight < 30;
      this.n = Math.min(this.text.length, this.n + Math.max(40, left * 2.2) * dt);
      const cut = Math.floor(this.n);
      if (cut > this.shown.textContent.length) this.onLetter(this.text[cut - 1]);
      this.shown.textContent = this.text.slice(0, cut);
      this.rest.textContent = this.keep ? '' : this.text.slice(cut);
      if (near) this.words.scrollTop = this.words.scrollHeight;
    } else if (!this.live && !this.keep) {
      this.until ||= now + 1500 + this.text.length * (this.slow ? 75 : 48);
      if (now > this.until) this.bubble.classList.remove('on');
    }
  }
}
