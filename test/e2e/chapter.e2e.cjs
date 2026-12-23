// A chapter from another app (3.17.2): it opens in a window of its own, goes back to the app that sent it, and nothing of it
// is written to disk, because it may come from a password-protected book.
const { _electron: electron } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
require('../helpers/clean-temp.cjs');

const root = path.join(__dirname, '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-chapter-'));
const shared = path.join(tmp, 'shared');
let KEY = '';
const SECRET = 'Quillonberry';          // words that must never reach a file
const TYPED = 'Marrowgate';

let passed = 0;
const step = async (name, fn) => { await fn(); passed++; console.log(`ok - ${name}`); };

function ask(endpoint, method, params = {}) {
  return new Promise((resolve, reject) => {
    const sock = net.connect(endpoint);
    let buf = '';
    sock.setEncoding('utf8');
    sock.on('error', reject);
    sock.on('connect', () => sock.write(`${JSON.stringify({ id: 7, method, params })}\n`));
    sock.on('data', (chunk) => { buf += chunk; if (buf.includes('\n')) { sock.destroy(); resolve(JSON.parse(buf.slice(0, buf.indexOf('\n')))); } });
  });
}

// The app that sends chapters: it answers hello and pair, and keeps what comes back.
function sender() {
  const endpoint = process.platform === 'win32' ? `\\\\.\\pipe\\rt-chapter-test-${process.pid}` : path.join(tmp, 'sender.sock');
  const state = { returned: [], refuse: false };
  const server = net.createServer((sock) => {
    let buf = '';
    sock.setEncoding('utf8');
    sock.on('error', () => {});
    sock.on('data', (chunk) => {
      buf += chunk;
      if (!buf.includes('\n')) return;
      const req = JSON.parse(buf.slice(0, buf.indexOf('\n')));
      let reply = { result: {} };
      if (req.method === 'hello') reply = { result: { protocol: 1, app: 'rt-story-tracker', name: 'RT Story Tracker', version: '3.17.0', accepts: ['markdown'] } };
      if (req.method === 'return_document') {
        if (state.refuse) reply = { error: { code: 'failed', message: 'Open the book first.' } };
        else { state.returned.push(req.params); reply = { result: { received: true } }; }
      }
      sock.end(`${JSON.stringify({ id: req.id, ...reply })}\n`);
    });
  });
  return new Promise((resolve) => server.listen(endpoint, () => {
    fs.writeFileSync(path.join(shared, 'rt-story-tracker.json'), JSON.stringify({ protocol: 1, id: 'rt-story-tracker', name: 'RT Story Tracker', version: '3.17.0', endpoint }));
    resolve({ state, server });
  }));
}

/** Every file under the test's folder that holds one of the words, as plain or two-byte text. */
function filesWith(words, dir = tmp, found = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) filesWith(words, full, found);
    else if (entry.isFile()) {
      let data;
      try { data = fs.readFileSync(full); } catch { continue; }
      if (words.some((w) => data.includes(Buffer.from(w)) || data.includes(Buffer.from(w, 'utf16le')))) found.push(path.relative(tmp, full));
    }
  }
  return found;
}

(async () => {
  fs.mkdirSync(shared);
  const app = await electron.launch({
    executablePath: require(path.join(root, 'node_modules/electron')),
    args: [root, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: '1', NMR_USER_DATA: path.join(tmp, 'profile'), NMR_LINK_DIR: shared, NMR_DISABLE_UPDATES: '1', NMR_NO_TOUR: '1', NMR_NO_REVEAL: '1' },
  });
  const main = await app.firstWindow();
  await main.waitForSelector('#welcome');
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = async (_w, o) => { if (o?.title === 'Not sent') global.__notSent.push(o.message); return { response: 0 }; };
    global.__notSent = [];
    global.__closeAnswer = 0;
  });
  await main.evaluate(() => window.reader.linkSet(true));
  const endpoint = JSON.parse(fs.readFileSync(path.join(shared, 'rt-markdown-reader.json'), 'utf8')).endpoint;
  const other = await sender();
  KEY = (await ask(endpoint, 'pair', { app: 'rt-story-tracker', name: 'RT Story Tracker' })).result.key;

  const send = (extra = {}) => ask(endpoint, 'open_document', { app: 'rt-story-tracker', key: KEY, name: 'Arrival.md', text: `The ${SECRET} gate was shut.\n\nNobody came.`, trip: 'book-1:chapter-2', ...extra });
  let chapter;

  await step('hello says it can take a trip', async () => {
    assert.deepEqual((await ask(endpoint, 'hello')).result.features, ['trip']);
  });

  await step('a chapter opens in a window of its own, with its preview, and no tab', async () => {
    const opening = app.waitForEvent('window');
    const first = await send();
    assert.deepEqual(first.result, { opened: true }, JSON.stringify(first));
    chapter = await opening;
    await chapter.waitForFunction((w) => document.querySelector('#chapter-preview')?.textContent.includes(w), SECRET);
    assert.equal(await chapter.textContent('#chapter-title'), 'Arrival');
    assert.equal(await chapter.isDisabled('#chapter-send'), true);
    assert.equal(await main.locator('.tab-label').count(), 0);
  });

  await step('sending it again leaves the open window as it is', async () => {
    assert.deepEqual((await send({ text: 'Something else.' })).result, { opened: true, already: true });
    assert.match(await chapter.textContent('.cm-content'), new RegExp(SECRET));
  });

  await step('a bad trip is refused', async () => {
    assert.equal((await send({ trip: '../x y' })).error.code, 'bad_request');
  });

  await step('a refusal from the other app is shown, and the text stays', async () => {
    await chapter.click('.cm-content');
    await chapter.keyboard.press('Control+End');
    await chapter.keyboard.type(`\n\n${TYPED} opened it.`);
    other.state.refuse = true;
    await chapter.click('#chapter-send');
    await chapter.waitForFunction(() => /Not sent: Open the book first\./.test(document.querySelector('#chapter-status').textContent));
    other.state.refuse = false;
  });

  const shut = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => /from /.test(w.getTitle())).close());
  const notSent = () => app.evaluate(() => global.__notSent.length);
  const until = async (fn) => { for (let i = 0; i < 100 && !(await fn()); i += 1) await new Promise((r) => setTimeout(r, 100)); };

  await step('closing with changes that can’t be sent says why and keeps the window', async () => {
    other.state.refuse = true;
    await shut();
    await until(async () => (await notSent()) === 1);
    assert.equal(await notSent(), 1);
    assert.match(await chapter.textContent('.cm-content'), new RegExp(TYPED));
    other.state.refuse = false;
  });

  await step('closing sends the whole chapter back first, then closes', async () => {
    const before = other.state.returned.length;
    const closed = chapter.waitForEvent('close');
    await shut();
    await closed;
    const got = other.state.returned.at(-1);
    assert.equal(other.state.returned.length, before + 1);
    assert.equal(got.trip, 'book-1:chapter-2');
    assert.equal(got.app, 'rt-markdown-reader');
    assert.equal(got.key, KEY);
    assert.equal(got.text, `The ${SECRET} gate was shut.\n\nNobody came.\n\n${TYPED} opened it.`);
  });

  await step('nothing of it is in any file', async () => {
    assert.equal(await notSent(), 1);
    await app.close();
    assert.deepEqual(filesWith([SECRET, TYPED]), []);
  });

  other.server.close();
  console.log(`\n${passed} passed`);
  process.exit(0);
})().catch((err) => { console.error(err); process.exit(1); });
