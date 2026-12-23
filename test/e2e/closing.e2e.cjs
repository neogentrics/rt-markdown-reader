// Closing never loses work (core/close-guard): every way of closing, with a saved file, a never-saved one and a save that
// fails. Dialogs are answered by the test; a real Windows sign-out can't be driven, so its event is emitted on the window.
const { _electron: electron } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
require('../helpers/clean-temp.cjs');

const root = path.join(__dirname, '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-closing-'));
const profile = path.join(tmp, 'profile');
const file = (name) => path.join(tmp, name);
const make = (name) => { fs.writeFileSync(file(name), `# ${name}\n\nfirst\n`); return file(name); };
const onDisk = (name) => fs.readFileSync(file(name), 'utf8');
const step = async (name, fn) => { await fn(); console.log('ok -', name); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, fn, timeout = 30000) => {
  for (const end = Date.now() + timeout; ;) {
    if (await fn()) return;
    if (Date.now() > end) throw new Error(`timed out: ${what}`);
    await sleep(100);
  }
};

async function start(files) {
  // Just after an instance was cut off, Windows can still be letting go of its lock; the new one then quits at once.
  const launch = () => electron.launch({
    executablePath: require(path.join(root, 'node_modules/electron')),
    args: [root, ...files, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: '1', NMR_USER_DATA: profile, NMR_DISABLE_UPDATES: '1', NMR_NO_TOUR: '1' },
  });
  const app = await launch().catch(async () => { await sleep(3000); return launch(); });
  const win = await app.firstWindow();
  await win.waitForFunction(() => window.reader && document.documentElement.dataset.platform);    // the page has started
  await sleep(1500);                        // and has put back what was open last time
  // Dialogs: allow editing "just this time"; everything else takes the next answer the test gave.
  await app.evaluate(({ dialog }) => {
    global.asked = []; global.answers = []; global.places = [];
    dialog.showMessageBox = async (_w, o) => {
      const box = o || _w;
      if (/Allow .* to edit/.test(box.message)) return { response: 0, checkboxChecked: false };
      global.asked.push(box.title);
      return { response: global.answers.length ? global.answers.shift() : box.cancelId || 0 };
    };
    dialog.showSaveDialog = async () => { global.asked.push('Save As'); const p = global.places.shift(); return p ? { canceled: false, filePath: p } : { canceled: true }; };
  });
  const give = (what) => app.evaluate((_e, w) => { if (w.answers) global.answers.push(...w.answers); if (w.places) global.places.push(...w.places); }, what);
  const asked = () => app.evaluate(() => global.asked.splice(0));
  const tabs = () => win.$$eval('.tab .tab-label', (n) => n.map((x) => x.textContent));
  const tab = (label) => `.tab:has(.tab-label:text-is("${label}"))`;
  const send = (cmd) => app.evaluate(({ BrowserWindow }, c) => BrowserWindow.getAllWindows()[0].webContents.send('menu:command', { cmd: c }), cmd);
  const type = async (text) => {
    await win.waitForSelector('.editor-host:not([hidden]) .cm-editor', { timeout: 15000 });
    await win.click('.editor-host:not([hidden]) .cm-content');
    await win.keyboard.press('ControlOrMeta+End');
    await win.keyboard.type(text);
  };
  const edit = async (label, text) => {
    await win.click(tab(label));
    if (await win.$eval('#btn-edit .edit-label', (n) => n.textContent) === 'Edit') await win.click('#btn-edit');
    await type(text);
  };
  const fresh = async (text) => { await send('new-doc'); await win.waitForSelector('.tab.untitled.active'); if (text) await type(text); else await win.waitForSelector('.editor-host:not([hidden]) .cm-editor'); };
  const open = async (f) => { await app.evaluate(({ app }, q) => app.emit('second-instance', {}, [process.execPath, q], process.cwd()), f); await win.waitForSelector(tab(path.basename(f, '.md'))); };
  if (files.length) await win.waitForSelector(".tab");           // a file opened before the first is in place can be lost
  for (const f of files.slice(1)) await open(f);
  return { app, win, give, asked, tabs, tab, send, type, edit, fresh, open };
}
const gone = (app) => new Promise((resolve) => (app.process().exitCode != null ? resolve() : app.process().once('exit', resolve)));
const running = (app) => app.process().exitCode == null && app.process().signalCode == null;
/** End it the hard way. On Windows the helper processes go too: left behind, they hold the profile for a moment. */
const endNow = (app) => {
  if (process.platform !== 'win32') return app.process().kill('SIGKILL');
  try { require('node:child_process').execFileSync('taskkill', ['/pid', String(app.process().pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* already gone */ }
  return true;
};
const kill = async (app) => { if (running(app)) { const out = gone(app); endNow(app); await out; } };

(async () => {
  let s = await start(['a.md', 'b.md', 'c.md', 'd.md'].map(make));
  try {
    await s.win.waitForSelector('.tab >> nth=3');

    await step('tab button, middle click and Ctrl+W save a file that has a place, without asking', async () => {
      await s.edit('a', 'by the button');
      await s.win.click(`${s.tab('a')} .tab-close`);
      await until('a closed', async () => !(await s.tabs()).includes('a'));
      assert.match(onDisk('a.md'), /by the button/);
      await s.edit('b', 'by the middle button');
      await s.win.click(s.tab('b'), { button: 'middle' });
      await until('b closed', async () => !(await s.tabs()).includes('b'));
      assert.match(onDisk('b.md'), /by the middle button/);
      await s.edit('c', 'by the shortcut');
      await s.send('close-tab');
      await until('c closed', async () => !(await s.tabs()).includes('c'));
      assert.match(onDisk('c.md'), /by the shortcut/);
      assert.deepEqual(await s.asked(), []);
    });

    await step('an untouched new document closes without asking', async () => {
      await s.fresh('');
      await s.send('close-tab');
      await until('closed', async () => (await s.tabs()).length === 1);
      assert.deepEqual(await s.asked(), []);
    });

    await step('a never-saved document asks where; cancelling keeps it, choosing saves and closes it', async () => {
      await s.fresh('never saved');
      await s.send('close-tab');
      await sleep(700);
      assert.deepEqual(await s.asked(), ['Save As']);
      assert.equal((await s.tabs()).length, 2);
      await s.give({ places: [file('named.md')] });
      await s.send('close-tab');
      await until('closed', async () => (await s.tabs()).length === 1);
      assert.match(onDisk('named.md'), /never saved/);
      assert.deepEqual(await s.asked(), ['Save As']);
    });

    await step('a read-only file: says so, stays open, and can be saved somewhere else', async () => {
      await s.edit('d', 'cannot go here');
      fs.chmodSync(file('d.md'), 0o444);
      await s.send('close-tab');
      await sleep(700);
      assert.deepEqual(await s.asked(), ['Not saved']);
      assert.deepEqual(await s.tabs(), ['d']);
      await s.give({ answers: [1], places: [file('elsewhere.md')] });
      await s.send('close-tab');
      await until('closed', async () => (await s.tabs()).length === 0);
      assert.match(onDisk('elsewhere.md'), /cannot go here/);
      assert.doesNotMatch(onDisk('d.md'), /cannot go here/);
      assert.deepEqual(await s.asked(), ['Not saved', 'Save As']);
      fs.chmodSync(file('d.md'), 0o644);
    });

    await step('a file changed outside is not overwritten without a yes', async () => {
      await s.open(make('e.md'));
      await s.edit('e', 'mine');
      fs.writeFileSync(file('e.md'), 'theirs\n');
      fs.utimesSync(file('e.md'), new Date(), new Date(Date.now() + 60000));
      await s.send('close-tab');
      await sleep(700);
      assert.deepEqual(await s.asked(), ['File changed', 'Not saved']);
      assert.equal(onDisk('e.md'), 'theirs\n');
      assert.deepEqual(await s.tabs(), ['e']);
    });

    await step('closing the window or quitting stops at a cancelled "where to save", with everything still open', async () => {
      await s.give({ answers: [1] });                    // e: replace with my version
      await s.fresh('window draft');
      await s.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
      await sleep(1200);
      assert.deepEqual(await s.asked(), ['File changed', 'Save As']);
      assert.match(onDisk('e.md'), /mine/);
      assert.equal(s.app.windows().length, 1);
      assert.equal((await s.tabs()).length, 2);
      await s.app.evaluate(({ app }) => { setImmediate(() => app.quit()); });
      await sleep(1200);
      assert.equal(running(s.app), true);
      assert.deepEqual(await s.asked(), ['Save As']);
    });

    await step('shutdown is held while something is unsaved (Windows sign-out and Linux shutdown events)', async () => {
      const held = await s.app.evaluate(({ BrowserWindow }) => {
        let prevented = false;
        BrowserWindow.getAllWindows()[0].emit('query-session-end', { preventDefault() { prevented = true; } });
        return prevented;
      });
      assert.equal(held, true);
      await sleep(900);
      assert.deepEqual(await s.asked(), ['Save As']);
      const heldToo = await s.app.evaluate(({ powerMonitor }) => {
        let prevented = false;
        powerMonitor.emit('shutdown', { preventDefault() { prevented = true; } });
        return prevented;
      });
      assert.equal(heldToo, true);
      await sleep(900);
      assert.deepEqual(await s.asked(), ['Save As']);
    });

    await step('quit (also how Restart to update begins) saves both, then really quits', async () => {
      await s.edit('e', ' and on quit');
      await s.give({ places: [file('quit.md')] });
      const exit = gone(s.app);
      await s.app.evaluate(({ app }) => { setImmediate(() => app.quit()); });
      await exit;
      assert.match(onDisk('quit.md'), /window draft/);
      assert.match(onDisk('e.md'), /and on quit/);
    });

    await step('closing the last window saves and quits', async () => {
      s = await start([make('f.md')]);
      await s.win.waitForSelector(s.tab('f'));
      await s.edit('f', 'on window close');
      const exit = gone(s.app);
      await s.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
      if (process.platform === 'darwin') { await until('window closed', () => s.app.windows().length === 0); await kill(s.app); } else await exit;
      assert.match(onDisk('f.md'), /on window close/);
    });

    if (process.platform !== 'win32') {
      await step('being told to end (SIGTERM, as a sign-out does) saves first', async () => {
        s = await start([make('g.md')]);
        await s.win.waitForSelector(s.tab('g'));
        await s.edit('g', 'on a signal');
        const exit = gone(s.app);
        s.app.process().kill('SIGTERM');
        await exit;
        assert.match(onDisk('g.md'), /on a signal/);
      });
    }

    await step('never-saved work comes back after the app is killed, and is gone once saved', async () => {
      s = await start([]);
      await s.fresh('survives a crash');
      await until('recovery copy', () => { try { return fs.readdirSync(path.join(profile, 'drafts')).some((n) => n.endsWith('.json')); } catch { return false; } });
      await sleep(1500);
      await kill(s.app);
      s = await start([]);
      await s.win.waitForSelector('.tab.untitled');
      await until('text back', async () => /survives a crash/.test(await s.win.textContent('.editor-host:not([hidden]) .cm-content').catch(() => '')));
      await s.give({ places: [file('recovered.md')] });
      await s.send('close-tab');
      await until('saved', () => fs.existsSync(file('recovered.md')));
      await until('copy dropped', () => !fs.readdirSync(path.join(profile, 'drafts')).some((n) => n.endsWith('.json')));
      assert.match(onDisk('recovered.md'), /survives a crash/);
    });
  } finally {
    await s.app.evaluate(({ app }) => app.exit(0)).catch(() => {});
  }
})().catch((e) => { console.error(e); process.exit(1); });
