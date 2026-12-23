// The system can end the app without asking (signing out of Linux does). Unsaved changes come back at the next start:
// into the file when it hasn't changed since, as a "(recovered)" copy when it has.
const { _electron: electron } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
require('../helpers/clean-temp.cjs');

const root = path.join(__dirname, '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-recover-'));
const profile = path.join(tmp, 'profile');
const drafts = path.join(profile, 'drafts');
const file = (name) => path.join(tmp, name);
const make = (name) => { fs.writeFileSync(file(name), `# ${name}\n\nfirst\n`); return file(name); };
const onDisk = (name) => fs.readFileSync(file(name), 'utf8');
const kept = () => (fs.existsSync(drafts) ? fs.readdirSync(drafts).filter((f) => f.endsWith('.json')) : []);
/** Is the whole of what was typed in a copy yet? (One is written within a second of typing.) */
const keptHas = (words) => kept().some((f) => fs.readFileSync(path.join(drafts, f), 'utf8').includes(words));
const step = async (name, fn) => { await fn(); console.log('ok -', name); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, fn) => { for (const end = Date.now() + 30000; ;) { if (await fn()) return; if (Date.now() > end) throw new Error(`timed out: ${what}`); await sleep(100); } };

async function start(files) {
  // Just after an instance was cut off, Windows can still be letting go of its lock; the new one then quits at once.
  const launch = () => electron.launch({
    executablePath: require(path.join(root, 'node_modules/electron')),
    args: [root, ...files, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: '1', NMR_USER_DATA: profile, NMR_DISABLE_UPDATES: '1', NMR_NO_TOUR: '1' },
  });
  const app = await launch().catch(async () => { await sleep(3000); return launch(); });
  await app.evaluate(({ dialog }) => { dialog.showMessageBox = async (_w, o) => ({ response: /Allow .* to edit/.test((o || _w).message) ? 0 : (o || _w).cancelId || 0 }); });
  const win = await app.firstWindow();
  await win.waitForFunction(() => window.reader && document.documentElement.dataset.platform);
  await sleep(2000);
  return { app, win };
}
/** End it the hard way. On Windows the helper processes go too: left behind, they hold the profile for a moment. */
const endNow = (app) => {
  if (process.platform !== 'win32') return app.process().kill('SIGKILL');
  try { require('node:child_process').execFileSync('taskkill', ['/pid', String(app.process().pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* already gone */ }
  return true;
};
/** End it: no window closes, nothing gets to ask. */
const cut = async (app) => {
  const gone = new Promise((r) => app.process().once('exit', r));
  endNow(app);
  await gone;
};
const typeAtEnd = async (win, text) => {
  await win.click('#btn-edit');
  await win.waitForSelector('.editor-host:not([hidden]) .cm-editor');
  await win.click('.editor-host:not([hidden]) .cm-content');
  await win.keyboard.press('ControlOrMeta+End');
  await win.keyboard.type(text);
};
const tabs = (win) => win.$$eval('.tab .tab-label', (n) => n.map((x) => x.textContent));
const editorText = (win) => win.evaluate(() => [...document.querySelectorAll('.editor-host:not([hidden]) .cm-line')].map((l) => l.textContent).join('\n'));
const quit = async (app) => {
  const gone = new Promise((r) => app.process().once('exit', r));
  await app.evaluate(({ app: a }) => a.quit()).catch(() => {});
  await gone;
};

(async () => {
  let s = await start([make('e.md')]);
  try {
    await step('cut off with unsaved changes: they come back in the file, and closing saves them', async () => {
      await s.win.waitForSelector('.tab');
      await typeAtEnd(s.win, 'typed just before');
      await until('a copy is kept', () => keptHas('typed just before'));
      await cut(s.app);
      assert.equal(onDisk('e.md'), '# e.md\n\nfirst\n');
      s = await start([]);
      await until('the editor shows it', async () => (await editorText(s.win)).includes('typed just before'));
      await until('marked unsaved', () => s.win.$eval('.tab.active', (t) => t.classList.contains('dirty')));
      assert.deepEqual(await tabs(s.win), ['e']);
      await quit(s.app);
      assert.equal(onDisk('e.md'), '# e.md\n\nfirst\ntyped just before');
      assert.deepEqual(kept(), []);
    });

    await step('the file changed in the meantime: the work opens as a copy, and the file is left alone', async () => {
      s = await start([make('f.md')]);
      await until('f open', async () => (await tabs(s.win)).includes('f'));
      await s.win.click('.tab:has(.tab-label:text-is("f"))');
      await typeAtEnd(s.win, 'mine');
      await until('a copy is kept', () => keptHas('mine'));
      await cut(s.app);
      await sleep(50);
      fs.writeFileSync(file('f.md'), '# f.md\n\nchanged by someone else\n');
      s = await start([]);
      await until('the copy is open', async () => (await tabs(s.win)).some((t) => /f \(recovered\)/.test(t)));
      await until('with the work', async () => (await editorText(s.win)).includes('mine'));
      assert.equal(onDisk('f.md'), '# f.md\n\nchanged by someone else\n');
      await cut(s.app);
    });
  } finally {
    if (s.app.process().exitCode == null && s.app.process().signalCode == null) await cut(s.app);
  }
})().catch((e) => { console.error(e); process.exit(1); });
