// A pretend desktop for tests.
import { Buddy } from '../ui/brain.js';

export const DT = 1 / 60;
export const screen = { full: { x: 0, y: 0, w: 1366, h: 768 }, work: { x: 0, y: 0, w: 1366, h: 728 } };
export const win = (id, x, y, w, h) => ({ id, x, y, w, h });

export function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A pretend desktop that he can live on. */
export function desk({ windows = [], monitors = [screen], seed = 1, idle = 0 } = {}) {
  const b = new Buddy({ random: rng(seed) });
  b.k = 0.8; b.x = 600; b.y = 300; b.nextChat = 1e9;
  const d = {
    b, windows, monitors, idle, cursor: { x: 20, y: 20 }, down: false, said: [], fx: [], notch: null,
    run(seconds, each) {
      for (let i = 0; i < seconds * 60; i++) {
        each?.(i);
        const ride = b.ground?.id != null ? d.windows.find((w) => w.id === b.ground.id) ?? null : null;
        b.step(DT, {
          cursor: { ...d.cursor }, down: d.down, hour: 14, ride: ride && { ...ride },
          world: { monitors: d.monitors, windows: d.windows.map((w) => ({ ...w })), idle_ms: d.idle, notch: d.notch },
        });
        for (const e of b.events.splice(0)) (e.type === 'say' ? d.said : d.fx).push(e.key ?? e.name ?? e.type);
      }
      return d;
    },
    /** Grab his hood, move along a path, let go. */
    drag(path) {
      d.cursor = { x: b.x, y: b.y - 60 }; d.run(DT);
      d.down = true; b.pointerDown(d.cursor);
      for (const [x, y] of path) { d.cursor = { x, y }; d.run(DT); }
      d.down = false; d.run(DT);
      return d;
    },
  };
  return d;
}
