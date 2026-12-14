'use strict';
// A folder as a website (3.17): looks through the folder, works out the site, and writes it. The source folder is only ever
// read. The pages themselves are made by `host` (in the app that is the window, where the Markdown engine and the diagram
// drawing live; in tests it is a stand-in), so this file has no Electron and can be tested with real folders.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { LIMITS: FOLDER_LIMITS, SKIP_DIRS } = require('./folders');
const { isInside } = require('./files');
const { readRules, ignoredBy } = require('./site-ignore');
const core = require('./site-core');
const search = require('./site-search');

const LIMITS = Object.freeze({
  ...FOLDER_LIMITS,                         // 5,000 documents, 10 folders deep: the same as the Files panel
  maxDocBytes: 10 * 1024 * 1024,
  maxPictureBytes: 25 * 1024 * 1024,
  maxPictures: 10000,
  warnBytes: 500 * 1024 * 1024,
});

const LOCKED = /\.mdlock$/i;

class SiteError extends Error {
  constructor(message, code) { super(message); this.code = code; }
}

// ---------------------------------------------------------------- looking through the folder

/**
 * Files Windows marks hidden (the attribute, not a leading dot), as lower-case full paths. `null` if it can't be asked.
 * Only asked on Windows.
 */
function windowsHidden(root) {
  return new Promise((resolve) => {
    const script = '[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-ChildItem -LiteralPath $env:RT_SITE_ROOT -Recurse -Force -Attributes Hidden -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName }';
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { env: { ...process.env, RT_SITE_ROOT: root }, timeout: 60000, maxBuffer: 256 * 1024 * 1024, windowsHide: true, encoding: 'utf8' }, (err, out) => {
      if (err) { resolve(null); return; }
      resolve(new Set(String(out).split(/\r?\n/).filter(Boolean).map((p) => p.toLowerCase())));
    });
  });
}

/**
 * Look through a folder: which documents and pictures would go on the site, and what is left out and why.
 * Nothing is read except folder lists and ignore files.
 * @param {string} root
 * @param {{ limits?: object, hidden?: (root: string) => Promise<Set<string> | null> }} [opts]
 * @returns {Promise<{ docs: { rel: string, abs: string, size: number }[], pictures: { rel: string, abs: string, size: number }[],
 *   leftOut: { rel: string, why: string, kind: 'file' | 'folder', note?: string }[], truncated: boolean, warnings: string[] }>}
 */
async function scanSource(root, { limits = LIMITS, hidden = process.platform === 'win32' ? windowsHidden : null } = {}) {
  const docs = [];
  const pictures = [];
  const leftOut = [];
  const warnings = [];
  let truncated = false;
  const hiddenSet = hidden ? await hidden(root) : null;
  if (hidden && !hiddenSet) warnings.push('Windows would not say which files are hidden, so only names starting with a dot were treated as hidden.');
  const skip = (rel, why, kind, note) => leftOut.push({ rel, why, kind, ...(note ? { note } : {}) });

  async function walk(dir, rel, stack, depth) {
    let entries;
    try { entries = await fs.promises.readdir(dir, { withFileTypes: true }); } catch { skip(rel || '.', 'unreadable', 'folder'); return; }
    entries.sort((a, b) => core.natural(a.name, b.name));
    const rules = await readRules(dir, new Set(entries.filter((e) => e.isFile()).map((e) => e.name)));
    if (rules?.failed) { skip(rel || '.', 'rules', 'folder', 'an ignore file in it could not be read'); return; }
    const here = rules ? [...stack, ...rules.rules.map((r) => ({ base: rel, ...r }))] : stack;

    for (const e of entries) {
      const abs = path.join(dir, e.name);
      const sub = rel ? `${rel}/${e.name}` : e.name;
      const isDir = e.isDirectory();
      const isFile = e.isFile();
      const doc = isFile && (core.DOC_EXT.test(e.name) || LOCKED.test(e.name));
      const pic = isFile && core.PICTURE_EXT.test(e.name);
      if (!isDir && !doc && !pic && !e.isSymbolicLink()) continue;            // a file that is neither: nothing to say about it

      if (e.isSymbolicLink()) { skip(sub, 'link', 'file'); continue; }
      if (e.name.startsWith('.') || hiddenSet?.has(abs.toLowerCase())) { skip(sub, 'hidden', isDir ? 'folder' : 'file'); continue; }
      if (isDir && SKIP_DIRS.has(e.name)) { skip(sub, 'hidden', 'folder'); continue; }
      const by = ignoredBy(here, sub, isDir);
      if (by) { skip(sub, 'ignored', isDir ? 'folder' : 'file', by); continue; }
      if (isDir) {
        if (depth >= limits.maxDepth) { skip(sub, 'deep', 'folder'); continue; }
        await walk(abs, sub, here, depth + 1);
        continue;
      }
      if (LOCKED.test(e.name)) { skip(sub, 'locked', 'file'); continue; }
      let size = 0;
      try { size = (await fs.promises.stat(abs)).size; } catch { skip(sub, 'unreadable', 'file'); continue; }
      if (doc) {
        if (size > limits.maxDocBytes) { skip(sub, 'big', 'file'); continue; }
        if (docs.length >= limits.maxFiles) { truncated = true; skip(sub, 'many', 'file'); continue; }
        docs.push({ rel: sub, abs, size });
      } else {
        if (size > limits.maxPictureBytes) { skip(sub, 'big', 'file'); continue; }
        if (pictures.length >= limits.maxPictures) { truncated = true; skip(sub, 'many', 'file'); continue; }
        pictures.push({ rel: sub, abs, size });
      }
    }
  }

  await walk(root, '', [], 0);
  return { docs, pictures, leftOut, truncated, warnings };
}

/** Every document's title, date, tags and so on, and drafts taken out. Documents are read a few at a time. */
async function readHeads(docs, leftOut, limits = LIMITS) {
  const kept = [];
  let next = 0;
  const worker = async () => {
    for (;;) {
      const i = next++;
      if (i >= docs.length) return;
      const d = docs[i];
      let text;
      try { text = await fs.promises.readFile(d.abs, 'utf8'); } catch { d.gone = true; leftOut.push({ rel: d.rel, why: 'unreadable', kind: 'file' }); continue; }
      if (text.length > limits.maxDocBytes) { d.gone = true; leftOut.push({ rel: d.rel, why: 'big', kind: 'file' }); continue; }
      d.info = core.pageInfo(text, path.basename(d.rel));
      if (d.info.draft) { d.gone = true; leftOut.push({ rel: d.rel, why: 'draft', kind: 'file' }); }
    }
  };
  await Promise.all(Array.from({ length: Math.min(16, docs.length) }, worker));
  for (const d of docs) if (!d.gone) kept.push(d);
  return kept;
}

/** The counts the dialog shows before anything is written. */
function summarize(prep) {
  const count = (why) => prep.leftOut.filter((x) => x.why === why).length;
  const bytes = prep.docs.reduce((n, d) => n + d.size, 0) + prep.pictures.reduce((n, p) => n + p.size, 0);
  return {
    pages: prep.docs.length,
    pictures: prep.pictures.length,
    bytes,
    leftOut: {
      locked: count('locked'), hidden: count('hidden') + count('link'), ignored: count('ignored'), big: count('big'),
      draft: count('draft'), other: prep.leftOut.length - ['locked', 'hidden', 'link', 'ignored', 'big', 'draft'].reduce((n, w) => n + count(w), 0),
    },
    list: prep.leftOut.slice(0, 2000),
    truncated: prep.truncated,
    tooLarge: bytes > LIMITS.warnBytes,
    warnings: prep.warnings,
  };
}

/** The quick look the dialog does. */
async function lookAt(root, opts) {
  const prep = await scanSource(root, opts);
  prep.docs = await readHeads(prep.docs, prep.leftOut);
  return { prep, summary: summarize(prep) };
}

// ---------------------------------------------------------------- the place the site goes

/** A path with its links resolved, as far as it exists: a link in the way can't hide where something really goes. */
async function realish(p) {
  let cur = path.resolve(p);
  const rest = [];
  for (;;) {
    try { return path.join(await fs.promises.realpath(cur), ...rest.reverse()); } catch { /* not there yet */ }
    const up = path.dirname(cur);
    if (up === cur) return path.resolve(p);
    rest.push(path.basename(cur));
    cur = up;
  }
}

/**
 * Is this a place a site can go? It must be new or empty, and not inside the folder being published (the site would be read back in).
 * @returns {Promise<{ ok: true, exists: boolean } | { ok: false, reason: string, message: string }>}
 */
async function checkOutput(out, root) {
  if (typeof out !== 'string' || !path.isAbsolute(out)) return { ok: false, reason: 'path', message: 'Choose a folder for the site.' };
  const realOut = await realish(out);
  const realRoot = await realish(root);
  if (isInside(realRoot, realOut)) return { ok: false, reason: 'inside', message: 'The site can’t go inside the folder you’re publishing. Pick a different place.' };
  if (isInside(realOut, realRoot)) return { ok: false, reason: 'around', message: 'The site’s folder can’t hold the folder you’re publishing. Pick a different place.' };
  let st = null;
  try { st = await fs.promises.stat(out); } catch { /* new */ }
  if (!st) return { ok: true, exists: false };
  if (!st.isDirectory()) return { ok: false, reason: 'file', message: 'That is a file, not a folder.' };
  const names = await fs.promises.readdir(out).catch(() => ['?']);
  if (names.length) return { ok: false, reason: 'full', message: 'That folder already has files in it. Pick a new or empty folder.' };
  return { ok: true, exists: true };
}

// ---------------------------------------------------------------- writing

const sha = (data) => crypto.createHash('sha256').update(data).digest('hex');

/** KaTeX's fonts and sheet, trimmed: only the .woff2 files, and none at all if no page has maths. */
function siteCss(css, needMath) {
  let out = String(css || '');
  if (!needMath) return out.replace(/@font-face\s*{[^}]*KaTeX[^}]*}/g, '');
  return out.replace(/src:url\("(\.\/fonts\/[^"]+\.woff2)"\) format\("woff2"\)(?:,url\([^)]*\) format\("[^"]*"\))*/g, 'src:url("$1") format("woff2")');
}

const NOT_FOUND = (site) => `<!doctype html>
<html lang="en" data-theme="${core.escapeHtml(site.theme)}" data-tone="${site.tone === 'dark' ? 'dark' : 'light'}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${core.escapeHtml(core.CSP)}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Page not found · ${core.escapeHtml(site.name)}</title>
<style>body{font:18px/1.6 system-ui,sans-serif;max-width:34rem;margin:15vh auto;padding:0 1.2rem;color:${site.tone === 'dark' ? '#e6e9ef' : '#1f2430'};background:${site.tone === 'dark' ? '#171a21' : '#ffffff'}}a{color:inherit}</style>
</head>
<body>
<h1>Page not found</h1>
<p>There is no page at this address. <a href="index.html">Go to the front page of ${core.escapeHtml(site.name)}</a>.</p>
</body>
</html>
`;

/**
 * Make the site.
 * @param {object} o
 * @param {string} o.root  the folder to publish (only ever read)
 * @param {string} o.out  where the site goes: new or empty
 * @param {string} o.name  the site's name
 * @param {{ id: string, tone: string, swatch?: object }} o.theme
 * @param {boolean} [o.footer]
 * @param {string} [o.css]  the site's style sheet (dist/export.css)
 * @param {string} [o.fontsDir]  where that sheet's fonts are
 * @param {{ begin: Function, page: Function, svg: Function, end?: Function }} o.host  makes the pages (see site-html.js)
 * @param {(p: { done: number, total: number, page: string }) => void} [o.onProgress]
 * @param {() => boolean} [o.isCancelled]
 * @param {{ prep?: object, limits?: object, hidden?: Function }} [o.testing]
 * @returns {Promise<object>} what happened. On cancel or on an error the folder made for the site is removed.
 */
async function buildSite(o) {
  const { root, out, name, theme, footer = true, css = '', fontsDir = '', host, onProgress = () => {}, isCancelled = () => false } = o;
  const limits = o.testing?.limits || LIMITS;
  const made = await checkOutput(out, root);
  if (!made.ok) throw new SiteError(made.message, made.reason);
  await fs.promises.mkdir(out, { recursive: true });
  const outCreated = true;            // the folder is new or was empty: what is in it from here on, this function put there

  const written = new Map();          // path in the site -> { size, hash }
  const write = async (rel, data) => {
    const abs = path.join(out, ...rel.split('/'));
    if (!isInside(out, abs) || abs === path.resolve(out)) throw new SiteError('A page tried to go outside the site’s folder.', 'escape');
    await fs.promises.mkdir(path.dirname(abs), { recursive: true });
    await fs.promises.writeFile(abs, data);
    written.set(rel, { size: Buffer.byteLength(data), hash: sha(data) });
  };

  try {
    const prep = o.testing?.prep || await (async () => {
      const p = await scanSource(root, { limits, hidden: o.testing?.hidden === undefined ? undefined : o.testing.hidden });
      p.docs = await readHeads(p.docs, p.leftOut, limits);
      return p;
    })();
    if (!prep.docs.length) throw new SiteError('There are no documents in that folder to publish.', 'empty');
    if (isCancelled()) throw new SiteError('canceled', 'canceled');

    const plan = core.planSite(prep.docs, prep.pictures);
    const infoOf = new Map(prep.docs.map((d) => [d.rel, d.info]));
    const pages = plan.pages.map((p) => {
      const info = infoOf.get(p.rel);
      return { ...p, title: info.title, label: info.label, date: info.date, description: info.description, tags: info.tags, front: p.out === plan.front || p.out.endsWith('/index.html') };
    });
    const tags = core.planTags(pages);
    const tagOut = new Map(tags.map((t) => [t.tag.toLowerCase(), t]));
    const tree = core.menuTree(pages.map((p) => ({ ...p })), new Map([...plan.folders].map(([src, outDir]) => [outDir, path.posix.basename(src)])));
    const total = pages.length;
    const site = { name: String(name || path.basename(root) || 'Website').slice(0, 200), theme: theme.id, tone: theme.tone, footer: !!footer };
    const sourceOf = new Map(prep.docs.map((d) => [d.rel, d]));
    const pictureSource = new Map(prep.pictures.map((p) => [p.rel, p]));
    const report = { problems: [], more: 0, removed: 0, external: 0, renamed: plan.renamed.slice(), diagrams: 0, diagramsFailed: 0 };
    const problem = (p) => { if (report.problems.length < 5000) report.problems.push(p); else report.more += 1; };      // a folder full of broken links must not fill memory
    const usedPictures = new Set();
    const searchDocs = [];             // what the search index holds: each page's title, headings and words
    const refs = new Set();            // places in the site that pages point to; read back at the end
    let needMath = false;

    // A drawing (.svg) that can't be made safe is decided now, so no page points to one that was left out.
    const cleanSvg = new Map();
    const carried = [];
    for (const p of plan.pictures) {
      if (!/\.svg$/i.test(p.rel)) { carried.push(p); continue; }
      try {
        const clean = await host.svg((await fs.promises.readFile(pictureSource.get(p.rel).abs)).toString('utf8'));
        if (clean == null) { problem({ type: 'picture', page: '', target: p.rel, note: 'is a drawing that could not be made safe, so it was left out' }); continue; }
        cleanSvg.set(p.rel, clean);
        carried.push(p);
      } catch { problem({ type: 'picture', page: '', target: p.rel, note: 'could not be read' }); }
    }
    await host.begin({ pages: plan.pages, pictures: carried, theme });

    let done = 0;
    for (const page of pages) {
      if (isCancelled()) throw new SiteError('canceled', 'canceled');
      onProgress({ done, total, page: page.title });
      const src = sourceOf.get(page.rel);
      let text;
      try { text = await fs.promises.readFile(src.abs, 'utf8'); } catch { problem({ type: 'page', page: page.rel, note: 'could not be read' }); done += 1; continue; }
      if (text.length > limits.maxDocBytes) { problem({ type: 'page', page: page.rel, note: 'is too big' }); done += 1; continue; }
      const res = await host.page({ rel: page.rel, out: page.out, text });
      for (const p of res.report || []) problem({ ...p, page: page.rel });
      report.removed += res.removed || 0;
      report.external += res.external || 0;
      report.diagrams += res.diagrams || 0;
      report.diagramsFailed += res.diagramsFailed || 0;
      if (res.math) needMath = true;
      searchDocs.push({ out: page.out, title: page.title, text: res.text || '', headings: (res.headings || []).map((h) => h.text) });
      for (const r of res.pictures || []) usedPictures.add(r);
      for (const r of res.refs || []) refs.add(r);
      const html = core.pageHtml({
        site,
        page: { out: page.out, title: page.title, description: page.description, date: page.date, tags: page.tags.map((t) => tagOut.get(t.toLowerCase())).filter(Boolean), lang: res.lang, dir: res.dir, h1: !!res.startsWithHeading },
        body: res.html,
        menu: core.menuHtml(tree, page.out, { total }),
        searchBox: true,
      });
      await write(page.out, html);
      done += 1;
    }

    // Pictures: only the ones a page uses, and only after they pass.
    let copied = 0;
    for (const p of carried) {
      if (!usedPictures.has(p.rel)) continue;
      if (isCancelled()) throw new SiteError('canceled', 'canceled');
      const src = pictureSource.get(p.rel);
      try {
        const data = cleanSvg.has(p.rel) ? Buffer.from(cleanSvg.get(p.rel), 'utf8') : await fs.promises.readFile(src.abs);
        await write(p.out, data);
        copied += 1;
      } catch { problem({ type: 'picture', page: '', target: p.rel, note: 'could not be read' }); }
    }

    // The pages that are not documents.
    const hasFront = !!plan.front;
    const base = { site, searchBox: true };
    if (!hasFront) {
      await write('index.html', core.plainPage({ ...base, out: 'index.html', title: site.name, bodyHtml: core.allPagesBody(tree, 'index.html'), menu: core.menuHtml(tree, 'index.html', { total }) }).replace('<h1>', '<h1 class="site-title">'));
    }
    await write('all-pages.html', core.plainPage({ ...base, out: 'all-pages.html', title: 'All pages', bodyHtml: `<div class="site-list">${core.allPagesBody(tree, 'all-pages.html')}${tags.length ? `<h2 id="tags">Tags</h2><ul>${tags.map((t) => `<li><a href="${core.escapeHtml(core.relHref('all-pages.html', t.out))}">${core.escapeHtml(t.tag)}</a> (${t.pages.length})</li>`).join('')}</ul>` : ''}</div>` }));
    for (const t of tags) {
      const list = t.pages.slice().sort((a, b) => core.natural(a.title, b.title));
      await write(t.out, core.plainPage({ ...base, out: t.out, title: `Tag: ${t.tag}`, bodyHtml: `<ul class="site-list">${list.map((p) => `<li><a href="${core.escapeHtml(core.relHref(t.out, p.out))}">${core.escapeHtml(p.title)}</a></li>`).join('')}</ul>`, menu: core.menuHtml(tree, t.out, { total }) }));
    }
    await write('404.html', NOT_FOUND(site));
    await write('assets/search.js', search.CLIENT_JS);
    for (const part of search.buildIndex(searchDocs)) await write(part.path, part.data);
    await write('.nojekyll', '');
    await write('assets/site.css', `${siteCss(css, needMath)}\n${core.LAYOUT_CSS}`);
    if (needMath && fontsDir) {
      for (const m of siteCss(css, true).matchAll(/url\("\.\/fonts\/([^"]+\.woff2)"\)/g)) {
        try { await write(`assets/fonts/${m[1]}`, await fs.promises.readFile(path.join(fontsDir, m[1]))); } catch { /* a missing font only costs the maths its look */ }
      }
    }

    // Read it back: every place a page points to is there.
    for (const r of refs) {
      if (written.has(r)) continue;
      const exists = await fs.promises.stat(path.join(out, ...r.split('/'))).then(() => true, () => false);
      if (!exists) problem({ type: 'check', page: '', target: r, note: 'is pointed to but was not written' });
    }
    await host.end?.();

    let bytes = 0;
    for (const f of written.values()) bytes += f.size;
    return {
      out, pages: total, pictures: copied, bytes, tags: tags.length, tooLarge: bytes > LIMITS.warnBytes,
      files: [...written].map(([p, f]) => ({ path: p, ...f })),
      report, leftOut: prep.leftOut, truncated: prep.truncated, warnings: prep.warnings, front: plan.front || 'index.html',
    };
  } catch (err) {
    try { await host.end?.(); } catch { /* the build is over either way */ }
    if (outCreated) await removeMade(out);
    if (err instanceof SiteError && err.code === 'canceled') return { canceled: true };
    throw err;
  }
}

/** Remove the folder the build made. Only called for a folder this build created or found empty. */
async function removeMade(out) {
  await fs.promises.rm(out, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
}

module.exports = { LIMITS, SiteError, scanSource, readHeads, summarize, lookAt, checkOutput, buildSite, siteCss, windowsHidden };
