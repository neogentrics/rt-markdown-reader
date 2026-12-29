// End-to-end test for v4.0, Book projects: the Book window on a folder of chapters, the whole book as a
// print PDF, an e-book and a Word file, and Claude doing the same. Native dialogs are answered by stubs.
const { _electron: electron } = require('playwright-core');
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const { PDFDocument, PDFName, PDFArray } = require('pdf-lib');
const { unzipSync, strFromU8 } = require('fflate');
require('../helpers/clean-temp.cjs'); // removes the temporary folders this test makes when it ends

const root = path.join(__dirname, '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-book-'));
const profile = path.join(tmp, 'profile');
const docs = path.join(tmp, 'The Long Night');
const out = path.join(tmp, 'out');
fs.mkdirSync(docs);
fs.mkdirSync(out);
const desktopConfig = path.join(tmp, 'claude_desktop_config.json');
fs.writeFileSync(desktopConfig, '{}');

const prose = (n) => Array.from({ length: n }, (_, i) => `Paragraph ${i + 1}. The lamps along the harbour road went out one after another, and nobody in the town could say who had done it or why the dogs stayed quiet.`).join('\n\n');
fs.writeFileSync(path.join(docs, '00-copyright.md'), 'Copyright 2026 A Writer. All rights reserved.\n');
fs.writeFileSync(path.join(docs, '01-arrival.md'), `# Arrival\n\nShe came in on the late boat. See [the storm](02-storm.md) and [below](#the-road).\n\n${prose(24)}\n\n## The road\n\n${prose(12)}\n`);
fs.writeFileSync(path.join(docs, '02-storm.md'), `${prose(20)}\n`);
fs.writeFileSync(path.join(docs, 'about.md'), '# About the author\n\nA writer who likes harbours.\n');
fs.writeFileSync(path.join(docs, 'README.md'), 'Notes to myself.\n');

/** Claude's side of the connection: the real bridge, started the way the settings file says to. */
function startBridge(entry) {
  const child = spawn(require(path.join(root, 'node_modules/electron')), entry.args, { env: { ...process.env, ...entry.env }, stdio: ['pipe', 'pipe', 'inherit'] });
  child.stdout.setEncoding('utf8');
  let buf = '';
  const waiting = new Map();
  child.stdout.on('data', (d) => {
    buf += d;
    for (let at = buf.indexOf('\n'); at >= 0; at = buf.indexOf('\n')) {
      const msg = JSON.parse(buf.slice(0, at));
      buf = buf.slice(at + 1);
      waiting.get(msg.id)?.(msg);
    }
  });
  let id = 0;
  const tool = async (name, args = {}) => {
    id += 1;
    const answer = new Promise((resolve) => waiting.set(id, resolve));
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } })}\n`);
    const { result } = await answer;
    return { error: !!result.isError, text: result.content[0].text };
  };
  return { tool, stop: () => child.kill() };
}

/** The left edge of the text on each page: the smallest x where text is drawn. */
async function leftEdges(bytes) {
  const pdf = await PDFDocument.load(bytes);
  return pdf.getPages().map((page) => {
    let contents = page.node.Contents();
    if (!contents) return null;
    const streams = contents instanceof PDFArray ? contents.asArray().map((r) => pdf.context.lookup(r)) : [contents];
    let text = '';
    for (const s of streams) {
      const raw = Buffer.from(s.getContents());
      text += s.dict.get(PDFName.of('Filter')) ? zlib.inflateSync(raw).toString('latin1') : raw.toString('latin1');
    }
    // Follow the transforms so positions are in page points, whatever units Chromium drew in.
    const mul = (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];
    let ctm = [1, 0, 0, 1, 0, 0];
    const stack = [];
    let min = null;
    for (const m of text.matchAll(/(?<=^|\s)(q|Q)(?=\s|$)|((?:-?[\d.]+\s+){6})(cm|Tm)/g)) {
      if (m[1] === 'q') stack.push(ctm);
      else if (m[1] === 'Q') ctm = stack.pop() || ctm;
      else {
        const n = m[2].trim().split(/\s+/).map(Number);
        if (m[3] === 'cm') ctm = mul(n, ctm);
        else { const x = mul(n, ctm)[4]; if (min === null || x < min) min = x; }
      }
    }
    return min;
  });
}

const step = async (name, fn) => { await fn(); console.log('ok -', name); };

(async () => {
  const app = await electron.launch({
    executablePath: require(path.join(root, 'node_modules/electron')),
    args: [root, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: '1', NMR_USER_DATA: profile, NMR_DISABLE_UPDATES: '1', NMR_NO_TOUR: '1', NMR_NO_REVEAL: '1', NMR_CLAUDE_DESKTOP_CONFIG: desktopConfig },
  });
  const win = await app.firstWindow();
  const errors = [];
  win.on('pageerror', (e) => errors.push(e.message));
  await app.evaluate(({ dialog }, dirs) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dirs.docs] });
    dialog.showSaveDialog = async (_w, o) => ({ canceled: false, filePath: `${dirs.out}/${o.defaultPath.split(/[\\/]/).pop()}` });
  }, { docs, out });
  const menu = (id) => app.evaluate(({ Menu }, i) => Menu.getApplicationMenu().getMenuItemById(i).click(), id);
  const names = (part) => win.$$eval(`#book-list ul[data-part="${part}"] .book-row`, (rows) => rows.map((r) => r.dataset.file));
  const saved = () => JSON.parse(fs.readFileSync(path.join(docs, 'book.rtbook'), 'utf8'));
  const until = async (fn) => { for (let i = 0; i < 80; i++) { if (await fn()) return; await new Promise((r) => setTimeout(r, 100)); } assert.fail('timed out'); };
  const exported = async (button) => {
    await win.evaluate(() => { window.__lastExport = null; });
    await win.click(`[data-book-export="${button}"]`);
    await win.waitForFunction(() => window.__lastExport, null, { timeout: 90_000 });
    const res = await win.evaluate(() => window.__lastExport);
    assert.ok(res.ok, res.error);
    return fs.readFileSync(res.path);
  };
  await win.waitForSelector('.welcome', { state: 'visible' });
  await new Promise((r) => setTimeout(r, 1000));         // the menu's messages are listened for once the page has started

  await step('with no folder open, the window says to open one', async () => {
    await menu('book');
    await win.waitForSelector('#book-dlg[open]');
    assert.match(await win.textContent('#book-empty-text'), /Open the folder first/);
    assert.equal(await win.isVisible('#book-make'), false);
  });

  await step('a folder becomes a book: chapters in order, front and back pages apart, the README left out', async () => {
    await win.click('#book-open-folder');
    await win.waitForSelector('#book-make', { state: 'visible' });
    await win.click('#book-make');
    await win.waitForSelector('#book-main', { state: 'visible' });
    assert.deepEqual(await names('front'), ['00-copyright.md']);
    assert.deepEqual(await names('chapters'), ['01-arrival.md', '02-storm.md']);
    assert.deepEqual(await names('back'), ['about.md']);
    assert.equal(saved().title, 'The Long Night');
    assert.match(await win.textContent('#book-total'), /words in 2 chapters/);
  });

  await step('chapters move, goals and details are saved as they are typed, and a document can be left out and added back', async () => {
    await win.click('#book-list [data-file="02-storm.md"] button[title="Move up"]');
    await until(() => saved().chapters[0].file === '02-storm.md');
    await win.click('#book-list [data-file="02-storm.md"] button[title="Move down"]');
    await until(() => saved().chapters[0].file === '01-arrival.md');
    await win.fill('#book-author', 'A Writer');
    await win.fill('#book-daily-goal', '50');
    await win.press('#book-daily-goal', 'Tab');
    await win.fill('#book-chapter-goal', '1000');
    await win.press('#book-chapter-goal', 'Tab');
    await until(() => saved().dailyGoal === 50 && saved().author === 'A Writer' && saved().chapterGoal === 1000);
    await win.click('#book-list [data-file="about.md"] button.tb-btn:has-text("✕")');
    await until(() => saved().back.length === 0);
    assert.ok(fs.existsSync(path.join(docs, 'about.md')), 'the file stays');
    await win.selectOption('#book-add', 'about.md');
    await until(() => saved().chapters.length === 3);
    await win.selectOption('#book-list [data-file="about.md"] .book-where', 'back');
    await until(() => saved().back.length === 1 && saved().chapters.length === 2);
  });

  await step('words written since the day began are counted', async () => {
    await win.click('#book-close');
    fs.appendFileSync(path.join(docs, '02-storm.md'), '\nOne two three four five six seven.\n');
    await menu('book');
    await until(async () => /Today: 7 of 50 words/.test(await win.textContent('#book-today')));
  });

  await step('the print PDF is 6 × 9, ends on a blank page with an even count, and the margins mirror', async () => {
    const bytes = await exported('pdf');
    const pdf = await PDFDocument.load(bytes);
    assert.deepEqual(pdf.getPages()[0].getSize(), { width: 432, height: 648 });
    assert.equal(pdf.getPageCount() % 2, 0);
    assert.ok(pdf.getPageCount() >= 8, `${pdf.getPageCount()} pages`);
    const edges = await leftEdges(bytes);
    assert.equal(edges.at(-1), null, 'the last page is blank');
    // Pages from the contents on (the third leaf): right-hand pages start further in than left-hand ones.
    const body = edges.map((x, i) => [i, x]).filter(([i, x]) => i >= 2 && x !== null);
    const right = Math.min(...body.filter(([i]) => i % 2 === 0).map(([, x]) => x));
    const left = Math.min(...body.filter(([i]) => i % 2 === 1).map(([, x]) => x));
    // A short book: 0.625 in at the spine, 0.5 in at the outside edge.
    assert.deepEqual([Math.round(right), Math.round(left)], [45, 36]);
  });

  await step('the e-book has a chapter for each document, and links between them work', async () => {
    const files = unzipSync(new Uint8Array(await exported('epub')));
    const chapters = Object.keys(files).filter((f) => /chapter-\d+\.xhtml$/.test(f)).sort();
    assert.equal(chapters.length, 4);
    const text = chapters.map((f) => strFromU8(files[f])).join('\n');
    assert.match(text, /href="chapter-3\.xhtml#b2-/);
    assert.match(text, /href="#b1-the-road"/);
    assert.match(text, /id="b1-the-road"/);
  });

  await step('the Word file starts with the title page, and each document starts a page', async () => {
    const xml = strFromU8(unzipSync(new Uint8Array(await exported('docx')))['word/document.xml']);
    assert.match(xml, /The Long Night/);
    assert.equal((xml.match(/<w:br w:type="page"\/>/g) || []).length, 4);
    assert.match(xml, /w:w="8640" w:h="12960"/);
  });

  await step('Claude reads the book, reorders it and exports it', async () => {
    await win.click('#book-close');
    await menu('connect-claude');
    await win.waitForSelector('#claude-dlg[open]');
    await win.check('#claude-on');
    await win.click('#claude-add-desktop');
    let entry;
    await until(() => { try { entry = JSON.parse(fs.readFileSync(desktopConfig, 'utf8')).mcpServers['rt-markdown-reader']; } catch { /* not yet */ } return !!entry; });
    await win.click('#claude-done');
    const claude = startBridge(entry);
    const got = await claude.tool('get_book');
    assert.equal(got.error, false, got.text);
    assert.equal(JSON.parse(got.text).words_today, 7);
    const set = await claude.tool('set_book', { chapters: ['02-storm.md', '01-arrival.md'], trim: '5x8' });
    assert.equal(set.error, false, set.text);
    assert.deepEqual(saved().chapters.map((c) => c.file), ['02-storm.md', '01-arrival.md']);
    assert.equal(saved().trim, '5x8');
    assert.equal((await claude.tool('set_book', { chapters: ['../elsewhere.md'] })).error, true);
    const made = await claude.tool('export_book', { format: 'pdf' });
    assert.equal(made.error, false, made.text);
    const file = JSON.parse(made.text).exported;
    assert.equal(path.dirname(file), docs);
    assert.deepEqual((await PDFDocument.load(fs.readFileSync(file))).getPages()[0].getSize(), { width: 360, height: 576 });
    const again = JSON.parse((await claude.tool('export_book', { format: 'pdf' })).text).exported;
    assert.notEqual(again, file, 'never written over');
    claude.stop();
  });

  assert.deepEqual(errors, [], 'no page errors');
  await app.close();
  console.log('book e2e: all passed');
})().catch((err) => { console.error(err); process.exit(1); });
