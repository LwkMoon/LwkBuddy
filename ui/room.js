// The inside of his tent: a tiny room that fills up with things you two earned.
import { drawBuddy, ellipse, gradient, heartPath, moonPath, OUTFITS, REST, starPath } from './draw.js';
import { drawPlant } from './extras.js';

export const WIDE = 340, HIGH = 236;
const FLOOR = 178;
const box = (x, y, w, h, r = 2) => { const p = new Path2D(); p.roundRect(x, y, w, h, r); return p; };

/** `out` says which things are on show. Everything is drawn in a 340 by 236 picture. */
export function drawRoom(ctx, { outfit, out, garden, plant, time, sleeping, night, buddy }) {
  const theme = OUTFITS[outfit] ?? OUTFITS.moon, has = (id) => out.includes(id), ink = 'rgba(28,20,36,.75)';
  const lit = has('lamp') ? 1 : 0, warm = (a) => `rgba(255,214,140,${a})`;
  const paint = (path, fill, line = ink, w = 1.4) => { ctx.fillStyle = fill; ctx.fill(path); if (line) { ctx.strokeStyle = line; ctx.lineWidth = w; ctx.stroke(path); } };
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';

  // Cloth walls that meet at the pole, and the night through the gap.
  ctx.fillStyle = gradient(ctx, 0, 0, 0, FLOOR, ['#2b2440', '#40345c', '#574570']); ctx.fillRect(0, 0, WIDE, HIGH);
  ctx.strokeStyle = 'rgba(20,14,34,.4)'; ctx.lineWidth = 1.6; ctx.beginPath();
  for (const x of [-70, 6, 62, 112, 228, 278, 334, 410]) { ctx.moveTo(170, -34); ctx.quadraticCurveTo((170 + x) / 2 + (x < 170 ? -8 : 8), 80, x, FLOOR); }
  ctx.stroke();
  const gap = new Path2D(); gap.moveTo(170, 22); gap.quadraticCurveTo(152, 62, 146, 104); gap.lineTo(194, 104); gap.quadraticCurveTo(188, 62, 170, 22); gap.closePath();
  ctx.save(); ctx.clip(gap);
  ctx.fillStyle = gradient(ctx, 0, 20, 0, 104, night ? ['#0c1230', '#2a2f63'] : ['#8ec8f5', '#e7d6ef']); ctx.fillRect(140, 20, 60, 86);
  if (night) { ctx.fillStyle = '#fff3c4'; ctx.fill(moonPath(170, 58, 9, -0.5)); for (const [x, y] of [[158, 76], [181, 80], [163, 92], [178, 44], [186, 95]]) ctx.fill(ellipse(x, y, 1, 1)); } else { ctx.fillStyle = 'rgba(255,255,255,.9)'; for (const [x, y, r] of [[163, 70, 6], [170, 67, 8], [178, 71, 6]]) ctx.fill(ellipse(x, y, r, r * 0.7)); }
  ctx.restore();
  ctx.strokeStyle = theme.cloth[0]; ctx.lineWidth = 3; ctx.stroke(gap);

  // Wooden floor.
  ctx.fillStyle = gradient(ctx, 0, FLOOR, 0, HIGH, ['#7a5642', '#5a3d30']); ctx.fillRect(0, FLOOR, WIDE, HIGH - FLOOR);
  ctx.strokeStyle = 'rgba(40,24,18,.45)'; ctx.lineWidth = 1.2; ctx.beginPath();
  for (const y of [190, 205, 222]) { ctx.moveTo(0, y); ctx.lineTo(WIDE, y); }
  for (const [x, y, h] of [[60, FLOOR, 12], [210, FLOOR, 12], [130, 190, 15], [290, 190, 15], [40, 205, 17], [240, 205, 17], [150, 222, 14]]) { ctx.moveTo(x, y); ctx.lineTo(x, y + h); }
  ctx.stroke();

  if (has('lights')) {
    ctx.strokeStyle = 'rgba(20,14,34,.8)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(-4, 34); ctx.quadraticCurveTo(82, 66, 168, 10); ctx.quadraticCurveTo(258, 66, 344, 34); ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const s = (i + 0.5) / 12, left = s < 0.5, u = (left ? s : s - 0.5) * 2, [a, b, c] = left ? [[-4, 34], [82, 66], [168, 10]] : [[168, 10], [258, 66], [344, 34]];
      const at = (k) => (1 - u) ** 2 * a[k] + 2 * u * (1 - u) * b[k] + u * u * c[k], x = at(0), y = at(1) + 4, on = 0.6 + 0.4 * Math.sin(time * 2 + i * 1.9);
      ctx.fillStyle = `rgba(255,226,150,${0.16 * on})`; ctx.fill(ellipse(x, y, 9, 9));
      ctx.fillStyle = `rgba(255,232,165,${0.5 + on * 0.5})`; ctx.fill(ellipse(x, y, 2.5, 3.1));
    }
  }

  // On the walls.
  if (has('map')) {
    ctx.save(); ctx.translate(74, 71); ctx.rotate(-0.05);
    paint(box(-34, -23, 68, 46, 3), '#f0dfb8'); ctx.fillStyle = '#9fc98f';
    for (const [x, y, a, b, r] of [[-17, -5, 11, 8, 0.4], [-9, 11, 5, 8, 0], [10, -7, 13, 7, -0.2], [12, 9, 6, 7, 0.3]]) ctx.fill(ellipse(x, y, a, b, r));
    ctx.strokeStyle = '#d2584f'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(-18, -4); ctx.quadraticCurveTo(0, -20, 13, 8); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#d2584f'; ctx.fill(heartPath(14, 6, 4)); ctx.fill(ellipse(-18, -4, 2, 2)); ctx.restore();
  }
  if (has('poster')) {
    ctx.save(); ctx.translate(268, 84); ctx.rotate(0.04);
    paint(box(-19, -27, 38, 54, 2), gradient(ctx, 0, -27, 0, 27, ['#ff9ec4', '#7f6bd6'])); ctx.fillStyle = '#fff6ea'; ctx.font = '800 9px "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('LOWKEY', 0, 21);
    ctx.fillStyle = '#23202e'; ctx.fill(moonPath(0, -6, 11, -0.5)); ctx.fillStyle = '#ffe08a'; ctx.fill(starPath(9, -16, 4, 5, 0.5)); ctx.restore();
  }

  // Against the back wall.
  if (has('books')) {
    paint(box(20, 122, 56, 60, 3), '#8a5f3d'); paint(box(24, 126, 48, 23, 1), '#4d3223', null); paint(box(24, 153, 48, 25, 1), '#4d3223', null);
    const colors = ['#86f5b0', '#ff9ec4', '#ffe08a', '#8ab4ff', '#cdb4f6', '#ff9a76'];
    for (let i = 0; i < 6; i++) paint(box(26 + i * 6.6, 130 + (i % 3) * 2, 5.6, 19 - (i % 3) * 2, 1), colors[i], 'rgba(28,20,36,.5)', 0.8);
    for (let i = 0; i < 4; i++) paint(box(26 + i * 6.6, 157 + (i % 2) * 3, 5.6, 21 - (i % 2) * 3, 1), colors[5 - i], 'rgba(28,20,36,.5)', 0.8);
    paint(ellipse(63, 172, 5.5, 5.5), '#ffd0a0', 'rgba(28,20,36,.5)', 0.9);
  }
  if (has('trophy')) {
    const x = has('books') ? 48 : 92, y = has('books') ? 122 : 180;
    ctx.strokeStyle = '#c98d1c'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(x - 9, y - 19, 4.5, 0, 7); ctx.moveTo(x + 13.5, y - 19); ctx.arc(x + 9, y - 19, 4.5, 0, 7); ctx.stroke();
    const cup = new Path2D(); cup.moveTo(x - 9, y - 26); cup.lineTo(x + 9, y - 26); cup.quadraticCurveTo(x + 8, y - 11, x, y - 10); cup.quadraticCurveTo(x - 8, y - 11, x - 9, y - 26); cup.closePath();
    paint(box(x - 7, y - 5, 14, 5, 1), '#5b3b28'); paint(box(x - 2, y - 11, 4, 7, 1), '#e5a01f'); paint(cup, gradient(ctx, x - 9, 0, x + 9, 0, ['#fff0b0', '#ffc53d', '#dd9318'])); ctx.fillStyle = '#fff'; ctx.fill(starPath(x, y - 19, 3.5, 5, 0.5));
  }
  if (has('desk')) {
    paint(box(262, 152, 62, 6, 2), '#a5774a'); for (const x of [267, 314]) paint(box(x, 158, 5, 25, 1), '#8a5f3d');
    paint(box(279, 131, 29, 19, 2), '#3c4354'); ctx.fillStyle = '#12161f'; ctx.fillRect(281.5, 133.5, 24, 14); ctx.fillStyle = '#86f5b0';
    for (let i = 0; i < 3; i++) ctx.fillRect(284, 136 + i * 3.6, 6 + ((Math.floor(time * 1.4) + i * 5) % 4) * 3.4, 1.7);
    paint(box(275, 149, 37, 3, 1), '#8b93a6');
  }
  if (has('fish')) {
    const x = has('desk') ? 318 : 300, y = has('desk') ? 152 : 180, swim = Math.sin(time * 0.9) * 5, dir = Math.cos(time * 0.9) > 0 ? 1 : -1, bowl = ellipse(x, y - 11, 12, 11);
    ctx.fillStyle = 'rgba(160,215,250,.5)'; ctx.fill(bowl);
    ctx.save(); ctx.translate(x + swim, y - 10); ctx.scale(dir, 1); ctx.fillStyle = '#ff9a4d'; ctx.fill(ellipse(0, 0, 4.4, 2.8)); ctx.beginPath(); ctx.moveTo(-3, 0); ctx.lineTo(-7.5, -3); ctx.lineTo(-7.5, 3); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#222'; ctx.fill(ellipse(2, -0.6, 0.7, 0.7)); ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.4; ctx.stroke(bowl);
  }
  if (has('radio')) {
    const x = 98, y = 163, hum = Math.sin(time * 6) * 0.4;
    ctx.strokeStyle = '#d6c7a8'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x + 13, y); ctx.lineTo(x + 23, y - 17); ctx.stroke();
    paint(box(x - 18, y - hum, 36, 21, 4), '#c2593f'); paint(ellipse(x - 7, y + 10, 7, 7), '#33211d'); ctx.fillStyle = '#f3e4c2'; ctx.fillRect(x + 4, y + 4, 11, 5); paint(ellipse(x + 6, y + 15, 2, 2), '#f3e4c2', null); paint(ellipse(x + 13, y + 15, 2, 2), '#f3e4c2', null);
  }

  if (has('rug')) {
    ctx.save(); ctx.translate(170, 212); ctx.scale(1, 0.24);
    for (const [r, c] of [[86, theme.cloth[2]], [80, `rgb(${theme.glow.map((v) => Math.round(v * 0.75 + 40))})`], [62, '#fff3e0'], [48, theme.cloth[0]], [28, '#fff3e0']]) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill(); }
    ctx.restore();
  }
  // Finished flowers in little pots, newest first, with the growing one in front.
  garden.slice(-5).reverse().forEach((f, i) => { ctx.save(); ctx.translate(218 + i * 24, 204 - (i % 2) * 7); ctx.scale(0.62, 0.62); drawPlant(ctx, f.kind, 1, false, time + i); ctx.restore(); });
  if (plant) { ctx.save(); ctx.translate(306, 229); ctx.scale(0.82, 0.82); drawPlant(ctx, plant.kind, plant.grown, plant.thirsty, time); ctx.restore(); }
  if (has('pillows')) for (const [x, y, r, c] of [[118, 208, -0.2, '#cdb4f6'], [222, 211, 0.22, '#9fd8c0']]) { ctx.save(); ctx.translate(x, y); ctx.rotate(r); ctx.scale(0.84, 0.84); const p = new Path2D(); p.moveTo(-21, -10); p.quadraticCurveTo(0, -15, 21, -10); p.quadraticCurveTo(25, 0, 21, 11); p.quadraticCurveTo(0, 15, -21, 11); p.quadraticCurveTo(-25, 0, -21, -10); p.closePath(); paint(p, c); ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.fill(ellipse(-7, -5, 8, 3, -0.1)); ctx.restore(); }

  ctx.save(); ctx.translate(170, 214); ctx.scale(0.72, 0.72); drawBuddy(ctx, { ...REST, ...buddy }, outfit, theme.glow); ctx.restore();
  if (sleeping) { ctx.fillStyle = `rgb(${theme.glow})`; ctx.font = '800 14px "Segoe UI", sans-serif'; ctx.fillText('z', 208, 120 - (time * 9) % 18); }

  if (lit) {
    const x = 32, y = 214;
    paint(box(x - 9, y - 3, 18, 5, 2), '#5b3b28'); paint(box(x - 1.5, y - 22, 3, 20, 1), '#c98d4f');
    ctx.fillStyle = '#fff3c4'; ctx.fill(moonPath(x + 1, y - 35, 14, -0.4));
  }
  // The dark corners, and the light the lamp throws into them.
  const dark = ctx.createRadialGradient(170, 130, 60, 170, 130, 225);
  dark.addColorStop(0, 'rgba(14,9,28,0)'); dark.addColorStop(1, `rgba(14,9,28,${night ? 0.62 : 0.4})`);
  ctx.fillStyle = dark; ctx.fillRect(0, 0, WIDE, HIGH);
  if (lit) { const g = ctx.createRadialGradient(32, 178, 2, 32, 178, 120); g.addColorStop(0, warm(0.62)); g.addColorStop(0.25, warm(0.25)); g.addColorStop(1, warm(0)); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.fillRect(0, 0, 170, HIGH); }
  ctx.restore();
}
