// Finding a Writing patterns spot on the rendered page. The page isn't the file: it curls quotes, joins
// dashes and dots, and wraps lines differently, so both sides are compared in one plain form.

/** Text with spaces, quotes, dashes and dots written one way, and where each character of it came from. */
export function plainForm(text) {
  let out = '';
  const from = [];
  const to = [];
  const put = (c, start, end) => { out += c; from.push(start); to.push(end); };
  for (const m of text.matchAll(/\s+|[‘’‚′]|[“”„″]|…|\.{2,}|[-‐-―]+|[\s\S]/gu)) {
    const c = m[0];
    const start = m.index;
    const end = start + c.length;
    if (/^\s/.test(c)) put(' ', start, end);
    else if (/^[‘’‚′]$/.test(c)) put("'", start, end);
    else if (/^[“”„″]$/.test(c)) put('"', start, end);
    else if (c === '…' || /^\.{2,}$/.test(c)) put('…', start, end);
    else if (/^[-‐-―]+$/.test(c)) put('-', start, end);
    else for (let k = 0; k < c.length; k++) put(c[k], start + k, start + k + 1);
  }
  return { text: out, from, to };
}

const isWord = (c) => !!c && /[\p{L}\p{N}]/u.test(c);
const head = (a, b) => { let n = 0; while (n < a.length && n < b.length && a[n] === b[n]) n++; return n; };
const tail = (a, b) => { let n = 0; while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n++; return n; };
const MOST = 40;       // how many likely places to weigh up for one spot

/** The first position in a sorted list of numbers that's at least `value`. */
const atLeast = (list, value) => {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid] < value) lo = mid + 1; else hi = mid; }
  return lo;
};

/**
 * @param {string} pageText  the page's text (find.js buildIndex)
 * @param {{line: number, offset: number}[]} blocks  where each source line's block starts in pageText, in order
 * @param {string} source  the text that was checked
 * @param {{start: number, quote: string, prefix: string, suffix: string}[]} spots
 * @returns {({start: number, end: number} | null)[]} one for each spot
 */
export function locate(pageText, blocks, source, spots) {
  const page = plainForm(pageText);
  const lineStarts = [0];
  for (let i = source.indexOf('\n'); i >= 0; i = source.indexOf('\n', i + 1)) lineStarts.push(i + 1);
  const lines = blocks.map((b) => b.line);
  return spots.map((spot) => {
    const quote = plainForm(spot.quote).text;
    if (!quote) return null;
    const prefix = plainForm(spot.prefix || '').text;
    const suffix = plainForm(spot.suffix || '').text;
    // Look from the block the spot's line is in.
    const line = atLeast(lineStarts, spot.start + 1) - 1;
    const block = blocks[atLeast(lines, line + 1) - 1];
    const hint = block ? atLeast(page.from, block.offset) : 0;
    const search = (start) => {
      let best = null;
      let score = -1;
      let seen = 0;
      for (let i = page.text.indexOf(quote, start); i >= 0 && seen < MOST; i = page.text.indexOf(quote, i + 1)) {
        const j = i + quote.length;
        if ((isWord(quote[0]) && isWord(page.text[i - 1])) || (isWord(quote[quote.length - 1]) && isWord(page.text[j]))) continue;
        seen++;
        const fit = tail(page.text.slice(Math.max(0, i - prefix.length), i), prefix) + head(page.text.slice(j, j + suffix.length), suffix);
        if (fit > score) { best = i; score = fit; }
        if (fit >= prefix.length + suffix.length) break;       // it couldn't fit better
      }
      return best;
    };
    let at = search(hint);
    if (at == null && hint) at = search(0);
    return at == null ? null : { start: page.from[at], end: page.to[at + quote.length - 1] };
  });
}
