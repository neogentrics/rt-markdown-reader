'use strict';
// Search for a published site (3.17): the index the build writes, and the small script every page loads to use it.
// It works from a folder on a disk, so the index is plain .js files that hand their data to the script (a page opened from
// disk may not read .json). Nothing is sent anywhere: the index is read from the site's own folder.

const PART_BYTES = 1024 * 1024;               // one index file, about this big
const TOTAL_TEXT = 24 * 1024 * 1024;          // all the pages' words together; each page gets a share
const MIN_TEXT = 2000;
const MAX_TEXT = 20000;

/** Text safe to put inside a script file: the few things that could end a script or a line early are written another way. */
function safeJson(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(new RegExp(String.fromCharCode(0x2028), 'g'), '\\u2028')
    .replace(new RegExp(String.fromCharCode(0x2029), 'g'), '\\u2029');
}

/** How many characters of its words each page may add to the index, so a very big site stays a size a browser can search. */
function textShare(pages) {
  return Math.max(MIN_TEXT, Math.min(MAX_TEXT, Math.floor(TOTAL_TEXT / Math.max(1, pages))));
}

/**
 * @param {{ out: string, title: string, text?: string, headings?: string[] }[]} pages
 * @param {number} [partBytes]
 * @returns {{ path: string, data: string }[]}  the files to write: assets/search-index-0.js, -1.js …
 */
function buildIndex(pages, partBytes = PART_BYTES) {
  const share = textShare(pages.length);
  const entries = pages.map((p) => [p.out, String(p.title || '').slice(0, 200), (p.headings || []).join(' · ').slice(0, 1000), String(p.text || '').slice(0, share)]);
  const parts = [];
  let cur = [];
  let size = 0;
  for (const e of entries) {
    const n = safeJson(e).length;
    if (cur.length && size + n > partBytes) { parts.push(cur); cur = []; size = 0; }
    cur.push(e);
    size += n + 1;
  }
  if (cur.length || !parts.length) parts.push(cur);
  return parts.map((items, i) => ({ path: `assets/search-index-${i}.js`, data: `window.__rtSearch&&window.__rtSearch(${i},${parts.length},${safeJson(items)});\n` }));
}

/** The script on every page. Written as a function so it is checked like the rest, then written out as text. */
function client() {
  const root = document.getElementById('site-search');
  if (!root) return;
  const me = document.querySelector('script[src$="assets/search.js"]');
  const base = me ? me.src.replace(/search\.js(\?.*)?$/, '') : '';
  const link = (out) => base + '../' + out.split('/').map(encodeURIComponent).join('/');
  const items = [];
  const seen = new Set();
  let want = 1;
  let loading = false;
  let timer = null;

  const input = document.createElement('input');
  input.type = 'search';
  input.className = 'site-search-input';
  input.setAttribute('aria-label', 'Search this site');
  input.setAttribute('placeholder', 'Search');
  input.setAttribute('autocomplete', 'off');
  input.setAttribute('spellcheck', 'false');
  const status = document.createElement('p');
  status.className = 'site-search-status';
  status.setAttribute('role', 'status');
  const list = document.createElement('ul');
  list.className = 'site-search-list';
  list.hidden = true;
  const box = document.createElement('div');
  box.className = 'site-search-box';
  box.hidden = true;
  box.append(status, list);
  root.append(input, box);

  window.__rtSearch = (i, total, data) => {
    if (seen.has(i)) return;
    seen.add(i);
    for (const e of data) items.push(e);
    want = total;
    loading = false;
    run();
  };
  function load() {
    if (loading) return;
    const next = seen.size;
    if (next >= want) return;
    loading = true;
    const s = document.createElement('script');
    s.src = base + 'search-index-' + next + '.js';
    s.onerror = () => { loading = false; status.textContent = 'Search could not be loaded.'; };
    document.head.appendChild(s);
  }
  const words = (s) => (s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []);
  function snippet(text, tokens) {
    const low = text.toLowerCase();
    let at = -1;
    for (const t of tokens) { const i = low.indexOf(t); if (i >= 0 && (at < 0 || i < at)) at = i; }
    if (at < 0) return text.slice(0, 120);
    const from = Math.max(0, at - 40);
    return (from ? '…' : '') + text.slice(from, from + 140);
  }
  function mark(parent, text, tokens) {
    const low = text.toLowerCase();
    let pos = 0;
    while (pos < text.length) {
      let best = -1;
      let len = 0;
      for (const t of tokens) { const i = low.indexOf(t, pos); if (i >= 0 && (best < 0 || i < best)) { best = i; len = t.length; } }
      if (best < 0) break;
      parent.append(document.createTextNode(text.slice(pos, best)));
      const m = document.createElement('mark');
      m.textContent = text.slice(best, best + len);
      parent.append(m);
      pos = best + len;
    }
    parent.append(document.createTextNode(text.slice(pos)));
  }
  function run() {
    const tokens = words(input.value);
    list.replaceChildren();
    if (!tokens.length) { box.hidden = true; list.hidden = true; status.textContent = ''; return; }
    load();
    const scored = [];
    for (const e of items) {
      const title = e[1].toLowerCase();
      const heads = e[2].toLowerCase();
      const body = e[3].toLowerCase();
      let score = 0;
      let all = true;
      for (const t of tokens) {
        let s = 0;
        if (title.includes(t)) s += 10;
        if (heads.includes(t)) s += 4;
        if (body.includes(t)) s += 1;
        if (!s) { all = false; break; }
        score += s;
      }
      if (all) scored.push([score, e]);
    }
    scored.sort((a, b) => b[0] - a[0] || (a[1][1] < b[1][1] ? -1 : 1));
    const shown = scored.slice(0, 12);
    for (const [, e] of shown) {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = link(e[0]);
      a.textContent = e[1] || e[0];
      const p = document.createElement('span');
      p.className = 'site-search-snippet';
      mark(p, snippet(e[3], tokens), tokens);
      li.append(a, p);
      list.append(li);
    }
    box.hidden = false;
    list.hidden = !shown.length;
    status.textContent = shown.length ? shown.length + (scored.length > shown.length ? ' of ' + scored.length : '') + (shown.length === 1 ? ' page found' : ' pages found') : (seen.size < want || loading ? 'Searching…' : 'No pages found.');
  }
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 120); });
  input.addEventListener('focus', load);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { input.value = ''; run(); }
    if (e.key === 'ArrowDown') { const a = list.querySelector('a'); if (a) { e.preventDefault(); a.focus(); } }
  });
  list.addEventListener('keydown', (e) => {
    const links = [...list.querySelectorAll('a')];
    const i = links.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' && i < links.length - 1) { e.preventDefault(); links[i + 1].focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); (i > 0 ? links[i - 1] : input).focus(); }
    if (e.key === 'Escape') { input.focus(); input.value = ''; run(); }
  });
  document.addEventListener('click', (e) => { if (!root.contains(e.target)) box.hidden = true; });
  input.addEventListener('focus', () => { if (input.value) run(); });
}

const CLIENT_JS = `(${client.toString()})();\n`;

module.exports = { buildIndex, safeJson, textShare, CLIENT_JS, PART_BYTES };
