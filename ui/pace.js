// When he needs a new picture and when he can hold still. Every picture costs your battery a little,
// so nothing is drawn that you could not tell apart from what is already there.

// How far something on screen moves, in drawing units, when this part of his pose changes by one.
const REACH = { sy: 150, rot: 150, tilt: 92, sx: 52, step: 11, turn: 15, lookX: 6, lookY: 4.4, lid: 21, wide: 3.2, sit: 24, dangle: 24, pivot: 0, glow: 9, blush: 7, dial: 34 };
const PROPS = new Set(['hat', 'hammer', 'bag', 'sword', 'watch', 'phones', 'shades', 'scarf', 'umbrella', 'sleuth']);

/** What a pose looks like, rounded to what an eye can see at `k` pixels per unit. */
export function picture(pose, k) {
  const out = [];
  for (const name in pose) {
    const v = pose[name];
    out.push(typeof v === 'number' ? Math.round((v * (REACH[name] ?? (PROPS.has(name) ? 46 : 1)) * k) / 0.9) : v);
  }
  return out;
}

/** From one picture to the next: 0 is the same, 1 is a breath, 2 is a real movement. */
export function change(a, b) {
  if (a?.length !== b.length) return 2;
  let most = 0;
  for (let i = 0; i < b.length; i++) if (a[i] !== b[i]) { if (typeof b[i] !== 'number' || Math.abs(a[i] - b[i]) > 1) return 2; most = 1; }
  return most;
}

/**
 * How long until the next look at things. A number is a plain wait in milliseconds. `{ min, max }` means
 * nothing is going on: Windows may wake him after `min` when the mouse does something, or else after `max`.
 */
export function rest(buddy, { near = false, busy = false, close = false, still = 0 } = {}) {
  if ((buddy.state === 'walk' && !buddy.goal?.run) || (buddy.tapping && !buddy.press)) return 24;
  if (!buddy.calm || buddy.carried) return 0;
  const asleep = buddy.state === 'sleep';
  if (buddy.lively || buddy.state === 'hang' || buddy.sleuth || buddy.hungry || buddy.clock < buddy.fullAt || buddy.sky.umbrella || (buddy.timing && buddy.timing.left < 12) || (busy && !asleep)) return 24;
  const settled = still > 150 && buddy.t > 0.4 && buddy.clock - buddy.feltAt > 0.5;
  // Asleep he only has to notice your hand.
  if (asleep) return near ? { min: 24, max: 120 } : buddy.world.idle_ms > 60_000 ? { min: 160, max: 240 } : { min: 90, max: 200 };
  // A blink is over quickly, so it has to be seen from the start.
  if (buddy.blinking) return 32;
  const blink = Math.max(20, buddy.blink * 1000);
  if (near || close || buddy.emote || buddy.listening) return settled ? { min: 16, max: Math.min(130, blink) } : 24;
  if (buddy.calm === 2) return { min: 120, max: 200 };
  return { min: 80, max: Math.min(settled ? 200 : 80, blink) };
}
