// Suggestions while typing in Edit view (#75): a mark just typed says what it does, words finish the one being typed,
// Tab accepts, Enter always makes a new line, and each kind can be switched off. All the text is made up.
const { _electron: electron } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
require('../helpers/clean-temp.cjs'); // removes the temporary folders this test makes when it ends

const root = path.join(__dirname, '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-suggest-'));
const doc = path.join(tmp, 'story.md');
fs.writeFileSync(doc, '# The keeper\n\nZerylon climbed the stairs. Zerylon lit the lamp.\n\n```\ncode\n```\n');
fs.writeFileSync(path.join(tmp, 'notes.md'), '# Notes\n');

const step = async (name, fn) => { await fn(); console.log('ok -', name); };

(async () => {
  const app = await electron.launch({
    executablePath: require(path.join(root, 'node_modules/electron')),
    args: [root, doc, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: '1', NMR_USER_DATA: path.join(tmp, 'profile'), NMR_DISABLE_UPDATES: '1', NMR_NO_TOUR: '1' },
  });
  const win = await app.firstWindow();
  const errors = [];
  win.on('pageerror', (e) => errors.push(e.message));
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = async () => ({ response: 0 });        // "Just this time" for the editing question
    dialog.showMessageBoxSync = () => 1;
  });
  await win.waitForSelector('.page:not([hidden]) h1', { timeout: 20000 });
  // A folder is open, so that [[ has documents to list. (A menu click before the page has started is lost: click again.)
  await app.evaluate(({ dialog }, folder) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] }); }, tmp);
  for (let tries = 1; ; tries++) {
    await app.evaluate(({ Menu }) => Menu.getApplicationMenu().getMenuItemById('open-folder').click());
    try { await win.waitForFunction(() => document.querySelectorAll('.file-item').length > 1, null, { timeout: 8000 }); break; } catch (e) { if (tries >= 4) throw e; }
  }
  await win.click('#btn-edit');
  await win.waitForSelector('.cm-editor', { timeout: 10000 });

  const view = 'window.__editorKit.findView(document.querySelector(".editor-host:not([hidden]) .cm-editor"))';
  const text = () => win.evaluate(`${view}.state.doc.toString()`);
  const line = () => win.evaluate(`(() => { const s = ${view}.state; return s.doc.lineAt(s.selection.main.head).text; })()`);
  const selected = () => win.evaluate(`(() => { const s = ${view}.state; const r = s.selection.main; return s.sliceDoc(r.from, r.to); })()`);
  /** A new empty paragraph at the end. */
  const fresh = async () => {
    await win.evaluate(`(() => { const v = ${view}; const end = v.state.doc.length; const t = v.state.doc.toString(); v.dispatch({ changes: { from: end, insert: t.endsWith('\\n\\n') ? '' : '\\n\\n' } }); v.dispatch({ selection: { anchor: v.state.doc.length } }); v.focus(); })()`);
  };
  const list = win.locator('.cm-tooltip-autocomplete');
  const type = (s) => win.keyboard.type(s, { delay: 30 });
  const open = async () => { await list.waitFor({ state: 'visible', timeout: 5000 }); await win.waitForTimeout(150); };   // a moment before keys accept
  const none = async () => { await win.waitForTimeout(500); assert.equal(await list.count(), 0); };
  const offered = () => list.locator('li').allTextContents();

  await step('# says which heading is which, and Tab writes the one chosen with the arrows', async () => {
    await fresh();
    await type('#');
    await open();
    const rows = await offered();
    assert.equal(rows.length, 3);
    assert.match(rows[0], /# Heading.*Title, the biggest heading/);
    await win.keyboard.press('ArrowDown');
    await win.keyboard.press('Tab');
    await type('Morning');
    assert.equal(await line(), '## Morning');
  });

  await step('Enter makes a new line and takes nothing', async () => {
    await fresh();
    await type('Then ==');
    await open();
    await win.keyboard.press('Enter');
    assert.match(await text(), /Then ==\n$/);
    await none();
  });

  await step('== writes the highlight with the words ready to type over, and closing marks offer nothing', async () => {
    await fresh();
    await type('==');
    await open();
    await win.keyboard.press('Tab');
    assert.equal(await selected(), 'words');
    await type('bright');
    assert.equal(await line(), '==bright==');
    await fresh();
    await type('**bold**');
    await none();
  });

  await step('a few letters offer the document’s own words first, then the dictionary’s', async () => {
    await fresh();
    await type('Zer');
    await open();
    assert.equal((await offered())[0], 'Zerylon');
    await win.keyboard.press('Tab');
    assert.equal(await line(), 'Zerylon');
    await type(' remem');
    await open();
    assert.ok((await offered()).some((w) => w === 'remember'), (await offered()).join(', '));
    await win.keyboard.press('Escape');
    await none();
  });

  await step('nothing inside a code block', async () => {
    await win.evaluate(`(() => { const v = ${view}; const at = v.state.doc.toString().indexOf('code\\n') + 4; v.dispatch({ selection: { anchor: at } }); v.focus(); })()`);
    await win.keyboard.press('Enter');
    await type('Zer');
    await none();
  });

  await step('Enter still picks a document after [[, as before', async () => {
    await fresh();
    await type('[[not');
    await open();
    await win.keyboard.press('Enter');
    assert.equal(await line(), '[[notes]]');
  });

  await step('[ offers a link to another document, which opens the list of documents', async () => {
    await fresh();
    await type('[');
    await open();
    await win.keyboard.press('ArrowDown');
    await win.keyboard.press('Tab');
    await open();
    assert.ok((await offered()).some((w) => /notes/.test(w)), (await offered()).join(', '));
    await win.keyboard.press('Escape');
    assert.equal(await line(), '[[');
  });

  await step('each kind has its own switch', async () => {
    await win.evaluate(() => window.reader.setSettings({ suggestWords: false }));
    await fresh();
    await type('Zer');
    await none();
    await fresh();
    await type('#');
    await open();
    await win.keyboard.press('Escape');
    await win.evaluate(() => window.reader.setSettings({ suggestWords: true, suggestMarks: false }));
    await fresh();
    await type('#');
    await none();
    await fresh();
    await type('Zer');
    await open();
    await win.keyboard.press('Escape');
    await win.evaluate(() => window.reader.setSettings({ suggestMarks: true }));
  });

  await step('the plain words are in the chosen language, in a dark theme too', async () => {
    await win.evaluate(() => window.reader.setSettings({ language: 'es', theme: 'dark' }));
    await win.waitForFunction(() => document.documentElement.lang === 'es' && document.documentElement.dataset.theme === 'dark');
    await fresh();
    await type('#');
    await open();
    assert.match((await offered())[0], /Título/);
    if (process.env.SHOT_DIR) await win.screenshot({ path: path.join(process.env.SHOT_DIR, 'suggest-marks-es-dark.png') });
    await win.keyboard.press('Escape');
    await win.evaluate(() => window.reader.setSettings({ language: 'en', theme: 'light' }));
    await win.waitForFunction(() => document.documentElement.lang === 'en' && document.documentElement.dataset.theme === 'light');
    await fresh();
    await type('A ligh');
    await open();
    if (process.env.SHOT_DIR) await win.screenshot({ path: path.join(process.env.SHOT_DIR, 'suggest-words-light.png') });
  });

  assert.deepEqual(errors, []);
  await app.close();
  console.log('suggest e2e: all passed');
})().catch((e) => { console.error(e); process.exit(1); });
