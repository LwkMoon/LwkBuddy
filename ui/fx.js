// Little particles: hearts, dust, stars, zzz. Same units as the character.
import { heartPath, starPath } from './draw.js';

export class Effects {
  constructor() { this.list = []; }

  get busy() { return this.list.length > 0; }

  add(name) {
    const r = (a, b) => a + Math.random() * (b - a);
    const push = (o) => this.list.push({ age: 0, life: 1, x: 0, y: 0, vx: 0, vy: 0, g: 0, size: 6, rot: 0, ...o });
    if (name === 'hearts') for (let i = 0; i < 5; i++) push({ kind: 'heart', x: r(-46, 46), y: r(-135, -95), vx: r(-8, 8), vy: r(-42, -24), size: r(4, 7.5), life: r(1, 1.6), age: -i * 0.12 });
    if (name === 'dust') for (let i = 0; i < 8; i++) push({ kind: 'puff', x: r(-26, 26), y: -3, vx: (i % 2 ? 1 : -1) * r(25, 80), vy: r(-26, -5), size: r(3, 6), life: r(0.3, 0.55) });
    if (name === 'bonk') for (let i = 0; i < 5; i++) push({ kind: 'star', x: r(-10, 10), y: -90, vx: r(-130, 130), vy: r(-150, -20), g: 320, size: r(4, 7), life: r(0.5, 0.8), rot: r(0, 2) });
    if (name === 'poof') for (let i = 0; i < 14; i++) push({ kind: i % 3 ? 'puff' : 'star', x: r(-40, 40), y: r(-110, -10), vx: r(-60, 60), vy: r(-50, 10), size: r(5, 11), life: r(0.35, 0.7) });
    if (name === 'spark') for (let i = 0; i < 4; i++) push({ kind: 'star', x: 52, y: -14, vx: r(-60, 90), vy: r(-110, -30), g: 380, size: r(2.4, 4), life: r(0.25, 0.45), rot: r(0, 2) });
    if (name === 'crumbs') for (let i = 0; i < 4; i++) push({ kind: 'crumb', x: r(-10, 10), y: -64, vx: r(-55, 55), vy: r(-70, -10), g: 420, size: r(1.6, 3.2), life: r(0.35, 0.6) });
    if (name === 'bell') for (let i = 0; i < 6; i++) push({ kind: 'star', x: (i % 2 ? 1 : -1) * 48, y: r(-125, -80), vx: (i % 2 ? 1 : -1) * r(40, 110), vy: r(-70, 10), size: r(4, 7), life: r(0.5, 0.9), rot: r(0, 2) });
    if (name === 'zzz') push({ kind: 'z', x: 34, y: -118, vx: 9, vy: -17, size: r(17, 24), life: 1.8, rot: r(-0.2, 0.2) });
  }

  draw(ctx, dt, glow) {
    for (const p of this.list) {
      p.age += dt;
      if (p.age < 0) continue;
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      const t = p.age / p.life;
      if (t >= 1) continue;
      ctx.save();
      ctx.globalAlpha = t < 0.15 ? t / 0.15 : 1 - ((t - 0.15) / 0.85) ** 2;
      ctx.translate(p.x + (p.kind === 'heart' || p.kind === 'z' ? Math.sin(p.age * 4 + p.size) * 4 : 0), p.y);
      ctx.rotate(p.rot + (p.kind === 'star' ? p.age * 4 : 0));
      if (p.kind === 'heart') { ctx.fillStyle = '#ff9ec4'; ctx.fill(heartPath(0, 0, p.size)); }
      if (p.kind === 'star') { ctx.fillStyle = '#ffe08a'; ctx.fill(starPath(0, 0, p.size, 5, 0.5)); }
      if (p.kind === 'crumb') { ctx.fillStyle = '#e7c48c'; ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size); }
      if (p.kind === 'puff') { ctx.fillStyle = 'rgba(232,232,242,.75)'; ctx.beginPath(); ctx.arc(0, 0, p.size * (0.7 + t), 0, 7); ctx.fill(); }
      if (p.kind === 'z') {
        ctx.font = `800 ${p.size}px "Segoe UI", sans-serif`;
        ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(20,20,30,.6)'; ctx.strokeText('z', 0, 0);
        ctx.fillStyle = `rgb(${glow})`; ctx.fillText('z', 0, 0);
      }
      ctx.restore();
    }
    this.list = this.list.filter((p) => p.age < p.life);
  }
}
