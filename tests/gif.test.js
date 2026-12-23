import test from 'node:test';
import assert from 'node:assert/strict';
import { gif, palette } from '../ui/gif.js';

/** A small reader, written separately, to check what the writer made. */
function read(b) {
  let p = 13 + 768; const w = b[6] | b[7] << 8, h = b[8] | b[9] << 8, colors = b.slice(13, p), frames = [];
  let canvas = new Uint8Array(w * h * 3), clear = -1;
  while (b[p] !== 0x3b) {
    if (b[p] === 0x21) { if (b[p + 1] === 0xf9) clear = b[p + 3] & 1 ? b[p + 6] : -1; p += 2; while (b[p]) p += b[p] + 1; p += 1; continue; }
    assert.equal(b[p], 0x2c);
    const [x, y, fw, fh] = [1, 3, 5, 7].map((i) => b[p + i] | b[p + i + 1] << 8);
    p += 10; const min = b[p++], data = [];
    while (b[p]) { data.push(...b.slice(p + 1, p + 1 + b[p])); p += b[p] + 1; } p += 1;
    let bit = 0, width = min + 1, table, last = null; const out = [], reset = () => { table = [...Array(1 << min).keys()].map((i) => [i]); table.push(null, null); width = min + 1; last = null; };
    reset();
    for (;;) {
      let c = 0; for (let i = 0; i < width; i++, bit++) c |= ((data[bit >> 3] >> (bit & 7)) & 1) << i;
      if (c === 1 << min) { reset(); continue; }
      if (c === (1 << min) + 1) break;
      const e = table[c] ?? [...last, last[0]]; assert.ok(c <= table.length);
      out.push(...e); if (last && table.length < 4096) table.push([...last, e[0]]);
      if (table.length === 1 << width && width < 12) width += 1; last = e;
    }
    assert.equal(out.length, fw * fh);
    canvas = canvas.slice();
    out.forEach((c, i) => { if (c !== clear) canvas.set(colors.slice(c * 3, c * 3 + 3), ((y + Math.floor(i / fw)) * w + x + i % fw) * 3); });
    frames.push(canvas);
  }
  return { w, h, frames };
}

test('what goes in comes out, even when the code table fills up', async () => {
  const w = 120, h = 90, frames = [0, 1, 2, 2].map((n) => { const px = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) { const x = i % w, y = Math.floor(i / w), ball = Math.hypot(x - 30 - n * 20, y - 45) < 14; px.set(ball ? [255, 158, 196, 255] : [(x * 7 + y * 13) % 5 * 50, (x * y) % 6 * 40, (x ^ y) % 4 * 60, 255], i * 4); } return px; });
  const out = read(await gif(frames, w, h, 7));
  assert.deepEqual([out.w, out.h, out.frames.length], [w, h, 4]);
  out.frames.forEach((f, n) => { let off = 0; for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) off += Math.abs(f[i * 3 + c] - frames[n][i * 4 + c]); assert.ok(off / (w * h * 3) < 6, `picture ${n} is off by ${off / (w * h * 3)}`); });
});

test('colours: never more than there is room for', () => {
  const px = new Uint8ClampedArray(4 * 40_000).map((_, i) => (Math.imul(i ^ (i >>> 7), 2654435761) >>> 19) % 256);
  const p = palette([px]);
  assert.ok(p.length <= 255 && p.length > 200 && p.flat().every((v) => v >= 0 && v <= 255));
  assert.equal(palette([new Uint8ClampedArray(400).fill(9)]).length, 1);
});
