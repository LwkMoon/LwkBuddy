// Films him for a few seconds: a video for Instagram and a GIF for everywhere else.
// A second, invisible him plays the part, so the one on your screen is left in peace.
import { Buddy, MOODS } from './brain.js';
import { drawBuddy, drawGround, moonPath, OUTFITS, starPath } from './draw.js';
import { Effects } from './fx.js';
import { gif } from './gif.js';
import { mp4 } from './mp4.js';

const SIZE = 720, SMALL = 400, FPS = 30, SECONDS = 5, EVERY = 3; // every third picture goes into the GIF
const WAVE = (t) => ({ lhx: -30, lhy: -28, rhx: 48 + Math.sin(t * 11) * 7, rhy: -66, eyes: t % 2.4 > 1.4 ? 'happy' : 'open', mouth: 'cat', blush: 0.9, tilt: Math.sin(t * 2.4) * 0.07, lid: 0.1, glow: 0.9 });

export const SCENES = {
  dance: { name: 'Dance', words: 'ok. ONE song.', act: (b) => { b.music = true; b.dance(99); } },
  hello: { name: 'Say hi', words: 'hi. i live in a computer.', each: (b, t) => b.feel(WAVE(t), 1) },
  love: { name: 'Hearts', words: 'this is for you. don\'t make it weird.', act: (b) => b.feel({ eyes: 'happy', mouth: 'cat', blush: 1, glow: 1, prop: 'heart', lhx: -13, rhx: 13, lhy: -32, rhy: -32 }, 99, 'love'), each: (b, t, fx) => { if (Math.floor(t / 1.1) !== Math.floor((t - 1 / FPS) / 1.1)) fx.add('hearts'); } },
  nap: { name: 'Nap', words: '', act: (b) => b.nap(true) },
  guard: { name: 'Tiny guard', words: 'nobody gets past me.', look: 520, act: (b) => { b.guard = true; }, each: (b, t) => b.feel({ lid: t % 2.5 > 1.5 ? 0.5 : 0.22, mouth: t % 2.5 > 1.5 ? 'frown' : 'flat', tilt: Math.sin(t * 2.5) * 0.08, headY: Math.abs(Math.sin(t * 5)) * -2.5 }, 1) },
  hop: { name: 'Zoomies', words: 'wheeee. i mean. hi.', each: (b, t) => { if (b.state === 'idle') { b.hop(0, 640); b.spin = Math.floor(t) % 2 ? 9.6 : -9.6; } b.emote = { pose: { eyes: 'happy', mouth: 'laugh', blush: 1 }, mood: null, until: 1e9 }; } },
};

function backdrop(ctx, glow, t) {
  const g = ctx.createLinearGradient(0, 0, 0, SIZE), dim = (k) => `rgb(${glow.map((c) => Math.round(c * k + 12))})`;
  g.addColorStop(0, '#141328'); g.addColorStop(0.62, dim(0.3)); g.addColorStop(1, dim(0.55));
  ctx.fillStyle = g; ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.fillStyle = 'rgba(255,243,200,.95)'; ctx.fill(moonPath(636, 214, 40, -0.5));
  for (let i = 0; i < 26; i++) { const x = (i * 197) % SIZE, y = (i * 83) % 400; ctx.fillStyle = `rgba(255,255,255,${0.25 + 0.5 * Math.abs(Math.sin(t * 1.3 + i))})`; ctx.fill(i % 6 ? new Path2D(`M${x} ${y}h3v3h-3z`) : starPath(x, y, 8)); }
  ctx.fillStyle = 'rgba(10,8,20,.32)'; ctx.beginPath(); ctx.ellipse(360, 742, 520, 150, 0, 0, 7); ctx.fill();
}

function words(ctx, text, t, theme) {
  const n = Math.floor((t - 0.35) * 24);
  if (!text || n < 1) return;
  ctx.font = '700 31px "Segoe UI Variable Text", "Segoe UI", sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width, x = 360 - w / 2, box = new Path2D(), light = theme.ears;
  box.roundRect(x - 30, 72, w + 60, 74, 34); box.moveTo(344, 144); box.lineTo(360, 164); box.lineTo(376, 144);
  ctx.fillStyle = light ? '#fffaf1' : '#17171f'; ctx.strokeStyle = `rgb(${theme.glow})`; ctx.lineWidth = 3; ctx.stroke(box); ctx.fill(box);
  ctx.fillStyle = light ? '#4d3a46' : '#eefaf2'; ctx.fillText(text.slice(0, n), x, 109);
}

const rest = () => new Promise((r) => setTimeout(r, 4));

/** Compresses pictures one at a time, so a slow PC only makes it take longer. Null when this PC can't. */
async function recorder() {
  const settings = { codec: 'avc1.42001f', width: SIZE, height: SIZE, bitrate: 4_000_000, framerate: FPS, avc: { format: 'avc' } };
  if (!window.VideoEncoder || !(await VideoEncoder.isConfigSupported(settings).catch(() => null))?.supported) return null;
  const parts = [];
  let setup = null, broken = null;
  const machine = new VideoEncoder({
    output(chunk, about) { setup ??= about?.decoderConfig?.description; const data = new Uint8Array(chunk.byteLength); chunk.copyTo(data); parts.push({ data, key: chunk.type === 'key' }); },
    error(e) { broken = e; },
  });
  machine.configure(settings);
  return {
    async add(canvas, i) {
      if (broken) return;
      const picture = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
      machine.encode(picture, { keyFrame: i % FPS === 0 });
      picture.close();
      while (machine.encodeQueueSize > 4 && !broken) await rest();
    },
    async finish() {
      if (!broken) await machine.flush().catch((e) => { broken = e; });
      if (broken || !setup || !parts.length) { console.error('no video', broken); return null; }
      machine.close();
      const about = ArrayBuffer.isView(setup) ? new Uint8Array(setup.buffer, setup.byteOffset, setup.byteLength) : new Uint8Array(setup);
      return new Blob([mp4(parts, about, SIZE, SIZE, FPS)], { type: 'video/mp4' });
    },
  };
}

export async function film(id, outfit) {
  const scene = SCENES[id] ?? SCENES.dance, theme = OUTFITS[outfit] ?? OUTFITS.moon, stage = new Effects();
  const big = document.createElement('canvas'), small = document.createElement('canvas'), ctx = big.getContext('2d'), s = small.getContext('2d', { willReadFrequently: true });
  big.width = big.height = SIZE; small.width = small.height = SMALL;
  s.imageSmoothingQuality = 'high';
  const room = { x: -2000, y: -4000, w: 4000, h: 4000 }, world = { monitors: [{ full: room, work: room }], windows: [], idle_ms: 0 };
  const b = new Buddy();
  Object.assign(b, { k: 1, x: 0, y: 0, world, ground: { floor: true }, stay: true, quiet: true, nextChat: 1e9, wait: 1e9, music: false });
  b.go('idle');
  b.cursor = { x: 40, y: -200 };
  for (let i = 0; i < 40; i++) b.step(1 / 60, { cursor: b.cursor, down: false, ride: null, world, hour: 12 });
  scene.act?.(b);

  const frames = [], tape = await recorder();

  const total = SECONDS * FPS, tint = [...theme.glow];
  for (let i = 0; i < total; i++) {
    const t = i / FPS;
    scene.each?.(b, t, stage);
    for (let n = 0; n < 2; n++) b.step(1 / FPS / 2, { cursor: { x: scene.look ? Math.sin(t * 2.5) * scene.look : 40 + Math.sin(t) * 60, y: scene.look ? -90 : -200 }, down: false, ride: null, world, hour: 12 });
    b.x = 0;
    for (const e of b.events.splice(0)) if (e.type === 'fx') stage.add(e.name);
    const glow = MOODS[b.mood] ?? theme.glow;
    tint.forEach((c, k) => { tint[k] = c + (glow[k] - c) * 0.18; });
    const rgb = tint.map(Math.round);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    backdrop(ctx, theme.glow, t);
    words(ctx, scene.words, t, theme);
    ctx.font = '800 25px "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillText('lwk', 360, 700);
    ctx.setTransform(2.75, 0, 0, 2.75, 360, 640);
    drawGround(ctx, 54, 0.9, rgb);
    ctx.translate(0, Math.min(0, b.y));
    drawBuddy(ctx, b.look(), outfit, rgb);
    stage.draw(ctx, 1 / FPS, rgb);
    await tape?.add(big, i);
    if (i % EVERY === 0) { s.drawImage(big, 0, 0, SMALL, SMALL); frames.push(s.getImageData(0, 0, SMALL, SMALL).data); }
    await rest(); // the real one keeps moving
  }
  const video = await tape?.finish() ?? null;
  const picture = new Blob([await gif(frames, SMALL, SMALL, Math.round((100 * EVERY) / FPS), rest)], { type: 'image/gif' });
  return { video, picture };
}
