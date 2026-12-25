// Lists while editing: Tab and Shift+Tab, Enter on an empty item, the list buttons, and Tab on a plain paragraph.
const { _electron: electron } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
require('../helpers/clean-temp.cjs');

const root = path.join(__dirname, '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-lists-'));
const doc = path.join(tmp, 'lists.md');
fs.writeFileSync(doc, 'x\n');
const step = async (name, fn) => { await fn(); console.log('ok -', name); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const app = await electron.launch({
    executablePath: require(path.join(root, 'node_modules/electron')),
    args: [root, doc, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: '1', NMR_USER_DATA: path.join(tmp, 'profile'), NMR_DISABLE_UPDATES: '1', NMR_NO_TOUR: '1' },
  });
  const errors = [];
  try {
    const win = await app.firstWindow();
    win.on('pageerror', (e) => errors.push(e.message));
    await win.waitForSelector('.tab');
    await sleep(1500);
    await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 0 }); });
    await win.click('#btn-edit');
    await win.waitForSelector('.cm-content');
    const K = (...keys) => keys.reduce((p, k) => p.then(() => win.keyboard.press(k)), Promise.resolve());
    const T = (t) => win.keyboard.type(t);
    const fresh = async () => { await win.click('.cm-content'); await K('ControlOrMeta+a', 'Delete'); };
    const src = () => win.evaluate(() => [...document.querySelectorAll('.cm-line')].map((l) => l.textContent).join('\n'));
    /** The page's lists as a shape: ul(li li(ol(li))) and p, code, quote. */
    const page = async (want) => {
      const read = () => win.evaluate(() => {
        const walk = (el) => [...el.children].map((c) => {
          const tag = c.tagName.toLowerCase();
          if (tag === 'ul' || tag === 'ol') return `${tag}(${walk(c)})`;
          if (tag === 'li') { const sub = walk(c); return sub ? `li(${sub})` : 'li'; }
          if (tag === 'p') return el.tagName === 'LI' ? '' : 'p';
          if (tag === 'pre' || tag === 'blockquote') return tag;
          return walk(c);
        }).filter(Boolean).join(' ');
        return walk(document.querySelector('.page:not([hidden])'));
      });
      for (let i = 0; i < 60; i += 1) { if ((await read()) === want) return; await sleep(100); }
      assert.equal(await read(), want);
    };

    await step('Enter on an empty item ends the list, and what follows is its own paragraph', async () => {
      await fresh(); await T('- one'); await K('Enter'); await T('two'); await K('Enter', 'Enter'); await T('after');
      assert.equal(await src(), '- one\n- two\n\nafter');
      await page('ul(li li) p');
      await fresh(); await T('> quoted'); await K('Enter', 'Enter'); await T('after');
      assert.equal(await src(), '> quoted\n\nafter');
      await page('blockquote p');
    });

    await step('Tab makes a sub-level in a numbered list, numbers from 1, and Shift+Tab comes back', async () => {
      await fresh(); await T('1. one'); await K('Enter'); await T('two'); await K('Tab');
      assert.equal(await src(), '1. one\n   1. two');
      await page('ol(li(ol(li)))');
      await K('Enter'); await T('three'); await K('Shift+Tab');
      assert.equal(await src(), '1. one\n   1. two\n2. three');
      await page('ol(li(ol(li)) li)');
    });

    // Issue 91: making room for an answer under a numbered question must not leave the numbers wrong further down.
    await step('Enter twice under a numbered question keeps the numbers in order', async () => {
      await fresh(); await T('1. first'); await K('Enter'); await T('second'); await K('Enter'); await T('third'); await K('Enter', 'Enter');
      await T('## More'); await K('Enter', 'Enter'); await T('4. fourth');
      await K('ControlOrMeta+Home', 'End', 'Enter', 'Enter'); await T('my answer');
      assert.equal(await src(), '1. first\n\nmy answer\n\n2. second\n3. third\n\n## More\n\n4. fourth');
    });

    // Issue 91, as it was reported: one Enter, then typing. The numbers under the next heading move along.
    await step('one Enter under a numbered question moves the numbers further down with it', async () => {
      await fresh(); await T('1. first'); await K('Enter'); await T('second'); await K('Enter'); await T('third'); await K('Enter', 'Enter');
      await T('## More'); await K('Enter', 'Enter'); await T('4. fourth');
      await K('ControlOrMeta+Home', 'End', 'Enter');
      assert.equal(await src(), '1. first\n2. \n3. second\n4. third\n\n## More\n\n5. fourth');
      await K('ControlOrMeta+z');                                  // one Undo takes all of it back
      assert.equal(await src(), '1. first\n2. second\n3. third\n\n## More\n\n4. fourth');
      await K('Enter'); await T('my answer');
      assert.equal(await src(), '1. first\n2. my answer\n3. second\n4. third\n\n## More\n\n5. fourth');
    });

    await step('an item takes its sub-items with it; an empty sub-item steps out on Enter', async () => {
      await fresh(); await T('- a'); await K('Enter'); await T('b'); await K('Enter', 'Tab'); await T('c');
      assert.equal(await src(), '- a\n- b\n  - c');
      await K('ArrowUp', 'Tab');
      assert.equal(await src(), '- a\n  - b\n    - c');
      await page('ul(li(ul(li(ul(li)))))');
      await K('ArrowDown', 'End', 'Enter', 'Enter');
      assert.equal(await src(), '- a\n  - b\n    - c\n  - ');
    });

    await step('the list buttons keep sub-levels', async () => {
      await fresh(); await T('- one'); await K('Enter'); await T('two'); await K('Tab', 'ControlOrMeta+a');
      await win.click('#fmt-bar [data-cmd="numbered"]');
      assert.equal(await src(), '1. one\n   1. two');
      await page('ol(li(ol(li)))');
      await K('ControlOrMeta+a');
      await win.click('#fmt-bar [data-cmd="bullet"]');
      assert.equal(await src(), '- one\n  - two');
      await page('ul(li(ul(li)))');
    });

    await step('Tab never turns a paragraph into a code block', async () => {
      await fresh(); await T('A paragraph.'); await K('Home', 'Tab', 'Tab', 'Tab');
      assert.equal(await src(), '  A paragraph.');
      await page('p');
    });
    assert.deepEqual(errors, []);
  } finally {
    await app.evaluate(({ app: a }) => a.exit(0)).catch(() => {});
  }
})().catch((e) => { console.error(e); process.exit(1); });
