// His voice: a soft little mumble, one blip per few letters. Off unless you switch it on.
let audio = null, next = 0, count = 0;

export function mumble(letter) {
  if (!/[a-z0-9]/i.test(letter) || ++count % 3) return;
  audio ??= new AudioContext();
  if (audio.state === 'suspended') audio.resume();
  const now = Math.max(audio.currentTime, next);
  if (now > audio.currentTime + 0.15) return; // never lags behind the words
  next = now + 0.055;
  const o = audio.createOscillator(), g = audio.createGain(), f = audio.createBiquadFilter();
  o.type = 'triangle';
  // Every letter has its own pitch, so the same word always sounds the same.
  o.frequency.setValueAtTime(285 + (letter.toLowerCase().charCodeAt(0) % 9) * 21, now);
  o.frequency.exponentialRampToValueAtTime(o.frequency.value * 0.86 + 30, now + 0.06);
  f.type = 'lowpass'; f.frequency.value = 1400;
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(0.045, now + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
  o.connect(f).connect(g).connect(audio.destination);
  o.start(now); o.stop(now + 0.08);
}
