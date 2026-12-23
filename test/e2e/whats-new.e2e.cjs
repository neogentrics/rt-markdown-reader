// What's new (3.22), in the real app: nothing on a first run; once after an update, ahead of the tutorial's offer; and from
// Help at any time, in the app's language. The window itself is shared (src/main/core/whats-new).
const { _electron: electron } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
require('../helpers/clean-temp.cjs'); // removes the temporary folders this test makes when it ends

const root = path.join(__dirname, '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-whatsnew-'));
const version = require(path.join(root, 'package.json')).version;

let passed = 0;
const step = async (name, fn) => { await fn(); passed++; console.log(`ok - ${name}`); };

const profile = (name, settings) => {
  const dir = path.join(tmp, name);
  fs.mkdirSync(dir, { recursive: true });
  if (settings) fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify(settings));
  return dir;
};
const errors = [];
async function start(dir) {
  const env = { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: '1', NMR_USER_DATA: dir, NMR_LINK_DIR: path.join(tmp, 'link'), NMR_DISABLE_UPDATES: '1', NMR_NO_REVEAL: '1' };
  delete env.NMR_NO_TOUR;                                  // it keeps start-up windows shut, which is what is tested here
  const app = await electron.launch({ executablePath: require(path.join(root, 'node_modules/electron')), args: [root, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])], env });
  const win = await app.firstWindow();
  win.on('pageerror', (e) => errors.push(e.message));
  await win.waitForFunction(() => window.reader && document.getElementById('whatsNew'));
  const menu = (id) => app.evaluate(({ Menu }, i) => Menu.getApplicationMenu().getMenuItemById(i).click(), id);
  const open = () => win.evaluate(() => document.getElementById('whatsNew').open);
  const seenVersion = () => { try { return JSON.parse(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8')).seenVersion; } catch { return undefined; } };
  const kept = async () => { for (let i = 0; i < 50 && seenVersion() !== version; i++) await win.waitForTimeout(100); return seenVersion(); };
  return { app, win, menu, open, kept };
}

(async () => {
  await step('a first run shows no What’s new, and Help shows it when asked', async () => {
    const r = await start(profile('first'));
    await r.win.waitForSelector('dialog[open]');          // the tutorial's offer, as before
    assert.equal(await r.open(), false);
    assert.equal(await r.kept(), version);
    await r.win.keyboard.press('Escape');
    await r.menu('whats-new');
    await r.win.waitForSelector('#whatsNew[open]');
    assert.equal(await r.win.textContent('#whatsNewTitle'), `What’s new in RT Markdown Reader ${version}`);
    assert.ok((await r.win.$$('#whatsNew .wn-points li')).length >= 1, 'a few plain points lead');
    await r.win.click('#whatsNewMore');
    assert.ok(await r.win.isVisible('#whatsNew .wn-full'));
    await r.win.keyboard.press('Escape');
    assert.equal(await r.open(), false);
    await r.app.close();
  });

  await step('after an update it opens once, and the tutorial is offered when it closes', async () => {
    const dir = profile('updated', { seenVersion: '3.21.0' });
    let r = await start(dir);
    await r.win.waitForSelector('#whatsNew[open]');
    assert.equal(await r.win.$$eval('dialog[open]', (d) => d.length), 1, 'nothing opens over it, or under it');
    await r.win.click('#whatsNewClose');
    await r.win.waitForFunction(() => [...document.querySelectorAll('dialog[open]')].some((d) => d.id !== 'whatsNew'));
    assert.equal(await r.kept(), version);
    await r.app.close();
    r = await start(dir);
    await r.win.waitForSelector('dialog[open]');
    assert.equal(await r.open(), false, 'not a second time');
    await r.app.close();
  });

  await step('the heading and the window are in the app’s language', async () => {
    const r = await start(profile('es', { seenVersion: '3.21.0', language: 'es', tutorial: 'done' }));
    await r.win.waitForSelector('#whatsNew[open]');
    assert.equal(await r.win.textContent('#whatsNewTitle'), `Novedades de RT Markdown Reader ${version}`);
    assert.equal(await r.win.textContent('#whatsNewClose'), 'Cerrar');
    await r.app.close();
  });

  assert.deepEqual(errors, []);
  console.log(`\nwhat's new e2e: all passed (${passed})`);
})().catch((e) => { console.error('\nFAILED:', e.stack || e.message); process.exit(1); });
