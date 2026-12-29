// End-to-end test for issue #127: AI assist and Claude's control of the app together. Each AI service in
// turn (working, refusing its model, not reachable, Claude Code) while Claude uses the connector. A
// stand-in plays ChatGPT, another plays Claude Code. Native dialogs are answered by stubs.
const { _electron: electron } = require('playwright-core');
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
require('../helpers/clean-temp.cjs'); // removes the temporary folders this test makes when it ends

const root = path.join(__dirname, '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-ai-claude-'));
const profile = path.join(tmp, 'profile');
const docs = path.join(tmp, 'docs');
fs.mkdirSync(docs);
const note = path.join(docs, 'note.md');
fs.writeFileSync(note, '# Note\n\nThe quick brown fox.\n');
const desktopConfig = path.join(tmp, 'claude_desktop_config.json');
fs.writeFileSync(desktopConfig, '{}');

const fake = path.join(tmp, 'fake-claude.js');
fs.writeFileSync(fake, `
process.stdin.on('data', () => {});
process.stdin.on('end', () => {
  const say = (o) => console.log(JSON.stringify(o));
  say({ type: 'system', subtype: 'init', model: 'claude-test', tools: [] });
  say({ type: 'result', is_error: false, result: 'A summary from Claude Code.', stop_reason: 'end_turn' });
});`);
const bin = path.join(tmp, process.platform === 'win32' ? 'claude.cmd' : 'claude');
fs.writeFileSync(bin, process.platform === 'win32' ? `@echo off\r\nnode "${fake}" %*\r\n` : `#!/bin/sh\nexec node "${fake}" "$@"\n`, { mode: 0o755 });

let mode = 'ok';                 // ok | no-model | down
const server = http.createServer((req, res) => {
  req.on('data', () => {});
  req.on('end', () => {
    if (mode === 'down') { req.socket.destroy(); return; }
    if (req.url === '/v1/models') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ data: [{ id: 'gpt-test' }] })); return; }
    if (mode === 'no-model') { res.writeHead(404, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: { message: 'model not found' } })); return; }
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: 'A summary from the stand-in.' } }] })}\n\n`);
    res.end('data: [DONE]\n\n');
  });
});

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

const step = async (name, fn) => { await fn(); console.log('ok -', name); };

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const app = await electron.launch({
    executablePath: require(path.join(root, 'node_modules/electron')),
    args: [root, note, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: '1', NMR_USER_DATA: profile, NMR_DISABLE_UPDATES: '1', NMR_NO_TOUR: '1', NMR_NO_REVEAL: '1', NMR_CLAUDE_BIN: bin, NMR_CLAUDE_DESKTOP_CONFIG: desktopConfig, NMR_AI_BASE_URL: `http://127.0.0.1:${server.address().port}` },
  });
  const win = await app.firstWindow();
  const errors = [];
  win.on('pageerror', (e) => errors.push(e.message));
  // Cancel after choosing another service asks before dropping the choice: throw it away.
  await app.evaluate(({ dialog }) => { dialog.showMessageBox = async (_w, o) => ({ response: /^Throw away/.test(o.message) ? 1 : (o.cancelId ?? 0) }); });
  await win.waitForSelector('.page:not([hidden]) #note');
  const menu = (id) => app.evaluate(({ Menu }, i) => Menu.getApplicationMenu().getMenuItemById(i).click(), id);
  const openDialogs = () => win.$$eval('dialog[open]', (list) => list.map((d) => d.id));
  const configure = (cfg) => win.evaluate((c) => window.reader.aiConfigure(c), cfg);
  const closePanel = () => win.evaluate(() => { const p = document.getElementById('ai-panel'); if (p?.open) p.close(); });
  const panelSays = (re) => win.waitForFunction((source) => new RegExp(source).test(document.getElementById('ai-panel').textContent), re.source);

  await menu('connect-claude');
  await win.waitForSelector('#claude-dlg[open]');
  await win.check('#claude-on');
  await win.click('#claude-add-desktop');
  let entry;
  for (let i = 0; i < 50 && !entry; i++) {
    await new Promise((r) => setTimeout(r, 100));
    try { entry = JSON.parse(fs.readFileSync(desktopConfig, 'utf8')).mcpServers['rt-markdown-reader']; } catch { /* not written yet */ }
  }
  await win.click('#claude-done');
  let claude = startBridge(entry);
  const works = async () => assert.equal((await claude.tool('list_documents')).error, false, 'the connector still answers');
  const run = (command) => claude.tool('run_command', { command });

  await step('with AI assist off, Claude is told so, and no settings window opens', async () => {
    for (const command of ['ai-summarize', 'ai-explain', 'ai-report', 'ai-cards', 'ai-folder', 'ai-proofread', 'ai-rewrite', 'ai-shorten', 'ai-translate']) {
      const res = await run(command);
      assert.equal(res.error, true, command);
      assert.match(res.text, /AI assist isn’t set up, so nothing was done: AI assist is off\./, command);
    }
    assert.deepEqual(await openDialogs(), []);
    await works();
  });

  await step('a service without its key is named, and still nothing opens', async () => {
    await configure({ enabled: true, provider: 'openai', model: 'gpt-test' });
    const res = await run('ai-summarize');
    assert.match(res.text, /nothing was done: Add your OpenAI API key/);
    assert.deepEqual(await openDialogs(), []);
  });

  for (const [label, m, says] of [
    ['a working service', 'ok', /A summary from the stand-in\./],
    ['a service that refuses the model', 'no-model', /That model isn’t available/],
    ['a service that can’t be reached', 'down', /Couldn’t reach ChatGPT/],
  ]) {
    await step(`Claude starts a summary with ${label}, and goes on working`, async () => {
      mode = m;
      await configure({ enabled: true, provider: 'openai', apiKey: 'sk-test-0123456789abcdefghij', model: 'gpt-test' });
      assert.equal((await run('ai-summarize')).error, false);
      await panelSays(says);
      await works();
      assert.equal((await claude.tool('read_document', { path: note })).error, false);
      assert.equal((await run('toggle-outline')).error, false);
      await closePanel();
    });
  }

  await step('Claude starts a summary through Claude Code', async () => {
    await configure({ enabled: true, provider: 'claudecode' });
    assert.equal((await run('ai-summarize')).error, false);
    await panelSays(/A summary from Claude Code\./);
    await works();
    await closePanel();
  });

  await step('switching services in the settings leaves the connector alone', async () => {
    for (const id of ['anthropic', 'claudecode', 'openai', 'gemini', 'mistral', 'openrouter']) {
      await menu('ai-settings');
      await win.waitForSelector('#ai-dlg[open]');
      await win.selectOption('#ai-provider', id);
      await works();
      await win.click('#ai-cancel');
      await win.waitForSelector('#ai-dlg', { state: 'hidden' });
    }
  });

  await step('Claude hears which window is open, and what the app answered', async () => {
    await menu('preferences');
    await win.waitForSelector('#prefs-dlg[open]');
    const covered = await run('bookmark');
    assert.equal(covered.error, false);
    assert.match(covered.text, /A window was already open in the app \(Preferences\)/);
    assert.match(covered.text, /The app then said:/);
    await win.click('#prefs-done');
    await win.waitForSelector('#prefs-dlg', { state: 'hidden' });
    assert.doesNotMatch((await run('toggle-outline')).text, /already open/);
  });

  await step('the connector off and on again', async () => {
    await menu('connect-claude');
    await win.waitForSelector('#claude-dlg[open]');
    await win.uncheck('#claude-on');
    for (let i = 0; i < 50 && fs.existsSync(path.join(profile, 'connector.json')); i++) await new Promise((r) => setTimeout(r, 100));
    assert.equal((await claude.tool('list_documents')).error, true);
    await win.check('#claude-on');
    for (let i = 0; i < 50 && !fs.existsSync(path.join(profile, 'connector.json')); i++) await new Promise((r) => setTimeout(r, 100));
    await win.click('#claude-done');
    claude.stop();
    claude = startBridge(entry);
    await works();
  });

  assert.deepEqual(errors, [], 'no page errors');
  claude.stop();
  await app.close();
  server.close();
  console.log('ai-claude e2e: all passed');
})().catch((err) => { console.error(err); process.exit(1); });
