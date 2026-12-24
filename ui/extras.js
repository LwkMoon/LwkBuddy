// Everything he can wear or keep around: ears, crowns, headphones, the umbrella, his plant and his dreams.
import { ellipse, gradient, halo, heartPath, moonPath, starPath } from './draw.js';
import { FLOWERS } from './life.js';

const TAU = Math.PI * 2;
const mix = (a, b, t) => a + (b - a) * t;

// ---- Ears ------------------------------------------------------------------

/** The outlines of whatever sits on top of his hood, in head space. Used for the glow as well. */
export function earShapes(theme, p) {
  const dx = p.turn * 3 + p.tip * 0.4;
  return [-1, 1].flatMap((s) => {
    if (theme.ears === 'bear') return [ellipse(s * 39 + dx, -44, 14, 14)];
    if (theme.ears === 'frog') return [ellipse(s * 25 + dx, -52, 15, 14)];
    if (theme.ears === 'bee') return [ellipse(s * 22 + dx * 1.6, -78, 6.5, 6.5)];
    if (theme.ears === 'leaf') return s < 0 ? [leaves(dx)] : [];
    if (theme.ears === 'spikes') return s < 0 ? spikes(dx) : [];
    if (theme.ears === 'antenna') return s > 0 ? [ellipse(31 + dx * 1.7, -77, 6, 6)] : [];
    if (theme.ears !== 'cat') return [];
    const e = new Path2D();
    e.moveTo(s * 50 + dx * 0.6, -20);
    e.quadraticCurveTo(s * 53 + dx, -56, s * 46 + dx, -77);
    e.quadraticCurveTo(s * 43 + dx, -80, s * 39 + dx, -77);
    e.quadraticCurveTo(s * 24 + dx, -63, s * 11 + dx * 0.6, -50);
    e.closePath();
    return [e];
  });
}

/** The green top of a strawberry, stalk and all. */
function leaves(dx) {
  const p = new Path2D();
  p.moveTo(-3 + dx, -56);
  p.quadraticCurveTo(-2 + dx * 1.5, -70, -7 + dx * 1.8, -76); p.lineTo(1 + dx * 1.8, -78); p.quadraticCurveTo(4 + dx * 1.4, -70, 4 + dx, -57);
  for (const [x, y, cx, cy] of [[30, -47, 20, -62], [17, -34, 19, -44], [1, -40, 9, -44], [-16, -34, -8, -44], [-31, -47, -20, -44], [-3, -56, -20, -62]]) p.quadraticCurveTo(cx + dx, cy, x + dx, y);
  p.closePath();
  return p;
}

/** A row of soft spikes over the middle of the hood, the biggest one on top. */
function spikes(dx) {
  return [[-29, -44, -0.62, 0.8], [29, -44, 0.62, 0.8], [-15, -51, -0.28, 0.95], [15, -51, 0.28, 0.95], [0, -53, 0, 1.12]].map(([x, y, a, k]) => {
    const p = new Path2D(), at = (px, py) => [x + dx + (px * Math.cos(a) - py * Math.sin(a)) * k, y + (px * Math.sin(a) + py * Math.cos(a)) * k];
    p.moveTo(...at(-11, 6)); p.quadraticCurveTo(...at(-7, -14), ...at(-1.5, -21)); p.quadraticCurveTo(...at(0, -23), ...at(1.5, -21)); p.quadraticCurveTo(...at(7, -14), ...at(11, 6)); p.closePath();
    return p;
  });
}

/** Called twice: once behind the hood, once in front of it. */
export function drawEars(ctx, p, theme, front) {
  const dx = p.turn * 3 + p.tip * 0.4, frog = theme.ears === 'frog';
  if (theme.ears === 'bee' && !front) {
    ctx.strokeStyle = theme.line; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
    ctx.beginPath();
    for (const s of [-1, 1]) { ctx.moveTo(s * 12, -50); ctx.quadraticCurveTo(s * 13, -68, s * 22 + dx * 1.6, -77); }
    ctx.stroke();
  }
  if (theme.ears === 'antenna' && !front) {
    ctx.strokeStyle = theme.line; ctx.lineWidth = 4.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(24, -44); ctx.quadraticCurveTo(26 + dx, -62, 31 + dx * 1.7, -76); ctx.stroke();
  }
  if (theme.ears === 'leaf') {
    if (!front) return;
    const top = leaves(dx);
    ctx.fillStyle = gradient(ctx, 0, -78, 0, -34, ['#a7dc74', '#62b04a', '#3f8a3a']); ctx.fill(top);
    ctx.strokeStyle = '#2f5f2b'; ctx.lineWidth = 1.5; ctx.lineJoin = 'round'; ctx.stroke(top);
    return;
  }
  if (front !== frog) return;
  ctx.strokeStyle = theme.line; ctx.lineWidth = 1.5; ctx.lineJoin = 'round';
  for (const [i, ear] of earShapes(theme, p).entries()) {
    const s = i ? 1 : -1;
    ctx.fillStyle = theme.ears === 'bee' ? theme.line : theme.ears === 'antenna' ? theme.suit : theme.ears === 'spikes' ? gradient(ctx, 0, -74, 0, -44, theme.spikes) : theme.cloth[frog ? 0 : 1];
    ctx.fill(ear); ctx.stroke(ear);
    if (theme.ears === 'bear') { ctx.fillStyle = theme.cloth[2]; ctx.fill(ellipse(s * 38 + dx, -42, 7.5, 7.5)); }
    if (theme.ears === 'cat') {
      const inner = new Path2D();
      inner.moveTo(s * 43 + dx, -37); inner.quadraticCurveTo(s * 46 + dx, -55, s * 42.5 + dx, -68); inner.quadraticCurveTo(s * 32 + dx, -60, s * 24 + dx, -51); inner.closePath();
      ctx.fillStyle = theme.inner; ctx.fill(inner);
    }
    if (frog) {
      ctx.fillStyle = '#fffef6'; ctx.fill(ellipse(s * 25 + dx, -54, 9.5, 9.5)); ctx.stroke(ellipse(s * 25 + dx, -54, 9.5, 9.5));
      ctx.fillStyle = '#22301f'; ctx.fill(ellipse(s * 25 + dx + p.lookX * 3, -54 + p.lookY * 3, 5, 5.6));
      ctx.fillStyle = '#fff'; ctx.fill(ellipse(s * 25 + dx + p.lookX * 3 - 1.6, -56 + p.lookY * 3, 1.6, 1.8));
    }
  }
}

// ---- Patterns on the cloth -------------------------------------------------

const SEEDS = [[-40, -26], [-47, 2], [-43, 24], [40, -26], [47, 2], [43, 24], [-28, -44], [28, -44], [-20, 39], [20, 39], [0, 41]];
const BLOCKS = [[-52, -30, 17, 4, 0], [-46, -25, 9, 3, 1], [30, -47, 16, 4, 1], [40, -42, 13, 3, 0], [44, 8, 13, 4, 0], [-56, 16, 12, 4, 1], [-12, -53, 13, 3, 0], [48, 20, 9, 3, 1]];
const SKY = [[-38, -38, 3], [-20, -50, 2], [-46, -8, 2.2], [44, -14, 2.8], [36, -38, 2], [51, 12, 2.2], [-52, 14, 2.6], [6, -52, 2.4]];

/** `part` is 'hood' or 'body'. The caller has already clipped to it. */
export function drawPattern(ctx, theme, part, time = performance.now() / 1000) {
  const body = part === 'body';
  if (theme.stripes) {
    ctx.fillStyle = theme.stripes;
    for (const y of body ? [-44, -20] : [-46]) ctx.fillRect(-90, y, 180, body ? 12 : 11);
  }
  if (theme.seeds) {
    ctx.fillStyle = theme.seeds;
    const spots = body ? [[-30, -30], [-10, -24], [11, -30], [31, -26], [-36, -10], [-17, -7], [2, -11], [21, -8], [38, -9]] : SEEDS;
    for (const [i, [x, y]] of spots.entries()) ctx.fill(ellipse(x, y, 1.7, 2.7, (i % 3 - 1) * 0.35));
  }
  if (theme.belly && body) {
    const tum = ellipse(0, -8, 24, 26);
    ctx.fillStyle = theme.belly; ctx.fill(tum);
    ctx.save(); ctx.clip(tum); ctx.strokeStyle = 'rgba(120,130,60,.35)'; ctx.lineWidth = 1.8; ctx.beginPath();
    for (const y of [-24, -15, -6]) { ctx.moveTo(-26, y); ctx.quadraticCurveTo(0, y + 5, 26, y); }
    ctx.stroke(); ctx.restore();
  }
  if (theme.belly && !body) { ctx.fillStyle = 'rgba(255,255,255,.2)'; for (const [x, y, r] of [[-41, -18, 5], [-48, -5, 3], [43, -20, 4], [47, 14, 5], [-44, 22, 4]]) ctx.fill(ellipse(x, y, r, r)); }
  if (theme.suit && body) {
    // A panel with buttons he is not allowed to press.
    ctx.fillStyle = theme.suit; ctx.fillRect(-60, -3, 120, 4);
    const panel = new Path2D(); panel.roundRect(-17, -29, 34, 19, 4);
    ctx.fillStyle = '#5a6786'; ctx.fill(panel); ctx.strokeStyle = theme.line; ctx.lineWidth = 1.4; ctx.stroke(panel);
    for (const [x, c] of [[-9.5, '#ff6b6b'], [0, '#ffd166'], [9.5, '#6ff0a8']]) { ctx.fillStyle = c; ctx.fill(ellipse(x, -19.5, 3.1, 3.1)); }
  }
  if (theme.split) for (const [x, y, w, h, c] of BLOCKS) { ctx.fillStyle = theme.split[c]; ctx.globalAlpha = 0.9; ctx.fillRect(body ? x * 0.7 : x, body ? y * 0.45 - 20 : y, w, h); ctx.globalAlpha = 1; }
  if (theme.sparkle) for (const [i, [x, y, r]] of SKY.entries()) {
    ctx.fillStyle = `rgba(255,240,190,${0.55 + 0.4 * Math.sin(time * 1.3 + i * 2)})`;
    ctx.fill(starPath(body ? x * 0.75 : x, body ? y * 0.55 - 18 : y, r * 1.7, 4, 0.34));
  }
}

// ---- On his head -----------------------------------------------------------

export function drawWorn(ctx, p, theme, opening) {
  if (theme.suit) {
    // The ring of his helmet, and light on the glass.
    ctx.lineJoin = 'round';
    ctx.strokeStyle = theme.line; ctx.lineWidth = 8.4; ctx.stroke(opening);
    ctx.strokeStyle = '#dfe6f0'; ctx.lineWidth = 6; ctx.stroke(opening);
    ctx.strokeStyle = theme.suit; ctx.lineWidth = 1.8; ctx.stroke(opening);
    const t = p.turn * 6;
    ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-32 + t, -8); ctx.quadraticCurveTo(-28 + t, -20, -17 + t, -26); ctx.stroke();
    ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-34 + t, 2); ctx.lineTo(-34 + t, 3); ctx.stroke();
  }
  if (theme.teeth) {
    ctx.save(); ctx.clip(opening); ctx.fillStyle = '#fffdf4'; ctx.strokeStyle = theme.line; ctx.lineWidth = 1.1;
    for (const [x, y, a] of [[-29, -21, -0.62], [-15, -31, -0.3], [0, -34.5, 0], [15, -31, 0.3], [29, -21, 0.62]]) {
      ctx.save(); ctx.translate(x + p.turn * 6, y); ctx.rotate(a);
      const tooth = new Path2D(); tooth.moveTo(-5.5, -3); tooth.lineTo(5.5, -3); tooth.quadraticCurveTo(2.5, 4, 0, 8.5); tooth.quadraticCurveTo(-2.5, 4, -5.5, -3); tooth.closePath();
      ctx.fill(tooth); ctx.stroke(tooth); ctx.restore();
    }
    ctx.restore();
  }
  if (theme.trim) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = '#b7c4d8'; ctx.lineWidth = 9.5; ctx.stroke(opening);
    ctx.strokeStyle = theme.trim; ctx.lineWidth = 8; ctx.stroke(opening);
    ctx.strokeStyle = 'rgba(160,178,205,.55)'; ctx.lineWidth = 6; ctx.setLineDash([0.1, 9]); ctx.stroke(opening); ctx.setLineDash([]);
  }
  if (theme.crown && p.hat < 0.4 && p.sleuth < 0.4) {
    ctx.save();
    ctx.translate(-2 + p.turn * 5 + p.tip * 0.5, -58); ctx.rotate(-0.1 + p.turn * 0.05);
    const c = new Path2D();
    c.moveTo(-20, 6); c.lineTo(-23, -16); c.lineTo(-11, -6); c.lineTo(0, -21); c.lineTo(11, -6); c.lineTo(23, -16); c.lineTo(20, 6);
    c.quadraticCurveTo(0, 12, -20, 6); c.closePath();
    ctx.lineJoin = 'round'; ctx.strokeStyle = theme.outline; ctx.lineWidth = 4.5; ctx.stroke(c);
    ctx.fillStyle = gradient(ctx, -18, -20, 18, 8, ['#fff0b0', '#ffc53d', '#dd9318']); ctx.fill(c);
    ctx.strokeStyle = '#7a4f12'; ctx.lineWidth = 1.5; ctx.stroke(c);
    for (const [x, y, col] of [[-23, -17, '#ff9ec4'], [0, -22, '#86f5b0'], [23, -17, '#ff9ec4'], [0, 0, '#ff7a6b']]) { ctx.fillStyle = col; ctx.fill(ellipse(x, y, 3.4, 3.4)); ctx.stroke(ellipse(x, y, 3.4, 3.4)); }
    ctx.restore();
  }
  if (p.shades > 0.02) {
    const x = p.turn * 11 + p.lookX * 3.2, y = mix(-30, 4, p.shades);
    ctx.save(); ctx.translate(x, y); ctx.globalAlpha = Math.min(1, p.shades * 2);
    ctx.strokeStyle = '#0d0d13'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-36, -7); ctx.lineTo(-25, -6); ctx.moveTo(25, -6); ctx.lineTo(36, -7); ctx.moveTo(-6, -4); ctx.quadraticCurveTo(0, -8, 6, -4); ctx.stroke();
    for (const s of [-1, 1]) {
      const lens = new Path2D(); lens.roundRect(s * 17 - 12.5, -10, 25, 20, [6, 6, 11, 11]);
      ctx.fillStyle = gradient(ctx, 0, -10, 0, 12, ['#17171f', '#3f3a56']); ctx.fill(lens); ctx.stroke(lens);
      ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(s * 17 - 6, 3); ctx.lineTo(s * 17 + 1, -6); ctx.stroke();
      ctx.strokeStyle = '#0d0d13'; ctx.lineWidth = 3;
    }
    ctx.restore();
  }
  if (p.sleuth > 0.02) {
    // A detective's cap: a peak in front, one at the back, and the flaps tied up on top.
    ctx.save();
    ctx.translate(p.turn * 5 + p.tip * 0.3, -40 + (1 - p.sleuth) * -40); ctx.rotate(-0.06 + p.turn * 0.05); ctx.globalAlpha = Math.min(1, p.sleuth * 1.6);
    const cap = new Path2D(), front = new Path2D(), behind = new Path2D(), flap = new Path2D();
    cap.moveTo(-36, 4); cap.bezierCurveTo(-38, -24, -20, -35, 0, -35); cap.bezierCurveTo(20, -35, 38, -24, 36, 4); cap.quadraticCurveTo(0, 10, -36, 4); cap.closePath();
    front.moveTo(-31, 2); front.quadraticCurveTo(0, 20, 31, 2); front.quadraticCurveTo(28, 15, 0, 17); front.quadraticCurveTo(-28, 15, -31, 2); front.closePath();
    behind.moveTo(30, -4); behind.quadraticCurveTo(50, -2, 52, 9); behind.quadraticCurveTo(42, 11, 30, 6); behind.closePath();
    flap.moveTo(-25, -10); flap.quadraticCurveTo(-24, -34, 0, -37); flap.quadraticCurveTo(24, -34, 25, -10); flap.quadraticCurveTo(12, -22, 0, -23); flap.quadraticCurveTo(-12, -22, -25, -10); flap.closePath();
    ctx.lineJoin = 'round'; ctx.strokeStyle = theme.outline; ctx.lineWidth = 4.5;
    for (const part of [behind, cap, front]) ctx.stroke(part);
    ctx.strokeStyle = '#4b3420'; ctx.lineWidth = 1.5;
    ctx.fillStyle = '#9a7146'; ctx.fill(behind); ctx.stroke(behind);
    ctx.fillStyle = gradient(ctx, -20, -36, 20, 8, ['#d3a873', '#b5844f', '#8f6337']); ctx.fill(cap); ctx.stroke(cap);
    ctx.save(); ctx.clip(cap); ctx.strokeStyle = 'rgba(75,45,22,.35)'; ctx.lineWidth = 2;
    ctx.beginPath(); for (let i = -48; i <= 48; i += 12) { ctx.moveTo(i, -40); ctx.lineTo(i + 10, 14); ctx.moveTo(-48, i * 0.6 - 10); ctx.lineTo(48, i * 0.6 - 14); } ctx.stroke(); ctx.restore();
    ctx.fillStyle = '#c0915b'; ctx.fill(flap); ctx.stroke(flap); ctx.fillStyle = '#a5774a'; ctx.fill(front); ctx.stroke(front);
    ctx.fillStyle = '#7f3f3a'; for (const s of [-1, 1]) { const bow = new Path2D(); bow.moveTo(0, -36); bow.quadraticCurveTo(s * 11, -47, s * 13, -37); bow.quadraticCurveTo(s * 10, -30, 0, -36); bow.closePath(); ctx.fill(bow); ctx.stroke(bow); }
    ctx.restore();
  }
  // Some outfits come with their own pair, music or not.
  const phones = theme.phones ? 1 : p.phones;
  if (phones > 0.02 && p.sleuth < 0.4) {
    ctx.save();
    ctx.translate(p.turn * 4, (1 - phones) * -34); ctx.globalAlpha = Math.min(1, phones * 1.6);
    const wide = theme.ears ? 53 : 54, band = new Path2D();
    band.moveTo(-wide, 2); const top = theme.ears ? -61 : -69;
    band.bezierCurveTo(-wide - 2, -44, -30, top, p.tip * 0.4, top); band.bezierCurveTo(30, top, wide + 2, -44, wide, 2);
    ctx.lineCap = 'round';
    ctx.strokeStyle = theme.outline; ctx.lineWidth = 10; ctx.stroke(band);
    ctx.strokeStyle = '#2c2b3a'; ctx.lineWidth = 6.5; ctx.stroke(band);
    ctx.strokeStyle = '#6f6d88'; ctx.lineWidth = 1.6; ctx.stroke(band);
    for (const s of [-1, 1]) {
      const cup = new Path2D(); cup.roundRect(s * wide - 9, -12, 18, 32, 8);
      ctx.strokeStyle = theme.outline; ctx.lineWidth = 4; ctx.stroke(cup);
      ctx.fillStyle = gradient(ctx, 0, -12, 0, 20, theme.phones ?? ['#ff9ec4', '#d86a98']); ctx.fill(cup);
      ctx.strokeStyle = '#4a2438'; ctx.lineWidth = 1.5; ctx.stroke(cup);
    }
    ctx.restore();
  }
}

/** The magnifying glass that goes with the cap, in body space. */
export function drawLens(ctx, p, theme) {
  if (p.sleuth < 0.02) return;
  ctx.save();
  ctx.translate(p.rhx, p.rhy); ctx.rotate(0.25); ctx.scale(p.sleuth, p.sleuth);
  ctx.lineCap = 'round';
  for (const [w, c] of [[9, theme.outline], [6.5, '#4b3420'], [4.5, '#a5774a']]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(0, 5); ctx.lineTo(0, -14); ctx.stroke(); }
  const ring = ellipse(0, -29, 14.5, 14.5);
  ctx.strokeStyle = theme.outline; ctx.lineWidth = 8; ctx.stroke(ring);
  ctx.fillStyle = 'rgba(205,238,255,.5)'; ctx.fill(ring);
  ctx.strokeStyle = '#6b4a12'; ctx.lineWidth = 5; ctx.stroke(ring); ctx.strokeStyle = '#ffc53d'; ctx.lineWidth = 3; ctx.stroke(ring);
  ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(0, -29, 9, 3.4, 4.5); ctx.stroke();
  ctx.fillStyle = theme.skin[0]; ctx.strokeStyle = theme.line; ctx.lineWidth = 1.3; ctx.fill(ellipse(0, 1, 7, 5)); ctx.stroke(ellipse(0, 1, 7, 5));
  ctx.restore();
}

/** A knitted scarf, in body space. */
export function drawScarf(ctx, p, theme) {
  if (p.scarf < 0.02) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, p.scarf * 1.5);
  const tail = new Path2D(), wrap = new Path2D(), swing = p.sway * 0.8;
  tail.moveTo(10, -46); tail.lineTo(27, -48); tail.quadraticCurveTo(30, -32, 28 + swing, -14); tail.lineTo(11 + swing, -12); tail.quadraticCurveTo(12, -30, 10, -46); tail.closePath();
  wrap.moveTo(-33, -58); wrap.bezierCurveTo(-39, -44, -20, -36, 0, -35); wrap.bezierCurveTo(22, -35, 39, -44, 34, -58); wrap.closePath();
  ctx.strokeStyle = theme.outline; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.stroke(tail);
  for (const part of [tail, wrap]) {
    ctx.fillStyle = gradient(ctx, 0, -58, 0, -12, ['#f0675f', '#c23f49']); ctx.fill(part);
    ctx.save(); ctx.clip(part); ctx.strokeStyle = 'rgba(255,240,220,.75)'; ctx.lineWidth = 4;
    ctx.beginPath();
    if (part === tail) for (const y of [-24, -34]) { ctx.moveTo(5, y); ctx.lineTo(36, y - 1.5); } else for (const x of [-22, -4, 14]) { ctx.moveTo(x, -62); ctx.lineTo(x + 5, -32); }
    ctx.stroke(); ctx.restore();
    ctx.strokeStyle = '#6d1f2b'; ctx.lineWidth = 1.4; ctx.stroke(part);
  }
  ctx.restore();
}

export function drawUmbrella(ctx, p, theme) {
  if (p.umbrella < 0.02) return;
  const o = p.umbrella;
  ctx.save();
  ctx.translate(p.rhx, p.rhy); ctx.rotate(-0.13);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = '#4a3320'; ctx.lineWidth = 3.6;
  ctx.beginPath(); ctx.moveTo(0, 12); ctx.lineTo(-10 * o, -100 * o); ctx.stroke();
  ctx.translate(-24 * o, -84 * o); ctx.scale(mix(0.25, 1, o), mix(0.6, 1, o));
  const top = new Path2D(), W = 74;
  top.moveTo(-W, 12); top.bezierCurveTo(-W + 6, -36, -30, -46, 0, -46); top.bezierCurveTo(30, -46, W - 6, -36, W, 12);
  for (let i = 3; i >= 0; i--) { const x = -W + (i * W) / 2; top.quadraticCurveTo(x + W / 4, 2, x, 12); }
  top.closePath();
  ctx.strokeStyle = theme.outline; ctx.lineWidth = 4.5; ctx.stroke(top);
  ctx.fillStyle = gradient(ctx, -40, -46, 40, 14, ['#ffe28a', '#ffc53d', '#ea9b2c']); ctx.fill(top);
  ctx.save(); ctx.clip(top); ctx.strokeStyle = 'rgba(122,79,18,.45)'; ctx.lineWidth = 1.6; ctx.beginPath();
  for (const x of [-W / 2, 0, W / 2]) { ctx.moveTo(0, -46); ctx.quadraticCurveTo(x * 0.95, -30, x, 12); }
  ctx.stroke(); ctx.restore();
  ctx.strokeStyle = '#7a4f12'; ctx.lineWidth = 1.5; ctx.stroke(top);
  ctx.beginPath(); ctx.moveTo(0, -46); ctx.lineTo(0, -53); ctx.lineWidth = 3; ctx.stroke();
  ctx.restore();
  ctx.fillStyle = theme.skin[0]; ctx.strokeStyle = theme.line; ctx.lineWidth = 1.3;
  const hand = ellipse(p.rhx, p.rhy, 8, 7.6); ctx.fill(hand); ctx.stroke(hand);
}

// ---- His plant -------------------------------------------------------------

/** grown: 0 to 1. Stands on the ground at 0,0 and is about 60 units tall at the end. */
export function drawPlant(ctx, kind, grown, thirsty, time, outline = '#d9f7e4') {
  const [petal, heart] = FLOWERS[kind] ?? FLOWERS.daisy;
  const tall = 8 + Math.min(1, grown * 1.25) * 34, lean = thirsty ? 13 : Math.sin(time * 1.1) * 1.8;
  const pot = new Path2D(), rim = new Path2D(), stem = new Path2D();
  pot.moveTo(-12, -17); pot.lineTo(12, -17); pot.lineTo(9, 0); pot.lineTo(-9, 0); pot.closePath();
  rim.roundRect(-14.5, -22, 29, 7, 2.5);
  const tx = lean, ty = -22 - tall + (thirsty ? 8 : 0);
  stem.moveTo(0, -20); stem.quadraticCurveTo(thirsty ? -3 : lean * 0.3, -22 - tall * 0.7, tx, ty);
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const green = thirsty ? '#a9a765' : '#62b57c', dark = '#2f6b45';
  const line = (path, w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.stroke(path); };
  line(pot, 5, outline); line(rim, 5, outline);
  if (grown > 0.02) {
    line(stem, 7.5, outline); line(stem, 4.6, dark); line(stem, 2.8, green);
    const leaves = grown < 0.08 ? 0 : grown < 0.3 ? 2 : grown < 0.62 ? 3 : 4;
    for (let i = 0; i < leaves; i++) {
      const s = i % 2 ? 1 : -1, t = 0.3 + i * 0.17, x = tx * t * t, y = mix(-20, ty, t), size = mix(6, 11, Math.min(1, grown * 1.6)) - i * 0.9;
      const leaf = ellipse(x + s * size * 0.85, y - (thirsty ? -3 : 3), size, size * 0.48, s * (thirsty ? 0.5 : -0.45));
      ctx.fillStyle = green; ctx.fill(leaf); line(leaf, 1.2, dark);
    }
    if (grown < 0.08) { for (const s of [-1, 1]) { const l = ellipse(tx + s * 4, ty, 5, 2.8, s * -0.5); ctx.fillStyle = green; ctx.fill(l); line(l, 1.1, dark); } }
    if (grown >= 0.62 && grown < 1) { const bud = ellipse(tx, ty - 3, 5.5, 7.5); line(bud, 4, outline); ctx.fillStyle = petal; ctx.fill(bud); line(bud, 1.3, dark); }
    if (grown >= 1) {
      ctx.save(); ctx.translate(tx, ty - 5); ctx.rotate(Math.sin(time * 0.8) * 0.06);
      const all = [...Array(7).keys()].map((i) => { const a = (i * TAU) / 7; return ellipse(Math.sin(a) * 8.5, -Math.cos(a) * 8.5, 5.4, 8, a); });
      for (const e of all) line(e, 4, outline);
      for (const e of all) { ctx.fillStyle = petal; ctx.fill(e); line(e, 1.1, 'rgba(40,30,40,.45)'); }
      const mid = ellipse(0, 0, 5.4, 5.4); ctx.fillStyle = heart; ctx.fill(mid); line(mid, 1.1, 'rgba(40,30,40,.45)');
      ctx.restore();
    }
  }
  ctx.fillStyle = gradient(ctx, -12, 0, 12, 0, ['#e08a5b', '#b75f3c']); ctx.fill(pot); line(pot, 1.4, '#5b2c1c');
  ctx.fillStyle = '#ea9c6c'; ctx.fill(rim); line(rim, 1.4, '#5b2c1c');
  ctx.restore();
}

// ---- Dreams ----------------------------------------------------------------

/** A thought cloud with one of the things he is dreaming about. */
export function drawDream(ctx, pictures, time, tint) {
  if (!pictures?.length) return;
  const at = (time % 5) / 5, name = pictures[Math.floor(time / 5) % pictures.length];
  const show = Math.min(1, Math.sin(at * Math.PI) * 2.6);
  ctx.save();
  ctx.translate(50, -196 + Math.sin(time * 0.9) * 3);
  const cloud = new Path2D();
  for (const [x, y, r] of [[-22, 6, 17], [0, -9, 21], [22, 4, 18], [4, 13, 18], [-10, 14, 15]]) { cloud.moveTo(x + r, y); cloud.arc(x, y, r, 0, TAU); }
  ctx.strokeStyle = `rgba(${tint},.55)`; ctx.lineWidth = 5; ctx.stroke(cloud);
  for (const [x, y, r] of [[-20, 44, 6], [-28, 58, 3.8]]) { ctx.stroke(ellipse(x, y, r, r)); ctx.fillStyle = '#f4f2fb'; ctx.fill(ellipse(x, y, r, r)); }
  ctx.fillStyle = '#f4f2fb'; ctx.fill(cloud);
  ctx.globalAlpha = show; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  picture(ctx, name);
  ctx.restore();
}

function picture(ctx, name) {
  const ink = '#3c3560', fill = (path, c) => { ctx.fillStyle = c; ctx.fill(path); ctx.strokeStyle = ink; ctx.lineWidth = 1.8; ctx.stroke(path); };
  const path = (d) => new Path2D(d), box = (x, y, w, h, r) => { const b = new Path2D(); b.roundRect(x, y, w, h, r); return b; };
  switch (name) {
    case 'moon': fill(moonPath(0, 2, 15, -0.5), '#ffe08a'); break;
    case 'heart': fill(heartPath(0, 2, 13), '#ff9ec4'); break;
    case 'fish': fill(path('M-16 2Q-2-12 10 2L18-6V10L10 2Q-2 16-16 2Z'), '#8ab4ff'); ctx.fillStyle = ink; ctx.fill(ellipse(-8, 0, 1.8, 1.8)); break;
    case 'cake': fill(path('M-15 14V2Q0-4 15 2V14Z'), '#e7b98a'); fill(path('M-15 3Q0-5 15 3V7Q10 11 7 7Q3 12 0 7Q-4 12-7 7Q-11 11-15 7Z'), '#ffc7dc'); fill(box(-1.8, -12, 3.6, 10, 1.5), '#86f5b0'); fill(ellipse(0, -15, 2, 3), '#ffc53d'); break;
    case 'cursor': fill(path('M-8-16V12L-1.5 6L3 16L8 13.500L3.500 4H12Z'), '#fff'); break;
    case 'cloud': fill(path('M-14 10Q-22 0-10-3Q-8-14 3-11Q12-12 13-2Q21 4 13 10Z'), '#cfe2ff'); break;
    case 'window': fill(box(-17, -12, 34, 26, 4), '#fff'); fill(box(-17, -12, 34, 8, 3), '#b9a6cf'); break;
    case 'tent': fill(path('M-18 14L0-15L18 14Z'), '#3a3a48'); fill(path('M-7 14L0-1L7 14Z'), '#ffe08a'); break;
    case 'flower': for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6; fill(ellipse(Math.cos(a) * 9, Math.sin(a) * 9, 6, 6), '#ff9ec4'); } fill(ellipse(0, 0, 6, 6), '#ffe08a'); break;
    case 'bug': fill(ellipse(0, 3, 11, 12), '#ff7a6b'); fill(ellipse(0, -9, 7, 6), ink); ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(0, 14); for (const [x, y] of [[-5, 2], [5, 2], [-4, 9], [4, 9]]) { ctx.moveTo(x, y); ctx.lineTo(x, y + 0.1); } ctx.stroke(); break;
    case 'rocket': fill(path('M-6 8L-13 14V5L-6-1ZM6 8L13 14V5L6-1Z'), '#ff7a6b'); fill(path('M0-19Q10-8 7 10H-7Q-10-8 0-19Z'), '#fff'); fill(ellipse(0, -4, 3.6, 3.6), '#8ab4ff'); fill(path('M-4 11Q0 22 4 11Z'), '#ffc53d'); break;
    default: fill(starPath(0, 2, 16, 5, 0.52), '#ffe08a');
  }
}
