// The add-on gallery in the running app, against a server on this computer that holds the repository's gallery.
const { _electron: electron } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-gallery-'));
const profile = path.join(tmp, 'profile');
const step = async (name, fn) => { await fn(); console.log('ok -', name); };

(async () => {
  let broken = false;          // send a damaged package
  const asked = [];
  const server = http.createServer((req, res) => {
    asked.push(req.url);
    const file = path.join(root, 'gallery', path.normalize(req.url.split('?')[0]));
    let body;
    try { body = fs.readFileSync(file); } catch { res.writeHead(404); res.end(); return; }
    if (broken && file.endsWith('.nmraddon')) body = Buffer.concat([body, Buffer.from('x')]);
    res.writeHead(200);
    res.end(body);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));

  const app = await electron.launch({
    executablePath: require(path.join(root, 'node_modules/electron')),
    args: [root, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: '1', NMR_USER_DATA: profile, NMR_DISABLE_UPDATES: '1', NMR_NO_TOUR: '1',
      NMR_GALLERY_URL: `http://127.0.0.1:${server.address().port}/catalogue.json` },
  });
  await app.evaluate(({ dialog }) => {
    global.__boxes = [];
    global.__answers = [];
    dialog.showMessageBox = async (_w, o) => { global.__boxes.push(o); return { response: global.__answers.length ? global.__answers.shift() : (o.cancelId ?? 0) }; };
  });
  const win = await app.firstWindow();
  await win.waitForSelector('#welcome-open');
  const menu = (id) => app.evaluate(({ Menu }, i) => Menu.getApplicationMenu().getMenuItemById(i).click(), id);
  const installed = path.join(profile, 'addons', 'neo-extras', 'addon.json');
  const button = '#addons-gallery-list .gallery-row[data-id="neo-extras"] button';

  await step('nothing is read until the gallery is asked for', async () => {
    // A menu click that arrives before the page’s own code has started is lost, so ask until the window opens.
    for (let i = 0; i < 50 && !(await win.$('#addons-dlg[open]')); i += 1) { await menu('addons'); await win.waitForTimeout(200); }
    await win.waitForSelector('#addons-dlg[open]');
    assert.equal(await win.isVisible('#addons-gallery'), false);
    assert.deepEqual(asked, []);
  });

  await step('Browse Add-ons lists the gallery', async () => {
    await win.click('#addons-browse');
    await win.waitForSelector(button);
    assert.equal(await win.textContent('#addons-gallery-list .addon-name b'), 'Neo Extras');
    assert.equal(await win.textContent(button), 'Install');
    if (process.env.GALLERY_SHOT) await win.screenshot({ path: process.env.GALLERY_SHOT });
  });

  await step('a download that does not match the list is not installed, and nothing is asked', async () => {
    broken = true;
    await win.click(button);
    await win.waitForSelector('#toast:not([hidden])');
    await win.waitForFunction(() => /didn’t match/.test(document.getElementById('toast').textContent));
    assert.equal(await app.evaluate(() => global.__boxes.length), 0);
    assert.equal(fs.existsSync(installed), false);
    broken = false;
  });

  await step('it says what the add-on does first, and Cancel installs nothing', async () => {
    await win.waitForSelector(button);
    await win.click(button);
    await win.waitForSelector(button);
    for (let i = 0; i < 100 && !(await app.evaluate(() => global.__boxes.length)); i += 1) await win.waitForTimeout(100);
    assert.match(await app.evaluate(() => global.__boxes[0].detail), /It will:/);
    assert.equal(fs.existsSync(installed), false);
  });

  await step('agreeing installs it, and it then shows as Installed', async () => {
    await app.evaluate(() => { global.__answers = [0]; });
    await win.waitForSelector(button);
    await win.click(button);
    await win.waitForSelector('#addons-list .addon-row');
    await win.waitForFunction((s) => document.querySelector(s)?.textContent === 'Installed', button);
    assert.ok(fs.existsSync(installed));
    assert.equal(await win.isDisabled(button), true);
  });

  await step('with no connection it says so', async () => {
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
    await win.click('#addons-browse');
    await win.waitForFunction(() => /couldn’t be reached/.test(document.getElementById('addons-gallery-state').textContent));
  });

  await app.close();
  console.log('gallery e2e: all passed');
})().catch((e) => { console.error('gallery e2e FAILED:', e); process.exit(1); });
