// End-to-end test for v3.15 "Your never-write list": editing it on screen, a list for one folder, counting across
// the open folder, the block for an AI session, the stock phrases, reconnecting a moved folder, and keeping or
// sharing the file. All the text here is made up.
const { _electron: electron } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const locked = require('../../src/main/locked');
const { PhraseStore, fileIn } = require('../../src/main/writing/phrase-store');
require('../helpers/clean-temp.cjs'); // removes the temporary folders this test makes when it ends

const root = path.join(__dirname, '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-phrases-'));
const profile = path.join(tmp, 'profile');
const shared = path.join(tmp, 'shared');
const series = path.join(tmp, 'series');
const bookOne = path.join(series, 'book-one');
const bookTwo = path.join(series, 'book-two');
fs.mkdirSync(bookOne, { recursive: true });
fs.mkdirSync(bookTwo, { recursive: true });
fs.writeFileSync(path.join(bookOne, 'a.md'), '# One\n\nSuddenly the lamp went out. Suddenly the dog barked. At the end of the day, we left.\n');
fs.writeFileSync(path.join(bookOne, 'b.md'), '# Two\n\nSuddenly it was morning.\n');
fs.writeFileSync(path.join(bookTwo, 'c.md'), '# Three\n\nShe walked slowly home. Suddenly, nothing.\n');
const secret = path.join(bookTwo, 'secret.mdlock');
const PASSWORD = 'a made-up test password';
const store = new PhraseStore(fileIn(shared));
const exportFile = path.join(tmp, 'copy.json');
const importFile = path.join(tmp, 'more.txt');
fs.writeFileSync(importFile, '# made-up\nin a heartbeat => at once\nlike a * of rain\n');

const step = async (name, fn) => { await fn(); console.log('ok -', name); };
const env = { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: '1', NMR_USER_DATA: profile, NMR_LINK_DIR: shared, NMR_DISABLE_UPDATES: '1', NMR_NO_TOUR: '1' };
delete env.ELECTRON_RUN_AS_NODE;

(async () => {
  fs.writeFileSync(secret, (await locked.lock({ content: '# Hidden\n\nSuddenly the vermilion ledger stayed shut.\n', name: 'secret' }, PASSWORD)).text);
  const errors = [];
  const app = await electron.launch({
    executablePath: require(path.join(root, 'node_modules/electron')),
    args: [root, path.join(bookOne, 'a.md'), ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env,
  });
  const win = await app.firstWindow();
  win.on('pageerror', (e) => errors.push(e.message));
  await win.waitForSelector('.page:not([hidden]) h1');
  const stub = (values) => app.evaluate(({ dialog }, v) => {
    dialog.showOpenDialog = async () => (v.open ? { canceled: false, filePaths: [v.open] } : { canceled: true, filePaths: [] });
    dialog.showSaveDialog = async () => (v.save ? { canceled: false, filePath: v.save } : { canceled: true });
  }, values);
  const menu = (id) => app.evaluate(({ Menu }, i) => Menu.getApplicationMenu().getMenuItemById(i).click(), id);
  const dlg = '#phrases-dlg[open]';
  const rows = () => win.$$eval('#np-list .np-row', (list) => list.map((r) => r.querySelector('.np-words').textContent));
  const add = async (phrase, instead = '') => {
    await win.fill('#np-phrase', phrase);
    await win.fill('#np-instead', instead);
    await win.click('#np-add');
  };
  const scopes = () => win.$$eval('#np-scope option', (o) => o.map((x) => x.textContent));

  await step('it opens from the Writing Patterns panel and from the command list, and starts empty', async () => {
    await menu('writing');
    await win.waitForSelector('#writing-panel:not([hidden])');
    await win.click('#wp-phrases');
    await win.waitForSelector(dlg);
    assert.deepEqual(await rows(), []);
    assert.equal(await win.isVisible('#np-empty'), true);
    await win.click('#np-done');
    const list = await win.evaluate(() => window.reader.listCommands());
    assert.ok(list.some((c) => c.key === 'never-write' && c.label === 'Never-Write List…'));
    await menu('never-write');
    await win.waitForSelector(dlg);
  });

  await step('a phrase is added to the list for everywhere, and kept in the shared file', async () => {
    await add('Suddenly', 'then');
    await win.waitForFunction(() => document.querySelectorAll('#np-list .np-row').length === 1);
    assert.deepEqual(await rows(), ['Suddenly → then']);
    assert.deepEqual(store.read().everywhere, [{ phrase: 'Suddenly', instead: 'then' }]);
    await add('suddenly');           // the same phrase again, in other capitals: one entry
    assert.equal((await rows()).length, 1);
  });

  await step('a phrase with no words in it, or none at all, is refused with a reason', async () => {
    await add('   ');
    assert.equal(await win.textContent('#np-msg'), 'Type a word or phrase first.');
    await add('...');
    await win.waitForFunction(() => document.getElementById('np-msg').textContent.includes('no word'));
    assert.equal((await rows()).length, 1);
  });

  await step('changing a phrase keeps one entry, and renaming one replaces it', async () => {
    await win.click('#np-list .np-row button:has-text("Change")');
    assert.equal(await win.inputValue('#np-phrase'), 'suddenly');
    await win.fill('#np-instead', 'next');
    await win.click('#np-add');
    await win.waitForFunction(() => document.querySelector('#np-list .np-words').textContent.endsWith('next'));
    await win.click('#np-list .np-row button:has-text("Change")');
    await win.fill('#np-phrase', 'all of a sudden');
    await win.click('#np-add');
    await win.waitForFunction(() => document.querySelector('#np-list .np-words').textContent.startsWith('all of a sudden'));
    assert.deepEqual((await rows()).length, 1);
    assert.deepEqual(store.read().everywhere.map((e) => e.phrase), ['all of a sudden']);
    await win.click('#np-list .np-row button:has-text("Remove")');
    await win.waitForFunction(() => document.querySelectorAll('#np-list .np-row').length === 0);
    assert.deepEqual(store.read().everywhere, []);
    await add('Suddenly', 'then');
    await win.waitForFunction(() => document.querySelectorAll('#np-list .np-row').length === 1);
  });

  await step('a folder has its own list, which is kept apart from the list for everywhere', async () => {
    assert.ok((await scopes()).some((s) => s.startsWith('book-one (0)')), `scopes: ${await scopes()}`);
    await win.selectOption('#np-scope', { label: 'book-one (0)' });
    await add('At the end of the day');
    await win.waitForFunction(() => document.querySelectorAll('#np-list .np-row').length === 1);
    assert.deepEqual(store.read().folders.map((f) => [path.basename(f.path), f.phrases.map((p) => p.phrase)]), [['book-one', ['At the end of the day']]]);
    assert.deepEqual(store.read().everywhere.map((e) => e.phrase), ['Suddenly']);
    await win.selectOption('#np-scope', { label: 'Everywhere' });
    assert.deepEqual(await rows(), ['Suddenly → then']);
  });

  await step('the checks pick the change up, and the panel marks the phrase from the list', async () => {
    await win.click('#np-done');
    // The panel checks again a moment after the list changes.
    await win.waitForFunction(() => [...document.querySelectorAll('.wp-card .wp-rule')].some((n) => n.textContent === 'Your never-write list'));
    const cards = await win.$$eval('.wp-card', (list) => list.map((c) => [c.querySelector('.wp-rule').textContent, c.querySelector('.wp-quote').textContent]));
    assert.ok(cards.some(([rule, quote]) => rule === 'Your never-write list' && quote === 'Suddenly'), JSON.stringify(cards));
  });

  await step('counting across the open folder, with locked documents left out', async () => {
    await stub({ open: series });
    await menu('open-folder');
    await win.waitForFunction(() => document.getElementById('folder-name')?.textContent === 'series');
    await menu('never-write');
    await win.waitForSelector(dlg);
    await win.selectOption('#np-scope', { label: 'Everywhere' });
    await win.click('#np-count-sec summary');
    await win.click('#np-count');
    await win.waitForFunction(() => /Found \d+ times? in all/.test(document.getElementById('np-counts').textContent));
    const text = await win.textContent('#np-counts');
    assert.match(text, /Found 5 times in all/);        // “Suddenly” 3 times in book-one and once in book-two, and the book-one phrase once
    assert.match(text, /3 documents counted/);         // the locked one is never opened
    assert.ok(!text.includes('vermilion'));
  });

  await step('the block for an AI session holds the list, and the stock phrases only when asked', async () => {
    await win.click('#np-block-sec summary');
    const plain = await win.inputValue('#np-block');
    assert.match(plain, /Never write any of the words or phrases/);
    assert.match(plain, /- Suddenly \(instead: then\)/);
    assert.ok(!/stock phrases/.test(plain));
    await win.check('#np-stock');
    await win.waitForFunction(() => document.getElementById('np-block').value.includes('Avoid these stock phrases too:'));
    await win.uncheck('#np-stock');
    await win.waitForFunction(() => !document.getElementById('np-block').value.includes('Avoid these'));
    // A folder's block holds its own phrases and the ones for everywhere.
    await win.selectOption('#np-scope', { label: 'book-one (1)' });
    await win.waitForFunction(() => document.getElementById('np-block').value.includes('At the end of the day'));
    assert.match(await win.inputValue('#np-block'), /Suddenly/);
    await win.selectOption('#np-scope', { label: 'Everywhere' });
  });

  await step('stock phrases can be switched off and added to, and the checks follow', async () => {
    await win.click('#np-stock-sec summary');
    const box = win.locator('#np-stock-list label:has-text("at the end of the day") input');
    await box.uncheck();
    await win.fill('#np-stock-new', 'in due course');
    await win.click('#np-stock-form button');
    await win.waitForFunction(() => document.querySelector('#np-stock-list').textContent.includes('in due course'));
    assert.deepEqual(await win.evaluate(() => window.reader.writingContext('').then((c) => c.stock)), { add: ['in due course'], remove: ['at the end of the day'] });
    await box.check();
    assert.deepEqual(await win.evaluate(() => window.reader.writingContext('').then((c) => c.stock.remove)), []);
  });

  await step('a list can be saved as a copy and brought back in, and plain text works too', async () => {
    await win.click('#np-keep-sec summary');
    await stub({ save: exportFile });
    await win.click('#np-export');
    await win.waitForFunction(() => document.getElementById('toast')?.textContent.includes('Copy saved'));
    const copy = JSON.parse(fs.readFileSync(exportFile, 'utf8'));
    assert.equal(copy.format, 'recon-towers-writing-phrases');
    assert.deepEqual(copy.everywhere.map((e) => e.phrase), ['Suddenly']);
    await stub({ open: importFile });
    await win.click('#np-import');
    await win.waitForFunction(() => document.querySelectorAll('#np-list .np-row').length === 3);
    assert.deepEqual(store.read().everywhere.map((e) => e.phrase).sort(), ['Suddenly', 'in a heartbeat', 'like a * of rain']);
    assert.deepEqual(store.read().everywhere.find((e) => e.phrase === 'in a heartbeat'), { phrase: 'in a heartbeat', instead: 'at once' });
  });

  await step('a folder that was moved is found again, and its list goes with it', async () => {
    const moved = path.join(series, 'book-one-renamed');
    await win.click('#np-done');
    fs.renameSync(bookOne, moved);
    await menu('never-write');
    await win.waitForSelector(dlg);
    await win.waitForFunction(() => [...document.querySelectorAll('#np-scope option')].some((o) => o.textContent.includes('not found')));
    await win.selectOption('#np-scope', { label: 'book-one – not found (1)' });
    assert.equal(await win.isVisible('#np-reconnect'), true);
    await stub({ open: moved });
    await win.click('#np-reconnect-btn');
    await win.waitForFunction(() => ![...document.querySelectorAll('#np-scope option')].some((o) => o.textContent.includes('not found')));
    assert.deepEqual(store.read().folders.map((f) => [path.basename(f.path), f.phrases.length]), [['book-one-renamed', 1]]);
    await win.click('#np-done');
  });

  await step('a list that can’t be read is shown as such, never written over', async () => {
    const file = fileIn(shared);
    const good = fs.readFileSync(file, 'utf8');
    fs.writeFileSync(file, '{ this is not a list');
    await menu('never-write');
    await win.waitForSelector(dlg);
    await win.waitForFunction(() => !document.getElementById('np-problem').hidden);
    assert.match(await win.textContent('#np-problem'), /damaged/);
    assert.equal(await win.isDisabled('#np-add'), true);
    assert.equal(fs.readFileSync(file, 'utf8'), '{ this is not a list');
    fs.writeFileSync(file, good);
    await win.click('#np-done');
  });

  await step('the dialog is in Spanish, with the list’s own words left alone', async () => {
    await win.evaluate(() => window.reader.setSettings({ language: 'es' }));
    await menu('never-write');
    await win.waitForSelector(dlg);
    await win.waitForFunction(() => document.getElementById('np-h').textContent === 'Su lista de lo que nunca escribir');
    assert.ok((await rows()).some((r) => r.startsWith('Suddenly')));
    assert.equal(await win.textContent('#np-add'), 'Añadir a la lista');
    await win.click('#np-done');
    await win.evaluate(() => window.reader.setSettings({ language: 'en' }));
  });

  assert.deepEqual(errors, []);
  // A computer that is slow to quit once left this waiting for half an hour; every check above has passed by now, so give it a minute, then end it.
  let giveUp;
  await Promise.race([app.close(), new Promise((r) => { giveUp = setTimeout(r, 60000); }).then(() => { app.process().kill(); })]);
  clearTimeout(giveUp);
  console.log('phrases e2e: all passed');
})().catch((err) => { console.error('phrases e2e FAILED:', err); process.exit(1); });
