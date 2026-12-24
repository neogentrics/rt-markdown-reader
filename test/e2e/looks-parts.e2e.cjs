// Every look dresses every part of the window (recon-theme's look-check.js): the start screen, a document with each side
// panel, Edit view, the search bar, and each large window of the app. The check lists what a look leaves plain.
const { _electron: electron } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
require('../helpers/clean-temp.cjs'); // removes the temporary folders this test makes when it ends

const root = path.join(__dirname, '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-looks-parts-'));
const kb = path.join(tmp, 'kb');
fs.mkdirSync(kb);
fs.writeFileSync(path.join(kb, 'story.md'), '# The keeper\n\n- [ ] Light the lamp\n\nThe keeper climbed the stairs. ==Every night.== See [[notes]].\n\n## Morning\n\nShips passed.\n');
fs.writeFileSync(path.join(kb, 'notes.md'), '# Notes\n\nA note about [[story]].\n');

(async () => {
  const { checkLooks } = await import(pathToFileURL(path.join(root, 'src/renderer/shared/theme/look-check.js')).href);
  const app = await electron.launch({
    executablePath: require(path.join(root, 'node_modules/electron')),
    args: [root, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: '1', NMR_USER_DATA: path.join(tmp, 'profile'), NMR_DISABLE_UPDATES: '1', NMR_NO_TOUR: '1' },
  });
  const win = await app.firstWindow();
  const errors = [];
  win.on('pageerror', (e) => errors.push(e.message));
  await app.evaluate(({ dialog }, folder) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    dialog.showMessageBox = async () => ({ response: 0 });
    dialog.showMessageBoxSync = () => 1;
  }, kb);
  await win.waitForSelector('#welcome-open');
  // What the computer asks for, both set: the Mac that builds this has Reduce Transparency on, where looks are rightly flat.
  const cdp = await app.context().newCDPSession(win);
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'no-preference' }, { name: 'prefers-contrast', value: 'no-preference' }] });
  const menu = (id) => app.evaluate(({ Menu }, item) => Menu.getApplicationMenu().getMenuItemById(item).click(), id);
  const left = [];
  const look = async (screen) => {
    await win.waitForTimeout(350);
    for (const found of await win.evaluate(checkLooks)) left.push({ screen, ...found });
    console.log('looked at', screen);
  };

  await look('start screen');
  for (let tries = 1; ; tries++) {
    await menu('open-folder');
    try { await win.waitForSelector('.file-item >> visible=true', { timeout: 8000 }); break; } catch (e) { if (tries >= 4) throw e; }
  }
  await win.click('.file-item:has-text("story")');
  await win.waitForSelector('.page:not([hidden]) h1');
  for (const panel of ['outline', 'files', 'search', 'tasks', 'highlights', 'history']) {
    await win.click(`.side-tabs [data-panel="${panel}"]`);
    await look(`document, ${panel} panel`);
  }
  await win.click('#btn-edit');
  await win.waitForSelector('.cm-editor', { timeout: 10000 });
  await look('edit view');
  await win.click('#btn-edit');
  await win.waitForSelector('.cm-editor', { state: 'detached', timeout: 10000 });

  // The app's large windows, each opened from its menu item and closed again.
  for (const id of ['preferences', 'help-center', 'whats-new', 'shortcuts', 'find', 'quick-open', 'command-palette', 'customize-theme', 'customize-toolbar', 'customize-shortcuts',
    'apps', 'addons', 'ai-settings', 'connect-claude', 'sync', 'automations', 'server-list', 'notion-setup', 'never-write', 'pronunciation', 'grants', 'check-links', 'study', 'citations']) {
    const there = await app.evaluate(({ Menu }, item) => !!Menu.getApplicationMenu().getMenuItemById(item), id);
    if (!there) { console.log('no menu item', id); continue; }
    await menu(id);
    await look(id);
    await win.keyboard.press('Escape');
    await win.waitForTimeout(250);
    await win.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  }

  await win.click('#btn-theme');
  await look('theme picker');
  await win.keyboard.press('Escape');

  if (process.env.LOOKS_LIST) console.log(JSON.stringify(left, null, 1));
  const parts = [...new Map(left.map((f) => [f.part, `${f.part}: ${f.do} (plain in ${f.looks.join(', ')}; on: ${left.filter((x) => x.part === f.part).map((x) => x.screen).join(', ')})`])).values()];
  assert.deepEqual(parts, []);
  assert.deepEqual(errors, []);
  await app.close();
  console.log('looks-parts e2e: all passed');
})().catch((e) => { console.error(e); process.exit(1); });
