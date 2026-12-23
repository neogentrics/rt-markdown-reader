// Left, center, right and justify: the buttons, what's saved, what shows while reading and after reopening, and what
// reaches the exported web page, Word file and slides.
const { _electron: electron } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
require('../helpers/clean-temp.cjs');

const root = path.join(__dirname, '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-align-'));
const doc = path.join(tmp, 'notes.md');
fs.writeFileSync(doc, '# Title line\n\nFirst paragraph.\n\nSecond paragraph with **bold** words.\n\n- one\n- two\n\nLast paragraph.\n');
const step = async (name, fn) => { await fn(); console.log('ok -', name); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, fn) => { for (const end = Date.now() + 20000; ;) { if (await fn()) return; if (Date.now() > end) throw new Error(`timed out: ${what}`); await sleep(150); } };

/** One file out of a .docx (a zip), without a library. */
function unzip(file, wanted) {
  const z = fs.readFileSync(file);
  let at = z.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  const count = z.readUInt16LE(at + 10);
  at = z.readUInt32LE(at + 16);
  for (let i = 0; i < count; i += 1) {
    const n = z.readUInt16LE(at + 28);
    const name = z.toString('utf8', at + 46, at + 46 + n);
    if (name === wanted) {
      const local = z.readUInt32LE(at + 42);
      const start = local + 30 + z.readUInt16LE(local + 26) + z.readUInt16LE(local + 28);
      const data = z.subarray(start, start + z.readUInt32LE(at + 20));
      return (z.readUInt16LE(at + 10) === 8 ? zlib.inflateRawSync(data) : data).toString('utf8');
    }
    at += 46 + n + z.readUInt16LE(at + 30) + z.readUInt16LE(at + 32);
  }
  throw new Error(`${wanted} not in ${file}`);
}

async function start() {
  const app = await electron.launch({
    executablePath: require(path.join(root, 'node_modules/electron')),
    args: [root, doc, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: '1', NMR_USER_DATA: path.join(tmp, 'profile'), NMR_DISABLE_UPDATES: '1', NMR_NO_TOUR: '1' },
  });
  const win = await app.firstWindow();
  await win.waitForSelector('.tab');
  await sleep(1500);
  await app.evaluate(({ dialog, shell }) => {
    shell.openPath = async () => ''; shell.showItemInFolder = () => {};
    dialog.showMessageBox = async (_w, o) => ({ response: /Allow .* to edit/.test((o || _w).message) ? 0 : (o || _w).cancelId || 0, checkboxChecked: false });
  });
  const send = (cmd) => app.evaluate(({ BrowserWindow }, c) => BrowserWindow.getAllWindows()[0].webContents.send('menu:command', { cmd: c }), cmd);
  const look = (text) => win.evaluate((t) => {
    const el = [...document.querySelectorAll('.page:not([hidden]) :is(h1, p, li)')].find((x) => x.textContent.includes(t));
    return el ? getComputedStyle(el).textAlign : 'missing';
  }, text);
  return { app, win, send, look };
}

(async () => {
  let s = await start();
  const errors = [];
  s.win.on('pageerror', (e) => errors.push(e.message));
  try {
    const { win } = s;
    const click = async (line, how) => {
      await win.click(`.editor-host:not([hidden]) .cm-line:has-text("${line}")`);
      await win.click(`#fmt-bar [data-cmd="align-${how}"]`);
    };
    const lit = () => win.$$eval('#fmt-bar [data-cmd^="align-"][aria-pressed="true"]', (b) => b.map((x) => x.dataset.cmd.slice(6)));

    await win.click('#btn-edit');
    await win.waitForSelector('.editor-host:not([hidden]) .cm-content');

    await step('each button aligns the block in hand, shows it beside, and only the matching button is lit', async () => {
      await win.click('.cm-line:has-text("First paragraph")');
      await until('left lit', async () => (await lit()).join() === 'left');
      await click('Title line', 'center');
      await until('title centred', async () => (await s.look('Title line')) === 'center');
      await click('Second paragraph', 'justify');
      await until('justified', async () => (await s.look('Second paragraph')) === 'justify');
      await click('- two', 'right');
      await until('list right', async () => (await s.look('two')) === 'right');
      await until('right lit', async () => (await lit()).join() === 'right');
      await click('Last paragraph', 'right');
      await click('Last paragraph', 'center');
      await until('last centred', async () => (await s.look('Last paragraph')) === 'center');
      await until('center lit', async () => (await lit()).join() === 'center');
      assert.equal(await s.look('First paragraph'), 'start');
      await click('Last paragraph', 'left');
      await until('last back', async () => (await s.look('Last paragraph')) === 'start');
    });

    await step('saved in the file as a wrapper with the Markdown still inside', async () => {
      await s.send('save');
      await until('saved', () => fs.readFileSync(doc, 'utf8').includes('align="right"'));
      const text = fs.readFileSync(doc, 'utf8');
      assert.match(text, /<div align="center">\n\n# Title line\n\n<\/div>/);
      assert.match(text, /<div align="justify">\n\nSecond paragraph with \*\*bold\*\* words\.\n\n<\/div>/);
      assert.match(text, /<div align="right">\n\n- one\n- two\n\n<\/div>/);
      assert.match(text, /\n\nLast paragraph\.\n$/);
      assert.equal(await win.$$eval('.page:not([hidden]) strong', (x) => x.length), 1);
    });

    await step('the exported web page and Word file keep it', async () => {
      for (const [format, out] of [['html', 'out.html'], ['docx', 'out.docx']]) {
        await s.app.evaluate(({ dialog }, p) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: p }); }, path.join(tmp, out));
        await s.send('export-pdf');
        await win.waitForSelector('#publish[open]');
        await win.click(`#publish [data-format="${format}"]`);
        await until(out, () => fs.existsSync(path.join(tmp, out)) && fs.statSync(path.join(tmp, out)).size > 1000);
        await sleep(500);
      }
      const html = fs.readFileSync(path.join(tmp, 'out.html'), 'utf8');
      for (const how of ['center', 'justify', 'right']) assert.match(html, new RegExp(`<div align="${how}"`));
      assert.match(html, /\[align="?justify"?\]/);
      const xml = unzip(path.join(tmp, 'out.docx'), 'word/document.xml');
      const paragraphs = xml.split('</w:p>');
      const jc = (text) => /<w:jc w:val="([a-z]+)"/.exec(paragraphs.find((p) => p.includes(text)) || '')?.[1] || 'none';
      assert.equal(jc('Title line'), 'center');
      assert.equal(jc('Second paragraph'), 'both');
      assert.equal(jc('>one<'), 'right');
      assert.equal(jc('Last paragraph'), 'none');
    });

    await step('slides keep it', async () => {
      await s.send('present');
      await win.waitForSelector('#present-slide > *');
      assert.equal(await win.$eval('#present-slide h1', (h) => getComputedStyle(h).textAlign), 'center');
      await win.keyboard.press('Escape');
      await sleep(500);
    });

    await step('it still shows after closing the app and opening the file again', async () => {
      await s.app.evaluate(({ app }) => app.exit(0)).catch(() => {});
      s = await start();
      assert.equal(await s.look('Title line'), 'center');
      assert.equal(await s.look('Second paragraph'), 'justify');
      assert.equal(await s.look('two'), 'right');
      assert.equal(await s.look('First paragraph'), 'start');
    });
    assert.deepEqual(errors, []);
  } finally {
    await s.app.evaluate(({ app }) => app.exit(0)).catch(() => {});
  }
})().catch((e) => { console.error(e); process.exit(1); });
