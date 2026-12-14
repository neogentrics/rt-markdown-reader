// Publish a folder as a website (3.17): the dialog, the real build in the app (real Mermaid, real KaTeX), the result screen,
// the .zip, cancelling, and what the finished pages do when a browser opens them. Uses the hostile folder from the unit tests.
const { _electron: electron } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
require('../helpers/clean-temp.cjs');
const { CANARIES, makeHostile, makeHuge, snapshot, readSite, put } = require('../helpers/site-fixtures.cjs');

const root = path.join(__dirname, '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-site-'));
const axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const src = path.join(tmp, 'hostile');
const nice = path.join(tmp, 'nice');
const huge = path.join(tmp, 'huge');
const out1 = path.join(tmp, 'out', 'hostile-site');
const out2 = path.join(tmp, 'out', 'nice-site');
const out3 = path.join(tmp, 'out', 'huge-site');
fs.mkdirSync(src, { recursive: true });
makeHostile(src, { outside: path.join(tmp, 'outside') });
put(nice, 'README.md', '---\ntitle: Welcome\ntags: [intro]\n---\n# Welcome\n\nHello. See [the guide](guide/start.md) and ![logo](logo.png).\n\n```mermaid\ngraph LR\n A[Write] --> B[Publish]\n```\n');
put(nice, 'guide/start.md', '# Getting started\n\nSome text with `code` and a [link back](../README.md).\n\n## A second heading\n\nMore text.\n');
put(nice, 'logo.png', Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAX+XDSwAAAABJRU5ErkJggg==', 'base64'));
makeHuge(huge, 1500, 20);
const before = snapshot(src);

let passed = 0;
const step = async (name, fn) => { await fn(); passed++; console.log(`ok - ${name}`); };

(async () => {
  const app = await electron.launch({
    executablePath: require(path.join(root, 'node_modules/electron')),
    args: [root, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: '1', NMR_USER_DATA: path.join(tmp, 'profile'), NMR_DISABLE_UPDATES: '1', NMR_NO_TOUR: '1' },
  });
  const win = await app.firstWindow();
  const errors = [];
  win.on('pageerror', (e) => errors.push(e.message));
  const menu = (id) => app.evaluate(({ Menu }, i) => Menu.getApplicationMenu().getMenuItemById(i).click(), id);
  const pick = (p) => app.evaluate(({ dialog }, f) => { global.__pick = f; dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [global.__pick] }); }, p);
  const text = (sel) => win.$eval(sel, (e) => e.textContent.trim());
  const visible = (sel) => win.$eval(sel, (e) => !e.closest('[hidden]') && !e.hidden);
  await win.waitForSelector('#welcome-open');
  await win.emulateMedia({ reducedMotion: 'reduce' });

  /** Open the dialog on the open folder and choose a different folder and place. */
  const fillIn = async (folder, out) => {
    await pick(folder);
    await menu('export-site');
    await win.waitForSelector('#site-dlg[open] #site-ask:not([hidden])');
    await win.click('#site-folder-pick');
    await win.waitForFunction((f) => document.getElementById('site-folder').value === f, folder);
    await pick(out);
    await win.click('#site-out-pick');
    await win.waitForFunction((f) => document.getElementById('site-out').value === f, out);
    await win.waitForFunction(() => /\d+ pages?/.test(document.getElementById('site-counts').textContent));
  };
  const buildNow = async () => {
    await win.click('#site-go');
    await win.waitForSelector('#site-done:not([hidden])', { timeout: 120000 });
  };

  await step('the dialog opens from the menu with a plain explanation and everything off until a folder is chosen', async () => {
    await menu('export-site');
    await win.waitForSelector('#site-dlg[open] #site-ask:not([hidden])');
    assert.match(await text('#site-h'), /Publish as a Website/);
    assert.equal(await win.$eval('#site-go', (b) => b.disabled), true);
    assert.match(await text('#site-why'), /Choose a folder first/);
    assert.equal(await win.$eval('#site-footer', (c) => c.checked), true, 'the footer is on unless you turn it off');
    await win.keyboard.press('Escape');
    await win.waitForFunction(() => !document.querySelector('#site-dlg[open]'));
  });

  await step('the hostile folder is counted, its left-out files listed, and a place that is not empty or is inside the folder is refused', async () => {
    await fillIn(src, out1);
    const counts = await text('#site-counts');
    assert.match(counts, /\d+ pages? · \d+ pictures? · about \d+ MB/);
    assert.equal(await win.$eval('#site-go', (b) => b.disabled), false);
    assert.equal(await visible('#site-list-wrap'), true, 'the list of left-out files can be shown');
    // not empty
    fs.mkdirSync(path.join(tmp, 'full'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'full', 'keep.txt'), 'x');
    await pick(path.join(tmp, 'full'));
    await win.click('#site-out-pick');
    await win.waitForFunction(() => /already has files/.test(document.getElementById('site-why').textContent));
    assert.equal(await win.$eval('#site-go', (b) => b.disabled), true);
    // inside the folder being published
    await pick(path.join(src, 'my-site'));
    await win.click('#site-out-pick');
    await win.waitForFunction(() => /can’t go inside/.test(document.getElementById('site-why').textContent));
    assert.equal(await win.$eval('#site-go', (b) => b.disabled), true);
    await pick(out1);
    await win.click('#site-out-pick');
    await win.waitForFunction(() => document.getElementById('site-go').disabled === false);
  });

  await step('it builds the site in the dark look with a zip, and the result screen says what was done', async () => {
    await win.selectOption('#site-theme', 'dark');
    await win.check('#site-zip');
    await win.fill('#site-name', 'Hostile & <b>Test</b>');
    await buildNow();
    assert.match(await text('#site-done-counts'), /\d+ pages? · \d+ pictures? · about \d+ MB/);
    assert.equal(await text('#site-done-out'), out1);
    assert.match(await text('#site-zip-note'), /\.zip/);
    assert.equal(fs.existsSync(`${out1}.zip`), true);
    assert.equal(await visible('#site-look'), true, 'a hostile folder always has something to look at');
    assert.equal(await visible('#site-gone'), true);
    assert.equal(await visible('#site-open'), true);
    assert.equal(fs.existsSync(path.join(out1, 'index.html')), true);
  });

  await step('the folder you published is exactly as it was, and nothing that should stay out is in the site', async () => {
    const after = snapshot(src);
    assert.deepEqual([...after.keys()].sort(), [...before.keys()].sort());
    for (const [k, v] of before) assert.equal(after.get(k), v, `${k} changed`);
    const site = readSite(out1);
    for (const [name, value] of Object.entries(CANARIES)) {
      for (const [file, data] of site) assert.equal(data.includes(Buffer.from(value)), false, `${file} holds the marker for ${name}`);
    }
    assert.equal(fs.readFileSync(`${out1}.zip`).length > 100, true);
  });

  await step('a diagram is really drawn in the page, as a clean picture with its words', async () => {
    const page = fs.readFileSync(path.join(out1, 'diagrams.html'), 'utf8');
    assert.match(page, /<svg[\s\S]*<\/svg>/);
    assert.doesNotMatch(page.replace(/<script src="assets\/search\.js" defer><\/script>/, ''), /<script|onload=|onclick=|<foreignObject/i);
    assert.match(page, /graph LR\s+bad diagram here/, 'a diagram that cannot be drawn stays as its code');
  });

  await step('a browser opens the pages: the look applies under the safety rules, nothing runs, nothing is fetched except the one counted picture', async () => {
    const res = await app.evaluate(async ({ BrowserWindow, session }, { file }) => {
      const ses = session.fromPartition(`sitecheck-${Math.random()}`);
      const requests = [];
      ses.webRequest.onBeforeRequest((d, cb) => { requests.push(d.url); cb({ cancel: !d.url.startsWith('file:') }); });
      const w = new BrowserWindow({ show: false, webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false } });
      const logs = [];
      w.webContents.on('console-message', (...a) => logs.push(typeof a[0]?.message === 'string' ? a[0].message : String(a[2])));
      await w.loadFile(file);
      const info = await w.webContents.executeJavaScript(`({
        bg: getComputedStyle(document.body).backgroundColor,
        scripts: document.querySelectorAll('script').length,
        handlers: [...document.querySelectorAll('*')].filter((e) => [...e.attributes].some((a) => /^on/i.test(a.name))).length,
        main: !!document.getElementById('rt-content'),
        menu: document.querySelectorAll('nav a').length,
        footer: /Made with RT Markdown Reader/.test(document.body.textContent),
        title: document.title,
      })`);
      w.destroy();
      return { info, requests, logs };
    }, { file: path.join(out1, 'index.html') });
    assert.notEqual(res.info.bg, 'rgba(0, 0, 0, 0)', 'the stylesheet applied');
    assert.equal(res.info.scripts, 1, 'the only script is the site’s own search');
    assert.equal(res.info.handlers, 0, 'no event handlers');
    assert.equal(res.info.main, true);
    assert.ok(res.info.menu > 3, 'the menu is there');
    assert.equal(res.info.footer, true);
    assert.match(res.info.title, /Hostile/);
    assert.deepEqual(res.logs.filter((l) => /Content Security Policy|Refused to/i.test(l)), [], 'the page does not break its own safety rules');
    const asked = res.requests.filter((u) => !u.startsWith('file:') && !u.startsWith('devtools:'));
    assert.ok(asked.every((u) => /tracker\.example/.test(u)), `only the counted outside picture is asked for: ${asked.join(', ')}`);
    assert.equal(res.requests.some((u) => /evil\.example/.test(u)), false);
  });

  await step('a clean folder builds and its front page and a content page pass the accessibility check', async () => {
    await win.click('#site-close');
    await win.waitForFunction(() => !document.querySelector('#site-dlg[open]'));
    await fillIn(nice, out2);
    assert.equal(await win.$eval('#site-footer', (c) => c.checked), true);
    await buildNow();
    assert.equal(await visible('#site-look'), false, `nothing to look at in a clean folder: ${await text('#site-look-list')}`);
    assert.equal(fs.existsSync(path.join(out2, 'assets', 'logo.png')) || readSite(out2).size > 3, true);
    const bad = await app.evaluate(async ({ BrowserWindow }, { files, axe }) => {
      const found = [];
      for (const file of files) {
        const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true } });
        await w.loadFile(file);
        await w.webContents.executeJavaScript(axe);
        const v = await w.webContents.executeJavaScript(`axe.run(document, { resultTypes: ['violations'] }).then((r) => r.violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => x.id + ': ' + (x.nodes[0] && x.nodes[0].target.join(' '))))`);
        found.push(...v.map((m) => `${file.split(/[\\/]/).pop()} ${m}`));
        w.destroy();
      }
      return found;
    }, { files: [path.join(out2, 'index.html'), path.join(out2, 'guide', 'start.html')], axe: axeSource });
    assert.deepEqual(bad, [], `accessibility problems on the published pages: ${bad.join(' | ')}`);
  });

  await step('search works in a browser opened from disk: it finds a word, links to the page, and nothing is fetched from the web', async () => {
    const res = await app.evaluate(async ({ BrowserWindow, session }, { file }) => {
      const ses = session.fromPartition(`searchcheck-${Math.random()}`);
      const requests = [];
      ses.webRequest.onBeforeRequest((d, cb) => { requests.push(d.url); cb({ cancel: !d.url.startsWith('file:') }); });
      const w = new BrowserWindow({ show: false, webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false } });
      const logs = [];
      w.webContents.on('console-message', (...a) => logs.push(typeof a[0]?.message === 'string' ? a[0].message : String(a[2])));
      await w.loadFile(file);
      const found = await w.webContents.executeJavaScript(`new Promise((resolve) => {
        const input = document.querySelector('#site-search input');
        if (!input) { resolve({ none: true }); return; }
        input.focus();
        input.value = 'second heading';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        const t0 = Date.now();
        const look = () => {
          const items = [...document.querySelectorAll('.site-search-list li a')];
          if (items.length || Date.now() - t0 > 5000) resolve({ links: items.map((a) => a.href), titles: items.map((a) => a.textContent), status: document.querySelector('.site-search-status').textContent });
          else setTimeout(look, 100);
        };
        look();
      })`);
      w.destroy();
      return { found, requests, logs };
    }, { file: path.join(out2, 'index.html') });
    assert.ok(!res.found.none, 'the search box is there');
    assert.deepEqual(res.found.titles, ['Getting started']);
    assert.match(res.found.links[0], /^file:\/\/.*guide\/start\.html$/);
    assert.deepEqual(res.requests.filter((u) => !u.startsWith('file:') && !u.startsWith('devtools:')), [], 'search asks nobody on the web');
    assert.deepEqual(res.logs.filter((l) => /Content Security Policy|Refused to/i.test(l)), [], 'the safety rules allow the search script and its index');
  });

  await step('Open in Browser, Show Folder and Save Report do what they say, and the report never goes inside the site', async () => {
    await app.evaluate(({ shell, dialog }, report) => {
      global.__opened = []; global.__shown = [];
      shell.openPath = async (p) => { global.__opened.push(p); return ''; };
      shell.showItemInFolder = (p) => { global.__shown.push(p); };
      global.__save = report;
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: global.__save });
    }, path.join(tmp, 'report.txt'));
    await win.click('#site-open');
    await win.click('#site-show');
    const done = await app.evaluate(() => ({ opened: global.__opened, shown: global.__shown }));
    assert.deepEqual(done.opened, [path.join(out2, 'index.html')]);
    assert.deepEqual(done.shown, [path.join(out2, 'index.html')]);
    await win.click('#site-report');
    await new Promise((r) => setTimeout(r, 400));
    assert.match(fs.readFileSync(path.join(tmp, 'report.txt'), 'utf8'), /Website made from a folder/);
    await app.evaluate(({ dialog }, inside) => { global.__save = inside; }, path.join(out2, 'report.txt'));
    await win.click('#site-report');
    await new Promise((r) => setTimeout(r, 400));
    assert.equal(fs.existsSync(path.join(out2, 'report.txt')), false, 'the report is never written into the site');
    await win.click('#site-zip-btn');
    await win.waitForFunction(() => document.getElementById('site-zip-btn').hidden);
    assert.equal(fs.existsSync(`${out2}.zip`), true);
  });

  await step('Stop part way removes the half-made site and leaves the dialog ready to try again', async () => {
    await win.click('#site-close');
    await win.waitForFunction(() => !document.querySelector('#site-dlg[open]'));
    await fillIn(huge, out3);
    await win.click('#site-go');
    await win.waitForSelector('#site-busy:not([hidden])');
    await win.waitForFunction(() => Number(document.getElementById('site-bar').value) >= 5, null, { timeout: 120000 });
    await win.click('#site-stop');
    await win.waitForSelector('#site-ask:not([hidden])', { timeout: 60000 });
    assert.equal(fs.existsSync(out3), false, 'the half-made folder is gone');
    assert.equal(await win.$eval('#site-go', (b) => b.disabled), false, 'you can try again');
    await win.click('#site-cancel');
  });

  assert.deepEqual(errors, [], `page errors: ${errors.join(' | ')}`);
  await app.close();
  console.log(`site e2e: all ${passed} passed`);
})().catch((err) => { console.error(err); process.exit(1); });
