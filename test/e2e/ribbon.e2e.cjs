// The Ribbon layout in the running app: chosen in settings, its commands do what the menus do, and Classic comes back whole.
const { _electron: electron } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-ribbon-'));
const doc = path.join(tmp, 'story.md');
fs.writeFileSync(doc, '# Story\n\nFirst words of the story.\n');
const step = async (name, fn) => { await fn(); console.log('ok -', name); };
const shots = process.env.RIBBON_SHOTS;

(async () => {
  const app = await electron.launch({
    executablePath: require(path.join(root, 'node_modules/electron')),
    args: [root, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: '1', NMR_USER_DATA: path.join(tmp, 'profile'), NMR_DISABLE_UPDATES: '1', NMR_NO_TOUR: '1' },
  });
  await app.evaluate(({ dialog }, file) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
    dialog.showMessageBox = async () => ({ response: 0 });
  }, doc);
  const win = await app.firstWindow();
  const errors = [];
  win.on('pageerror', (e) => errors.push(e.message));
  await win.waitForSelector('#welcome-open');
  const set = (changes) => win.evaluate((c) => window.reader.setSettings(c), changes);
  const saved = () => win.evaluate(() => window.reader.getSettings?.()).catch(() => null);
  const onBar = () => win.evaluate(() => [...document.querySelector('.tb-right').children].map((e) => e.id || e.className));
  const item = (id) => `#ribbon-host .rt-rib-cmds:not([hidden]) [data-item="${id}"]`;
  const tabButton = (id) => `#ribbon-host [data-tab="${id}"][role="tab"]`;
  const shot = async (name) => { if (shots) await win.screenshot({ path: path.join(shots, `${name}.png`) }); };
  let classic;

  await step('Classic is the default, with no ribbon', async () => {
    classic = await onBar();
    assert.equal(await win.isVisible('#ribbon-host'), false);
    assert.equal(await win.isVisible('#btn-open'), true);
  });

  await step('Ribbon takes the toolbar’s place; without a document, what needs one is greyed', async () => {
    await set({ layout: 'ribbon' });
    await win.waitForSelector('#ribbon-host .rt-ribbon');
    assert.equal(await win.isVisible('#btn-open'), false);
    for (const id of ['btn-theme', 'btn-apps']) assert.ok(await win.isVisible(`#ribbon-host #${id}`), id);
    assert.equal(await win.isDisabled(item('home.save')), true);
    assert.equal(await win.isDisabled(item('home.btn-open')), false);
    await shot('ribbon-start');
  });

  await step('Open opens a document, and the page starts under the ribbon', async () => {
    await win.click(item('home.btn-open'));
    await win.waitForSelector('.page:not([hidden]) h1');
    await win.waitForFunction(() => !document.querySelector('#ribbon-host [data-item="home.btn-edit"]')?.disabled);
    const [barBottom, tabsTop] = await win.evaluate(() => [document.getElementById('toolbar').getBoundingClientRect().bottom, document.querySelector('.tabstrip').getBoundingClientRect().top]);
    assert.ok(Math.abs(barBottom - tabsTop) <= 1, `tabs start under the ribbon (${barBottom} and ${tabsTop})`);
    await shot('ribbon-reading');
  });

  await step('Edit and Bold work from the ribbon, on the words picked', async () => {
    await win.click(item('home.btn-edit'));
    await win.waitForSelector('body.editing .cm-content');
    await win.dblclick('.cm-content .cm-line:has-text("First words") >> nth=0', { position: { x: 12, y: 8 } });
    await win.click(item('home.bold'));
    await win.waitForFunction(() => /\*\*First\*\*/.test(document.querySelector('.cm-content').textContent));
    await shot('ribbon-editing');
  });

  await step('Preferences and Theme open from the ribbon', async () => {
    await win.click('#ribbon-host [data-util="preferences"]');
    await win.waitForSelector('#prefs-dlg[open], dialog.prefs[open]');
    await win.keyboard.press('Escape');
    await win.click('#ribbon-host #btn-theme');
    await win.waitForSelector('#theme-menu >> visible=true');
    await shot('ribbon-theme');
    await win.click('#ribbon-host #btn-theme');
  });

  await step('each tab shows its commands; minimised is kept', async () => {
    for (const id of ['file', 'insert', 'review', 'read', 'view', 'home']) {
      await win.click(tabButton(id));
      await win.waitForSelector(`#ribbon-host .rt-rib-cmds[data-tab="${id}"]:not([hidden])`);
    }
    await win.keyboard.press('Control+F1');
    await win.waitForSelector('#ribbon-host .rt-ribbon[data-state="minimised"]');
    await win.waitForFunction(() => document.getElementById('toolbar').offsetHeight < 60);
    const file = path.join(tmp, 'profile', 'settings.json');
    for (let i = 0; i < 50 && JSON.parse(fs.readFileSync(file, 'utf8')).ribbon !== 'minimised'; i += 1) await win.waitForTimeout(100);
    assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).ribbon, 'minimised');
    await win.keyboard.press('Control+F1');
    await win.waitForSelector('#ribbon-host .rt-ribbon[data-state="full"]');
  });

  await step('the words are translated with the rest of the app', async () => {
    await set({ language: 'de' });
    await win.waitForFunction(() => document.querySelector('#ribbon-host [data-tab="home"][role="tab"]').textContent !== 'Home');
    const tip = await win.getAttribute(item('home.bold'), 'data-tip');
    assert.notEqual(tip, 'Make the selected words bold.');
    await set({ language: 'en' });
  });

  await step('a narrow window keeps everything inside it', async () => {
    await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.setMinimumSize(400, 400); w.setSize(640, 700); });
    await win.waitForSelector('#ribbon-host .rt-ribbon[data-mode="narrow"]');
    const spill = await win.evaluate(() => [...document.querySelectorAll('#ribbon-host button, #ribbon-host select')].filter((e) => e.checkVisibility() && !e.closest('[popover]') && e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.getAttribute('aria-label') || e.id || e.textContent));
    assert.deepEqual(spill, []);
    await shot('ribbon-narrow');
  });

  await step('Classic comes back as it was', async () => {
    await set({ layout: 'classic' });
    await win.waitForSelector('#btn-open >> visible=true');
    assert.equal(await win.$('#ribbon-host .rt-ribbon'), null);
    assert.deepEqual(await onBar(), classic);
    assert.equal(await win.getAttribute('#btn-theme', 'class'), 'tb-btn');
    assert.ok(await win.getAttribute('#btn-theme', 'title'));
    assert.equal(await win.evaluate(() => document.getElementById('toolbar').offsetHeight), 52);
  });

  await step('no errors on the page', async () => assert.deepEqual(errors, []));
  await app.evaluate(({ app: a }) => a.exit(0)).catch(() => {});
  console.log('ribbon e2e: all passed');
})().catch((e) => { console.error('ribbon e2e FAILED:', e); process.exit(1); });
