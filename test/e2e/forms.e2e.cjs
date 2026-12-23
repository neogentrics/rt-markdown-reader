// A dialog where something was typed or changed asks before Esc, Cancel, a click outside or closing the window throws
// it away; with nothing changed it just closes. Driven with the real mouse and keyboard; the question is answered here.
const { _electron: electron } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
require('../helpers/clean-temp.cjs');

const root = path.join(__dirname, '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-forms-'));
const doc = path.join(tmp, 'notes.md');
fs.writeFileSync(doc, '# Notes\n\nA sentence worth a note.\n\n| a | b |\n| - | - |\n| 1 | 2 |\n');
const step = async (name, fn) => { await fn(); console.log('ok -', name); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const app = await electron.launch({
    executablePath: require(path.join(root, 'node_modules/electron')),
    args: [root, doc, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: '1', NMR_USER_DATA: path.join(tmp, 'profile'), NMR_DISABLE_UPDATES: '1', NMR_NO_TOUR: '1' },
  });
  try {
    const win = await app.firstWindow();
    const errors = [];
    win.on('pageerror', (e) => errors.push(e.message));
    await win.waitForSelector('.tab');
    await sleep(1500);
    await app.evaluate(({ dialog }) => {
      global.asked = 0; global.answers = [];
      dialog.showMessageBox = async (_w, o) => {
        const box = o || _w;
        if (/Allow .* to edit/.test(box.message)) return { response: 0, checkboxChecked: false };
        if (!/Throw away/.test(box.message)) return { response: box.cancelId || 0 };
        global.asked++;
        return { response: global.answers.length ? global.answers.shift() : 0 };   // 0 = Keep Editing
      };
    });
    const answer = (...a) => app.evaluate((_e, x) => { global.answers.push(...x); }, a);
    const asked = () => app.evaluate(() => { const n = global.asked; global.asked = 0; return n; });
    const send = (cmd) => app.evaluate(({ BrowserWindow }, c) => BrowserWindow.getAllWindows()[0].webContents.send('menu:command', { cmd: c }), cmd);
    const open = (id) => win.$eval(id, (d) => (d.tagName === 'DIALOG' ? d.open : !d.hidden));

    const table = async () => {
      if (await win.$eval('#btn-edit .edit-label', (n) => n.textContent) === 'Edit') await win.click('#btn-edit');
      await win.waitForSelector('.editor-host:not([hidden]) .cm-content');
      await win.click('.cm-content .cm-line:has-text("| 1 | 2 |")');
      await send('edit-table');
      await win.waitForSelector('#table-dlg[open] input');
    };

    await step('a dialog with nothing typed just closes: Cancel and Esc', async () => {
      await table();
      await win.click('#table-cancel');
      assert.equal(await open('#table-dlg'), false);
      await table();
      await win.keyboard.press('Escape');
      await sleep(300);
      assert.equal(await open('#table-dlg'), false);
      assert.equal(await asked(), 0);
    });

    await step('a changed table asks; Keep Editing keeps it, Esc twice never slips past, Throw Away closes', async () => {
      await table();
      await win.fill('#table-dlg input[data-r="0"][data-c="0"]', 'changed');
      await win.click('#table-cancel');
      await sleep(400);
      assert.equal(await open('#table-dlg'), true);
      for (let i = 0; i < 2; i++) { await win.keyboard.press('Escape'); await sleep(300); }
      assert.equal(await open('#table-dlg'), true);
      assert.equal(await asked(), 3);
      await answer(1);
      await win.click('#table-cancel');
      await sleep(400);
      assert.equal(await open('#table-dlg'), false);
      assert.equal(await asked(), 1);
      assert.doesNotMatch(await win.textContent('.editor-host:not([hidden]) .cm-content'), /changed/);
    });

    await step('a row added counts as a change', async () => {
      await table();
      await win.click('#table-add-row');
      await win.click('#table-cancel');
      await sleep(400);
      assert.equal(await asked(), 1);
      assert.equal(await open('#table-dlg'), true);
      await answer(1);
      await win.click('#table-cancel');
      await sleep(400);
      assert.equal(await open('#table-dlg'), false);
      await asked();
    });

    await step('closing the window asks about the open form first, and Keep Editing keeps everything', async () => {
      await table();
      await win.fill('#table-dlg input[data-r="0"][data-c="1"]', 'held');
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
      await sleep(900);
      assert.equal(await asked(), 1);
      assert.equal(app.windows().length, 1);
      assert.equal(await open('#table-dlg'), true);
      await win.click('#table-dlg #table-ok');
      await sleep(300);
      assert.match(await win.textContent('.editor-host:not([hidden]) .cm-content'), /held/);
    });

    await step('a note being typed on a highlight: a click outside and Esc both ask', async () => {
      await win.click('#btn-edit');                          // done editing: saves (the question box answers Cancel = no save)
      await sleep(300);
      if (await win.$eval('#btn-edit .edit-label', (n) => n.textContent) !== 'Edit') {
        await send('save'); await sleep(500); await win.click('#btn-edit'); await sleep(500);
      }
      await win.waitForSelector('.page:has-text("worth a note")');
      await win.evaluate(() => {
        const p = [...document.querySelectorAll('.page p')].find((x) => x.textContent.includes('worth a note'));
        const r = document.createRange(); r.selectNodeContents(p);
        const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
      });
      await send('highlight');
      await sleep(600);
      await win.click('mark.nmr-hl');
      await win.waitForSelector('#hl-pop:not([hidden])');
      await win.click('#hl-note');
      await win.keyboard.type('half a thought');
      await win.mouse.click(5, 400);
      await sleep(400);
      assert.equal(await open('#hl-pop'), true);
      await win.click('#hl-note');
      await win.keyboard.press('Escape');
      await sleep(400);
      assert.equal(await open('#hl-pop'), true);
      assert.equal(await asked(), 2);
      assert.equal(await win.inputValue('#hl-note'), 'half a thought');
      await answer(1);
      await win.keyboard.press('Escape');
      await sleep(400);
      assert.equal(await open('#hl-pop'), false);
      await asked();
    });
    assert.deepEqual(errors, []);
  } finally {
    await app.evaluate(({ app: a }) => a.exit(0)).catch(() => {});
  }
})().catch((e) => { console.error(e); process.exit(1); });
