// The tab strip with more tabs than fit, and dragging tabs: reorder, into another window, and out into a new one.
// The mouse is the test driver's, so the app is told to take the pointer's place from the page (NMR_FAKE_POINTER).
const { _electron: electron } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
require('../helpers/clean-temp.cjs');

const root = path.join(__dirname, '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-tabs-'));
const files = Array.from({ length: 24 }, (_, i) => path.join(tmp, `doc-${String(i + 1).padStart(2, '0')}.md`));
files.forEach((f, i) => fs.writeFileSync(f, `# Document ${i + 1}\n\ntext\n`));
const step = async (name, fn) => { await fn(); console.log('ok -', name); };
const until = async (what, fn, timeout = 30000) => {
  for (const end = Date.now() + timeout; ;) {
    if (await fn()) return;
    if (Date.now() > end) throw new Error(`timed out: ${what}`);
    await new Promise((r) => setTimeout(r, 100));
  }
};
const labels = (win) => win.$$eval('.tab .tab-label', (n) => n.map((x) => x.textContent.slice(4)));
const centre = async (win, selector, at = 0.5) => { const b = await (await win.$(selector)).boundingBox(); return [b.x + b.width * at, b.y + b.height / 2]; };
const tabAt = (n) => `.tabs .tab:nth-child(${n})`;
const boundsOf = async (app, win) => (await app.browserWindow(win)).evaluate((w) => w.getContentBounds());
/** A point of `to`, in the coordinates of `from`'s page. */
const across = async (app, from, to, [x, y]) => { const a = await boundsOf(app, from); const b = await boundsOf(app, to); return [b.x - a.x + x, b.y - a.y + y]; };
const drag = async (win, from, to, during) => {
  await win.mouse.move(...from);
  await win.mouse.down();
  await win.mouse.move(from[0] + 12, from[1], { steps: 3 });
  await win.mouse.move(...to, { steps: 8 });
  if (during) await during();
  await win.mouse.up();
};

(async () => {
  const app = await electron.launch({
    executablePath: require(path.join(root, 'node_modules/electron')),
    args: [root, files[0], ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: '1', NMR_USER_DATA: path.join(tmp, 'profile'), NMR_DISABLE_UPDATES: '1', NMR_NO_TOUR: '1', NMR_FAKE_POINTER: '1' },
  });
  try {
    const win = await app.firstWindow();
    await win.waitForSelector('.tab');
    await (await app.browserWindow(win)).evaluate((w) => w.setBounds({ x: 0, y: 0, width: 640, height: 500 }));

    await step('with a few tabs there are no arrows', async () => {
      assert.equal(await win.isHidden('.tab-all'), true);
      assert.equal(await win.isHidden('.tab-scroll-left'), true);
    });

    await step('24 tabs: arrows and the list appear, and the newest tab is in view', async () => {
      for (const [i, f] of files.slice(1).entries()) {
        await app.evaluate(({ app }, p) => app.emit('second-instance', {}, [process.execPath, p], process.cwd()), f);
        await until('tab opened', async () => (await win.$$('.tab')).length === i + 2);
      }
      await win.waitForSelector('.tab-all', { state: 'visible' });
      await until('active tab in view', () => win.evaluate(() => {
        const a = document.querySelector('.tab.active').getBoundingClientRect(); const l = document.getElementById('tabs').getBoundingClientRect();
        return a.left >= l.left - 1 && a.right <= l.right + 1;
      }));
      assert.equal(await win.isDisabled('.tab-scroll-right'), true);
    });

    await step('the arrows scroll the strip', async () => {
      const before = await win.$eval('#tabs', (t) => t.scrollLeft);
      await win.click('.tab-scroll-left');
      await until('scrolled', async () => (await win.$eval('#tabs', (t) => t.scrollLeft)) < before - 50);
    });

    await step('the list shows every tab, and picking one brings it into view', async () => {
      await win.click('.tab-all');
      assert.equal(await win.$$eval('.tab-list-row', (r) => r.length), 24);
      await win.click('.tab-list-row:nth-child(1)');
      assert.equal(await win.$('#tab-list'), null);
      await until('first tab in view', () => win.$eval('#tabs', (t) => t.scrollLeft < 5));
      assert.match(await win.$eval('.tab.active .tab-label', (n) => n.textContent), /01/);
      await win.click('.tab-all');
      await win.keyboard.press('Escape');
      assert.equal(await win.$('#tab-list'), null);
    });

    await step('dragging reorders, with a line where the tab will land', async () => {
      await drag(win, await centre(win, tabAt(1)), await centre(win, tabAt(3), 0.8), async () => {
        assert.equal(await win.isVisible('.tab-drop-line'), true);
        assert.equal(await win.isVisible('.tab-ghost'), true);
      });
      assert.deepEqual((await labels(win)).slice(0, 4), ['02', '03', '01', '04']);
      assert.equal(await win.isHidden('.tab-drop-line'), true);
    });

    await step('holding a tab at the end of the strip scrolls it, so it can go anywhere', async () => {
      const area = await (await win.$('#tabs')).boundingBox();
      await drag(win, await centre(win, tabAt(1)), [area.x + area.width - 5, area.y + area.height / 2], async () => {
        await until('scrolled to the end', () => win.$eval('#tabs', (t) => t.scrollLeft >= t.scrollWidth - t.clientWidth - 2));
        await win.mouse.move(area.x + area.width - 4, area.y + area.height / 2);
      });
      assert.equal((await labels(win)).at(-1), '02');
    });

    let second;
    await step('a tab dragged out becomes its own window', async () => {
      await win.$eval('#tabs', (t) => { t.scrollLeft = 0; });
      const opened = app.waitForEvent('window');
      await drag(win, await centre(win, tabAt(1)), [900, 200]);
      second = await opened;
      await second.waitForSelector('.tab');
      assert.deepEqual(await labels(second), ['03']);
      await until('closed in the first', async () => (await win.$$('.tab')).length === 23);
      await (await app.browserWindow(second)).evaluate((w) => w.setBounds({ x: 700, y: 0, width: 560, height: 500 }));
      await new Promise((r) => setTimeout(r, 500));
    });

    await step('a window’s only tab, dragged over empty space, stays', async () => {
      await drag(second, await centre(second, tabAt(1)), await across(app, second, win, [200, 900]));
      await new Promise((r) => setTimeout(r, 500));
      assert.deepEqual(await labels(second), ['03']);
    });

    await step('and dragged back onto the other window’s tabs, it goes to the marked place and its window closes', async () => {
      const [x, y] = await centre(win, tabAt(2), 0.2);
      const closed = second.waitForEvent('close');
      await drag(second, await centre(second, tabAt(1)), await across(app, second, win, [x, y]), async () => {
        await until('marked in the other window', () => win.isVisible('.tab-drop-line'));
      });
      await closed;
      await until('arrived', async () => (await win.$$('.tab')).length === 24);
      assert.equal((await labels(win))[1], '03');
      assert.equal(await win.isHidden('.tab-drop-line'), true);
    });

    await step('a tab with unsaved edits is not moved', async () => {
      await win.$eval('#tabs', (t) => { t.scrollLeft = 0; });
      await win.click(tabAt(1));
      await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 0, checkboxChecked: false }); });   // "Just this time"
      await win.click('#btn-edit');
      await win.waitForSelector('.cm-editor', { timeout: 10000 });
      await win.click('.cm-content');
      await win.keyboard.type('unsaved words ');
      await drag(win, await centre(win, tabAt(1)), [900, 300]);
      await new Promise((r) => setTimeout(r, 700));
      assert.equal((await labels(win)).length, 24);
      assert.equal(app.windows().length, 1);
      assert.match(await win.$eval('.cm-content', (n) => n.textContent), /unsaved words/);
    });
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
  }
})().catch((e) => { console.error(e); process.exit(1); });
