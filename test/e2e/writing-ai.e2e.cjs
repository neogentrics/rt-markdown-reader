// End-to-end test for v3.15's optional AI pass: it is off until switched on, needs AI Assist set up, sends
// nothing until the button is pressed, sends only the document or the selection, never a locked document,
// drops notes whose words aren't in the text, never rewrites, and its notes are accepted, rejected or
// ignored like any other. A small stand-in plays the AI service, so no real service or key is involved.
// All the text is made up.
const { _electron: electron } = require('playwright-core');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const locked = require('../../src/main/locked');
require('../helpers/clean-temp.cjs'); // removes the temporary folders this test makes when it ends

const root = path.join(__dirname, '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-wai-'));
const profile = path.join(tmp, 'profile');
const shared = path.join(tmp, 'shared');
const docs = path.join(tmp, 'docs');
fs.mkdirSync(docs, { recursive: true });

const TEXT = `# Draft

The lamp-keeper climbed the stairs, slowly, one at a time.

In the grand scheme of things, the sea did not care. The tide came in, and the tide went out.

Nobody wrote the lamp-keeper a letter.
`;
const draft = path.join(docs, 'draft.md');
const secret = path.join(docs, 'secret.mdlock');
const PASSWORD = 'a made-up test password';
fs.writeFileSync(draft, TEXT);

// The stand-in for the AI service.
const requests = [];
let reply = '[]';
const server = http.createServer((req, res) => {
  let raw = '';
  req.on('data', (c) => { raw += c; });
  req.on('end', () => {
    if (req.url === '/v1/chat/completions') {
      requests.push(raw);
      const body = JSON.parse(raw);
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      const send = (o) => res.write(`data: ${JSON.stringify(o)}\n\n`);
      send({ id: 'c1', model: body.model, choices: [{ index: 0, delta: { role: 'assistant', content: '' } }] });
      for (const piece of reply.match(/[\s\S]{1,40}/g) || ['']) send({ id: 'c1', model: body.model, choices: [{ index: 0, delta: { content: piece } }] });
      send({ id: 'c1', model: body.model, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] });
      res.end('data: [DONE]\n\n');
      return;
    }
    res.writeHead(404); res.end();
  });
});

const step = async (name, fn) => { await fn(); console.log('ok -', name); };
const env = { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: '1', NMR_USER_DATA: profile, NMR_LINK_DIR: shared, NMR_DISABLE_UPDATES: '1', NMR_NO_TOUR: '1' };
delete env.ELECTRON_RUN_AS_NODE;

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  env.NMR_AI_BASE_URL = base;
  fs.writeFileSync(secret, (await locked.lock({ content: '# Hidden\n\nThe vermilion ledger stayed shut.\n', name: 'secret' }, PASSWORD)).text);
  const errors = [];
  const app = await electron.launch({
    executablePath: require(path.join(root, 'node_modules/electron')),
    args: [root, draft, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env,
  });
  const win = await app.firstWindow();
  win.on('pageerror', (e) => errors.push(e.message));
  await app.evaluate(({ dialog }) => {
    global.__answers = [];
    dialog.showMessageBox = async (_w, o) => ({ response: global.__answers.length ? global.__answers.shift() : (o.cancelId ?? 0) });
  });
  await win.waitForSelector('.page:not([hidden]) h1');
  const menu = (id) => app.evaluate(({ Menu }, i) => Menu.getApplicationMenu().getMenuItemById(i).click(), id);
  const aiCards = () => win.$$eval('.wp-card', (list) => list.filter((c) => c.querySelector('.wp-rule').textContent === 'AI notes')
    .map((c) => ({ quote: c.querySelector('.wp-quote').textContent, reason: c.querySelector('.wp-reason').textContent })));
  const aiCardCount = (n) => win.waitForFunction((want) => [...document.querySelectorAll('.wp-card .wp-rule')].filter((r) => r.textContent === 'AI notes').length === want, n);
  const aiStatus = () => win.textContent('#wp-ai-status');
  const editorText = () => win.evaluate(() => window.__editorKit.findView(document.querySelector('.editor-host:not([hidden]) .cm-editor')).state.doc.toString());
  const aiCard = (quote) => win.locator('.wp-card', { has: win.locator('.wp-rule', { hasText: 'AI notes' }) }).filter({ has: win.locator('.wp-quote', { hasText: quote }) });

  await step('the AI pass is off and hidden until it is switched on; nothing can be sent', async () => {
    await menu('writing');
    await win.waitForSelector('#writing-panel:not([hidden])');
    await win.click('#wp-ai summary');
    assert.equal(await win.isChecked('#wp-ai-on'), false);
    assert.equal(await win.isVisible('#wp-ai-run'), false);
    const res = await win.evaluate((p) => window.reader.writingAi({ id: 'x', path: p, text: 'Some made-up words.', selection: '', title: 't' }), draft);
    assert.match(res.error, /The AI pass is off/);
    assert.equal(requests.length, 0);
  });

  await step('switched on but with AI Assist not set up, it says so and cannot run', async () => {
    await win.check('#wp-ai-on');
    await win.waitForSelector('#wp-ai-setup:not([hidden])');
    assert.match(await win.textContent('#wp-ai-setup'), /isn’t set up yet/);
    assert.equal(await win.isDisabled('#wp-ai-run'), true);
    assert.equal(await win.evaluate(() => window.reader.writingContext('').then((c) => c.ai)), true);
    assert.equal(requests.length, 0);
  });

  await step('once AI Assist is set up the button works, and still nothing is sent until it is pressed', async () => {
    await win.evaluate(() => window.reader.aiConfigure({ provider: 'openai', enabled: true, apiKey: 'sk-test-0123456789abcdefghij', model: 'test-model' }));
    await win.click('#wp-again');
    await win.waitForFunction(() => !document.getElementById('wp-ai-run').disabled);
    assert.equal(await win.isVisible('#wp-ai-setup'), false);
    await new Promise((r) => setTimeout(r, 600));
    assert.equal(requests.length, 0);
  });

  await step('one press sends one request holding the document, and asks for pointing, not rewriting', async () => {
    reply = JSON.stringify([
      { quote: 'In the grand scheme of things', why: 'A stock phrase that adds little.' },
      { quote: 'the tide came in, and the tide went out', why: 'The same words twice in one sentence.' },
      { quote: 'a sea of faces', why: 'The model made this one up, so it must not be shown.' },
    ]);
    await win.click('#wp-ai-run');
    await win.waitForFunction(() => /notes? from the AI/.test(document.getElementById('wp-ai-status').textContent));
    assert.equal(requests.length, 1);
    assert.ok(requests[0].includes('lamp-keeper climbed the stairs'), 'the document is sent');
    assert.ok(requests[0].includes('Do not rewrite anything'));
    assert.ok(!requests[0].includes('vermilion'));
  });

  await step('only notes whose words are really in the text are shown, each with its reason and place', async () => {
    await aiCardCount(2);                  // the message comes a moment before the cards are drawn
    assert.match(await aiStatus(), /2 notes from the AI\./);
    assert.match(await aiStatus(), /1 was left out because its words aren’t in the text\./);
    const cards = await aiCards();
    assert.deepEqual(cards.map((c) => c.quote).sort(), ['In the grand scheme of things', 'The tide came in, and the tide went out']);
    assert.ok(cards.some((c) => c.reason === 'A stock phrase that adds little.'));
    assert.ok(!(await win.textContent('#wp-list')).includes('sea of faces'));
    await win.waitForFunction(() => [...(CSS.highlights.get('nmr-writing') || []), ...(CSS.highlights.get('nmr-writing-current') || [])].some((r) => r.toString().includes('grand scheme')));
  });

  await step('Accept goes to the words in the editor and changes nothing: the AI never rewrites', async () => {
    await win.evaluate(() => { window.__answers = []; });
    await app.evaluate(() => { global.__answers.push(0); });             // Just this time
    await aiCard('grand scheme').getByRole('button', { name: 'Accept', exact: true }).click();
    await win.waitForSelector('.cm-editor');
    await win.waitForFunction(() => {
      const v = window.__editorKit.findView(document.querySelector('.editor-host:not([hidden]) .cm-editor'));
      return v.state.sliceDoc(v.state.selection.main.from, v.state.selection.main.to) === 'In the grand scheme of things';
    });
    assert.equal(await editorText(), TEXT);
    assert.equal(fs.readFileSync(draft, 'utf8'), TEXT);
  });

  await step('Reject and Ignore work on an AI note, and can be taken back', async () => {
    await aiCard('grand scheme').getByRole('button', { name: 'Reject', exact: true }).click();
    await win.waitForFunction(() => ![...document.querySelectorAll('.wp-card .wp-quote')].some((n) => n.textContent.includes('grand scheme')));
    await aiCard('tide went out').getByRole('button', { name: 'Ignore', exact: true }).click();
    await win.waitForFunction(() => ![...document.querySelectorAll('.wp-card .wp-quote')].some((n) => n.textContent.includes('tide went out')));
    assert.deepEqual(await aiCards(), []);
    if (!(await win.$eval('#wp-hidden', (d) => d.open))) await win.click('#wp-hidden summary');
    assert.match(await win.textContent('#wp-hidden summary'), /\(2\)/);
    while (await win.getByRole('button', { name: 'Show again' }).count()) await win.getByRole('button', { name: 'Show again' }).first().click();
    await aiCardCount(2);
  });

  await step('with words selected, only the selection is sent', async () => {
    await win.evaluate(() => { const view = window.__editorKit.findView(document.querySelector('.editor-host:not([hidden]) .cm-editor')); const at = view.state.doc.toString().indexOf('Nobody wrote'); view.dispatch({ selection: { anchor: at, head: at + 'Nobody wrote the lamp-keeper a letter.'.length } }); });
    reply = JSON.stringify([{ quote: 'Nobody wrote', why: 'A flat opening.' }]);
    const before = requests.length;
    await win.click('#wp-ai-run');
    await win.waitForFunction((n) => /note from the AI/.test(document.getElementById('wp-ai-status').textContent) && n, before);
    assert.equal(requests.length, before + 1);
    const sent = requests[requests.length - 1];
    assert.ok(sent.includes('Nobody wrote the lamp-keeper a letter.'));
    assert.ok(!sent.includes('climbed the stairs'));
    assert.ok(sent.includes('<selection'));
  });

  await step('an answer that is not a list is reported, and nothing is marked or kept', async () => {
    reply = 'Sorry, I cannot help with that.';
    await win.click('#wp-ai-run');
    await win.waitForFunction(() => /couldn’t be read/.test(document.getElementById('wp-ai-status').textContent));
  });

  await step('a locked document is never sent, even if the page is asked to', async () => {
    const before = requests.length;
    const res = await win.evaluate((p) => window.reader.writingAi({ id: 'y', path: p, text: 'The vermilion ledger stayed shut.', selection: '', title: 'secret' }), secret);
    assert.match(res.error, /locked documents/);
    assert.equal(requests.length, before);
  });

  await step('Clear AI notes removes them, and switching the pass off forgets them and is remembered', async () => {
    reply = JSON.stringify([{ quote: 'Nobody wrote', why: 'A flat opening.' }]);
    await win.click('#wp-ai-run');
    await aiCardCount(1);
    await win.click('#wp-ai-clear');
    await win.waitForFunction(() => ![...document.querySelectorAll('.wp-card .wp-rule')].some((n) => n.textContent === 'AI notes'));
    await win.click('#wp-ai-run');
    await win.waitForFunction(() => [...document.querySelectorAll('.wp-card .wp-rule')].some((n) => n.textContent === 'AI notes'));
    await win.uncheck('#wp-ai-on');
    await win.waitForFunction(() => document.getElementById('wp-ai-body').hidden);
    await win.waitForFunction(() => ![...document.querySelectorAll('.wp-card .wp-rule')].some((n) => n.textContent === 'AI notes'));
    assert.equal(await win.evaluate(() => window.reader.writingContext('').then((c) => c.ai)), false);
    const before = requests.length;
    await win.check('#wp-ai-on');
    await new Promise((r) => setTimeout(r, 500));
    assert.equal((await aiCards()).length, 0, 'notes from before it was switched off do not come back');
    assert.equal(requests.length, before);
  });

  await step('the panel’s own words are in Spanish, and the AI’s words are left alone', async () => {
    await win.click('#wp-ai-run');
    await win.waitForFunction(() => [...document.querySelectorAll('.wp-card .wp-rule')].some((n) => n.textContent === 'AI notes'));
    await win.evaluate(() => window.reader.setSettings({ language: 'es' }));
    await win.waitForFunction(() => [...document.querySelectorAll('.wp-card .wp-rule')].some((n) => n.textContent === 'Notas de la IA'));
    assert.equal(await win.textContent('#wp-ai-run'), 'Pedir a la IA que revise');
    assert.ok((await win.$$eval('.wp-reason', (l) => l.map((n) => n.textContent))).includes('A flat opening.'));
    await win.evaluate(() => window.reader.setSettings({ language: 'en' }));
  });

  assert.deepEqual(errors, []);
  await app.close();
  server.close();
  console.log('writing ai e2e: all passed');
})().catch((err) => { console.error('writing ai e2e FAILED:', err); process.exit(1); });
