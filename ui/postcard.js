// Turns what he found on a research trip into a postcard you can open in a browser.

export const safe = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** Splits his answer into the line he says out loud and the full story. */
export function unpack(raw) {
  const text = raw.replace(/\s*\u2014\s*/g, ', ').trim();
  const m = text.match(/^\W*summary\W*:\W*(.+)$/im);
  const body = m ? text.slice(m.index + m[0].length).trim() : text;
  return { summary: (m ? m[1] : text.split('\n')[0]).replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_`#]/g, '').trim().slice(0, 320), body: body || (m ? m[1] : text) };
}

/** A small, strict subset of Markdown. Everything is escaped first, so a web page can never add code. */
function inline(s) {
  const links = [];
  const kept = s.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label, url) => {
    links.push(`<a href="${safe(url)}" rel="noreferrer noopener">${safe(label).replace(/\*\*/g, '')}</a>`);
    return `\u0001${links.length - 1}\u0002`;
  });
  return safe(kept).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\u0001(\d+)\u0002/g, (_, i) => links[i] ?? '');
}

export function html(markdown) {
  const out = [];
  let open = '';
  const close = () => { if (open) out.push(`</${open}>`); open = ''; };
  for (const line of markdown.replace(/[\u0001\u0002]/g, '').split('\n')) {
    const l = line.trim();
    const head = l.match(/^#{1,4}\s+(.+)/), bullet = l.match(/^[-*]\s+(.+)/), number = l.match(/^\d+[.)]\s+(.+)/);
    const want = bullet ? 'ul' : number ? 'ol' : '';
    if (want !== open) { close(); if (want) out.push(`<${want}>`); open = want; }
    if (!l) continue;
    if (head) out.push(`<h2>${inline(head[1])}</h2>`);
    else if (want) out.push(`<li>${inline((bullet ?? number)[1])}</li>`);
    else out.push(`<p>${inline(l)}</p>`);
  }
  close();
  return out.join('\n');
}

export function page(question, body, at = new Date()) {
  const date = at.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>${safe(question)}</title>
<style>
  body { margin: 0; padding: 48px 20px; background: #1b1b25; font: 16px/1.65 "Segoe UI", sans-serif; color: #2d2a33; }
  main { position: relative; max-width: 700px; margin: auto; padding: 44px 52px 36px; background: #fffaf0; border-radius: 6px; box-shadow: 0 18px 60px #0009; }
  main::before { content: ""; position: absolute; inset: 9px; border: 2px dashed #b9a6cf88; border-radius: 4px; pointer-events: none; }
  header { display: flex; gap: 24px; justify-content: space-between; align-items: flex-start; border-bottom: 1.5px solid #d9cfe3; padding-bottom: 18px; margin-bottom: 20px; }
  h1 { margin: 0; font-size: 25px; line-height: 1.25; overflow-wrap: anywhere; } h2 { margin: 26px 0 4px; font-size: 18px; }
  .from { margin: 7px 0 0; color: #7b7186; font-size: 14px; }
  svg { flex: none; transform: rotate(4deg); }
  p { margin: 9px 0; } li { margin: 5px 0; } a { color: #2b7a55; overflow-wrap: anywhere; } code { background: #efe7da; padding: 1px 5px; border-radius: 4px; }
  footer { margin-top: 30px; text-align: right; color: #7b7186; font-style: italic; }
  @media (max-width: 560px) { main { padding: 32px 26px; } }
</style></head><body><main>
<header><div><h1>${safe(question)}</h1><p class="from">sent from the internet, ${date}</p></div>
<svg width="74" height="88" viewBox="0 0 74 88" aria-hidden="true"><rect x="2" y="2" width="70" height="84" rx="3" fill="#24242f" stroke="#fff" stroke-width="4" stroke-dasharray="5 3"/><path d="M37 14C20 20 13 38 15 56c1 11 8 16 22 16s21-5 22-16c2-18-5-36-22-42z" fill="#363644"/><ellipse cx="37" cy="49" rx="16" ry="14" fill="#f3eff8"/><path d="M28 49q3-4 6 0M40 49q3-4 6 0" stroke="#24242f" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M34 54q3 3 6 0" stroke="#24242f" stroke-width="1.6" fill="none" stroke-linecap="round"/><path d="M41 24a7 7 0 1 0 5 10 6 6 0 0 1-5-10z" fill="#86f5b0"/></svg></header>
${html(body)}
<footer>wish you were here. or that i was home. lwk</footer>
</main></body></html>`;
}
