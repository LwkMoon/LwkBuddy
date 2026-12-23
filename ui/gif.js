// Writes a GIF, the old way: one shared list of 256 colours, and only what changed in each picture.
// No canvas in here, only plain pixels (red, green, blue, alpha), so it can be tested on its own.

const key = (r, g, b) => ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);

/** Picks the colours by splitting the busiest group of them again and again. */
export function palette(frames, size = 255) {
  const seen = new Map();
  for (const px of frames) for (let i = 0; i < px.length; i += 4 * 7) {
    const k = key(px[i], px[i + 1], px[i + 2]), c = seen.get(k);
    if (c) { c[0] += px[i]; c[1] += px[i + 1]; c[2] += px[i + 2]; c[3] += 1; } else seen.set(k, [px[i], px[i + 1], px[i + 2], 1]);
  }
  const all = [...seen.values()].map(([r, g, b, n]) => [r / n, g / n, b / n, n]);
  const measure = (list) => {
    let axis = 0, wide = -1, n = 0;
    for (let a = 0; a < 3; a++) { let lo = 256, hi = -1; for (const c of list) { if (c[a] < lo) lo = c[a]; if (c[a] > hi) hi = c[a]; } if (hi - lo > wide) { wide = hi - lo; axis = a; } }
    for (const c of list) n += c[3];
    return { list, axis, rank: list.length < 2 ? 0 : wide * Math.cbrt(n) };
  };
  const boxes = [measure(all)];
  while (boxes.length < size) {
    const best = boxes.reduce((a, b) => (b.rank > a.rank ? b : a));
    if (!best.rank) break;
    best.list.sort((a, b) => a[best.axis] - b[best.axis]);
    const half = best.list.reduce((s, c) => s + c[3], 0) / 2;
    let i = 0, sum = 0;
    while (i < best.list.length - 1 && sum < half) sum += best.list[i++][3];
    boxes.splice(boxes.indexOf(best), 1, measure(best.list.slice(0, i)), measure(best.list.slice(i)));
  }
  return boxes.map(({ list }) => { const n = list.reduce((s, c) => s + c[3], 0); return [0, 1, 2].map((a) => Math.round(list.reduce((s, c) => s + c[a] * c[3], 0) / n)); });
}

class Bytes {
  constructor() { this.data = new Uint8Array(1 << 16); this.n = 0; }
  put(...b) { this.add(b); }
  add(list) { while (this.n + list.length > this.data.length) { const d = new Uint8Array(this.data.length * 2); d.set(this.data); this.data = d; } this.data.set(list, this.n); this.n += list.length; }
  short(v) { this.put(v & 255, v >> 8); }
}

/** GIF's compression. */
function squeeze(out, pixels) {
  const CLEAR = 256, END = 257;
  let block = [], bits = 0, held = 0, width = 9, next = 258, table = new Map();
  const flush = () => { if (block.length) { out.put(block.length); out.add(block); block = []; } };
  const code = (c) => { held |= c << bits; bits += width; while (bits >= 8) { block.push(held & 255); held >>= 8; bits -= 8; if (block.length === 255) flush(); } };
  out.put(8);
  code(CLEAR);
  let was = pixels[0];
  for (let i = 1; i < pixels.length; i++) {
    const p = pixels[i], k = (was << 8) | p, known = table.get(k);
    if (known !== undefined) { was = known; continue; }
    code(was);
    if (next < 4096) { if (next === 1 << width) width += 1; table.set(k, next++); } else { code(CLEAR); table = new Map(); next = 258; width = 9; }
    was = p;
  }
  code(was); code(END);
  if (bits) block.push(held & 255);
  flush();
  out.put(0);
}

/** `rest` is awaited between pictures, so he keeps moving while it works. `delay` is in hundredths of a second. */
export async function gif(frames, w, h, delay, rest = async () => {}) {
  const colors = palette(frames.filter((_, i) => i % 4 === 0)), out = new Bytes(), near = new Int16Array(1 << 18).fill(-1), SAME = 255;
  // Smooth skies would turn into stripes, so the steps are mixed in a fixed pattern that stays still between pictures.
  const GRAIN = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v - 7.5) * 0.62), fit = (v) => (v < 0 ? 0 : v > 255 ? 255 : v | 0);
  const nearest = (r, g, b) => {
    const k = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
    if (near[k] >= 0) return near[k];
    let best = 0, d = Infinity;
    for (let i = 0; i < colors.length; i++) { const c = colors[i], e = (c[0] - r) ** 2 * 2 + (c[1] - g) ** 2 * 4 + (c[2] - b) ** 2 * 3; if (e < d) { d = e; best = i; } }
    return (near[k] = best);
  };
  out.add([...'GIF89a'].map((c) => c.charCodeAt(0)));
  out.short(w); out.short(h); out.put(0xf7, 0, 0);
  for (let i = 0; i < 256; i++) out.add(colors[i] ?? [0, 0, 0]);
  out.add([0x21, 0xff, 11, ...[...'NETSCAPE2.0'].map((c) => c.charCodeAt(0)), 3, 1, 0, 0, 0]); // loops forever
  let before = null;
  for (const px of frames) {
    const now = new Uint8Array(w * h);
    for (let y = 0, i = 0, j = 0; y < h; y++) for (let x = 0; x < w; x++, i++, j += 4) { const n = GRAIN[(y & 3) * 4 + (x & 3)]; now[i] = nearest(fit(px[j] + n), fit(px[j + 1] + n), fit(px[j + 2] + n)); }
    let x0 = 0, y0 = 0, x1 = w, y1 = h;
    if (before) {
      x0 = w; y0 = h; x1 = 0; y1 = 0;
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (now[i] !== before[i]) { if (x < x0) x0 = x; if (x >= x1) x1 = x + 1; if (y < y0) y0 = y; y1 = y + 1; }
      if (!x1) { x0 = 0; y0 = 0; x1 = 1; y1 = 1; }
    }
    const cw = x1 - x0, ch = y1 - y0, part = new Uint8Array(cw * ch);
    for (let y = 0, k = 0; y < ch; y++) for (let x = 0, i = (y + y0) * w + x0; x < cw; x++, i++, k++) part[k] = before && now[i] === before[i] ? SAME : now[i];
    out.put(0x21, 0xf9, 4, before ? 5 : 4); out.short(delay); out.put(SAME, 0);
    out.put(0x2c); out.short(x0); out.short(y0); out.short(cw); out.short(ch); out.put(0);
    squeeze(out, part);
    before = now;
    await rest();
  }
  out.put(0x3b);
  return out.data.slice(0, out.n);
}
