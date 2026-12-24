// Draws him. Everything is vector and driven by a pose, so any two poses blend smoothly.
// Units: 0,0 is the ground under his feet, y goes down, he is about 150 units tall sitting.

import { drawEars, drawPattern, drawScarf, drawUmbrella, drawWorn, earShapes, drawLens } from './extras.js';

const TAU = Math.PI * 2;
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const OUTFITS = {
  moon: {
    glow: [134, 245, 176],
    cloth: ['#3a3a48', '#23232e', '#14141b'],
    fold: 'rgba(120,122,150,.34)',
    inside: ['#0b0b10', '#191922'],
    skin: ['#f8f6fd', '#dcd7e8', '#aea8c4'],
    outline: '#d9f7e4',
    line: '#1b1a24',
    eye: ['#08090c', '#10261a', '#57d98c'],
    blush: '255,140,170',
    ears: false,
  },
  hoodie: {
    glow: [196, 176, 240],
    cloth: ['#ddd2ec', '#c5b8da', '#a294bd'],
    fold: 'rgba(110,88,132,.42)',
    inside: ['#75668f', '#9586b0'],
    skin: ['#fffaf0', '#f9edda', '#e4cfb4'],
    outline: '#6f5561',
    line: '#6f5561',
    eye: ['#2b1b1c', '#422a28', '#9a6a55'],
    blush: '247,150,150',
    ears: 'bear',
  },
  cat: {
    glow: [255, 190, 150],
    cloth: ['#4a4552', '#33303b', '#211f28'], fold: 'rgba(190,180,205,.3)', inside: ['#18161d', '#2b2832'],
    skin: ['#fffaf0', '#f9edda', '#e4cfb4'], outline: '#ffe3d1', line: '#17151c', eye: ['#1c1410', '#4a2f12', '#f0a94a'],
    blush: '255,140,130', ears: 'cat', inner: '#f2a3ae',
  },
  frog: {
    glow: [170, 235, 130],
    cloth: ['#a5d977', '#7fbe58', '#5c9a41'], fold: 'rgba(40,88,30,.4)', inside: ['#3f6b30', '#5a8a44'],
    skin: ['#fffaf0', '#f9edda', '#e4cfb4'], outline: '#35552a', line: '#35552a', eye: ['#1b2414', '#2c421c', '#7fbe58'],
    blush: '247,150,150', ears: 'frog',
  },
  bee: {
    glow: [255, 214, 92],
    cloth: ['#ffe07a', '#ffc93d', '#e5a01f'], fold: 'rgba(122,79,18,.4)', inside: ['#4a3517', '#6d4f22'],
    skin: ['#fffaf0', '#f9edda', '#e4cfb4'], outline: '#4a3517', line: '#3a2a14', eye: ['#1d150b', '#3a2a14', '#c98a2a'],
    blush: '255,140,120', ears: 'bee', stripes: '#3a2a14',
  },
  ghost: {
    glow: [190, 215, 255],
    cloth: ['#ffffff', '#e9edf6', '#c3cbdc'], fold: 'rgba(110,125,160,.4)', inside: ['#20222e', '#363a4c'],
    skin: ['#f8f6fd', '#dcd7e8', '#aea8c4'], outline: '#5d6680', line: '#5d6680', eye: ['#08090c', '#1a2040', '#8ab4ff'],
    blush: '255,140,170', ears: false,
  },
  stars: {
    glow: [150, 160, 255],
    cloth: ['#3b3f8f', '#262a66', '#14163d'], fold: 'rgba(150,160,240,.36)', inside: ['#0a0b22', '#181a44'],
    skin: ['#f8f6fd', '#dcd7e8', '#aea8c4'], outline: '#dfe2ff', line: '#12132e', eye: ['#08090c', '#141a48', '#8ea0ff'],
    blush: '255,140,190', ears: false, sparkle: true,
  },
  royal: {
    glow: [255, 208, 110],
    cloth: ['#8a3f8f', '#642a70', '#3d1848'], fold: 'rgba(240,180,240,.32)', inside: ['#1c0a22', '#33153c'],
    skin: ['#f8f6fd', '#dcd7e8', '#aea8c4'], outline: '#ffe9b8', line: '#250f2c', eye: ['#0c080c', '#351a10', '#ffb84d'],
    blush: '255,140,170', ears: false, crown: true,
  },
  snow: {
    glow: [160, 225, 255],
    cloth: ['#b9defa', '#8cbfe8', '#5f93c4'], fold: 'rgba(40,80,130,.35)', inside: ['#1b2f4a', '#2e4a6e'],
    skin: ['#f8f6fd', '#dcd7e8', '#aea8c4'], outline: '#f4fbff', line: '#294c73', eye: ['#08101c', '#12304e', '#6fd0ff'],
    blush: '255,140,170', ears: false, trim: '#ffffff',
  },
  // Black and gold, and the headphones are part of it.
  special: {
    glow: [244, 200, 119],
    cloth: ['#3b3630', '#221f1b', '#12100e'], fold: 'rgba(200,170,120,.3)', inside: ['#0b0b10', '#191922'],
    skin: ['#fdf8ee', '#e9dcc6', '#b9a686'], outline: '#f8dfa8', line: '#17130e', eye: ['#0b0806', '#2e1c08', '#f4c877'],
    blush: '255,140,170', ears: false, phones: ['#f4c877', '#c98528'],
  },
  // The ones that open with a code from a reel.
  berry: {
    glow: [255, 150, 165],
    cloth: ['#ff8a95', '#f4596b', '#cf3850'], fold: 'rgba(130,20,45,.35)', inside: ['#7a2236', '#a83c50'],
    skin: ['#fffaf0', '#f9edda', '#e4cfb4'], outline: '#7a2236', line: '#7a2236', eye: ['#2b1216', '#4a1a22', '#e2616f'],
    blush: '255,120,130', ears: 'leaf', seeds: '#ffeeb0',
  },
  astro: {
    glow: [150, 205, 255],
    cloth: ['#ffffff', '#e8edf5', '#bcc7d8'], fold: 'rgba(80,100,135,.4)', inside: ['#10162e', '#26325c'],
    skin: ['#fffaf0', '#f9edda', '#e4cfb4'], outline: '#46536e', line: '#46536e', eye: ['#0d1322', '#1d2a4a', '#6fb4ff'],
    blush: '255,145,150', ears: 'antenna', suit: '#ff8b45',
  },
  dino: {
    glow: [140, 230, 180],
    cloth: ['#8fdcae', '#55bd85', '#338f61'], fold: 'rgba(15,80,50,.38)', inside: ['#1f5a3e', '#317a56'],
    skin: ['#fffaf0', '#f9edda', '#e4cfb4'], outline: '#1f5a3e', line: '#1f5a3e', eye: ['#10241a', '#1c4030', '#55bd85'],
    blush: '247,150,150', ears: 'spikes', belly: '#f6f0c4', spikes: ['#ffcf6b', '#f49a3c'], teeth: true,
  },
  glitch: {
    glow: [120, 240, 255],
    cloth: ['#33323f', '#201f29', '#121118'], fold: 'rgba(170,175,215,.26)', inside: ['#0a0a10', '#1a1a26'],
    skin: ['#fdfbff', '#e6e1f0', '#b7b0cb'], outline: '#f4f6ff', line: '#0b0b11', eye: ['#08080d', '#10304a', '#35e9ff'],
    blush: '255,90,190', ears: 'cat', inner: '#ff3fae', split: ['#29e6ff', '#ff2fa8'],
  },
};

export const REST = {
  x: 0, y: 0, rot: 0, pivot: 0, sx: 1, sy: 1,
  sit: 1, step: 0, stride: 0, dangle: 0,
  turn: 0, lookX: 0, lookY: 0, tilt: 0, headX: 0, headY: 0, tip: 0, sway: 0,
  lid: 0.27, wide: 0, blush: 0.55,
  lhx: -31, lhy: -26, rhx: 31, rhy: -26,
  glow: 0.55, hat: 0, hammer: 0, bag: 0, sword: 0, watch: 0, dial: 0,
  phones: 0, shades: 0, scarf: 0, umbrella: 0, sleuth: 0,
  eyes: 'open', mouth: 'smile', prop: '',
};

export function gradient(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  return g;
}

export function ellipse(x, y, rx, ry, rot = 0) {
  const p = new Path2D();
  p.ellipse(x, y, rx, ry, rot, 0, TAU);
  return p;
}

export function starPath(x, y, r, points = 4, inner = 0.36, rot = 0) {
  const p = new Path2D();
  for (let i = 0; i < points * 2; i++) {
    const a = rot - Math.PI / 2 + (i * Math.PI) / points;
    const d = i % 2 ? r * inner : r;
    p[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  p.closePath();
  return p;
}

export function heartPath(x, y, s) {
  const p = new Path2D();
  p.moveTo(x, y + s * 0.9);
  p.bezierCurveTo(x - s * 1.5, y - s * 0.1, x - s * 0.8, y - s * 1.15, x, y - s * 0.4);
  p.bezierCurveTo(x + s * 0.8, y - s * 1.15, x + s * 1.5, y - s * 0.1, x, y + s * 0.9);
  p.closePath();
  return p;
}

export function moonPath(x, y, r, rot) {
  const p = new Path2D();
  const inner = new Path2D();
  inner.arc(0, 0, r, 0.62, TAU - 0.62);
  inner.arc(r * 0.46, 0, r * 0.68, TAU - 1.02, 1.02, true);
  inner.closePath();
  p.addPath(inner, new DOMMatrix().translate(x, y).rotate((rot * 180) / Math.PI));
  return p;
}

// ---- Shapes ---------------------------------------------------------------

function hoodPath(theme, turn, tip) {
  const p = new Path2D();
  const t = turn * 4;
  if (theme.ears) {
    p.moveTo(-53, 8);
    p.bezierCurveTo(-55 + t, -34, -32 + t, -54, 0 + t, -55);
    p.bezierCurveTo(32 + t, -54, 55 + t, -34, 53, 8);
    p.bezierCurveTo(52, 28, 28, 42, 0, 44);
    p.bezierCurveTo(-28, 42, -52, 28, -53, 8);
  } else {
    p.moveTo(-60, 22);
    p.bezierCurveTo(-67, 6, -54, -8, -47, -21);
    p.bezierCurveTo(-36 + t, -43, -15 + t + tip * 0.6, -61, 5 + tip, -67);
    p.bezierCurveTo(16 + tip * 1.2, -70, 27 + tip * 1.4, -65, 25 + tip, -56);
    p.bezierCurveTo(42 + t, -45, 51, -20, 56, 0);
    p.bezierCurveTo(63, 14, 64, 25, 52, 31);
    p.bezierCurveTo(36, 39, 18, 41, 0, 41);
    p.bezierCurveTo(-24, 41, -52, 39, -60, 22);
  }
  p.closePath();
  return p;
}

function openingPath(theme, turn) {
  const p = new Path2D();
  const t = turn * 6;
  if (theme.ears) {
    p.moveTo(-42 + t, 6);
    p.bezierCurveTo(-42 + t, -20, -24 + t, -35, t, -35);
    p.bezierCurveTo(24 + t, -35, 42 + t, -20, 42 + t, 6);
    p.bezierCurveTo(41 + t, 26, 20 + t, 37, t, 38);
    p.bezierCurveTo(-20 + t, 37, -41 + t, 26, -42 + t, 6);
  } else {
    // The brim dips to one side, like a hood that is slightly too big.
    p.moveTo(-49 + t, 19);
    p.bezierCurveTo(-51 + t, -4, -34 + t, -31, -6 + t, -34);
    p.bezierCurveTo(20 + t, -35, 45 + t, -12, 49 + t, 14);
    p.bezierCurveTo(50 + t, 30, 22 + t, 37, t, 37);
    p.bezierCurveTo(-22 + t, 37, -47 + t, 35, -49 + t, 19);
  }
  p.closePath();
  return p;
}

function facePath(turn) {
  const x = turn * 9;
  const p = new Path2D();
  p.moveTo(x - 39, 9);
  p.bezierCurveTo(x - 40, -15, x - 22, -28, x, -28);
  p.bezierCurveTo(x + 22, -28, x + 40, -15, x + 39, 9);
  p.bezierCurveTo(x + 38, 27, x + 19, 34, x, 34);
  p.bezierCurveTo(x - 19, 34, x - 38, 27, x - 39, 9);
  p.closePath();
  return p;
}

function bodyPath(theme, s) {
  const p = new Path2D();
  if (theme.ears) {
    p.moveTo(-22, -60);
    p.bezierCurveTo(-35, -54, -42, -30, -43 + s * 0.4, -10);
    p.bezierCurveTo(-43 + s * 0.5, 1, -34 + s * 0.5, 3, s * 0.5, 3);
    p.bezierCurveTo(34 + s * 0.5, 3, 43 + s * 0.5, 1, 43 + s * 0.4, -10);
    p.bezierCurveTo(42, -30, 35, -54, 22, -60);
  } else {
    p.moveTo(-22, -60);
    p.bezierCurveTo(-37, -50, -43, -26, -51 + s, -8);
    p.bezierCurveTo(-55 + s, 1, -45 + s, 4, -36 + s, 1);
    p.quadraticCurveTo(-26 + s, -3, -16 + s, 1);
    p.quadraticCurveTo(-6 + s, 4, 4 + s, 0);
    p.quadraticCurveTo(16 + s, -4, 27 + s, 1);
    p.quadraticCurveTo(42 + s, 6, 53 + s, 0);
    p.bezierCurveTo(57 + s, -4, 50 + s * 0.7, -14, 47 + s * 0.5, -22);
    p.bezierCurveTo(42, -40, 35, -52, 22, -60);
  }
  p.closePath();
  return p;
}

// ---- Parts ----------------------------------------------------------------

function footShapes(p) {
  return [-1, 1].map((side) => {
    const phase = Math.sin(p.step + (side > 0 ? Math.PI : 0));
    const ahead = Math.cos(p.step + (side > 0 ? Math.PI : 0));
    const lift = Math.max(0, phase) * 8 * p.stride;
    const stand = {
      x: side * 16 + ahead * 9 * p.stride * (p.turn >= 0 ? 1 : -1),
      y: -7 - lift + p.dangle * 4,
      rx: 12.5, ry: 9 + p.dangle * 2,
    };
    const sit = { x: side * 24, y: -12, rx: 14.5, ry: 14 };
    return {
      x: mix(stand.x, sit.x, p.sit), y: mix(stand.y, sit.y, p.sit),
      rx: mix(stand.rx, sit.rx, p.sit), ry: mix(stand.ry, sit.ry, p.sit),
      rot: side * 0.16 * p.sit - side * p.dangle * 0.25,
    };
  });
}

function drawFeet(ctx, theme, feet) {
  for (const f of feet) {
    const path = ellipse(f.x, f.y, f.rx, f.ry, f.rot);
    const g = ctx.createRadialGradient(f.x - 4, f.y - 5, 1, f.x, f.y, f.rx * 1.25);
    g.addColorStop(0, theme.skin[0]);
    g.addColorStop(0.55, theme.skin[1]);
    g.addColorStop(1, theme.skin[2]);
    ctx.fillStyle = g;
    ctx.fill(path);
    ctx.strokeStyle = theme.line;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 1.3;
    ctx.stroke(path);
    ctx.globalAlpha = 1;
  }
}

function sleevePath(side, hx, hy) {
  const sx = side * 27, sy = -47;
  const mx = (sx + hx) / 2 + side * 7, my = (sy + hy) / 2 + 3;
  const wx = mix(hx, mx, 0.22), wy = mix(hy, my, 0.22);
  const sleeve = new Path2D();
  sleeve.moveTo(sx, sy);
  sleeve.quadraticCurveTo(mx, my, wx, wy);
  return sleeve;
}

function drawArm(ctx, theme, side, hx, hy) {
  const sleeve = sleevePath(side, hx, hy);
  ctx.lineCap = 'round';
  ctx.strokeStyle = theme.line;
  ctx.lineWidth = 20.5;
  ctx.stroke(sleeve);
  ctx.strokeStyle = gradient(ctx, 0, -60, 0, -10, [theme.cloth[0], theme.cloth[1]]);
  ctx.lineWidth = 18;
  ctx.stroke(sleeve);
  const g = ctx.createRadialGradient(hx - 2, hy - 3, 1, hx, hy, 9);
  g.addColorStop(0, theme.skin[0]);
  g.addColorStop(1, theme.skin[1]);
  ctx.fillStyle = g;
  const hand = ellipse(hx, hy, 8, 7.6);
  ctx.fill(hand);
  ctx.strokeStyle = theme.line;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 1.3;
  ctx.stroke(hand);
  ctx.globalAlpha = 1;
}

function drawBody(ctx, p, theme, glow) {
  const path = bodyPath(theme, p.sway);
  ctx.fillStyle = gradient(ctx, -20, -60, 14, 6, theme.cloth);
  ctx.fill(path);
  ctx.save();
  ctx.clip(path);
  drawPattern(ctx, theme, 'body');
  ctx.strokeStyle = theme.fold;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  if (theme.ears) {
    // Ribbed hem and front pocket.
    ctx.beginPath();
    ctx.moveTo(-46, -7); ctx.quadraticCurveTo(0, 0, 46, -7);
    for (let i = -5; i <= 5; i++) { ctx.moveTo(i * 8, -5); ctx.lineTo(i * 8.2, 3); }
    ctx.moveTo(-17, -33); ctx.lineTo(17, -33); ctx.quadraticCurveTo(25, -24, 27, -13);
    ctx.lineTo(-27, -13); ctx.quadraticCurveTo(-25, -24, -17, -33);
    ctx.stroke();
  } else {
    // Belly showing through the gap in the cloak.
    if (p.sit > 0.05) {
      ctx.globalAlpha = p.sit;
      const belly = ellipse(p.sway * 0.4, 6, 25, 21);
      ctx.fillStyle = gradient(ctx, 0, -14, 0, 4, [theme.skin[2], theme.skin[1]]);
      ctx.fill(belly);
      ctx.globalAlpha = 1;
    }
    ctx.beginPath();
    ctx.moveTo(-30, -46); ctx.quadraticCurveTo(-34, -22, -40 + p.sway, -4);
    ctx.moveTo(30, -46); ctx.quadraticCurveTo(35, -24, 41 + p.sway, -4);
    ctx.moveTo(-12, -42); ctx.quadraticCurveTo(-8, -30, 12, -21);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = theme.line;
  ctx.lineWidth = 1.4;
  ctx.stroke(path);
}

function drawCollar(ctx, p, theme, glow) {
  if (theme.suit) return;
  if (theme.ears) {
    ctx.lineCap = 'round';
    for (const s of [-1, 1]) {
      const swing = p.sway * 0.5;
      ctx.beginPath();
      ctx.moveTo(s * 11, -46);
      ctx.quadraticCurveTo(s * 12, -38, s * 12 + swing, -28);
      ctx.strokeStyle = theme.line; ctx.lineWidth = 4.4; ctx.stroke();
      ctx.strokeStyle = '#fff6ea'; ctx.lineWidth = 2.6; ctx.stroke();
    }
    return;
  }
  const scarf = new Path2D();
  scarf.moveTo(-31, -57);
  scarf.bezierCurveTo(-36, -44, -20, -38, 2, -36);
  scarf.bezierCurveTo(22, -34, 36, -42, 32, -57);
  scarf.closePath();
  ctx.fillStyle = gradient(ctx, 0, -58, 0, -34, [theme.cloth[2], theme.cloth[0]]);
  ctx.fill(scarf);
  ctx.strokeStyle = theme.line; ctx.lineWidth = 1.3; ctx.stroke(scarf);
  ctx.strokeStyle = theme.fold; ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-26, -48); ctx.quadraticCurveTo(-4, -38, 26, -45);
  ctx.stroke();
  ctx.fillStyle = `rgb(${glow})`;
  ctx.fill(starPath(17, -36, 6.5));
}

function drawEyes(ctx, p, theme, glow) {
  const cx = p.turn * 11 + p.lookX * 3.2;
  const cy = 5 + p.lookY * 2.6;
  const gap = 17 - Math.abs(p.turn) * 1.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const s of [-1, 1]) {
    const x = cx + s * gap;
    ctx.strokeStyle = theme.eye[0];
    ctx.lineWidth = 2.7;
    ctx.beginPath();
    if (p.eyes === 'happy') {
      ctx.moveTo(x - 7, cy + 3); ctx.quadraticCurveTo(x, cy - 7, x + 7, cy + 3); ctx.stroke();
    } else if (p.eyes === 'shut') {
      ctx.moveTo(x - 7, cy + 1); ctx.quadraticCurveTo(x, cy + 7, x + 7, cy + 1); ctx.stroke();
    } else if (p.eyes === 'tight') {
      ctx.moveTo(x - s * -5, cy - 5); ctx.lineTo(x - s * 5, cy); ctx.lineTo(x - s * -5, cy + 5); ctx.stroke();
    } else if (p.eyes === 'dizzy') {
      for (let a = 0; a < 13; a += 0.4) {
        const r = 0.6 + a * 0.55, b = a + performance.now() / 160;
        ctx[a ? 'lineTo' : 'moveTo'](x + Math.cos(b) * r, cy + Math.sin(b) * r);
      }
      ctx.lineWidth = 2; ctx.stroke();
    } else {
      const squeeze = 1 - Math.max(0, p.turn * s) * 0.14;
      const rx = (6.8 + p.wide * 1.2) * squeeze, ry = 10.4 + p.wide * 1.6;
      const lid = clamp(p.lid, 0, 1);
      if (lid > 0.93) {
        ctx.moveTo(x - 7, cy + 3); ctx.quadraticCurveTo(x, cy + 6, x + 7, cy + 3); ctx.stroke();
        continue;
      }
      const top = cy - ry + ry * 2 * lid;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x - 12, top, 24, 40);
      ctx.clip();
      const eye = ellipse(x, cy, rx, ry);
      ctx.fillStyle = gradient(ctx, 0, cy - ry, 0, cy + ry, [theme.eye[0], theme.eye[0], theme.eye[1], theme.eye[2]]);
      ctx.fill(eye);
      ctx.clip(eye);
      const hy = Math.max(cy - ry * 0.42, top + 3.4);
      ctx.fillStyle = 'rgba(255,255,255,.95)';
      ctx.fill(ellipse(x - 2 + p.lookX * 1.6, hy, 2.4, 2.9));
      ctx.fillStyle = `rgba(${glow},.55)`;
      ctx.fill(ellipse(x + 2.2, cy + ry * 0.55, 1.5, 1.7));
      ctx.restore();
      if (lid > 0.06) {
        // The heavy eyelid that makes him look unbothered.
        const k = Math.sqrt(Math.max(0, 1 - ((top - cy) / ry) ** 2)) * rx + 1.4;
        ctx.beginPath();
        // Slopes down towards the outside: sleepy, not cross.
        ctx.moveTo(x - s * k, top - 0.5);
        ctx.quadraticCurveTo(x + s * 1, top - 2.4, x + s * (k + 1.4), top + 2.6);
        ctx.lineWidth = 2.2; ctx.stroke();
      }
    }
  }
}

function drawMouth(ctx, p, theme) {
  const x = p.turn * 12 + p.lookX * 2, y = 20 + p.lookY * 1.5;
  ctx.strokeStyle = theme.eye[0];
  ctx.lineWidth = 2.1;
  ctx.lineCap = 'round';
  ctx.beginPath();
  const open = (rx, ry, dy = 0) => {
    const m = ellipse(x, y + dy, rx, ry);
    ctx.fillStyle = '#5e2734'; ctx.fill(m);
    ctx.save(); ctx.clip(m);
    ctx.fillStyle = '#f58a9b'; ctx.fill(ellipse(x, y + dy + ry * 0.75, rx * 0.8, ry * 0.6));
    ctx.restore();
    ctx.lineWidth = 1.5; ctx.stroke(m);
  };
  switch (p.mouth) {
    case 'cat': ctx.moveTo(x - 6, y - 1); ctx.quadraticCurveTo(x - 3, y + 4, x, y - 0.5); ctx.quadraticCurveTo(x + 3, y + 4, x + 6, y - 1); ctx.stroke(); break;
    case 'flat': ctx.moveTo(x - 4.5, y + 1); ctx.lineTo(x + 4.5, y + 1); ctx.stroke(); break;
    case 'smirk': ctx.moveTo(x - 4, y + 1.5); ctx.quadraticCurveTo(x + 2, y + 3, x + 6, y - 1.5); ctx.stroke(); break;
    case 'frown': ctx.moveTo(x - 4.5, y + 3); ctx.quadraticCurveTo(x, y - 1.5, x + 4.5, y + 3); ctx.stroke(); break;
    case 'wobble': ctx.moveTo(x - 7, y + 1); ctx.quadraticCurveTo(x - 4, y - 3, x - 1, y + 1); ctx.quadraticCurveTo(x + 2, y + 5, x + 7, y); ctx.stroke(); break;
    case 'o': open(3, 3.6, 1); break;
    case 'yawn': open(6.2, 7.4, 2); break;
    case 'laugh': {
      const m = new Path2D();
      m.moveTo(x - 7, y - 2); m.quadraticCurveTo(x, y, x + 7, y - 2);
      m.quadraticCurveTo(x + 6, y + 8, x, y + 8.5); m.quadraticCurveTo(x - 6, y + 8, x - 7, y - 2); m.closePath();
      ctx.fillStyle = '#5e2734'; ctx.fill(m);
      ctx.save(); ctx.clip(m); ctx.fillStyle = '#f58a9b'; ctx.fill(ellipse(x, y + 8, 5, 4)); ctx.restore();
      ctx.lineWidth = 1.6; ctx.stroke(m);
      break;
    }
    default: ctx.moveTo(x - 4.5, y); ctx.quadraticCurveTo(x, y + 4.5, x + 4.5, y); ctx.stroke();
  }
}

function drawHead(ctx, p, theme, glow) {
  const hood = hoodPath(theme, p.turn, p.tip);
  drawEars(ctx, p, theme, false);
  ctx.fillStyle = gradient(ctx, -22, -62, 22, 40, theme.cloth);
  ctx.fill(hood);
  ctx.strokeStyle = theme.line; ctx.lineWidth = 1.5; ctx.stroke(hood);

  // Soft sheen and folds on the fabric.
  ctx.save();
  ctx.clip(hood);
  drawPattern(ctx, theme, 'hood');
  const sheen = ctx.createRadialGradient(-22, -44, 2, -22, -44, 46);
  sheen.addColorStop(0, theme.ears ? 'rgba(255,255,255,.4)' : 'rgba(170,176,214,.28)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(-80, -90, 160, 150);
  ctx.strokeStyle = theme.fold; ctx.lineWidth = 1.5;
  ctx.beginPath();
  if (theme.ears) { ctx.moveTo(p.turn * 4, -55); ctx.lineTo(p.turn * 6, -36); }
  else {
    ctx.moveTo(24 + p.tip, -57); ctx.quadraticCurveTo(12 + p.tip * 0.6, -56, 2 + p.tip * 0.5, -48);
    ctx.moveTo(-53, 8); ctx.quadraticCurveTo(-55, 20, -47, 29);
  }
  ctx.stroke();
  ctx.restore();

  const opening = openingPath(theme, p.turn);
  ctx.fillStyle = gradient(ctx, 0, -34, 0, 36, theme.inside);
  ctx.fill(opening);

  ctx.save();
  ctx.clip(opening);
  const face = facePath(p.turn);
  const fx = p.turn * 9;
  const skin = ctx.createRadialGradient(fx - 8, 2, 6, fx, 4, 46);
  skin.addColorStop(0, theme.skin[0]);
  skin.addColorStop(0.6, theme.skin[1]);
  skin.addColorStop(1, theme.skin[2]);
  ctx.fillStyle = skin;
  ctx.fill(face);
  ctx.save();
  ctx.clip(face);
  // The hood casts a shadow on his forehead.
  ctx.fillStyle = gradient(ctx, 0, -32, 0, -6, [theme.ears ? 'rgba(120,92,120,.42)' : 'rgba(26,22,48,.6)', 'rgba(26,22,48,0)']);
  ctx.fillRect(-80, -40, 160, 40);
  if (p.blush > 0.01) for (const s of [-1, 1]) {
    const bx = p.turn * 11 + s * 27, by = 17;
    const b = ctx.createRadialGradient(bx, by, 0, bx, by, 9);
    b.addColorStop(0, `rgba(${theme.blush},${0.62 * p.blush})`);
    b.addColorStop(1, `rgba(${theme.blush},0)`);
    ctx.fillStyle = b;
    ctx.fillRect(bx - 10, by - 10, 20, 20);
  }
  drawEyes(ctx, p, theme, glow);
  drawMouth(ctx, p, theme);
  ctx.restore();
  ctx.restore();

  ctx.strokeStyle = theme.ears ? theme.line : `rgba(${glow},.34)`;
  ctx.lineWidth = theme.ears ? 1.4 : 1.2;
  ctx.stroke(opening);

  if (!theme.ears) {
    const m = moonPath(24 + p.turn * -5 + p.tip * 0.6, -40, 9.5, -0.5);
    halo(ctx, m, glow, 0.3 + p.glow, 0.5);
    ctx.fillStyle = `rgb(${glow.map((c) => Math.round(mix(c, 255, 0.25)))})`;
    ctx.fill(m);
  }
  drawEars(ctx, p, theme, true);
  drawWorn(ctx, p, theme, opening);
}

function drawHat(ctx, p, theme) {
  if (p.hat < 0.02) return;
  ctx.save();
  ctx.translate(p.turn * 5 + (theme.ears ? 0 : 1) + p.tip * 0.3, theme.ears ? -41 : -40);
  ctx.rotate(-0.07 + p.turn * 0.05);
  ctx.translate(0, (1 - p.hat) * -46);
  ctx.globalAlpha = Math.min(1, p.hat * 1.6);
  const dome = new Path2D();
  dome.moveTo(-33, 4);
  dome.bezierCurveTo(-34, -24, -17, -36, 0, -36);
  dome.bezierCurveTo(17, -36, 34, -24, 33, 4);
  dome.closePath();
  const brim = new Path2D();
  brim.roundRect(-41, 0, 82, 9, 5);
  const ridge = new Path2D();
  ridge.roundRect(-6, -40, 12, 41, 6);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = theme.outline; ctx.lineWidth = 4.5;
  ctx.stroke(dome); ctx.stroke(brim); ctx.stroke(ridge);
  ctx.strokeStyle = '#7a4f12'; ctx.lineWidth = 1.5;
  ctx.fillStyle = gradient(ctx, -20, -36, 18, 6, ['#ffe28a', '#ffc53d', '#ee9d1c']);
  for (const part of [dome, ridge, brim]) { ctx.fill(part); ctx.stroke(part); }
  ctx.fillStyle = 'rgba(255,255,255,.5)';
  ctx.fill(ellipse(-17, -20, 4, 8, 0.5));
  ctx.restore();
}

function drawHammer(ctx, p, theme) {
  if (p.hammer < 0.02) return;
  ctx.save();
  ctx.translate(p.rhx, p.rhy);
  ctx.rotate(0.35 + (p.rhy + 40) * 0.05);
  ctx.scale(p.hammer, p.hammer);
  ctx.strokeStyle = '#4a3320'; ctx.lineWidth = 1.3; ctx.lineJoin = 'round';
  const handle = new Path2D(); handle.roundRect(-2.8, -30, 5.6, 36, 2.6);
  ctx.fillStyle = '#c98d4f'; ctx.fill(handle); ctx.stroke(handle);
  const head = new Path2D(); head.roundRect(-12, -39, 25, 12.5, 3.5);
  ctx.fillStyle = gradient(ctx, 0, -39, 0, -26, ['#eef1f6', '#9aa3b5']); ctx.fill(head); ctx.stroke(head);
  ctx.fillStyle = theme.skin[0]; ctx.fill(ellipse(0, 0, 7, 5)); ctx.stroke(ellipse(0, 0, 7, 5));
  ctx.restore();
}

function drawBag(ctx, p, theme) {
  if (p.bag < 0.02) return;
  ctx.save();
  ctx.translate((p.turn < -0.15 ? 1 : -1) * mix(20, 37, p.bag), -44);
  ctx.scale(p.bag, p.bag);
  const roll = new Path2D(), pack = new Path2D(), pocket = new Path2D();
  roll.roundRect(-25, -37, 50, 17, 8.5);
  pack.roundRect(-23, -25, 46, 54, 13);
  pocket.roundRect(-14, 3, 28, 18, 6);
  ctx.strokeStyle = theme.outline; ctx.lineWidth = 4.5; ctx.stroke(pack); ctx.stroke(roll);
  ctx.strokeStyle = '#4a3320'; ctx.lineWidth = 1.5;
  ctx.fillStyle = gradient(ctx, 0, -38, 0, -20, ['#8fd3b0', '#5aa583']); ctx.fill(roll); ctx.stroke(roll);
  ctx.fillStyle = gradient(ctx, -20, -24, 20, 30, ['#d39a5b', '#9c6635']); ctx.fill(pack); ctx.stroke(pack);
  ctx.fillStyle = '#b87f45'; ctx.fill(pocket); ctx.stroke(pocket);
  ctx.fillStyle = '#ffe08a'; ctx.fill(starPath(0, 12, 5, 5, 0.5));
  ctx.restore();
}

/** Things he holds in one hand while doing something else: his focus sword and his pocket watch. */
function drawTools(ctx, p, theme) {
  if (p.sword > 0.02) {
    ctx.save();
    ctx.translate(p.rhx, p.rhy); ctx.rotate(0.3); ctx.scale(p.sword, p.sword);
    const blade = new Path2D(), guard = new Path2D(), grip = new Path2D();
    blade.moveTo(-4.5, -9); blade.lineTo(-4.5, -48); blade.lineTo(0, -57); blade.lineTo(4.5, -48); blade.lineTo(4.5, -9); blade.closePath();
    guard.roundRect(-12, -12, 24, 6, 3); grip.roundRect(-3, -8, 6, 17, 3);
    ctx.lineJoin = 'round'; ctx.strokeStyle = theme.outline; ctx.lineWidth = 4; ctx.stroke(blade); ctx.stroke(guard);
    ctx.strokeStyle = '#3c4354'; ctx.lineWidth = 1.3;
    ctx.fillStyle = gradient(ctx, -5, 0, 5, 0, ['#ffffff', '#a9b6cc']); ctx.fill(blade); ctx.stroke(blade);
    ctx.fillStyle = '#7a4f2a'; ctx.fill(grip); ctx.stroke(grip);
    ctx.fillStyle = '#ffc53d'; ctx.fill(guard); ctx.stroke(guard);
    ctx.fillStyle = theme.skin[0]; ctx.fill(ellipse(0, 1, 7, 5)); ctx.stroke(ellipse(0, 1, 7, 5));
    ctx.restore();
  }
  if (p.watch > 0.02) {
    ctx.save();
    ctx.translate(p.lhx - 4, p.lhy + 3); ctx.scale(p.watch, p.watch);
    ctx.strokeStyle = '#a9791c'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(3, -3); ctx.lineTo(0, 6); ctx.stroke();
    ctx.translate(0, 21);
    ctx.strokeStyle = theme.outline; ctx.lineWidth = 5; ctx.stroke(ellipse(0, 0, 15, 15));
    ctx.fillStyle = gradient(ctx, -12, -14, 12, 14, ['#ffe28a', '#d99a1e']); ctx.fill(ellipse(0, 0, 15, 15));
    ctx.fillStyle = '#fffdf4'; ctx.fill(ellipse(0, 0, 11.5, 11.5));
    ctx.fillStyle = p.dial < 0.12 ? '#ff7a6b' : '#58c98d';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 10, -TAU / 4, -TAU / 4 + TAU * clamp(p.dial, 0, 1)); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#4a3320'; ctx.fill(ellipse(0, 0, 1.8, 1.8));
    ctx.restore();
  }
}

/** What he has been shown, so he can hold up a little photo of it. */
let photo = null;
export function setPhoto(canvas) { photo = canvas; setPhoto.count += 1; }
setPhoto.count = 0;

function drawProp(ctx, p, glow) {
  if (!p.prop) return;
  if (p.prop === 'photo' || p.prop === 'postcard') {
    const x = (p.lhx + p.rhx) / 2, y = (p.lhy + p.rhy) / 2 - 12;
    ctx.save();
    ctx.translate(x, y); ctx.rotate(p.prop === 'photo' ? 0.05 : -0.06);
    const card = new Path2D(); card.roundRect(-25, -18, 50, 36, 3);
    halo(ctx, card, glow, 0.8);
    ctx.fillStyle = '#fffaf0'; ctx.fill(card);
    ctx.strokeStyle = '#6b6472'; ctx.lineWidth = 1.2; ctx.stroke(card);
    if (p.prop === 'photo') {
      ctx.fillStyle = '#24242f'; ctx.fillRect(-21, -14, 42, 25);
      if (photo?.width) {
        const s = Math.min(42 / photo.width, 25 / photo.height), w = photo.width * s, h = photo.height * s;
        ctx.drawImage(photo, -w / 2, -1.5 - h / 2, w, h);
      }
    } else {
      ctx.fillStyle = gradient(ctx, -20, -14, 6, 14, ['#ffb27a', '#7f6bd6']); ctx.fillRect(-21, -14, 24, 28);
      ctx.fillStyle = '#ffe9a8'; ctx.fill(ellipse(-9, -3, 5, 5));
      ctx.fillStyle = '#3c3560'; ctx.beginPath(); ctx.moveTo(-21, 14); ctx.lineTo(-14, 3); ctx.lineTo(-8, 9); ctx.lineTo(-3, 4); ctx.lineTo(3, 14); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#58c98d'; ctx.fillRect(13, -14, 8, 9);
      ctx.strokeStyle = '#a9a2b3'; ctx.lineWidth = 1.4; ctx.beginPath();
      for (let i = 0; i < 3; i++) { ctx.moveTo(7, 0 + i * 5); ctx.lineTo(i === 2 ? 15 : 21, 0 + i * 5); }
      ctx.stroke();
    }
    ctx.restore();
    return;
  }
  if (p.prop === 'note') {
    const x = (p.lhx + p.rhx) / 2, y = (p.lhy + p.rhy) / 2 - 8;
    ctx.save();
    ctx.translate(x, y); ctx.rotate(-0.06);
    const paper = new Path2D(); paper.roundRect(-17, -15, 34, 30, 3);
    halo(ctx, paper, glow, 0.7);
    ctx.fillStyle = '#fffdf4'; ctx.fill(paper);
    ctx.strokeStyle = '#6b6472'; ctx.lineWidth = 1.2; ctx.stroke(paper);
    ctx.strokeStyle = '#a9a2b3'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
    ctx.beginPath();
    for (const [i, w] of [20, 22, 13].entries()) { ctx.moveTo(-11, -7 + i * 6.5); ctx.lineTo(-11 + w, -7 + i * 6.5); }
    ctx.stroke();
    ctx.restore();
    return;
  }
  const x = (p.lhx + p.rhx) / 2, y = (p.lhy + p.rhy) / 2 - 3;
  const warm = p.prop === 'star';
  const c = warm ? [255, 224, 130] : glow;
  const path = warm ? starPath(x, y, 15, 5, 0.56) : heartPath(x, y, 12);
  halo(ctx, path, c, 1);
  ctx.fillStyle = gradient(ctx, 0, y - 13, 0, y + 13, ['#fffdf0', `rgb(${c})`]);
  ctx.fill(path);
  ctx.strokeStyle = 'rgba(40,40,50,.35)'; ctx.lineWidth = 1.2; ctx.stroke(path);
}

/** A soft glow from a few wide, faint strokes. Far cheaper than a blur. */
export function halo(ctx, path, glow, strength, spread = 1) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = `rgba(${glow},${0.04 + strength * 0.075})`;
  for (const w of [19, 15.5, 12.5, 9.5, 6.8]) { ctx.lineWidth = w * spread; ctx.stroke(path); }
}

// ---- Whole character ------------------------------------------------------

/** Mood tints the glow: rgb array, or null for the outfit's own colour. */
export function drawBuddy(ctx, p, outfit = 'moon', tint = null) {
  const theme = OUTFITS[outfit] ?? OUTFITS.moon;
  const glow = tint ?? theme.glow;
  const feet = footShapes(p);
  const lift = mix(-13, 0, p.sit) - Math.abs(Math.sin(p.step)) * 3 * p.stride;
  const head = () => {
    ctx.translate(p.headX, lift - 85 + p.headY);
    ctx.rotate(p.tilt);
  };

  ctx.save();
  ctx.translate(p.x, p.y + p.pivot);
  ctx.rotate(p.rot);
  ctx.translate(0, -p.pivot);
  ctx.scale(p.sx, p.sy);

  // One light edge and a soft glow around the whole silhouette keep him readable on any wallpaper.
  const body = new DOMMatrix().translate(0, lift);
  const skull = new DOMMatrix().translate(p.headX, lift - 85 + p.headY).rotate((p.tilt * 180) / Math.PI);
  const shape = new Path2D(), sleeves = new Path2D();
  for (const f of feet) shape.addPath(ellipse(f.x, f.y, f.rx, f.ry, f.rot));
  shape.addPath(bodyPath(theme, p.sway), body);
  shape.addPath(ellipse(p.lhx, p.lhy, 8, 7.6), body);
  shape.addPath(ellipse(p.rhx, p.rhy, 8, 7.6), body);
  shape.addPath(hoodPath(theme, p.turn, p.tip), skull);
  for (const ear of earShapes(theme, p)) shape.addPath(ear, skull);
  sleeves.addPath(sleevePath(-1, p.lhx, p.lhy), body);
  sleeves.addPath(sleevePath(1, p.rhx, p.rhy), body);
  halo(ctx, shape, glow, p.glow);
  if (theme.split) for (const [i, c] of theme.split.entries()) {
    // Two colours that slipped to the sides.
    ctx.save(); ctx.translate(i ? 3.4 : -3.4, i ? 0.8 : -0.8);
    ctx.globalAlpha = 0.85; ctx.strokeStyle = c; ctx.lineWidth = 3.4; ctx.stroke(shape);
    ctx.restore();
  }
  ctx.strokeStyle = theme.outline;
  ctx.lineWidth = theme.ears ? 3 : 4;
  ctx.stroke(shape);
  ctx.lineWidth += 19;
  ctx.stroke(sleeves);

  if (p.bag > 0) { ctx.save(); ctx.translate(0, lift); drawBag(ctx, p, theme); ctx.restore(); }
  if (p.sit < 0.5) drawFeet(ctx, theme, feet);
  ctx.save(); ctx.translate(0, lift);
  drawBody(ctx, p, theme, glow);
  ctx.restore();
  if (p.sit >= 0.5) drawFeet(ctx, theme, feet);

  // A hand lifted to his face or above goes in front of the hood.
  const arms = (inFront) => {
    ctx.save(); ctx.translate(0, lift);
    if (p.lhy < -44 === inFront) drawArm(ctx, theme, -1, p.lhx, p.lhy);
    if (p.rhy < -44 === inFront) drawArm(ctx, theme, 1, p.rhx, p.rhy);
    ctx.restore();
  };
  arms(false);
  ctx.save(); ctx.translate(0, lift); drawCollar(ctx, p, theme, glow); drawScarf(ctx, p, theme); ctx.restore();
  ctx.save(); head(); drawHead(ctx, p, theme, glow); drawHat(ctx, p, theme); ctx.restore();
  arms(true);
  if (p.hammer > 0) { ctx.save(); ctx.translate(0, lift); drawHammer(ctx, p, theme); ctx.restore(); }
  if (p.sword > 0 || p.watch > 0) { ctx.save(); ctx.translate(0, lift); drawTools(ctx, p, theme); ctx.restore(); }
  if (p.sleuth > 0) { ctx.save(); ctx.translate(0, lift); drawLens(ctx, p, theme); ctx.restore(); }
  if (p.umbrella > 0) { ctx.save(); ctx.translate(0, lift); drawUmbrella(ctx, p, theme); ctx.restore(); }
  if (p.prop) {
    ctx.save(); ctx.translate(0, lift);
    drawProp(ctx, p, glow);
    ctx.restore();
  }
  ctx.restore();
}

export function drawGround(ctx, width, strength, glow) {
  if (strength <= 0.01) return;
  ctx.save();
  ctx.scale(1, 0.17);
  const g = ctx.createRadialGradient(0, 0, width * 0.1, 0, 0, width);
  g.addColorStop(0, `rgba(8,10,14,${0.42 * strength})`);
  g.addColorStop(0.55, `rgba(${glow},${0.34 * strength})`);
  g.addColorStop(1, `rgba(${glow},0)`);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, width, 0, TAU); ctx.fill();
  ctx.restore();
}

/** Peeking over an edge: only what is above y=0 shows, with his hands hooked over it. */
export function drawPeek(ctx, p, sink, outfit, tint) {
  const theme = OUTFITS[outfit] ?? OUTFITS.moon;
  ctx.save();
  ctx.beginPath();
  ctx.rect(-140, -260, 280, 260);
  ctx.clip();
  drawBuddy(ctx, { ...p, sit: 1, y: sink }, outfit, tint);
  ctx.restore();
  // He only needs to hold on when about half of him is below the edge.
  const grip = clamp((30 - Math.abs(sink - 62)) / 16, 0, 1);
  if (grip > 0) for (const s of [-1, 1]) {
    const h = ellipse(s * 40, mix(8, 0, grip), 9.5, 7.5 * grip);
    ctx.fillStyle = theme.skin[0]; ctx.fill(h);
    ctx.strokeStyle = theme.line; ctx.globalAlpha = 0.6; ctx.lineWidth = 1.4; ctx.stroke(h);
    ctx.globalAlpha = 1;
  }
}

/** His tent. `open` 0..1 pops it up; he is drawn sitting inside the doorway. */
export function drawTent(ctx, open, p, outfit, tint, time) {
  if (open <= 0) return;
  const theme = OUTFITS[outfit] ?? OUTFITS.moon;
  const glow = tint ?? theme.glow;
  ctx.save();
  ctx.scale(mix(0.7, 1, open), open);
  const shell = new Path2D();
  shell.moveTo(-88, 0);
  shell.quadraticCurveTo(-46, -62, -6, -138);
  shell.quadraticCurveTo(0, -147, 6, -138);
  shell.quadraticCurveTo(46, -62, 88, 0);
  shell.closePath();
  halo(ctx, shell, glow, 0.6);
  ctx.strokeStyle = theme.outline; ctx.lineWidth = 4; ctx.stroke(shell);
  ctx.fillStyle = gradient(ctx, -40, -140, 50, 0, theme.cloth);
  ctx.fill(shell);
  ctx.strokeStyle = theme.fold; ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-5, -136); ctx.quadraticCurveTo(-46, -58, -75, -2);
  ctx.moveTo(5, -136); ctx.quadraticCurveTo(46, -58, 75, -2);
  ctx.stroke();

  const door = new Path2D();
  door.moveTo(-60, 0); door.quadraticCurveTo(-38, -56, 0, -118); door.quadraticCurveTo(38, -56, 60, 0);
  door.closePath();
  const inside = ctx.createRadialGradient(0, -20, 4, 0, -20, 86);
  inside.addColorStop(0, `rgb(${glow.map((c) => Math.round(c * 0.36))})`);
  inside.addColorStop(1, '#0c0c12');
  ctx.fillStyle = inside;
  ctx.fill(door);
  ctx.save();
  ctx.clip(door);
  ctx.translate(0, -1);
  ctx.scale(0.66, 0.66);
  drawBuddy(ctx, p, outfit, tint);
  ctx.restore();
  // Flaps tied back at the sides.
  for (const s of [-1, 1]) {
    const flap = new Path2D();
    flap.moveTo(0, -118); flap.quadraticCurveTo(s * 38, -56, s * 60, 0);
    flap.quadraticCurveTo(s * 53, -22, s * 46, -32); flap.quadraticCurveTo(s * 26, -72, 0, -118);
    ctx.fillStyle = theme.cloth[0]; ctx.fill(flap);
    ctx.strokeStyle = theme.line; ctx.lineWidth = 1.2; ctx.stroke(flap);
  }
  // Fairy lights and a little moon on top.
  for (let i = 0; i < 7; i++) {
    const s = i / 6, x = mix(-60, 60, s), y = -42 - Math.sin(s * Math.PI) * 72;
    const tw = 0.55 + 0.45 * Math.sin(time * 2 + i * 1.7);
    ctx.fillStyle = `rgba(255,232,160,${tw})`;
    ctx.fill(ellipse(x, y, 2.4, 2.8));
  }
  ctx.fillStyle = `rgb(${glow})`;
  ctx.fill(moonPath(0, -153, 7.5, -0.5));
  ctx.restore();
}

/** Left behind while he is away on a trip. */
export function drawSign(ctx, time, tint) {
  ctx.save();
  ctx.rotate(Math.sin(time * 1.1) * 0.012);
  const post = new Path2D(), board = new Path2D();
  post.roundRect(-4, -52, 8, 52, 2);
  board.roundRect(-38, -86, 76, 38, 6);
  halo(ctx, board, tint, 0.5);
  ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 4; ctx.stroke(post); ctx.stroke(board);
  ctx.strokeStyle = '#4a3320'; ctx.lineWidth = 1.5;
  ctx.fillStyle = '#9c6635'; ctx.fill(post); ctx.stroke(post);
  ctx.fillStyle = gradient(ctx, 0, -86, 0, -48, ['#e0ae72', '#bf8648']); ctx.fill(board); ctx.stroke(board);
  ctx.fillStyle = '#3b2814'; ctx.textAlign = 'center';
  ctx.font = '700 13.5px "Segoe Print", "Segoe UI", sans-serif'; ctx.fillText('back soon', 0, -67);
  ctx.font = '600 9px "Segoe Print", "Segoe UI", sans-serif'; ctx.fillText('gone exploring', 0, -54);
  ctx.restore();
}

/** A small name or time tag. Always the same size, however big he is. */
export function drawLabel(ctx, text, scale, y) {
  ctx.save();
  ctx.translate(0, y);
  ctx.scale(1 / scale, 1 / scale);
  ctx.font = '600 10px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  const w = ctx.measureText(text).width + 10;
  ctx.fillStyle = 'rgba(23,23,31,.9)';
  ctx.beginPath(); ctx.roundRect(-w / 2, -11, w, 15, 7); ctx.fill();
  ctx.fillStyle = '#ffe9b3';
  ctx.fillText(text, 0, 0);
  ctx.restore();
}
