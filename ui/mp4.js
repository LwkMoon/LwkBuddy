// Puts compressed pictures into an MP4 file. Just enough of the format for one short silent video.
// `parts` are { data: Uint8Array, key: boolean }, all shown equally long. `setup` is what the compressor says about itself (avcC).

const n32 = (v) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255], n16 = (v) => [(v >> 8) & 255, v & 255];
const letters = (s) => [...s].map((c) => c.charCodeAt(0)), none = (n) => new Array(n).fill(0);
const box = (name, ...inside) => { const body = inside.flat(); return [...n32(body.length + 8), ...letters(name), ...body]; };
const GRID = [...n32(0x10000), ...none(12), ...n32(0x10000), ...none(12), ...n32(0x40000000)];

export function mp4(parts, setup, w, h, fps) {
  const SCALE = 15360, each = Math.round(SCALE / fps), long = each * parts.length, keys = parts.flatMap((p, i) => (p.key ? [i + 1] : []));
  const front = box('ftyp', letters('isom'), n32(512), letters('isomiso2avc1mp41'));
  const moov = (at) => box('moov',
    box('mvhd', n32(0), none(8), n32(SCALE), n32(long), n32(0x10000), n16(0x100), none(10), GRID, none(24), n32(2)),
    box('trak',
      box('tkhd', n32(3), none(8), n32(1), none(4), n32(long), none(8), none(8), GRID, n32(w << 16), n32(h << 16)),
      box('mdia',
        box('mdhd', n32(0), none(8), n32(SCALE), n32(long), n16(0x55c4), none(2)),
        box('hdlr', none(8), letters('vide'), none(12), letters('lwk'), none(1)),
        box('minf',
          box('vmhd', n32(1), none(8)),
          box('dinf', box('dref', none(4), n32(1), box('url ', n32(1)))),
          box('stbl',
            box('stsd', none(4), n32(1), box('avc1', none(6), n16(1), none(16), n16(w), n16(h), n32(0x480000), n32(0x480000), none(4), n16(1), none(32), n16(24), n16(0xffff), box('avcC', [...setup]))),
            box('stts', none(4), n32(1), n32(parts.length), n32(each)),
            box('stss', none(4), n32(keys.length), keys.flatMap(n32)),
            box('stsc', none(4), n32(1), n32(1), n32(parts.length), n32(1)),
            box('stsz', none(8), n32(parts.length), parts.flatMap((p) => n32(p.data.length))),
            box('stco', none(4), n32(1), n32(at)))))));
  const size = parts.reduce((s, p) => s + p.data.length, 0), head = [...front, ...moov(front.length + moov(0).length + 8), ...n32(size + 8), ...letters('mdat')];
  const out = new Uint8Array(head.length + size);
  out.set(head);
  let at = head.length;
  for (const p of parts) { out.set(p.data, at); at += p.data.length; }
  return out;
}
