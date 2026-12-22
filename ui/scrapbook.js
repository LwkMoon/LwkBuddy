// His scrapbook: the diary, the garden and everything you two did, as one page for your browser.
import { FLOWERS, WARDROBE } from './life.js';
import { safe } from './postcard.js';

const nice = (d) => new Date(`${d}T12:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

export function flower(kind, height = 96) {
  const [petal, heart] = FLOWERS[kind] ?? FLOWERS.daisy;
  const petals = Array.from({ length: 7 }, (_, i) => `<ellipse cx="30" cy="17" rx="7" ry="11" fill="${petal}" stroke="#0002" transform="rotate(${(i * 360) / 7} 30 28)"/>`).join('');
  return `<svg width="${(height * 60) / 100}" height="${height}" viewBox="0 0 60 100" aria-hidden="true"><path d="M30 34q-5 32 0 62" stroke="#5a9b6b" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M29 74q-20-2-20-16 16 0 20 16M30 66q18-4 19-16-16 0-19 16" fill="#6fb583"/>${petals}<circle cx="30" cy="28" r="7" fill="${heart}"/></svg>`;
}

export function scrapbook(life, diary) {
  const s = life.stats, g = life.games;
  const facts = [
    [s.days, s.days === 1 ? 'day together' : 'days together'], [s.best, 'days in a row, at best'], [s.chats, 'things you told me'],
    [s.focus >= 120 ? `${Math.floor(s.focus / 60)}h` : `${s.focus}m`, 'of focus, guarded'], [s.works, 'claude jobs watched'], [s.trips, 'expeditions'],
    [s.meals, 'files eaten'], [s.pets, 'pets'], [s.pokes, 'pokes. i counted'], [s.throws, 'times thrown. rude'],
    [`${g.win}:${g.lose}`, 'rock paper scissors, me first'], [g.best ? `${g.best}s` : '-', 'fastest you ever found me'],
  ].filter(([n]) => n !== 0 && n !== '0m' && n !== '0:0' && n !== '-');
  const worn = WARDROBE.map((w) => `<li class="${life.has(w.id) ? 'got' : ''}">${life.has(w.id) ? safe(w.name) : `??? <small>${safe(w.how)}</small>`}</li>`).join('');
  const pages = [...diary].reverse().map((d) => `<article><h3>${safe(nice(d.day))}</h3>${d.entry.split(/\n+/).map((p) => `<p>${safe(p)}</p>`).join('')}${d.dream ? `<p class="dream">dreamt: ${safe(d.dream)}</p>` : ''}</article>`).join('\n');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>lwk's scrapbook</title>
<style>
  body { margin: 0; padding: 48px 20px 80px; background: #1b1b25; color: #2d2a33; font: 16px/1.65 "Segoe UI", sans-serif; }
  main { max-width: 760px; margin: auto; padding: 46px 54px; background: #fffaf0; border-radius: 6px; box-shadow: 0 18px 60px #0009; }
  h1 { margin: 0; font: 700 34px/1.2 "Segoe Print", "Segoe UI", sans-serif; } h1 + p { margin: 6px 0 30px; color: #7b7186; }
  h2 { margin: 42px 0 14px; padding-bottom: 6px; border-bottom: 1.5px solid #d9cfe3; font: 700 21px "Segoe Print", "Segoe UI", sans-serif; }
  dl { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 18px 22px; margin: 0; } dl div { display: flex; flex-direction: column-reverse; justify-content: flex-end; }
  dt { color: #7b7186; font-size: 14px; line-height: 1.35; } dd { margin: 0; font-size: 27px; font-weight: 700; line-height: 1.2; color: #2b7a55; }
  .garden { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 4px 14px; min-height: 60px; border-bottom: 7px solid #a9794a; border-radius: 0 0 6px 6px; }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 9px; } li { padding: 5px 14px; border-radius: 99px; background: #efe7da; color: #7b7186; } li.got { background: #d5f3e0; color: #1f5c3f; font-weight: 600; }
  article { margin: 0 0 30px; } h3 { margin: 0; font-size: 15px; color: #7b7186; font-weight: 600; } article p { margin: 6px 0; font: 16px/1.75 "Segoe Print", "Segoe UI", sans-serif; } .dream { color: #6b5aa8; }
  @media (max-width: 560px) { main { padding: 32px 24px; } }
</style></head><body><main>
<h1>lwk's scrapbook</h1><p>private. well. you can look.</p>
<dl>${facts.map(([n, t]) => `<div><dt>${safe(t)}</dt><dd>${safe(String(n))}</dd></div>`).join('')}</dl>
<h2>the garden</h2>
<div class="garden">${life.garden.slice(-60).map((f) => `<span title="${safe(f.kind)}, ${safe(String(f.day))}">${flower(f.kind)}</span>`).join('') || '<p>nothing yet. it grows when you focus.</p>'}</div>
<p>${safe(life.plantLine)}.</p>
<h2>the wardrobe</h2><ul>${worn}</ul>
<h2>the diary</h2>
${pages || '<p>empty. i write when i sleep.</p>'}
</main></body></html>`;
}
