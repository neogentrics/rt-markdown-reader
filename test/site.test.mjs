// Publishing a folder as a website (3.17): the engine, without a window. The page pass runs under jsdom with the real Markdown
// engine and the real clean-up, so what these prove is what the app does. Diagram drawing needs a real browser and is checked in
// test/e2e/site.e2e.cjs; here a stand-in draws them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';
import { createRenderer } from '../src/renderer/markdown.js';
import { createSiteHost } from '../src/renderer/site-html.js';

const require = createRequire(import.meta.url);
const core = require('../src/main/site-core.js');
const site = require('../src/main/site.js');
const ignoreRules = require('../src/main/site-ignore.js');
const fx = require('./helpers/site-fixtures.cjs');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-site-'));
let counter = 0;
const folder = (name = 'case') => { const d = path.join(tmp, `${name}-${++counter}`); fs.mkdirSync(d, { recursive: true }); return d; };
const NO_HIDDEN = { hidden: null };

/** The page pass as the window runs it, with Mermaid replaced by a stand-in. */
function makeHost({ draw } = {}) {
  const { window } = new JSDOM('<!doctype html><html><body></body></html>');
  const mermaid = {
    initialize() {},
    async render(id, source) {
      if (draw) return draw(id, source);
      if (/bad diagram/.test(source)) throw new Error('Parse error on line 2');
      if (/<script>/.test(source)) return { svg: `<svg xmlns="http://www.w3.org/2000/svg" id="${id}"><script>alert(1)</script><text onclick="alert(2)">label</text><foreignObject><div>x</div></foreignObject></svg>` };
      return { svg: `<svg xmlns="http://www.w3.org/2000/svg" id="${id}"><text>drawn</text></svg>` };
    },
  };
  return createSiteHost({ render: createRenderer(window), window, loadMermaid: async () => mermaid });
}

const build = (root, extra = {}) => {
  const out = extra.out || path.join(folder('out'), 'site');
  return site.buildSite({ root, out, name: 'Test site', theme: { id: 'light', tone: 'light' }, css: '.markdown-body{}', host: makeHost(), testing: NO_HIDDEN, ...extra, out });
};

// ---------------------------------------------------------------- names

test('safe names: lower case, letters, numbers and dashes; nothing a system treats as special', () => {
  const s = core.safeName;
  assert.equal(s('My Great Page'), 'my-great-page');
  assert.equal(s('Ünïcode — dash'), 'ünïcode-dash');
  assert.equal(s('emoji 🎉 party'), 'emoji-party');
  assert.equal(s('🎉'), 'page');
  assert.equal(s('..'), 'page');
  assert.equal(s('../x'), 'x');
  assert.equal(s('trailing.'), 'trailing');
  assert.equal(s('   '), 'page');
  assert.equal(s('CON'), 'con-page');
  assert.equal(s('aux'), 'aux-page');
  assert.equal(s('COM1'), 'com1-page');
  assert.equal(s('lpt9'), 'lpt9-page');
  assert.equal(s('مرحبا'), 'مرحبا');
  assert.equal(s('a\u202Eb'), 'a-b', 'a right-to-left override mark is not kept');
  assert.ok(Array.from(s('x'.repeat(300))).length <= 80, 'a 300-character name is cut');
  assert.equal(s('\u0000nul'), 'nul-page');
  for (const bad of ['..', '.', '', 'a/b', 'a\\b', 'x"y']) assert.doesNotMatch(s(bad), /[\\/:*?"<>|\u0000]/);
});

test('a link is relative from the page it sits on, with every part encoded', () => {
  assert.equal(core.relHref('index.html', 'a/b.html'), 'a/b.html');
  assert.equal(core.relHref('a/b.html', 'index.html'), '../index.html');
  assert.equal(core.relHref('a/b/c.html', 'a/x/d.html', 'top'), '../x/d.html#top');
  assert.equal(core.relHref('a/b.html', 'a/c d.html'), 'c%20d.html');
  assert.equal(core.relHref('a/b.html', 'a/b.html'), 'b.html');
});

test('a link that climbs out of the folder, or names a drive or an address, is not followed', () => {
  assert.equal(core.resolveInside('a/b.md', '../c.md'), 'c.md');
  assert.equal(core.resolveInside('a/b.md', '../../c.md'), null);
  assert.equal(core.resolveInside('a.md', '../c.md'), null);
  assert.equal(core.resolveInside('a.md', 'C:\\Windows\\win.ini'), null);
  assert.equal(core.resolveInside('a.md', '/etc/passwd'), null);
  assert.equal(core.resolveInside('a.md', 'https://x.example/y'), null);
  assert.equal(core.resolveInside('a/b.md', 'x%20y/z.md'), 'a/x y/z.md');
  assert.equal(core.resolveInside('a.md', '..\\x.md'), null);
});

test('the plan: same layout as the source, clashes get -2 and are reported, reserved names are safe', () => {
  const docs = ['README.md', 'Same.md', 'same.md', 'CON.md', '404.md', 'all-pages.md', 'assets/Doc.md', 'tags/Doc.md', 'notes/index.md', 'notes/README.md', 'My Folder/Sub Folder/Deep.md', 'Home.md']
    .map((rel) => ({ rel }));
  const plan = core.planSite(docs, [{ rel: 'img/A B.PNG' }, { rel: 'img/a b.png' }]);
  const out = Object.fromEntries(plan.pages.map((p) => [p.rel, p.out]));
  assert.equal(out['README.md'], 'index.html', 'README is the front page');
  assert.equal(out['Home.md'], 'home.html', 'a front page is only one file');
  assert.equal(out['Same.md'], 'same.html');
  assert.equal(out['same.md'], 'same-2.html');
  assert.equal(out['CON.md'], 'con-page.html');
  assert.equal(out['404.md'], '404-2.html', 'it can’t take the place of the not-found page');
  assert.equal(out['all-pages.md'], 'all-pages-2.html');
  assert.equal(out['assets/Doc.md'], 'assets-2/doc.html', 'a folder named assets can’t take the style sheet’s place');
  assert.equal(out['tags/Doc.md'], 'tags-2/doc.html');
  assert.equal(out['notes/index.md'], 'notes/index.html', 'index first');
  assert.equal(out['notes/README.md'], 'notes/readme.html');
  assert.equal(out['My Folder/Sub Folder/Deep.md'], 'my-folder/sub-folder/deep.html');
  assert.deepEqual(plan.pictures.map((p) => p.out), ['img/a-b.png', 'img/a-b-2.png']);
  assert.ok(plan.renamed.some((r) => r.rel === 'same.md' && r.to === 'same-2.html'));
  assert.equal(new Set(plan.pages.map((p) => p.out.toLowerCase())).size, plan.pages.length, 'no two pages share an address, whatever the case');
  assert.equal(plan.front, 'index.html');
});

test('the plan: with no front page the site gets a contents page, and a different front name is chosen in order', () => {
  assert.equal(core.planSite([{ rel: 'a.md' }]).front, '');
  assert.equal(core.planSite([{ rel: 'Home.md' }, { rel: 'readme.md' }]).pages.find((p) => p.rel === 'readme.md').out, 'index.html');
  assert.equal(core.planSite([{ rel: 'index.md' }, { rel: 'README.md' }]).pages.find((p) => p.rel === 'index.md').out, 'index.html');
});

// ---------------------------------------------------------------- titles and menu

test('a page’s title: front matter, else the first heading, else the file name; the menu hides a leading number', () => {
  assert.equal(core.pageInfo('---\ntitle: From front\n---\n# Heading\n', 'x.md').title, 'From front');
  assert.equal(core.pageInfo('Some text\n\n# The heading\n', 'x.md').title, 'The heading');
  assert.equal(core.pageInfo('no heading', '02-setup.md').title, '02-setup');
  assert.equal(core.pageInfo('no heading', '02-setup.md').label, 'setup');
  assert.equal(core.pageInfo('```\n# not a heading\n```\n', 'f.md').title, 'f');
  const info = core.pageInfo('---\ntitle: T\ndate: 2026-12-01\ndescription: About it\ntags: [a, "b c", A]\n---\nx', 'x.md');
  assert.deepEqual([info.date, info.description, info.tags], ['2026-12-01', 'About it', ['a', 'b c']]);
  assert.equal(core.pageInfo('---\ndraft: true\n---\n', 'x.md').draft, true);
  assert.equal(core.pageInfo('---\npublish: false\n---\n', 'x.md').draft, true);
  assert.equal(core.pageInfo('---\ndraft: false\n---\n', 'x.md').draft, false);
  assert.equal(core.pageInfo('---\ntags:\n  - one\n  - two\n---\n', 'x.md').tags.join(), 'one,two');
});

test('the menu: folders then files in natural order, a front page first; big sites show only their own part', () => {
  const mk = (n) => Array.from({ length: n }, (_, i) => ({ out: `docs/page-${i + 1}.html`, label: `Page ${i + 1}`, title: `Page ${i + 1}` }));
  const pages = [{ out: 'index.html', label: 'Home', front: true }, { out: '10-b.html', label: 'b' }, { out: '2-a.html', label: 'a' }, ...mk(3)];
  const menu = core.menuHtml(core.menuTree(pages), 'index.html', { total: pages.length });
  assert.ok(menu.indexOf('Home') < menu.indexOf('>a<') && menu.indexOf('>a<') < menu.indexOf('>b<'), '2-a before 10-b');
  assert.match(menu, /<details open><summary>docs<\/summary>/);
  assert.doesNotMatch(menu, /<script|onclick/);
  const big = [{ out: 'index.html', label: 'Home', front: true }, ...Array.from({ length: 300 }, (_, i) => ({ out: `f${i % 3}/p${i}.html`, label: `P${i}`, title: `P${i}` }))];
  const tree = core.menuTree(big);
  const here = core.menuHtml(tree, 'f1/p1.html', { total: big.length });
  assert.ok((here.match(/<li>/g) || []).length < 120, 'a 300-page site does not list every page on every page');
  assert.match(here, /all-pages\.html#f-f0/, 'the folders not being read link to the full list');
  assert.match(here, /<details open><summary>f1<\/summary>/);
  assert.ok(core.allPagesBody(tree, 'all-pages.html').includes('id="f-f2"'));
});

test('the page: every title and name is escaped; a hostile title can’t end the title tag', () => {
  const html = core.pageHtml({
    site: { name: '</title><script>x</script>', theme: 'light', tone: 'light', footer: true },
    page: { out: 'a/b.html', title: '</title><script>alert(1)</script>', description: '"><script>1</script>', tags: [{ tag: '<b>', out: 'tags/b.html' }], h1: false },
    body: '<p>hi</p>', menu: '<ul></ul>',
  });
  assert.doesNotMatch(html, /<script>alert|<script>x|<script>1/);
  assert.match(html, /Content-Security-Policy/);
  assert.match(html, /href="\.\.\/assets\/site\.css"/);
  assert.match(html, /<h1>&lt;\/title&gt;/);
});

// ---------------------------------------------------------------- ignore files

test('ignore rules: negation, folder rules, nested files, and the file that decided', async () => {
  const root = folder('ignore');
  fx.put(root, '.gitignore', 'drafts/\n*.log.md\n!keep.log.md\nsecret-*\n');
  fx.put(root, '.publishignore', 'private/*\n!private/keep.md\n');
  fx.put(root, 'a.md', '# a'); fx.put(root, 'x.log.md', '# x'); fx.put(root, 'keep.log.md', '# k');
  fx.put(root, 'drafts/b.md', '# b'); fx.put(root, 'secret-1.md', '# s');
  fx.put(root, 'private/p.md', '# p'); fx.put(root, 'private/keep.md', '# pk');
  fx.put(root, 'sub/.gitignore', '*.tmp.md\n!ok.tmp.md\n/only-here.md\n');
  fx.put(root, 'sub/z.tmp.md', '# z'); fx.put(root, 'sub/ok.tmp.md', '# ok'); fx.put(root, 'sub/only-here.md', '# o'); fx.put(root, 'sub/deeper/only-here.md', '# o2');
  const scan = await site.scanSource(root, NO_HIDDEN);
  const kept = scan.docs.map((d) => d.rel).sort();
  assert.deepEqual(kept, ['a.md', 'keep.log.md', 'private/keep.md', 'sub/deeper/only-here.md', 'sub/ok.tmp.md']);
  const by = Object.fromEntries(scan.leftOut.map((x) => [x.rel, x.note]));
  assert.equal(by['drafts'], '.gitignore');
  assert.equal(by['x.log.md'], '.gitignore');
  assert.equal(by['private/p.md'], '.publishignore');
  assert.equal(by['sub/only-here.md'], '.gitignore');
});

test('ignore rules: a folder that is left out is left out whole, and an ignore file that can’t be read leaves its folder out', async () => {
  const root = folder('ignore2');
  fx.put(root, '.gitignore', 'out/\n');
  fx.put(root, 'out/.gitignore', '!*.md\n'); fx.put(root, 'out/back.md', '# no way back');
  fx.put(root, 'ok.md', '# ok');
  fx.put(root, 'weird/.gitignore', Buffer.alloc(1.5e6, 'a'));       // too big to be a rule file
  fx.put(root, 'weird/page.md', '# weird');
  const scan = await site.scanSource(root, NO_HIDDEN);
  assert.deepEqual(scan.docs.map((d) => d.rel), ['ok.md']);
  assert.ok(scan.leftOut.some((x) => x.rel === 'weird' && x.why === 'rules'), 'it says why');
  assert.equal(ignoreRules.ignoredBy([{ base: '', file: '.gitignore', ig: { test() { throw new Error('boom'); } } }], 'x', false), '.gitignore', 'a rule that fails counts as ignored');
});

test('Windows slashes in a rule file still work, and a CRLF file does too', async () => {
  const root = folder('ignore3');
  fx.put(root, '.gitignore', 'drafts/\r\nnotes\\private.md\r\n');
  fx.put(root, 'drafts/a.md', '# a'); fx.put(root, 'notes/private.md', '# p'); fx.put(root, 'notes/public.md', '# q');
  const scan = await site.scanSource(root, NO_HIDDEN);
  assert.ok(scan.docs.map((d) => d.rel).includes('notes/public.md'));
  assert.ok(!scan.docs.map((d) => d.rel).includes('drafts/a.md'));
});

// ---------------------------------------------------------------- the page pass

async function pageOf(markdown, { rel = 'a.md', docs = [], pictures = [] } = {}) {
  const host = makeHost();
  const list = [{ rel }, ...docs.map((r) => ({ rel: r }))];
  const plan = core.planSite(list, pictures.map((r) => ({ rel: r })));
  await host.begin({ pages: plan.pages, pictures: plan.pictures, theme: { id: 'light', tone: 'light' } });
  const page = plan.pages.find((p) => p.rel === rel);
  return host.page({ rel, out: page.out, text: markdown });
}

test('the cleaner: each dangerous thing is gone and is counted', async () => {
  const res = await pageOf([
    '<script>alert(1)</script>', '<img src=x onerror="alert(1)">', '<iframe src="https://evil"></iframe>', '<object data="x"></object>', '<embed src="x">',
    '<form action="https://evil"><input name="q"><button>go</button></form>', '<svg onload="alert(1)"><circle r="3" onclick="alert(2)"></circle></svg>',
    '<a href="x" onclick="alert(1)">click</a>', '<div style="background:url(https://evil/track.gif)">t</div>', '<style>@import url(https://evil/x.css);</style>',
    '<video src="v.mp4"></video>', '[js](javascript:alert(1))', '[data](data:text/html,<script>alert(1)</script>)', '[drive](C:\\Windows\\win.ini)', '[file](file:///etc/passwd)',
  ].join('\n\n'));
  assert.doesNotMatch(res.html, /<script|onerror|onclick|onload|<iframe|<object|<embed|<form|<button|<style|<video|url\(/i);
  for (const a of new JSDOM(`<body>${res.html}</body>`).window.document.querySelectorAll('[href], [src]')) assert.doesNotMatch(a.getAttribute('href') || a.getAttribute('src'), /^(javascript|data|file|vbscript):|^[a-z]:[\\/]/i);
  assert.ok(res.removed >= 10, `counted what it took out (${res.removed})`);
  assert.ok(res.report.filter((r) => r.type === 'link').length >= 1, 'a link it could not keep is in the report');
});

test('links: pages, headings, wiki links, and what goes nowhere', async () => {
  const res = await pageOf('See [[B]] and [[B#Sub heading]] and [[B|a label]] and [[Gone]] and [b](b.md#sub-heading) and [c](sub/c.md) and [x](nothing.md) and [up](../a.md) and [pic](img/x.png).\n\n[[locked]]',
    { docs: ['B.md', 'sub/c.md'], pictures: ['img/x.png'] });
  assert.match(res.html, /<a href="b\.html" class="wikilink" data-wiki="B">B<\/a>/);
  assert.match(res.html, /href="b\.html#sub-heading"/);
  assert.match(res.html, />a label<\/a>/);
  assert.match(res.html, /href="sub\/c\.html"/);
  assert.match(res.html, /href="img\/x\.png"/);
  const gone = res.report.map((r) => r.target);
  assert.ok(gone.includes('[[Gone]]') && gone.includes('[[locked]]') && gone.includes('nothing.md') && gone.includes('../a.md'));
  assert.doesNotMatch(res.html, /nothing\.md|\.\.\/a\.md/);
  assert.match(res.html, /<span class="wikilink-missing">Gone<\/span>/);
  assert.deepEqual(res.pictures, ['img/x.png']);
  assert.ok(res.refs.includes('b.html') && res.refs.includes('sub/c.html'));
});

test('wiki links: the same folder wins; circular and self links don’t loop', async () => {
  const res = await pageOf('[[Note]]', { rel: 'one/Page.md', docs: ['Note.md', 'one/Note.md', 'two/Note.md'] });
  assert.match(res.html, /href="note\.html"/, 'the one in the same folder');
  const self = await pageOf('[[a]] [[a#Top]] [a](a.md)');
  assert.match(self.html, /href="a\.html"/);
});

test('pictures: copied from beside the page, and anything outside the folder is not followed', async () => {
  const res = await pageOf('![ok](img/ok.png) ![up](../../out.png) ![drive](C:\\x.png) ![none](img/none.png) ![remote](https://example.com/p.png) ![text](img/readme.md)',
    { rel: 'sub/page.md', pictures: ['sub/img/ok.png'] });
  assert.match(res.html, /<img src="img\/ok\.png" alt="ok"/);
  assert.match(res.html, /src="https:\/\/example\.com\/p\.png"/);
  assert.equal(res.external, 1, 'a picture on another website is kept and counted');
  assert.equal(res.report.filter((r) => r.type === 'picture').length, 4);
  assert.doesNotMatch(res.html, /out\.png|C:|rt\.invalid/);
  assert.deepEqual(res.pictures, ['sub/img/ok.png']);
});

test('diagrams: drawn as fixed pictures with nothing in them that runs; a diagram that fails stays as code', async () => {
  const res = await pageOf('```mermaid\ngraph LR\n A-->B\n```\n\n```mermaid\nbad diagram here\n```\n\n```mermaid\nA["<script>alert(1)</script>"]\n```\n');
  assert.equal(res.diagrams, 2);
  assert.equal(res.diagramsFailed, 1);
  assert.match(res.html, /<figure class="diagram" role="img" aria-label="Diagram"><svg/);
  assert.match(res.html, /<code class="language-mermaid">bad diagram here/);
  assert.doesNotMatch(res.html, /<script|onclick|foreignObject/i);
  assert.ok(res.report.some((r) => r.type === 'diagram'));
});

test('diagrams: if the diagram engine is missing the code stays and it is reported', async () => {
  const { window } = new JSDOM('<!doctype html><body></body>');
  const host = createSiteHost({ render: createRenderer(window), window, loadMermaid: async () => { throw new Error('gone'); } });
  await host.begin({ pages: [{ rel: 'a.md', out: 'a.html' }], pictures: [], theme: { id: 'light', tone: 'light' } });
  const res = await host.page({ rel: 'a.md', out: 'a.html', text: '```mermaid\ngraph LR\n A-->B\n```' });
  assert.equal(res.diagramsFailed, 1);
  assert.match(res.html, /language-mermaid/);
});

test('maths and code colouring are made ahead of time', async () => {
  const res = await pageOf('$x^2$ and\n\n```js\nconst a = 1 < 2;\n```\n');
  assert.equal(res.math, true);
  assert.match(res.html, /class="katex"/);
  assert.match(res.html, /hljs/);
  assert.match(res.html, /&lt;/, 'a < in code is escaped');
});

test('a drawing (.svg) is made safe or left out', async () => {
  const host = makeHost();
  const clean = await host.svg('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(2)</script><circle r="4" onclick="alert(3)"/><a href="javascript:alert(4)"><rect width="3" height="3"/></a></svg>');
  assert.doesNotMatch(clean, /script|onload|onclick|javascript/i);
  assert.match(clean, /<circle/);
  assert.equal(await host.svg('<svg xmlns="http://www.w3.org/2000/svg"><style>@import url(https://evil.example/a.css);</style></svg>'), null, 'one that fetches from the web is left out');
  assert.equal(await host.svg('not a drawing'), null);
  assert.match(await host.svg('<svg><rect width="1" height="1"/></svg>'), /xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
});

// ---------------------------------------------------------------- the output place

test('the output place: new or empty, never inside the source, never around it, never a file', async () => {
  const root = folder('src');
  fx.put(root, 'a.md', '# a');
  const parent = folder('parent');
  assert.equal((await site.checkOutput(path.join(parent, 'new'), root)).ok, true);
  assert.equal((await site.checkOutput(parent, root)).ok, true, 'an empty folder');
  assert.equal((await site.checkOutput(path.join(root, 'site'), root)).reason, 'inside');
  assert.equal((await site.checkOutput(root, root)).reason, 'inside');
  assert.equal((await site.checkOutput(tmp, root)).reason, 'around');
  fx.put(parent, 'x.txt', 'hi');
  assert.equal((await site.checkOutput(parent, root)).reason, 'full');
  assert.equal((await site.checkOutput(path.join(parent, 'x.txt'), root)).reason, 'file');
  assert.equal((await site.checkOutput('relative/path', root)).reason, 'path');
  await assert.rejects(() => build(root, { out: path.join(root, 'site') }), /inside the folder/);
  assert.ok(!fs.existsSync(path.join(root, 'site')), 'nothing was made');
});

// ---------------------------------------------------------------- a whole build

test('a small site: pages, menu, front page, 404, tags, nothing written into the source', async () => {
  const root = folder('small');
  fx.put(root, 'README.md', '# Lore\n\nSee [[Mira]] and [x](places/harbor.md#dock).\n');
  fx.put(root, 'characters/Mira.md', '---\ntitle: Mira\ntags: [hero, sea]\ndate: 2026-12-01\n---\nText ![p](images/mira.png) [[Harbor]]\n');
  fx.put(root, 'characters/images/mira.png', fx.PNG);
  fx.put(root, 'characters/images/unused.png', fx.PNG);
  fx.put(root, 'places/harbor.md', '# Harbor\n## Dock\nhello [[Mira]]\n');
  const before = fx.snapshot(root);
  const res = await build(root);
  assert.deepEqual(fx.snapshot(root), before, 'the source is exactly as it was');
  assert.equal(res.pages, 3);
  assert.equal(res.pictures, 1, 'only a picture a page uses is copied');
  const files = fx.readSite(res.out);
  for (const f of ['index.html', 'characters/mira.html', 'places/harbor.html', 'characters/images/mira.png', 'all-pages.html', '404.html', '.nojekyll', 'assets/site.css', 'tags/hero.html', 'tags/sea.html']) assert.ok(files.has(f), `${f} is there`);
  assert.ok(!files.has('characters/images/unused.png'));
  const mira = files.get('characters/mira.html').toString();
  assert.match(mira, /<title>Mira · Test site<\/title>/);
  assert.match(mira, /href="\.\.\/places\/harbor\.html"/);
  assert.match(mira, /src="images\/mira\.png"/);
  assert.match(mira, /class="site-tag" href="\.\.\/tags\/hero\.html"/);
  assert.match(mira, /2026-12-01/);
  assert.equal((mira.match(/<h1/g) || []).length, 1, 'one heading for the page');
  for (const [p, data] of files) if (p.endsWith('.html')) for (const r of fx.localRefs(p, data.toString())) assert.ok(files.has(r), `${p} points to ${r}`);
  assert.deepEqual(res.files.map((f) => f.path).sort(), [...files.keys()].sort(), 'the list of files is what is on disk');
  assert.ok(res.files.every((f) => /^[0-9a-f]{64}$/.test(f.hash) && f.size >= 0));
});

test('a site with no front page gets a contents page, and a draft is left out', async () => {
  const root = folder('nofront');
  fx.put(root, 'one.md', '# One\n'); fx.put(root, 'sub/two.md', '# Two\n'); fx.put(root, 'wip.md', '---\ndraft: true\n---\nWIP');
  const res = await build(root);
  const index = fs.readFileSync(path.join(res.out, 'index.html'), 'utf8');
  assert.match(index, /href="one\.html"/);
  assert.match(index, /href="sub\/two\.html"/);
  assert.doesNotMatch(index, /wip/i);
  assert.equal(res.leftOut.filter((x) => x.why === 'draft').length, 1);
});

test('cancelling removes the folder the build made, and nothing else', async () => {
  const root = folder('cancel');
  for (let i = 0; i < 40; i++) fx.put(root, `p${i}.md`, `# P${i}\n`);
  const parent = folder('keep');
  fx.put(parent, 'keep-me.txt', 'safe');
  const out = path.join(parent, 'site');
  let seen = 0;
  const res = await build(root, { out, isCancelled: () => seen++ > 12 });
  assert.equal(res.canceled, true);
  assert.ok(!fs.existsSync(out), 'the site folder is gone');
  assert.equal(fs.readFileSync(path.join(parent, 'keep-me.txt'), 'utf8'), 'safe');
  const empty = folder('empty-out');
  const res2 = await build(root, { out: empty, isCancelled: () => seen++ > 3 });
  assert.equal(res2.canceled, true);
  assert.ok(!fs.existsSync(empty) || fs.readdirSync(empty).length === 0);
});

test('an error part way removes the partial site and the source is untouched', async () => {
  const root = folder('boom');
  fx.put(root, 'a.md', '# a'); fx.put(root, 'b.md', '# b');
  const before = fx.snapshot(root);
  const out = path.join(folder('boom-out'), 'site');
  const host = makeHost();
  let n = 0;
  const page = host.page;
  await assert.rejects(() => build(root, { out, host: { ...host, page: async (p) => { if (++n === 2) throw new Error('boom'); return page(p); } } }), /boom/);
  assert.ok(!fs.existsSync(out));
  assert.deepEqual(fx.snapshot(root), before);
});

// ---------------------------------------------------------------- the hostile folder

test('the hostile folder: nothing runs, nothing private gets out, nothing goes outside, and the source is unchanged', async () => {
  const root = path.join(folder('hostile'), 'source');
  fs.mkdirSync(root);
  fx.makeHostile(root);
  const before = fx.snapshot(root);
  const res = await build(root, { name: '</title><script>alert("name")</script>' });
  assert.deepEqual(fx.snapshot(root), before, 'the source is byte for byte as it was');
  const files = fx.readSite(res.out);

  // Every canary is found nowhere in the output: not in a page, not in a name, not in a picture.
  const all = Buffer.concat([...files].flatMap(([p, d]) => [Buffer.from(`${p}\n`), d]));
  for (const [what, canary] of Object.entries(fx.CANARIES)) assert.ok(!all.includes(canary), `the ${what} canary is not in the site`);
  assert.ok(!all.includes(root), 'no path from this computer is in the site');
  assert.ok(!all.includes('rt.invalid'), 'no stand-in address is left');

  // Nothing runs.
  for (const [p, data] of files) {
    if (!p.endsWith('.html')) continue;
    const text = data.toString();
    const withoutCsp = text.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '').replace(/<script src="(?:\.\.\/)*assets\/search\.js" defer><\/script>/, '');      // the one script a page has is the site's own search
    assert.doesNotMatch(withoutCsp, /<script[\s>]/i, `${p} has no script`);
    assert.doesNotMatch(withoutCsp, /\son[a-z]+\s*=/i, `${p} has no event handler`);
    assert.doesNotMatch(withoutCsp, /<(iframe|object|embed|form|base|link rel="(?!stylesheet)|meta http-equiv="refresh")/i, `${p} has no embedded content`);
    if (p !== '404.html') assert.doesNotMatch(withoutCsp, /<style[\s>]/i, `${p} has no style block`);   // the not-found page has its own, written by us
    assert.doesNotMatch(withoutCsp, /evil\.example/, `${p} has nothing from the hostile address (except a plain link)`.replace('except a plain link', 'at all'));
    const dom = new JSDOM(text).window.document;
    assert.equal([...dom.querySelectorAll('script, iframe, object, embed, form')].filter((el) => !(el.localName === 'script' && /(^|\/)assets\/search\.js$/.test(el.getAttribute('src') || '') && !el.textContent)).length, 0, `${p} parses with nothing that runs`);
    for (const el of dom.querySelectorAll('*')) for (const at of el.attributes) assert.doesNotMatch(at.value, /^\s*(javascript|vbscript|data:text\/html)/i, `${p} has no script address in ${at.name}`);
    for (const r of fx.localRefs(p, text)) assert.ok(files.has(r), `${p} points to ${r}, which is there`);
  }
  for (const [p, data] of files) if (p.endsWith('.svg')) assert.doesNotMatch(data.toString(), /<script|onload|onclick|javascript:|foreignObject|@import/i, `${p} is clean`);

  // The front page's title and the site's name are text, not markup.
  const home = files.get('index.html').toString();
  assert.match(home, /<title>[^<]*&lt;\/title&gt;&lt;script&gt;/);
  assert.equal(new JSDOM(home).window.document.title.includes('<script>'), true, 'the title holds the words as words');

  // What was left out, and why.
  const why = (rel) => res.leftOut.find((x) => x.rel === rel)?.why;
  assert.equal(why('locked.mdlock'), 'locked');
  assert.equal(why('.secret.md'), 'hidden');
  assert.equal(why('.hidden-dir'), 'hidden');
  assert.equal(why('.git'), 'hidden');
  assert.equal(why('node_modules'), 'hidden');
  assert.equal(why('build-private'), 'ignored');
  assert.equal(why('ignored-file.md'), 'ignored');
  assert.equal(why('private/also.md'), 'ignored');
  assert.equal(why('private/hidden-picture.png'), 'ignored');
  assert.equal(why('draft-page.md'), 'draft');
  assert.equal(why('big/huge.md'), 'big');
  assert.equal(why('big/huge.png'), 'big');
  assert.equal(why('l1/l2/l3/l4/l5/l6/l7/l8/l9/l10/l11'), 'deep');
  assert.ok(files.has('private/keep.html'), 'a rule can bring one file back');
  assert.ok(files.has('deep/sub/keep-tmp.html'));

  // Pictures.
  assert.ok(files.has('images/ok.png'));
  assert.ok(![...files.keys()].some((k) => k.endsWith('hidden-picture.png') || k.endsWith('outside.png')));
  const pics = res.report.problems.filter((p) => p.type === 'picture' && p.page === 'pictures.md');
  assert.ok(pics.some((p) => /none\.png/.test(p.target)), 'a missing picture is reported');
  assert.ok(pics.some((p) => /hidden-picture/.test(p.target)), 'an ignored picture is reported, not copied');

  // Names.
  for (const p of files.keys()) {
    for (const seg of p.split('/')) {
      assert.doesNotMatch(seg, /[\\:*?"<>|\u0000-\u001f]|[. ]$/, `${p} has a name every system accepts`);
      assert.doesNotMatch(seg, /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i, `${p} is not a reserved name`);
      assert.ok(Array.from(seg).length <= 90, `${p} has a short enough name`);
    }
  }
  assert.ok(files.has('my-page.html') && files.has('my-page-2.html'));
  assert.ok(files.has('404-2.html') && files.has('all-pages-2.html'));
  assert.ok(files.has('assets-2/doc.html') && files.has('tags-2/doc.html'));
  assert.ok(res.report.renamed.some((r) => r.to === 'my-page-2.html'), 'a name that changed to avoid a clash is reported');
  assert.equal(new Set([...files.keys()].map((k) => k.toLowerCase())).size, files.size);
  assert.ok(res.report.problems.some((p) => p.type === 'link' && /Missing page/.test(p.target)));
  assert.ok(res.report.problems.some((p) => p.type === 'link' && /locked-note/.test(p.target)), 'a link into a locked document is plain text and reported');
  assert.ok(res.report.diagramsFailed >= 1 && res.report.diagrams >= 2);
  assert.ok(res.report.removed >= 10);
  assert.ok(res.report.external >= 1);
});

// ---------------------------------------------------------------- a huge folder

test('a huge folder: 5,000 documents and 500 pictures build in time and keep to the limits', { timeout: 20 * 60 * 1000 }, async () => {
  const root = path.join(folder('huge'), 'source');
  fs.mkdirSync(root);
  fx.makeHuge(root, 5000, 500);
  fx.put(root, 'one-too-many.md', '# over\n');         // the 5,001st: left out and reported, not crashed on
  const before = fx.snapshot(root);
  const started = Date.now();
  let lastProgress = 0;
  const res = await build(root, { onProgress: (p) => { lastProgress = p.done; } });
  const seconds = (Date.now() - started) / 1000;
  assert.equal(res.pages, 5000);
  assert.equal(res.truncated, true);
  assert.ok(res.leftOut.some((x) => x.why === 'many'));
  assert.equal(res.pictures, 500);
  assert.ok(lastProgress >= 4999);
  assert.ok(seconds < 150, `built in ${seconds.toFixed(0)} seconds`);
  assert.deepEqual(fx.snapshot(root), before);
  const index = fs.readFileSync(path.join(res.out, 'section-00', 'part-0', 'doc-00000.html'), 'utf8');
  assert.ok(index.length < 80 * 1024, `a page of a 5,000-page site is small (${index.length} bytes): the menu shows only its own part`);
  const all = fs.readFileSync(path.join(res.out, 'all-pages.html'), 'utf8');
  assert.ok(all.includes('doc-04990.html'), 'the full list has every page');
  console.log(`5,000 pages: ${seconds.toFixed(1)} s, ${(res.bytes / 1048576).toFixed(1)} MB`);
});

// ---------------------------------------------------------------- search

const searchLib = require('../src/main/site-search.js');

test('search index: split into parts, with nothing that could end a script early', () => {
  const pages = [
    { out: 'a.html', title: 'A </script><script>alert(1)</script>', text: 'x'.repeat(5000) + String.fromCharCode(0x2028, 0x2029) + ' <!-- end', headings: ['One', 'Two'] },
    { out: 'b.html', title: 'B', text: 'y'.repeat(5000), headings: [] },
    { out: 'c.html', title: 'C', text: 'z'.repeat(5000), headings: [] },
  ];
  const parts = searchLib.buildIndex(pages, 6000);
  assert.equal(parts.length, 3);
  assert.deepEqual(parts.map((p) => p.path), ['assets/search-index-0.js', 'assets/search-index-1.js', 'assets/search-index-2.js']);
  for (const p of parts) {
    assert.doesNotMatch(p.data, /<\/script|<script|<!--/i);
    assert.equal(new RegExp('\\u2028|\\u2029').test(p.data), false);
  }
  // each part runs and hands over its pages
  const got = [];
  const sandbox = { window: { __rtSearch: (i, n, items) => got.push([i, n, items.length]) } };
  for (const p of parts) new Function('window', p.data)(sandbox.window);
  assert.deepEqual(got, [[0, 3, 1], [1, 3, 1], [2, 3, 1]]);
  assert.equal(searchLib.buildIndex([], 1000).length, 1, 'an empty site still has one (empty) part');
});

test('search index: each page gets a share of the words so a big site stays a searchable size', () => {
  assert.equal(searchLib.textShare(10), 20000);
  assert.equal(searchLib.textShare(5000), 5033);
  assert.ok(searchLib.textShare(1e6) >= 2000);
  const big = Array.from({ length: 5000 }, (_, i) => ({ out: `p${i}.html`, title: `Page ${i}`, text: 'w'.repeat(20000), headings: [] }));
  const total = searchLib.buildIndex(big).reduce((n, p) => n + p.data.length, 0);
  assert.ok(total < 30 * 1024 * 1024, `index is ${total} bytes`);
});

test('search: a built site finds a word, shows where, links to the page, and runs nothing from the pages', async () => {
  const root = folder('search-src');
  fx.put(root, 'README.md', '# Home\n\nWelcome to the garden.\n');
  fx.put(root, 'plants/roses.md', '---\ntitle: Roses\n---\n# Roses\n\nThe quince blossoms early. <script>alert(1)</script>\n\n## Pruning\n\nCut in spring.\n');
  fx.put(root, 'plants/Ünïcode page.md', '# Zürich notes\n\nCafé au lait.\n');
  const res = await build(root);
  assert.ok(fs.existsSync(path.join(res.out, 'assets', 'search.js')));
  assert.ok(fs.existsSync(path.join(res.out, 'assets', 'search-index-0.js')));
  const dom = await JSDOM.fromFile(path.join(res.out, 'plants', 'roses.html'), { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true });
  await new Promise((r) => { if (dom.window.document.readyState === 'complete') r(); else dom.window.addEventListener('load', r); });
  const doc = dom.window.document;
  const input = doc.querySelector('#site-search input');
  assert.ok(input, 'the search box is on the page');
  const ask = async (q) => {
    input.value = q;
    input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 250));      // the search waits a moment while you type
    for (let i = 0; i < 100; i++) {
      await new Promise((r) => setTimeout(r, 40));
      if (doc.querySelector('.site-search-status').textContent && !/Searching/.test(doc.querySelector('.site-search-status').textContent)) break;
    }
    return [...doc.querySelectorAll('.site-search-list li')].map((li) => ({ title: li.querySelector('a').textContent, href: li.querySelector('a').getAttribute('href'), snippet: li.querySelector('.site-search-snippet').textContent }));
  };
  let found = await ask('quince');
  assert.equal(found.length, 1);
  assert.equal(found[0].title, 'Roses');
  assert.match(found[0].snippet, /quince blossoms/);
  assert.match(found[0].href, /\.\.\/plants\/roses\.html$/);
  assert.equal(doc.querySelector('.site-search-snippet mark').textContent, 'quince');
  found = await ask('pruning');
  assert.equal(found[0].title, 'Roses', 'a heading counts');
  found = await ask('zürich');
  assert.equal(found.length, 1, 'accented letters are letters');
  found = await ask('garden quince');
  assert.equal(found.length, 0, 'every word must be found on the same page');
  found = await ask('nothing-like-this');
  assert.equal(found.length, 0);
  assert.match(doc.querySelector('.site-search-status').textContent, /No pages found/);
  assert.deepEqual([...doc.scripts].map((x) => x.getAttribute('src')).filter((x) => x && !/search/.test(x)), [], 'the only scripts are the site’s own search');
  assert.equal([...doc.scripts].filter((x) => x.textContent.trim()).length, 0, 'no script written into a page');
  dom.window.close();
});
