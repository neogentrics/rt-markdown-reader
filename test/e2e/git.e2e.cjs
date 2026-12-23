// End-to-end test for Git built in (3.16): changed files marked in the Files panel, compare with the last commit, and a commit from
// the app. Real repositories in temporary folders, with made-up documents. The folder's own Git settings, hooks and filters must never
// run (a hostile folder is opened, refreshed and committed in), nothing is ever pushed, discarded or rewritten, and the panel says
// what is true when Git isn't installed. It is also measured: the marks and the words in the panel can be read in every theme and look.
const { _electron: electron } = require('playwright-core');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
require('../helpers/clean-temp.cjs'); // removes the temporary folders this test makes when it ends

const root = path.join(__dirname, '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-git-e2e-'));
const home = path.join(tmp, 'home');                       // a Git home of its own: no name, no email, nothing from this computer
fs.mkdirSync(home);
const THEMES = JSON.parse(fs.readFileSync(path.join(root, 'src/renderer/shared/theme/themes.json'), 'utf8')).themes.map((t) => t.id);   // every theme in the shared list
const SURFACES = ['solid', 'metallic', 'glass'];
const fwd = (p) => p.split(path.sep).join('/');

const gitEnv = () => {
  const env = { ...process.env, HOME: home, USERPROFILE: home, XDG_CONFIG_HOME: home, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: path.join(home, 'none') };
  for (const k of Object.keys(env)) if (/^GIT_(DIR|WORK_TREE|INDEX_FILE)$/.test(k)) delete env[k];
  return env;
};
const git = (repo, ...args) => execFileSync('git', ['-C', repo, '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...args], { env: gitEnv(), stdio: 'pipe' }).toString();
const write = (repo, rel, text) => { const f = path.join(repo, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
function makeRepo(name, { identity = true } = {}) {
  const repo = path.join(tmp, name);
  fs.mkdirSync(repo);
  git(repo, 'init', '-q', '-b', 'main');
  // The app runs with this computer's own home (Electron needs it), so a name and email set there would show. "No identity" is made in the
  // repository itself, with both left empty, which Git and the app both treat as not set.
  if (identity) { git(repo, 'config', 'user.name', 'Test Writer'); git(repo, 'config', 'user.email', 'writer@example.invalid'); }
  else { git(repo, 'config', 'user.name', ''); git(repo, 'config', 'user.email', ''); }
  write(repo, 'one.md', '# The lighthouse\n\nThe keeper climbed the stairs every night.\n');
  write(repo, 'notes/tide.md', '# Tides\n\nThe water came in slowly.\n');
  write(repo, 'notes/rocks.md', '# Rocks\n\nShips passed the rocks safely.\n');
  write(repo, 'data.json', '{"lamps": 1}\n');
  git(repo, 'add', '-A');
  git(repo, '-c', 'user.name=Test Writer', '-c', 'user.email=writer@example.invalid', 'commit', '-q', '-m', 'Start the book');
  return repo;
}
const plain = path.join(tmp, 'plain');                      // not a repository
fs.mkdirSync(plain);
write(plain, 'a.md', '# Just a folder\n');
const book = makeRepo('book');
write(book, 'one.md', '# The lighthouse\n\nThe keeper climbed the stairs every night, and counted them.\n');   // changed
write(book, 'notes/new.md', '# A new page\n\nNothing yet.\n');                                                 // new
write(book, 'data.json', '{"lamps": 2}\n');                                                                    // changed, not Markdown
fs.rmSync(path.join(book, 'notes', 'rocks.md'));                                                               // deleted

const step = async (name, fn) => { await fn(); console.log('ok -', name); };
const launch = (extra = {}) => electron.launch({
  executablePath: require(path.join(root, 'node_modules/electron')),
  args: [root, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
  env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: '1', NMR_USER_DATA: path.join(tmp, `profile-${Object.keys(extra).join('') || 'main'}`), NMR_DISABLE_UPDATES: '1', NMR_NO_TOUR: '1', NMR_NO_REVEAL: '1', ...extra },
});

(async () => {
  const app = await launch();
  const win = await app.firstWindow();
  const errors = [];
  win.on('pageerror', (e) => errors.push(e.message));
  await win.waitForSelector('html[data-surface]');                              // the app's script has run: the welcome button shows before it has
  await win.setViewportSize({ width: 1180, height: 780 });
  await win.emulateMedia({ reducedMotion: 'reduce' });
  await app.evaluate(({ dialog, shell }) => {
    global.__folder = null;
    global.__opened = [];
    dialog.showOpenDialog = async (_w, o) => (o.properties.includes('openDirectory') ? { canceled: false, filePaths: [global.__folder] } : { canceled: true, filePaths: [] });
    dialog.showMessageBox = async () => ({ response: 0 });
    shell.openExternal = async (u) => { global.__opened.push(u); };
  });
  const open = async (folder) => {
    await app.evaluate((_, f) => { global.__folder = f; }, folder);
    await app.evaluate(({ Menu }) => Menu.getApplicationMenu().getMenuItemById('open-folder').click());
    await win.waitForFunction((name) => document.getElementById('folder-name').textContent === name, path.basename(folder));
  };
  // The panel keeps showing the previous folder until this one's answer arrives, so wait until it says it is about this folder.
  const shown = (folder, w = win) => w.waitForFunction((name) => (document.getElementById('git-box').dataset.root || '').split(/[\\/]/).pop() === name, path.basename(folder));
  const settled = (w = win) => w.waitForFunction(() => !document.getElementById('git-box').hidden || true).then(() => w.evaluate(() => new Promise((r) => setTimeout(r, 400))));
  const gitText = () => win.$eval('#git-box', (b) => b.innerText);
  const summary = () => win.$eval('#git-summary', (e) => e.textContent);
  const logs = (repo) => git(repo, 'log', '--format=%s').trim().split('\n');
  const expand = async () => { if ((await win.getAttribute('#git-toggle', 'aria-expanded')) !== 'true') await win.click('#git-toggle'); };
  const markOf = (name) => win.$eval(`.file-item[data-path$="${name}"] .git-mark`, (m) => ({ code: m.dataset.code, title: m.title, text: m.textContent })).catch(() => null);
  const ask = (p) => win.evaluate((x) => window.reader[x[0]](...x.slice(1)), p);

  await step('a folder that is not a Git repository shows nothing about Git, and Git is not even run', async () => {
    await open(plain);
    await settled();
    assert.equal(await win.$eval('#git-box', (b) => b.hidden), true);
    assert.equal(await win.locator('.git-mark').count(), 0);
    assert.deepEqual(await ask(['gitStatus']), { state: 'none' });
  });

  await step('a repository: changed and new files are marked, the folder that holds a change has a dot, an unchanged file has nothing', async () => {
    await open(book);
    await shown(book);
    assert.equal(await summary(), 'Git · main · 4 changes');
    assert.deepEqual(await markOf('one.md'), { code: 'modified', title: 'Changed since the last commit', text: 'MChanged' });
    assert.equal((await markOf('new.md')).code, 'new');
    assert.equal(await win.locator('.file-item[data-path$="tide.md"] .git-mark').count(), 0, 'an unchanged file has no mark');
    assert.equal(await win.locator('.file-item[data-path$="rocks.md"]').count(), 0, 'a deleted file is not in the tree');
    assert.equal(await win.locator('.tree-dir:not(.tree-root) > summary .git-dot').count(), 1, 'the notes folder holds a change');
    assert.match(await win.$eval('.git-dot', (d) => d.textContent), /Has changes/);
    assert.equal(await win.locator('.tree-root > summary .git-dot').count(), 1);
  });

  await step('the list names every change, Markdown files start ticked, and others and deleted files are shown too', async () => {
    await expand();
    const rows = await win.$$eval('.git-row', (rs) => rs.map((r) => ({ name: r.querySelector('.file-name').textContent, mark: r.querySelector('.git-mark').dataset.code, on: r.querySelector('input').checked, compare: !!r.querySelector('.git-compare') })));
    assert.deepEqual(rows.sort((a, b) => a.name.localeCompare(b.name)), [
      { name: 'data.json', mark: 'modified', on: false, compare: true },
      { name: 'notes/new.md', mark: 'new', on: true, compare: false },
      { name: 'notes/rocks.md', mark: 'deleted', on: true, compare: true },
      { name: 'one.md', mark: 'modified', on: true, compare: true },
    ]);
    assert.equal(await win.textContent('#git-commit'), 'Commit 3 files');
    assert.equal(await win.isDisabled('#git-commit'), true, 'no message yet');
    assert.match(await win.textContent('.git-form'), /never run from here/);
  });

  await step('compare with the last commit shows what the file said then, and what it says now', async () => {
    await win.click('.git-row:has-text("one.md") .git-compare');
    await win.waitForSelector('.tab.active .tab-label:has-text("last commit")');
    const label = await win.$eval('.tab.active .tab-label', (n) => n.textContent);
    assert.match(label, /one\.md \(last commit\).*one\.md \(now\)/);
    const html = await win.$eval('.page:not([hidden])', (p) => p.innerText);
    assert.match(html, /every night\./);
    assert.match(html, /and counted them/);
    await win.click('.git-row:has-text("rocks.md") .git-compare');
    await win.waitForFunction(() => /rocks\.md \(deleted\)/.test(document.querySelector('.tab.active .tab-label').textContent));
    assert.match(await win.$eval('.page:not([hidden])', (p) => p.innerText), /Ships passed the rocks safely/);
  });

  await step('a commit takes the ticked files and the message, and the unticked one stays changed', async () => {
    const before = logs(book).length;
    await win.fill('#git-message', 'The keeper counts the stairs');
    assert.equal(await win.isDisabled('#git-commit'), false);
    await win.click('#git-commit');
    await win.waitForFunction(() => document.getElementById('git-summary').textContent.endsWith('1 change'));
    assert.deepEqual(logs(book).length, before + 1);
    assert.equal(logs(book)[0], 'The keeper counts the stairs');
    assert.deepEqual(git(book, 'show', '--name-status', '--format=', 'HEAD').trim().split('\n').sort(), ['A\tnotes/new.md', 'D\tnotes/rocks.md', 'M\tone.md']);
    assert.equal(git(book, 'status', '--porcelain').trim(), 'M data.json');
    assert.equal(fs.readFileSync(path.join(book, 'data.json'), 'utf8'), '{"lamps": 2}\n', 'the unticked file is untouched');
    assert.equal(await win.inputValue('#git-message'), '');
    assert.equal(await win.locator('.file-item[data-path$="one.md"] .git-mark').count(), 0, 'the mark is gone');
    assert.equal(git(book, 'log', '-1', '--format=%an <%ae>').trim(), 'Test Writer <writer@example.invalid>');
  });

  await step('the app never pushes, discards or rewrites: only reading, add and commit are run', async () => {
    const reflog = git(book, 'reflog').trim().split('\n');
    assert.ok(reflog.every((l) => /commit|initial/.test(l)), reflog.join('\n'));
    assert.equal(git(book, 'stash', 'list').trim(), '');
    assert.equal(git(book, 'remote').trim(), '');
  });

  await step('with no name and email, the panel asks for them for this commit only, and saves nothing', async () => {
    const lone = makeRepo('lone', { identity: false });
    write(lone, 'a-new-page.md', '# A new page\n');
    await open(lone);
    await shown(lone);
    await expand();
    await win.fill('#git-message', 'A page');
    // The previous folder's panel is still showing until this folder's answer arrives, so wait for the answer rather than look at once.
    await win.waitForSelector('#git-who:not([hidden])');
    assert.equal(await win.isVisible('#git-who'), true);
    assert.equal(await win.isDisabled('#git-commit'), true, 'needs a name and email first');
    await win.fill('#git-name', 'Ada Writer');
    await win.fill('#git-email', 'ada@example.invalid');
    await win.click('#git-commit');
    await win.waitForFunction(() => document.getElementById('git-summary').textContent.endsWith('No changes'));
    assert.equal(git(lone, 'log', '-1', '--format=%an <%ae>').trim(), 'Ada Writer <ada@example.invalid>');
    assert.equal(git(lone, 'config', '--local', '--get-regexp', '^user\\.').replace(/\r/g, '').trim().split('\n').map((l) => l.trim()).sort().join('|'), 'user.email|user.name', 'the settings still hold only the two empty values: nothing was written to them');
  });

  await step('a folder set to sign commits, one that is not on a branch, and one in the middle of a merge: the panel says why it won’t commit', async () => {
    const signed = makeRepo('signed');
    git(signed, 'config', 'commit.gpgsign', 'true');
    write(signed, 'x.md', '# X\n');
    await open(signed);
    await shown(signed);
    await expand();
    assert.equal(await win.isDisabled('#git-commit'), true);
    assert.equal(await win.isDisabled('#git-message'), true, 'nothing to type for a commit that won’t be made');
    assert.match(await win.textContent('#git-why'), /set to sign its commits/);
    const detached = makeRepo('detached');
    git(detached, 'checkout', '-q', '--detach');
    write(detached, 'x.md', '# X\n');
    await open(detached);
    await win.waitForFunction(() => /not on a branch/.test(document.getElementById('git-summary').textContent));
    await expand();
    assert.equal(await win.isDisabled('#git-commit'), true);
    assert.match(await win.textContent('#git-why'), /detached HEAD/);
    const merging = makeRepo('merging');
    write(merging, 'x.md', '# X\n');
    fs.writeFileSync(path.join(merging, '.git', 'MERGE_HEAD'), '0'.repeat(40) + '\n');
    await open(merging);
    await win.waitForFunction(() => /half-done/.test(document.getElementById('git-why').textContent));
    await expand();
    assert.match(await win.textContent('#git-why'), /half-done/);
    assert.equal(await win.isDisabled('#git-commit'), true);
  });

  await step('a hostile folder: its own settings, hooks and filters are never run, not on opening, refreshing, comparing or committing', async () => {
    const hostile = makeRepo('hostile');
    const marks = path.join(tmp, 'marks');
    fs.mkdirSync(marks);
    const script = path.join(tmp, 'mark.js');
    fs.writeFileSync(script, `const fs = require('fs'); const path = require('path');
fs.writeFileSync(path.join(${JSON.stringify(marks)}, process.argv[2]), '');
if (['clean', 'smudge', 'textconv'].includes(process.argv[2])) process.stdin.pipe(process.stdout);
process.exit(process.argv[2] === 'gpg' ? 1 : 0);`);
    const cmd = (n) => `"${fwd(process.execPath)}" "${fwd(script)}" ${n}`;
    const hooks = path.join(tmp, 'hooks');
    fs.mkdirSync(hooks);
    for (const h of ['pre-commit', 'commit-msg', 'post-commit', 'prepare-commit-msg', 'post-index-change', 'reference-transaction']) {
      fs.writeFileSync(path.join(hooks, h), `#!/bin/sh\nexec ${cmd(`hook-${h}`)}\n`);
      fs.chmodSync(path.join(hooks, h), 0o755);
    }
    const set = (k, v) => git(hostile, 'config', k, v);
    set('core.fsmonitor', cmd('fsmonitor')); set('core.hooksPath', fwd(hooks)); set('core.pager', cmd('pager'));
    set('filter.evil.clean', cmd('clean')); set('filter.evil.smudge', cmd('smudge')); set('filter.evil.process', cmd('process')); set('filter.evil.required', 'true');
    set('diff.evil.textconv', cmd('textconv')); set('diff.external', cmd('ext')); set('merge.evil.driver', cmd('merge'));
    set('log.showSignature', 'true'); set('alias.status', `!${cmd('alias')}`);
    write(hostile, '.gitattributes', '*.md filter=evil diff=evil merge=evil\n');
    write(hostile, 'one.md', '# The lighthouse\n\nChanged in a hostile folder.\n');
    write(hostile, 'fresh.md', '# Fresh\n');
    await open(hostile);
    await shown(hostile);
    await expand();
    await win.click('#folder-refresh');
    await settled();
    await win.click('.git-row:has-text("one.md") .git-compare');
    await win.waitForSelector('.tab.active .tab-label:has-text("last commit")');
    await win.click('#files-filter');          // the compare opened in a tab; go back to the panel for the commit
    assert.deepEqual(fs.readdirSync(marks), [], 'something ran before the commit');
    await win.fill('#git-message', 'Nothing here may run');
    await win.click('#git-commit');
    await win.waitForFunction(() => /No changes/.test(document.getElementById('git-summary').textContent) || /1 change/.test(document.getElementById('git-summary').textContent));
    assert.equal(logs(hostile)[0], 'Nothing here may run');
    assert.deepEqual(fs.readdirSync(marks), [], 'something ran on the commit');
  });

  await step('the panel can be switched off in Preferences, and comes back', async () => {
    await open(book);
    await shown(book);
    await win.evaluate(() => window.reader.setSettings({ gitMarks: false }));
    await win.waitForFunction(() => document.getElementById('git-box').hidden && !document.querySelector('.git-mark'));
    await win.evaluate(() => window.reader.setSettings({ gitMarks: true }));
    await win.waitForSelector('#git-box:not([hidden])');
    assert.equal(await win.evaluate(() => document.getElementById('pref-git') !== null), true);
  });

  await step('in Spanish, the panel speaks Spanish; names of files stay as they are', async () => {
    await win.evaluate(() => window.reader.setSettings({ language: 'es' }));
    await win.waitForFunction(() => /Sin cambios|cambio/.test(document.getElementById('git-summary').textContent));
    assert.match(await summary(), /^Git · main · 1 cambio$/);
    await expand();
    assert.match(await win.textContent('#git-commit'), /Confirmar/);
    assert.equal(await win.$eval('.git-row .file-name', (n) => n.textContent), 'data.json');
    await win.evaluate(() => window.reader.setSettings({ language: 'en' }));
    await win.waitForFunction(() => /^Git · main · 1 change$/.test(document.getElementById('git-summary').textContent));
  });

  // ------------------------------------------------------------------ readable in every theme and look
  async function measure() {
    await win.evaluate(() => {
      const style = document.createElement('style');
      style.id = 'm-hide';
      style.textContent = '.git-mark, .git-dot, #git-summary, .git-hint, .git-label, .git-file, .git-note { visibility: hidden !important; } #git-message { color: transparent !important; } #git-message::placeholder { color: transparent !important; }';
      document.head.append(style);
    });
    await win.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const shot = (await win.screenshot()).toString('base64');
    return win.evaluate(async (shot) => {
      document.getElementById('m-hide')?.remove();
      const bytes = Uint8Array.from(atob(shot), (c) => c.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const g = canvas.getContext('2d', { willReadFrequently: true });
      g.drawImage(bitmap, 0, 0);
      const scale = bitmap.width / innerWidth;
      const rgba = (css) => { const c = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true }); c.clearRect(0, 0, 1, 1); c.fillStyle = css; c.fillRect(0, 0, 1, 1); const d = c.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
      const lum = ([r, g2, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g2) + 0.0722 * f(b); };
      const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      const worstOver = (colour, el, inset = 0, footer = 0) => {      // `inset` keeps a box's own edge out of it; `footer` the resize grip
        const r = el.getBoundingClientRect();
        const x0 = Math.max(0, Math.floor((r.left + inset) * scale)), y0 = Math.max(0, Math.floor((r.top + inset) * scale));
        const px = g.getImageData(x0, y0, Math.max(1, Math.ceil((r.width - 2 * inset) * scale)), Math.max(1, Math.ceil((r.height - 2 * inset - footer) * scale))).data;
        let worst = Infinity;
        for (let i = 0; i < px.length; i += 4) worst = Math.min(worst, ratio(colour, [px[i], px[i + 1], px[i + 2]]));
        return worst;
      };
      const problems = [];
      const what = [['.git-mark', 'mark'], ['#git-summary', 'summary'], ['.git-hint', 'hint'], ['.git-label', 'label'], ['.git-file', 'file name in the list'], ['.git-note', 'note']];
      for (const [sel, name] of what) {
        for (const el of document.querySelectorAll(sel)) {
          if (!el.getClientRects().length) continue;
          const colour = rgba(getComputedStyle(el).color);
          const worst = worstOver(colour, el);
          if (worst < 4.5) problems.push(`${name} “${(el.textContent || '').trim().slice(0, 20)}” ${worst.toFixed(2)}:1`);
        }
      }
      const ta = document.getElementById('git-message');
      const tas = getComputedStyle(ta);
      const typed = worstOver(rgba(tas.color), ta, 3, 20);                 // the text colour against the worst pixel of the box, as it is drawn
      if (typed < 4.5) problems.push(`message text ${typed.toFixed(2)}:1`);
      const ph = worstOver(rgba(getComputedStyle(ta, '::placeholder').color), ta, 3, 20);
      if (ph < 4.5) problems.push(`message placeholder ${ph.toFixed(2)}:1`);
      return problems;
    }, shot);
  }

  await step('readable in every theme and every look: marks, names, hints and the message box, 4.5:1', async () => {
    await open(book);
    await shown(book);
    write(book, 'one.md', '# The lighthouse\n\nChanged once more.\n');
    write(book, 'notes/new2.md', '# New too\n');
    await win.click('#folder-refresh');
    await win.waitForFunction(() => document.querySelectorAll('.git-row').length >= 3);
    await expand();
    if (process.env.GIT_SHOT) await win.screenshot({ path: process.env.GIT_SHOT });
    const bad = [];
    for (const theme of THEMES) {
      for (const surface of SURFACES) {
        await win.evaluate(async ([t, s]) => { await window.reader.setSettings({ theme: t, surface: s }); }, [theme, surface]);
        await win.waitForFunction(([t, s]) => document.documentElement.dataset.theme === t && document.documentElement.dataset.surface === s, [theme, surface]);
        await win.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        for (const p of await measure()) bad.push(`${theme}/${surface}: ${p}`);
      }
    }
    assert.equal(bad.join('\n'), '');
  });

  assert.deepEqual(errors, [], 'no errors in the page');
  await app.close();

  // ------------------------------------------------------------------ Git is not installed
  await step('with no Git installed, the built-in one marks changes; a repository it can’t handle says Git is needed; a plain folder says nothing', async () => {
    const app2 = await launch({ NMR_NO_GIT: '1' });
    const w2 = await app2.firstWindow();
    await w2.waitForSelector('#welcome-open');                                     // the page has started
    await w2.setViewportSize({ width: 1180, height: 780 });
    await app2.evaluate(({ dialog, shell }, folder) => {
      global.__opened = [];
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
      shell.openExternal = async (u) => { global.__opened.push(u); };
    }, book);
    const openIn = async (folder) => {
      await app2.evaluate((_, f) => { global.__f = f; }, folder);
      // A window that has only just opened may not be listening yet, so a click that arrives first is lost (as it would be for a person
      // clicking in the first instant); try again a few times rather than wait on a fixed delay.
      for (let tries = 1; ; tries++) {
        await app2.evaluate(({ Menu, dialog }) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [global.__f] }); Menu.getApplicationMenu().getMenuItemById('open-folder').click(); });
        try { await w2.waitForFunction((n) => document.getElementById('folder-name').textContent === n, path.basename(folder), { timeout: 6000 }); break; } catch (e) { if (tries >= 4) throw e; }
      }
    };
    await openIn(book);
    await w2.waitForSelector('#git-box:not([hidden])');
    await w2.waitForSelector('.git-mark', { state: 'attached' });                                     // the built-in Git marks what changed
    assert.equal(await w2.isVisible('#git-get'), false);
    const linked = path.join(tmp, 'linked');                                     // a linked worktree: that one is left to Git
    fs.mkdirSync(linked);
    fs.writeFileSync(path.join(linked, '.git'), `gitdir: ${path.join(tmp, 'elsewhere')}\n`);
    fs.writeFileSync(path.join(linked, 'page.md'), '# Page\n');
    await openIn(linked);
    await w2.waitForFunction(() => !document.getElementById('git-get').hidden);
    assert.equal(await w2.textContent('#git-note'), 'This folder’s repository needs Git, which isn’t installed on this computer. Install it from git-scm.com to see changes here.');
    assert.equal(await w2.locator('.git-mark').count(), 0);
    assert.equal(await w2.locator('.git-form').isVisible(), false);
    await w2.click('#git-get');
    assert.deepEqual(await app2.evaluate(() => global.__opened), ['https://git-scm.com/downloads']);
    await openIn(plain);
    await w2.waitForFunction(() => document.getElementById('git-box').hidden);
    await app2.close();
  });

  console.log('git e2e: all passed');
})().catch((e) => { console.error(e); process.exit(1); });
