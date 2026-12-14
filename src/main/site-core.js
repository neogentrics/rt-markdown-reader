'use strict';
// A folder as a website (3.17): the parts that only decide things. Names, addresses, menus, tags, the page template and the
// report. No files are read or written here and there is no Electron, so a page and the tests run the same code.

const DOC_EXT = /\.(md|markdown|mdown|mkd|mkdn|mdwn|mdx)$/i;
const PICTURE_TYPES = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'bmp', 'ico', 'svg'];
const PICTURE_EXT = new RegExp(`\\.(${PICTURE_TYPES.join('|')})$`, 'i');
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/;
const FRONT_PAGES = ['index', 'readme', 'home'];     // the front page of the site, in this order
const COMPACT_OVER = 200;                            // above this many pages, a page's menu shows only its own part
const NAME_MAX = 80;

const natural = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });

const escapeHtml = (s) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/**
 * A name that is safe on every system: lower case, letters, numbers and dashes. `CON`, a name ending in a dot, `..`, emoji,
 * right-to-left marks and very long names can't make a bad path. Empty names become `page`.
 */
function safeName(raw, fallback = 'page') {
  let s = String(raw ?? '').normalize('NFC').toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  const letters = Array.from(s);
  if (letters.length > NAME_MAX) s = letters.slice(0, NAME_MAX).join('').replace(/-+$/g, '');
  if (!s) s = fallback;
  return WINDOWS_RESERVED.test(s) ? `${s}-page` : s;
}

/** The part of a file name before its last dot. */
const stemOf = (name) => String(name).replace(/\.[^.]*$/, '');
const extOf = (name) => { const m = /\.([^.]+)$/.exec(name); return m ? m[1].toLowerCase() : ''; };
const posix = (p) => String(p).replace(/\\/g, '/');
const dirOf = (rel) => { const i = rel.lastIndexOf('/'); return i < 0 ? '' : rel.slice(0, i); };
const baseOf = (rel) => rel.slice(rel.lastIndexOf('/') + 1);

/** "01-intro" shown as "intro" in a menu. The address keeps its number. */
const hideNumber = (name) => { const s = String(name).replace(/^\d+[\s._)-]+(?=\S)/, ''); return s || String(name); };

/** The address of `to` as seen from the page at `from`. Both are paths from the site's top, with `/`. */
function relHref(from, to, hash = '') {
  const a = dirOf(from).split('/').filter(Boolean);
  const b = to.split('/');
  const file = b.pop();
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const up = a.length - i;
  const parts = [...Array(up).fill('..'), ...b.slice(i), file].map((s) => (s === '..' ? s : encodeURIComponent(s)));
  return parts.join('/') + (hash ? `#${hash}` : '');
}

/**
 * Where a link written in the document at `fromRel` points, as a path from the source folder. A link that climbs out of the
 * folder, or names a drive or an address, is not followed (it returns null).
 */
function resolveInside(fromRel, target) {
  let t = String(target ?? '');
  try { t = decodeURIComponent(t); } catch { /* keep as written */ }
  t = t.replace(/\\/g, '/');
  if (!t || /^[a-z]:/i.test(t) || t.startsWith('/') || /^[a-z][a-z0-9+.-]*:/i.test(t)) return null;
  const out = dirOf(fromRel).split('/').filter(Boolean);
  for (const seg of t.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') { if (!out.length) return null; out.pop(); } else out.push(seg);
  }
  return out.join('/');
}

// ---------------------------------------------------------------- names and addresses

/**
 * Work out every page's and picture's place in the site, before anything is written, so every link can be checked.
 * @param {{ rel: string }[]} docs  documents, `rel` is the path from the source folder with `/`
 * @param {{ rel: string }[]} pictures
 * @returns {{ pages: { rel: string, out: string }[], pictures: { rel: string, out: string }[], folders: Map<string,string>,
 *   front: string, renamed: { rel: string, from: string, to: string }[] }}
 */
function planSite(docs, pictures = []) {
  const renamed = [];
  const folders = new Map([['', '']]);                // source folder -> output folder
  const used = new Map([['', new Set(['index.html', '404.html', 'all-pages.html', 'assets', 'tags'])]]);   // output folder -> names taken (lower case)
  const takenIn = (dir) => { if (!used.has(dir)) used.set(dir, new Set()); return used.get(dir); };

  const unique = (dir, want, kept) => {
    const taken = takenIn(dir);
    let n = 1;
    let name = want;
    for (;;) {
      const lower = kept(name).toLowerCase();
      if (!taken.has(lower)) { taken.add(lower); return name; }
      n += 1;
      name = `${want}-${n}`;
    }
  };

  const folderOut = (srcDir) => {
    if (folders.has(srcDir)) return folders.get(srcDir);
    const parent = folderOut(dirOf(srcDir));
    const first = safeName(baseOf(srcDir), 'folder');
    const name = unique(parent, first, (x) => x);
    const out = parent ? `${parent}/${name}` : name;
    folders.set(srcDir, out);
    return out;
  };

  const sorted = [...docs].sort((a, b) => natural(a.rel, b.rel));
  // Each folder's own front page: index, then README, then (at the top only) home.
  const frontOf = new Map();
  for (const d of sorted) {
    const dir = dirOf(d.rel);
    const rank = FRONT_PAGES.indexOf(safeName(stemOf(baseOf(d.rel))));
    if (rank < 0 || (rank === 2 && dir)) continue;
    const have = frontOf.get(dir);
    if (!have || rank < have.rank) frontOf.set(dir, { rel: d.rel, rank });
  }

  const pagesOut = [];
  for (const d of sorted) folderOut(dirOf(d.rel));
  for (const d of sorted) {
    const dir = dirOf(d.rel);
    const outDir = folders.get(dir);
    const isFront = frontOf.get(dir)?.rel === d.rel;
    let file;
    if (isFront) {
      file = 'index';
      takenIn(outDir).add('index.html');
    } else {
      const first = safeName(stemOf(baseOf(d.rel)));
      file = unique(outDir, first, (x) => `${x}.html`);
      if (file !== first) renamed.push({ rel: d.rel, from: `${first}.html`, to: `${file}.html` });
    }
    pagesOut.push({ rel: d.rel, out: `${outDir ? `${outDir}/` : ''}${file}.html` });
  }

  const picturesOut = [...pictures].sort((a, b) => natural(a.rel, b.rel)).map((p) => {
    const dir = dirOf(p.rel);
    const outDir = folderOut(dir);
    const ext = extOf(p.rel);
    const first = safeName(stemOf(baseOf(p.rel)), 'picture');
    const file = unique(outDir, first, (x) => `${x}.${ext}`);
    if (file !== first) renamed.push({ rel: p.rel, from: `${first}.${ext}`, to: `${file}.${ext}` });
    return { rel: p.rel, out: `${outDir ? `${outDir}/` : ''}${file}.${ext}` };
  });

  const front = frontOf.has('') ? pagesOut.find((p) => p.rel === frontOf.get('').rel).out : '';
  return { pages: pagesOut, pictures: picturesOut, folders, front, renamed };
}

// ---------------------------------------------------------------- the menu

/** Pages and folders as a tree, for the menu. `pages` carry { out, title, rel }. */
function menuTree(pages, folderNames) {
  const root = { name: '', path: '', dirs: new Map(), pages: [] };
  const at = (outDir) => {
    let node = root;
    let walked = '';
    for (const seg of outDir.split('/').filter(Boolean)) {
      walked = walked ? `${walked}/${seg}` : seg;
      if (!node.dirs.has(seg)) node.dirs.set(seg, { name: folderNames?.get(walked) ?? seg, path: walked, dirs: new Map(), pages: [] });
      node = node.dirs.get(seg);
    }
    return node;
  };
  for (const p of pages) at(dirOf(p.out)).pages.push(p);
  const order = (node) => {
    node.pages.sort((a, b) => (a.front === b.front ? 0 : a.front ? -1 : 1) || natural(baseOf(a.out), baseOf(b.out)));
    node.list = [...node.dirs.values()].sort((a, b) => natural(a.path, b.path));
    node.list.forEach(order);
  };
  order(root);
  return root;
}

const countPages = (node) => node.pages.length + node.list.reduce((n, d) => n + countPages(d), 0);
const slugId = (path) => `f-${safeName(path.replace(/\//g, '-'), 'top')}`;

/**
 * The menu for the page at `here`. Plain HTML, nothing runs. Folders are `<details>`. A big site shows a page only its own
 * part of the tree, and the rest is in all-pages.html.
 */
function menuHtml(root, here, { total, perFolder = 100 } = {}) {
  const compact = total > COMPACT_OVER;
  const hereDir = dirOf(here);
  const inside = (dirPath) => hereDir === dirPath || hereDir.startsWith(`${dirPath}/`);
  const item = (p) => `<li><a href="${escapeHtml(relHref(here, p.out))}"${p.out === here ? ' aria-current="page"' : ''}>${escapeHtml(p.label)}</a></li>`;
  const walk = (node, depth) => {
    const out = [];
    let shown = 0;
    for (const p of node.pages) {
      if (compact && shown >= perFolder) break;
      out.push(item(p)); shown += 1;
    }
    for (const d of node.list) {
      if (compact && shown >= perFolder) break;
      shown += 1;
      const open = inside(d.path);
      if (compact && !open) {
        out.push(`<li><a href="${escapeHtml(relHref(here, 'all-pages.html', slugId(d.path)))}">${escapeHtml(hideNumber(d.name))} <span class="count">(${countPages(d)})</span></a></li>`);
      } else {
        out.push(`<li><details${open || depth === 0 && !compact ? ' open' : ''}><summary>${escapeHtml(hideNumber(d.name))}</summary>${walk(d, depth + 1)}</details></li>`);
      }
    }
    const rest = (node.pages.length + node.list.length) - shown;
    if (compact && rest > 0) out.push(`<li><a href="${escapeHtml(relHref(here, 'all-pages.html', node.path ? slugId(node.path) : ''))}">…and ${rest} more</a></li>`);
    return `<ul>${out.join('')}</ul>`;
  };
  return walk(root, 0);
}

/** Every page, by folder, with a place for each folder to be linked to. */
function allPagesBody(root, here) {
  const walk = (node, level) => {
    const out = [];
    if (node.path) out.push(`<h${Math.min(6, level + 1)} id="${slugId(node.path)}">${escapeHtml(hideNumber(node.name))}</h${Math.min(6, level + 1)}>`);
    if (node.pages.length) out.push(`<ul>${node.pages.map((p) => `<li><a href="${escapeHtml(relHref(here, p.out))}">${escapeHtml(p.label)}</a></li>`).join('')}</ul>`);
    for (const d of node.list) out.push(walk(d, level + 1));
    return out.join('\n');
  };
  return walk(root, 1);
}

// ---------------------------------------------------------------- tags

/** A page for each tag. `byTag` is tag (as first written) -> pages. Returns { tag, out, pages }. */
function planTags(pageList) {
  const byKey = new Map();
  for (const p of pageList) {
    for (const tag of p.tags || []) {
      const k = tag.toLowerCase();
      if (!byKey.has(k)) byKey.set(k, { tag, pages: [] });
      byKey.get(k).pages.push(p);
    }
  }
  const taken = new Set(['index']);
  const out = [];
  for (const { tag, pages } of [...byKey.values()].sort((a, b) => natural(a.tag, b.tag))) {
    const first = safeName(tag, 'tag');
    let name = first;
    for (let n = 2; taken.has(name); n++) name = `${first}-${n}`;
    taken.add(name);
    out.push({ tag, out: `tags/${name}.html`, pages });
  }
  return out;
}

// ---------------------------------------------------------------- the page

const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https: http:; font-src 'self'; base-uri 'none'; form-action 'none'";

/** What a page says about itself, from the front matter and the document. Same order as 3.10's drafts: front matter, first heading, file name. */
function pageInfo(text, name) {
  const src = String(text || '').replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const fm = /^---[ \t]*\n([\s\S]*?)\n(?:---|\.\.\.)[ \t]*(?:\n|$)/.exec(src);
  const value = (names) => {
    if (!fm) return '';
    for (const line of fm[1].split('\n')) {
      const m = /^([\w-]+):[ \t]*(.*)$/.exec(line);
      if (m && names.includes(m[1].toLowerCase())) return m[2].trim().replace(/^(['"])(.*)\1$/, '$2').slice(0, 1000);
    }
    return '';
  };
  const tagsRaw = (() => {
    if (!fm) return [];
    const lines = fm[1].split('\n');
    for (let i = 0; i < lines.length; i++) {
      const m = /^(tags?|keywords):[ \t]*(.*)$/i.exec(lines[i]);
      if (!m) continue;
      const v = m[2].trim();
      const unq = (s) => s.trim().replace(/^(['"])(.*)\1$/, '$2').replace(/^#/, '').trim();
      if (v.startsWith('[')) return v.replace(/^\[|\]$/g, '').split(',').map(unq);
      if (v) return v.split(',').map(unq);
      const list = [];
      for (let j = i + 1; j < lines.length && /^\s*-\s+/.test(lines[j]); j++) list.push(unq(lines[j].replace(/^\s*-\s+/, '')));
      return list;
    }
    return [];
  })();
  const seen = new Set();
  const tags = tagsRaw.filter((t) => t && t.length <= 60 && !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase())).slice(0, 20);
  const body = fm ? src.slice(fm[0].length) : src;
  let fence = null;
  let heading = '';
  for (const line of body.split('\n')) {
    const f = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (f) { if (!fence) fence = f[1][0]; else if (f[1][0] === fence) fence = null; continue; }
    if (fence) continue;
    const h = /^\s{0,3}#\s+(.+?)\s*#*\s*$/.exec(line);
    if (h) { heading = h[1].replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`~]/g, '').trim(); break; }
  }
  const fileTitle = stemOf(String(name || '').split(/[\\/]/).pop() || '');
  const fmTitle = value(['title']);
  const title = fmTitle || heading || fileTitle || 'Untitled';
  const flag = (k) => value([k]).toLowerCase();
  return {
    title: title.slice(0, 300),
    label: fmTitle || heading ? title.slice(0, 300) : hideNumber(fileTitle || 'Untitled').slice(0, 300),
    date: value(['date']).slice(0, 40),
    description: value(['description', 'summary', 'excerpt']),
    tags,
    draft: flag('draft') === 'true' || flag('publish') === 'false' || flag('published') === 'false',
  };
}

const LAYOUT_CSS = `
.site-skip { position: absolute; left: -9999px; top: 0; background: var(--page); color: var(--text); padding: 8px 12px; z-index: 10; }
.site-skip:focus { left: 8px; top: 8px; }
.site-header { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 12px 24px; border-bottom: 1px solid var(--rule); font-family: var(--font-sans); }
.site-name { font-weight: 700; font-size: 1.05rem; color: var(--heading); text-decoration: none; }
.site-layout { display: flex; align-items: flex-start; gap: 8px; max-width: 1240px; margin: 0 auto; }
.site-menu { flex: 0 0 260px; box-sizing: border-box; padding: 20px 8px 40px 24px; font: 14px/1.5 var(--font-sans); position: sticky; top: 0; max-height: 100vh; overflow: auto; }
.site-menu ul { list-style: none; margin: 0; padding: 0 0 0 14px; }
.site-menu > ul { padding-left: 0; }
.site-menu a { color: var(--text); text-decoration: none; }
.site-menu a:hover, .site-menu a[aria-current="page"] { color: var(--accent); text-decoration: underline; }
.site-menu summary { cursor: pointer; font-weight: 600; color: var(--heading); padding: 2px 0; }
.site-menu .count { color: var(--muted); }
.site-main { flex: 1 1 0; min-width: 0; padding: 24px 32px 64px; }
.site-main .markdown-body { max-width: 860px; font-size: 16.5px; }
.site-meta { font: 13px var(--font-sans); color: var(--muted); margin: 0 0 18px; display: flex; flex-wrap: wrap; gap: 6px 14px; }
.site-meta a { color: var(--accent); }
.site-main a { text-decoration: underline; }
.site-foot { max-width: 1240px; margin: 0 auto; padding: 0 24px 32px; font: 12px var(--font-sans); color: var(--muted); }
.site-foot a { color: inherit; }
.markdown-body figure.diagram { margin: 1.2em 0; text-align: center; overflow-x: auto; }
.markdown-body figure.diagram svg { max-width: 100%; height: auto; }
.markdown-body .wikilink-missing { text-decoration: underline dotted; }
.site-list { max-width: 860px; font-family: var(--font-sans); }
#site-search { position: relative; flex: 0 1 320px; font: 14px var(--font-sans); }
.site-search-input { box-sizing: border-box; width: 100%; font: inherit; padding: 6px 10px; border-radius: 8px; border: 1px solid var(--rule-strong); background: var(--page); color: var(--text); }
.site-search-box { position: absolute; right: 0; top: calc(100% + 6px); width: min(560px, 92vw); max-height: 70vh; overflow: auto; z-index: 20; box-sizing: border-box; padding: 8px 10px; background: var(--page); border: 1px solid var(--rule-strong); border-radius: 10px; box-shadow: 0 8px 24px rgb(0 0 0 / 22%); }
.site-search-status { margin: 2px 0 6px; font-size: 12.5px; color: var(--muted); }
.site-search-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.site-search-list a { font-weight: 600; text-decoration: underline; }
.site-search-snippet { display: block; font-size: 12.5px; color: var(--text); overflow-wrap: anywhere; }
.site-search-snippet mark { background: var(--selection, rgb(255 213 79 / 55%)); color: inherit; border-radius: 2px; }
@media print { #site-search { display: none; } }
@media (max-width: 800px) { .site-layout { display: block; } .site-menu { position: static; max-height: none; border-bottom: 1px solid var(--rule); padding: 12px 18px; } .site-main { padding: 20px 18px 48px; } }
@media print { .site-menu, .site-header, .site-skip, .site-foot { display: none; } .site-main { padding: 0; } }
`;

/**
 * One page. Everything dynamic is escaped here and the HTML in `body` was cleaned before it got here.
 * @param {{ site: { name: string, theme: string, tone: string, footer: boolean }, page: { out: string, title: string, description?: string, date?: string, tags?: {tag:string,out:string}[], lang?: string, dir?: string, h1: boolean }, body: string, menu: string, extraHead?: string, searchBox?: boolean }} p
 */
function pageHtml({ site, page, body, menu, searchBox = false }) {
  const here = page.out;
  const css = relHref(here, 'assets/site.css');
  const home = relHref(here, 'index.html');
  const isFront = here === 'index.html';
  const title = isFront ? site.name : `${page.title} · ${site.name}`;
  const meta = [
    page.date && `<span class="site-date">${escapeHtml(page.date)}</span>`,
    ...(page.tags || []).map((t) => `<a class="site-tag" href="${escapeHtml(relHref(here, t.out))}">${escapeHtml(t.tag)}</a>`),
  ].filter(Boolean).join('');
  return `<!doctype html>
<html lang="${escapeHtml(page.lang || 'en')}"${page.dir === 'rtl' ? ' dir="rtl"' : ''} class="publish-root" data-theme="${escapeHtml(site.theme)}" data-tone="${site.tone === 'dark' ? 'dark' : 'light'}" data-font="sans">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${escapeHtml(CSP)}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="RT Markdown Reader">
${page.description ? `<meta name="description" content="${escapeHtml(page.description)}">\n` : ''}<title>${escapeHtml(title)}</title>
<link rel="stylesheet" href="${escapeHtml(css)}">
</head>
<body class="publish site">
<a class="site-skip" href="#rt-content">Skip to content</a>
<header class="site-header"><a class="site-name" href="${escapeHtml(home)}">${escapeHtml(site.name)}</a>${searchBox ? '<div id="site-search"></div>' : ''}</header>
<div class="site-layout">
<nav class="site-menu" aria-label="Pages">${menu}<p><a href="${escapeHtml(relHref(here, 'all-pages.html'))}">All pages</a></p></nav>
<main class="site-main" id="rt-content" tabindex="-1"><article class="markdown-body">
${page.h1 ? '' : `<h1>${escapeHtml(page.title)}</h1>\n`}${meta ? `<p class="site-meta">${meta}</p>\n` : ''}${body}
</article></main>
</div>
${site.footer ? '<footer class="site-foot">Made with <a href="https://neogentrics.com">RT Markdown Reader</a></footer>\n' : ''}${searchBox ? `<script src="${escapeHtml(relHref(here, 'assets/search.js'))}" defer></script>\n` : ''}</body>
</html>
`;
}

/** A plain page that is not a document: the list of every page, a tag, or "not found". */
function plainPage({ site, out, title, bodyHtml, menu = '', searchBox = false }) {
  return pageHtml({ site, page: { out, title, h1: true }, body: `<h1>${escapeHtml(title)}</h1>\n${bodyHtml}`, menu, searchBox });
}

module.exports = {
  DOC_EXT, PICTURE_EXT, PICTURE_TYPES, FRONT_PAGES, COMPACT_OVER, LAYOUT_CSS, CSP,
  escapeHtml, safeName, stemOf, extOf, posix, dirOf, baseOf, hideNumber, natural,
  relHref, resolveInside, planSite, menuTree, menuHtml, allPagesBody, countPages, slugId, planTags, pageInfo, pageHtml, plainPage,
};
