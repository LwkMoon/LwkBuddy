// "Tell Moon something": you write it here, and send it yourself in the place you like. He sends nothing on his own.
import { line } from './lines.js';

const { invoke } = window.__TAURI__.core;

export function createTell({ speech, talk, menu }) {
  let words = '';

  async function send(place) {
    // A chat can't be filled in from outside, so the words wait in your clipboard.
    const copied = place === 'dm' && words.trim() ? await invoke('copy_back', { text: words.trim() }) : false;
    if (!await invoke('tell_moon', { place, words: words.trim() })) return;
    menu().close();
    speech.say(line(copied ? 'tellCopied' : 'tellGo'), talk.open);
    speech.slow = true;
  }

  return {
    chose(kind) {
      if (kind !== 'tell') return false;
      talk.end();
      menu().open('tell');
      return true;
    },

    pages: {
      tell: (_, __, { el, note, row, group }) => {
        const box = el('textarea', { rows: 5, maxLength: 900, value: words, placeholder: 'he should wear a tiny hat', oninput: (e) => { words = e.target.value; } });
        box.setAttribute('aria-label', 'What do you want to tell Moon?');
        return ['Tell Moon something', [
          note('An idea, something that bugs you, or just hi. Moon made him and reads all of it.'),
          box,
          group(row('talk', 'Send it on Instagram', () => send('dm'), { side: 'copies it for you' }), row('open', 'Post it on GitHub', () => send('git'), { side: 'public' })),
          note('Both open in your browser. Nothing is sent until you send it there.')]];
      },
    },
  };
}
