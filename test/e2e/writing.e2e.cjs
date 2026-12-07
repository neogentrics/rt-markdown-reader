// End-to-end test for v3.15 Writing Patterns: the panel and its reasons, the marks on the page and in the
// editor, Accept / Reject / Ignore, and that nothing in a document changes by itself. All the text is made up.
const { _electron: electron } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const locked = require('../../src/main/locked');
const { PhraseStore, fileIn } = require('../../src/main/writing/phrase-store');
require('../helpers/clean-temp.cjs'); // removes the temporary folders this test makes when it ends

const root = path.join(__dirname, '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-writing-'));
const profile = path.join(tmp, 'profile');
const shared = path.join(tmp, 'shared');
const stories = path.join(tmp, 'docs', 'stories');
const part = path.join(stories, 'part');
fs.mkdirSync(part, { recursive: true });

const TEXT = `# Draft

The ferry left the harbour early. The ferry carried nine crates of pears. The ferry never looked back.

At the end of the day, the pier was quiet.

Under a purple weather the gulls waited. Purple weather came back.
`;
const SHORT = '# Another\n\nAt the end of the day, we walked home.\n';
const draft = path.join(stories, 'draft.md');
const sibling = path.join(stories, 'sibling.md');
const deeper = path.join(part, 'deeper.md');
const outside = path.join(tmp, 'docs', 'outside.md');
const secret = path.join(stories, 'secret.mdlock');
const PASSWORD = 'a made-up test password';
fs.writeFileSync(draft, TEXT);
for (const file of [sibling, deeper, outside]) fs.writeFileSync(file, SHORT);
new PhraseStore(fileIn(shared)).add(null, { phrase: 'purple weather', instead: 'grey sky' });

const step = async (name, fn) => { await fn(); console.log('ok -', name); };
const env = { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: '1', NMR_USER_DATA: profile, NMR_LINK_DIR: shared, NMR_DISABLE_UPDATES: '1', NMR_NO_TOUR: '1' };
delete env.ELECTRON_RUN_AS_NODE;

(async () => {
  fs.writeFileSync(secret, (await locked.lock({ content: '# Hidden\n\nAt the end of the day, the vermilion ledger stayed shut.\n', name: 'secret' }, PASSWORD)).text);
  const errors = [];
  let app;
  let win;
  const launch = async (...files) => {
    app = await electron.launch({
      executablePath: require(path.join(root, 'node_modules/electron')),
      args: [root, ...files, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
      env,
    });
    win = await app.firstWindow();
    win.on('pageerror', (e) => errors.push(e.message));
    await app.evaluate(({ dialog }) => {
      global.__answers = [];
      global.__asked = [];
      dialog.showMessageBox = async (_w, o) => { global.__asked.push(o.message); return { response: global.__answers.length ? global.__answers.shift() : (o.cancelId ?? 0) }; };
    });
    await win.waitForSelector('.page:not([hidden]) h1');
  };
  const menu = (id) => app.evaluate(({ Menu }, i) => Menu.getApplicationMenu().getMenuItemById(i).click(), id);
  const answer = (...responses) => app.evaluate((_e, r) => { global.__answers.push(...r); global.__asked = []; }, responses);
  const asked = () => app.evaluate(() => global.__asked);
  const open = async (file) => {
    await app.evaluate(({ app: a }, f) => a.emit('second-instance', {}, ['x.exe', f], process.cwd()), file);
    await win.waitForFunction((n) => document.querySelector('.tab.active .tab-label')?.textContent.startsWith(n), path.basename(file).replace(/\.md(lock)?$/, ''));
  };

  const status = () => win.textContent('#wp-status');
  const checked = () => win.waitForFunction(() => /^(\d+ marks?|Nothing to mark\.)$/.test(document.getElementById('wp-status').textContent));
  const cards = () => win.$$eval('.wp-card', (list) => list.map((c) => ({
    rule: c.querySelector('.wp-rule').textContent, quote: c.querySelector('.wp-quote').textContent, reason: c.querySelector('.wp-reason').textContent,
  })));
  const has = async (rule) => (await cards()).some((c) => c.rule === rule);
  const card = (rule, quote) => {
    const found = win.locator('.wp-card', { has: win.locator('.wp-rule', { hasText: rule }) });
    return quote ? found.filter({ has: win.locator('.wp-quote', { hasText: quote }) }) : found;
  };
  const press = (rule, name, quote) => card(rule, quote).first().getByRole('button', { name, exact: true }).click();
  const gone = (rule) => win.waitForFunction((r) => ![...document.querySelectorAll('.wp-card .wp-rule')].some((n) => n.textContent === r), rule);
  const there = (rule) => win.waitForFunction((r) => [...document.querySelectorAll('.wp-card .wp-rule')].some((n) => n.textContent === r), rule);
  const showAgain = async () => {
    if (!(await win.$eval('#wp-hidden', (d) => d.open))) await win.click('#wp-hidden summary');
    await win.getByRole('button', { name: 'Show again' }).click();
  };
  const painted = (name = 'nmr-writing') => win.evaluate((n) => [...(CSS.highlights.get(n) || [])].map((r) => r.toString()), name);
  const editorText = () => win.evaluate(() => window.__editorKit.findView(document.querySelector('.editor-host:not([hidden]) .cm-editor')).state.doc.toString());
  const selected = () => win.evaluate(() => {
    const v = window.__editorKit.findView(document.querySelector('.editor-host:not([hidden]) .cm-editor'));
    return v.state.sliceDoc(v.state.selection.main.from, v.state.selection.main.to);
  });

  await launch(draft);

  await step('Writing Patterns lists each thing with its reason and marks it on the page, without asking to edit', async () => {
    assert.equal(await win.isHidden('#writing-panel'), true);
    await menu('writing');
    await checked();
    const found = await cards();
    const rules = new Set(found.map((c) => c.rule));
    for (const rule of ['Sentences that start the same way', 'Repeated words', 'Stock phrases', 'Your never-write list']) assert.ok(rules.has(rule), rule);
    assert.equal(await status(), `${found.length} marks`);
    assert.equal(found.find((c) => c.rule === 'Sentences that start the same way').reason, '3 sentences in a row start with this word');
    assert.match(found.find((c) => c.rule === 'Repeated words').reason, /^This word is used 3 times within \d+ words$/);
    const marks = await painted();
    assert.ok(marks.includes('At the end of the day'));
    assert.ok(marks.includes('purple weather'));
    assert.match(await win.textContent('#writing-panel'), /English only/);
    assert.deepEqual(await asked(), []);
    assert.equal(await win.$('.cm-editor'), null);
  });

  await step('the panel fits the window', async () => {
    const box = await win.evaluate(() => ({
      right: document.getElementById('writing-panel').getBoundingClientRect().right,
      width: innerWidth, scroll: document.documentElement.scrollWidth,
      page: document.querySelector('.page:not([hidden])').getBoundingClientRect().width,
    }));
    assert.ok(box.right <= box.width + 1, JSON.stringify(box));
    assert.ok(box.scroll <= box.width + 1, JSON.stringify(box));
    assert.ok(box.page >= 320, JSON.stringify(box));
  });

  await step('a card shows its places on the page, and a mark on the page picks out its card', async () => {
    await card('Repeated words').first().locator('.wp-quote').click();
    assert.deepEqual(await painted('nmr-writing-current'), ['ferry']);
    await card('Repeated words').first().getByRole('button', { name: 'Next place' }).click();
    assert.match(await card('Repeated words').first().locator('.wp-places').textContent(), /Place 2 of 3/);
    const at = await win.evaluate(() => {
      const range = [...CSS.highlights.get('nmr-writing')].find((r) => r.toString() === 'At the end of the day');
      const r = range.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    await win.mouse.click(at.x, at.y);
    assert.equal(await win.$eval('.wp-card.current .wp-rule', (n) => n.textContent), 'Stock phrases');
  });

  await step('Reject hides a mark in that spot only, and is remembered after a restart', async () => {
    await press('Stock phrases', 'Reject');
    await gone('Stock phrases');
    assert.ok(!(await painted()).includes('At the end of the day'));
    assert.match(await win.textContent('#wp-hidden summary'), /Hidden by you \(1\)/);
    await app.close();
    await launch(draft);
    await menu('writing');
    await checked();
    assert.equal(await has('Stock phrases'), false);
    await open(sibling);
    await checked();
    assert.equal(await has('Stock phrases'), true, 'the same words in another document are still marked');
    await open(draft);
    await checked();
    await showAgain();
    await there('Stock phrases');
  });

  await step('Ignore covers the folder and the folders inside it, and can be undone from any of them', async () => {
    await press('Stock phrases', 'Ignore');
    await gone('Stock phrases');
    for (const [file, marked] of [[sibling, false], [deeper, false], [outside, true]]) {
      await open(file);
      await checked();
      assert.equal(await has('Stock phrases'), marked, path.basename(file));
    }
    await open(deeper);
    await checked();
    assert.match(await win.textContent('#wp-hidden-list'), /Fine in this folder/);
    await showAgain();
    await there('Stock phrases');
    await open(draft);
    await checked();
    assert.equal(await has('Stock phrases'), true);
  });

  await step('a check can be switched off, and stays off', async () => {
    await win.click('#wp-checks summary');
    await win.getByRole('checkbox', { name: 'Repeated words' }).uncheck();
    await gone('Repeated words');
    await menu('writing');
    assert.equal(await win.isHidden('#writing-panel'), true);
    assert.deepEqual(await painted(), []);
    await menu('writing');
    await checked();
    assert.equal(await has('Repeated words'), false);
    assert.equal(await win.getByRole('checkbox', { name: 'Repeated words' }).isChecked(), false);
    await win.getByRole('checkbox', { name: 'Repeated words' }).check();
    await there('Repeated words');
  });

  await step('Accept asks to edit first; saying no changes nothing', async () => {
    await answer(3);                                                      // Cancel
    await press('Repeated words', 'Accept');
    await win.waitForFunction(() => /Still read-only/.test(document.getElementById('toast').textContent));
    assert.match((await asked())[0], /Allow RT Markdown Reader to edit/);
    assert.equal(await win.$('.cm-editor'), null);
  });

  await step('Accept goes to the words in the editor', async () => {
    await answer(0);                                                      // Just this time
    await press('Repeated words', 'Accept');
    await win.waitForSelector('.cm-editor');
    await win.waitForFunction(() => document.querySelector('.cm-writing'));
    assert.equal(await selected(), 'ferry');
    assert.equal(await editorText(), TEXT);
  });

  await step('with the editor open, the panel still fits a window the size the Mac and Windows test machines have', async () => {
    const size = (width, height) => app.evaluate(({ BrowserWindow }, s) => { const w = BrowserWindow.getAllWindows()[0]; w.unmaximize(); w.setContentSize(s[0], s[1]); }, [width, height]);
    await size(819, 640);
    await win.waitForFunction(() => innerWidth < 840);
    const box = await win.evaluate(() => ({
      right: document.getElementById('writing-panel').getBoundingClientRect().right, width: innerWidth,
      editor: document.getElementById('editor-pane').getBoundingClientRect().width,
    }));
    assert.ok(box.right <= box.width + 1 && box.editor >= 320, JSON.stringify(box));
    await menu('panel-files');                                           // asking for the sidebar closes the panel
    await win.waitForSelector('#writing-panel', { state: 'hidden' });
    assert.equal(await win.isVisible('.sidebar'), true);
    await menu('panel-outline');
    await menu('writing');
    await checked();
    await size(1100, 750);
    await win.waitForFunction(() => innerWidth > 1000);
  });

  await step('a replacement from your list is put in on Accept, can be undone, and isn’t saved', async () => {
    await press('Your never-write list', 'Accept', 'purple weather');
    await win.waitForFunction(() => /^Changed\./.test(document.getElementById('toast').textContent));
    assert.match(await editorText(), /Under a grey sky the gulls waited\./);
    assert.equal(fs.readFileSync(draft, 'utf8'), TEXT);
    await menu('writing');                                                // closing the panel leaves the change
    await menu('writing');
    await checked();
    await press('Your never-write list', 'Accept', 'Purple weather');
    await win.waitForFunction(() => /Grey sky came back\./.test(document.querySelector('.cm-content').textContent));
    await gone('Your never-write list');
    await win.click('.cm-content');
    await win.keyboard.press('ControlOrMeta+z');
    await there('Your never-write list');
    assert.match(await editorText(), /Purple weather came back\./);
    assert.equal(fs.readFileSync(draft, 'utf8'), TEXT);
  });

  await step('the check follows what you type', async () => {
    await win.click('.cm-content');
    await win.keyboard.press('ControlOrMeta+End');
    await win.keyboard.type('\nNeedless to say, it rained.');
    await win.waitForFunction(() => [...document.querySelectorAll('.wp-quote')].some((n) => n.textContent === 'Needless to say'));
    await win.keyboard.press('Escape');
    assert.equal(await win.isHidden('#writing-panel'), false, 'Esc in the editor stays in the editor');
    await win.focus('#wp-close');
    await win.keyboard.press('Escape');
    assert.equal(await win.isHidden('#writing-panel'), true);
    assert.equal(await win.$('.cm-writing'), null);
    await answer(1);                                                      // Don't Save
    await menu('toggle-edit');
    await win.waitForSelector('.cm-editor', { state: 'detached' });
    assert.equal(fs.readFileSync(draft, 'utf8'), TEXT);
  });

  await step('a locked document is checked, but nothing about it is stored', async () => {
    await open(secret);
    await win.waitForSelector('.page:not([hidden]) .lock-input');
    await menu('writing');
    assert.equal(await status(), 'This kind of view isn’t checked.');
    await win.fill('.page:not([hidden]) .lock-input', PASSWORD);
    await win.click('.page:not([hidden]) .lock-form button');
    await checked();
    assert.equal(await win.isVisible('#wp-kept'), true);
    const memory = path.join(profile, 'writing.json');
    const before = fs.readFileSync(memory, 'utf8');
    await press('Stock phrases', 'Reject');
    await gone('Stock phrases');
    await showAgain();
    await there('Stock phrases');
    await press('Stock phrases', 'Ignore');
    await gone('Stock phrases');
    assert.equal(fs.readFileSync(memory, 'utf8'), before);
    await menu('lock-now');
    await win.waitForSelector('.page:not([hidden]) .lock-screen');
    await win.waitForFunction(() => document.getElementById('wp-status').textContent === 'This kind of view isn’t checked.');
    assert.doesNotMatch(await win.textContent('#writing-panel'), /vermilion|end of the day/i);
  });

  await step('the panel speaks your language', async () => {
    await open(draft);
    await checked();
    await win.evaluate(() => window.reader.setSettings({ language: 'es' }));
    await win.waitForFunction(() => document.getElementById('wp-title').textContent === 'Patrones de escritura');
    const found = await win.$$eval('.wp-card', (list) => list.map((c) => c.textContent).join('\n'));
    assert.doesNotMatch(found, /sentences in a row|This word is used|Stock phrases|Accept|Reject|Ignore/);
    assert.match(found, /At the end of the day/, 'your own words are left as they are');
    await win.evaluate(() => window.reader.setSettings({ language: 'en' }));
    await win.waitForFunction(() => document.getElementById('wp-title').textContent === 'Writing patterns');
  });

  await step('the panel has no accessibility problems in any of the ten themes', async () => {
    await win.emulateMedia({ reducedMotion: 'reduce' });
    await win.evaluate(fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'));
    await card('Stock phrases').first().locator('.wp-quote').click();
    for (const theme of ['light', 'sepia', 'mist', 'dark', 'forest', 'dusk', 'contrast', 'blue', 'red', 'yellow']) {
      await win.evaluate((t) => window.reader.setSettings({ theme: t }), theme);
      await win.waitForFunction((t) => document.documentElement.dataset.theme === t, theme);
      const bad = await win.evaluate(async () => (await window.axe.run(document.getElementById('writing-panel'), { resultTypes: ['violations'] }))
        .violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
        .map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')} ${(v.nodes[0]?.failureSummary || '').split('\n')[1] || ''}`));
      assert.deepEqual(bad, [], `${theme}: ${bad.join(' | ')}`);
    }
    await win.evaluate(() => window.reader.setSettings({ theme: 'light' }));
  });

  await app.close();
  assert.deepEqual(errors, []);
  console.log('Writing Patterns: all good');
  process.exit(0);
})().catch((err) => { console.error(err); process.exit(1); });
