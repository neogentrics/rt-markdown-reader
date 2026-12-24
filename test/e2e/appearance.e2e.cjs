// Linked apps follow each other's look, and themes of your own are shared (docs/app-link.md): a stand-in for another
// Recon Towers app links with the real one, sends it a look and hears the person's changes.
const { _electron: electron } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
require('../helpers/clean-temp.cjs');

const root = path.join(__dirname, '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-look-'));
const shared = path.join(tmp, 'shared');
const step = async (name, fn) => { await fn(); console.log(`ok - ${name}`); };

function ask(endpoint, method, params = {}) {
  return new Promise((resolve, reject) => {
    const sock = net.connect(endpoint);
    let buf = '';
    sock.setEncoding('utf8');
    sock.on('error', reject);
    sock.on('connect', () => sock.write(`${JSON.stringify({ id: 1, method, params })}\n`));
    sock.on('data', (chunk) => { buf += chunk; if (buf.includes('\n')) { sock.destroy(); resolve(JSON.parse(buf.slice(0, buf.indexOf('\n')))); } });
  });
}

(async () => {
  const got = [];
  const endpoint = process.platform === 'win32' ? '\\\\.\\pipe\\rt-look-e2e' : path.join(tmp, 'other.sock');
  const other = net.createServer((sock) => {
    let buf = '';
    sock.setEncoding('utf8');
    sock.on('error', () => {});
    sock.on('data', (chunk) => {
      buf += chunk;
      if (!buf.includes('\n')) return;
      const req = JSON.parse(buf.slice(0, buf.indexOf('\n')));
      buf = '';
      if (req.method === 'appearance') got.push(req.params);
      sock.write(`${JSON.stringify({ id: req.id, result: req.method === 'hello' ? { protocol: 1, app: 'stand-in', version: '1.0.0', accepts: [] } : { applied: true } })}\n`);
    });
  });
  await new Promise((resolve) => other.listen(endpoint, resolve));

  const app = await electron.launch({
    executablePath: require(path.join(root, 'node_modules/electron')),
    args: [root, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: '1', NMR_USER_DATA: path.join(tmp, 'profile'), NMR_DISABLE_UPDATES: '1', NMR_NO_TOUR: '1', NMR_LINK_DIR: shared, NMR_NO_REVEAL: '1' },
  });
  await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 0 }); });
  const win = await app.firstWindow();
  const errors = [];
  win.on('pageerror', (e) => errors.push(e.message));
  await win.waitForSelector('#welcome-open');
  const set = (c) => win.evaluate((x) => window.reader.setSettings(x), c);
  const settings = () => JSON.parse(fs.readFileSync(path.join(tmp, 'profile', 'settings.json'), 'utf8'));
  const until = async (test, what) => { for (let i = 0; i < 100; i += 1) { if (test()) return; await win.waitForTimeout(100); } assert.fail(`never: ${what}`); };
  let mine;
  let key;

  await step('the two apps link', async () => {
    await win.evaluate(() => window.reader.linkSet(true));
    const registration = path.join(shared, 'rt-markdown-reader.json');
    await until(() => fs.existsSync(registration), 'registration');
    mine = JSON.parse(fs.readFileSync(registration, 'utf8')).endpoint;
    fs.writeFileSync(path.join(shared, 'stand-in.json'), JSON.stringify({ protocol: 1, id: 'stand-in', name: 'Stand-In App', version: '1.0.0', endpoint }));
    const paired = await ask(mine, 'pair', { app: 'stand-in', name: 'Stand-In App' });
    assert.ok(paired.result?.key, JSON.stringify(paired));
    key = paired.result.key;
  });

  await step('a linked app’s look is taken, and isn’t passed back', async () => {
    const reply = await ask(mine, 'appearance', { app: 'stand-in', key, theme: 'dark', surface: 'glass', colorSafe: true, crystal: 'yes' });
    assert.deepEqual(reply.result, { applied: true });
    await win.waitForTimeout(1500);
    assert.deepEqual([settings().theme, settings().surface, settings().colorSafe], ['dark', 'glass', true]);
    await win.waitForTimeout(700);
    assert.equal(got.length, 0);
  });

  await step('a change the person makes is sent to the linked app', async () => {
    await set({ theme: 'sepia' });
    await until(() => got.length === 1, 'sent');
    assert.deepEqual(got[0], { app: 'rt-markdown-reader', key, theme: 'sepia', mode: 'light', surface: 'glass', crystal: false, colorSafe: true });
    await set({ fontScale: 1.2 });
    await win.waitForTimeout(700);
    assert.equal(got.length, 1, 'other settings aren’t sent');
  });

  await step('switched off, it neither sends nor follows', async () => {
    await set({ shareLook: false });
    await set({ theme: 'light' });
    const reply = await ask(mine, 'appearance', { app: 'stand-in', key, theme: 'dark' });
    assert.deepEqual(reply.result, { applied: false });
    await win.waitForTimeout(700);
    assert.equal(got.length, 1);
    assert.equal(settings().theme, 'light');
  });

  await step('a theme of your own is saved where the other apps look, and theirs are offered', async () => {
    fs.mkdirSync(path.join(shared, 'themes'), { recursive: true });
    fs.writeFileSync(path.join(shared, 'themes', 'harbour.json'), JSON.stringify({ kind: 'recon-towers-theme', format: 1, name: 'Harbour', accent: '#1f6f8b' }));
    await app.evaluate(({ Menu }) => Menu.getApplicationMenu().items.flatMap((m) => m.submenu.items).find((i) => /Customi[sz]e Theme/.test(i.label)).click());
    await win.waitForSelector('#theme-dlg[open] .saved-theme');
    await win.click('.saved-theme:has-text("Harbour")');
    await until(() => settings().brand?.accent === '#1f6f8b', 'theme applied');
    await win.fill('#saved-theme-name', 'Mine');
    await win.click('#saved-theme-save');
    await win.waitForSelector('.saved-theme:has-text("Mine")');
    assert.equal(JSON.parse(fs.readFileSync(path.join(shared, 'themes', 'mine.json'), 'utf8')).accent, '#1f6f8b');
    if (process.env.RIBBON_SHOTS) await win.screenshot({ path: path.join(process.env.RIBBON_SHOTS, 'saved-themes.png') });
  });

  await step('no errors on the page', async () => assert.deepEqual(errors, []));
  await app.evaluate(({ app: a }) => a.exit(0)).catch(() => {});
  other.close();
  console.log('appearance e2e: all passed');
})().catch((e) => { console.error('appearance e2e FAILED:', e); process.exit(1); });
