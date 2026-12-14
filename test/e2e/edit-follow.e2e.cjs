// Edit mode on a long document (issue #74): choosing a heading in the Outline moves both the typing side and the reading side
// to it, the same paragraph sits at the same height on both sides while clicking and scrolling, and ==highlighted== words
// are marked on the typing side too. All the text is made up.
const { _electron: electron } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
require('../helpers/clean-temp.cjs'); // removes the temporary folders this test makes when it ends

const root = path.join(__dirname, '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-follow-'));
const book = path.join(tmp, 'book.md');
const filler = (c, n) => Array.from({ length: n }, (_, i) => `Paragraph ${i + 1} of chapter ${c}. The lamp-keeper climbed the stairs, one at a time, and the sea went on as it always had, whether or not anyone was listening to it that night.`).join('\n\n');
const chapters = ['One', 'Two', 'Three', 'Four', 'Five', 'Six'];
const extras = {
  Two: ['- the first thing', '- the second thing', '- the third thing', '', '```js', 'const lamp = 1;', 'const sea = 2;', '```', '', '| a | b |', '|---|---|', '| 1 | 2 |', ''],
  Four: ['==The part to rewrite, on one line.== And words that are not marked.', '', '==A mark that runs', 'over two lines.==', '', 'A `==not a mark==` in code.', ''],
};
fs.writeFileSync(book, [
  '---', 'title: A long book', '---', '',
  '# A long book', '',
  ...chapters.flatMap((c) => [`## Chapter ${c}`, '', ...(c === 'Four' ? extras.Four : []), filler(c, 14), '', ...(c === 'Two' ? extras.Two : [])]),
  '> ## A heading inside a quote', '', 'End.', '',
].join('\n'));

const step = async (name, fn) => { await fn(); console.log('ok -', name); };

(async () => {
  const app = await electron.launch({
    executablePath: require(path.join(root, 'node_modules/electron')),
    args: [root, book, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: '1', NMR_USER_DATA: path.join(tmp, 'profile'), NMR_DISABLE_UPDATES: '1', NMR_NO_TOUR: '1' },
  });
  const win = await app.firstWindow();
  const errors = [];
  win.on('pageerror', (e) => errors.push(e.message));
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = async () => ({ response: 0 });        // "Just this time" for the editing question
    dialog.showMessageBoxSync = () => 1;
  });
  await win.waitForSelector('.page:not([hidden]) #a-long-book', { timeout: 20000 });
  // A set size, so every computer tests the same thing. E2E_SIZE=1500x900 tries another.
  const size = (process.env.E2E_SIZE || '900x650').split('x').map(Number);
  await app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setContentSize(w, h), size);
  await win.waitForTimeout(400);
  await win.click('#btn-edit');
  await win.waitForSelector('.cm-editor', { timeout: 10000 });
  await win.waitForSelector('.page:not([hidden]) #chapter-six');

  /** What the typing side shows, and how far apart on screen the named heading is on the two sides. */
  const look = (id, source) => win.evaluate(([headingId, line]) => {
    const scroller = document.querySelector('.cm-scroller');
    const view = window.__editorKit.findView(document.querySelector('.cm-editor'));
    const box = scroller.getBoundingClientRect();
    const heading = document.querySelector(`.page:not([hidden]) [id="${headingId}"]`);
    const shown = [...document.querySelectorAll('.cm-line')].filter((l) => l.getBoundingClientRect().bottom > box.top && l.getBoundingClientRect().top < box.bottom).map((l) => l.textContent);
    const from = view.state.doc.toString().indexOf(line);
    const typing = view.coordsAtPos(from)?.top ?? view.documentTop + view.lineBlockAt(from).top;
    return { shown, apart: Math.round(heading.getBoundingClientRect().top - typing), cursor: view.state.doc.lineAt(view.state.selection.main.head).text };
  }, [id, source]);
  /** Wait until neither side is still moving. */
  const settled = async () => {
    let prev = '';
    for (let same = 0, i = 0; same < 4 && i < 80; i++) {
      await win.waitForTimeout(200);
      const now = await win.evaluate(() => `${document.getElementById('desk').scrollTop},${document.querySelector('.cm-scroller')?.scrollTop}`);
      same = now === prev ? same + 1 : 0;
      prev = now;
    }
  };
  const choose = async (text) => { await win.click(`.toc-item:has-text("${text}")`); await settled(); };

  await step('choosing a chapter in the Outline moves the typing side and the reading side to it, level with each other', async () => {
    for (const [name, id] of [['Five', 'chapter-five'], ['Two', 'chapter-two'], ['Six', 'chapter-six']]) {
      await choose(`Chapter ${name}`);
      const at = await look(id, `## Chapter ${name}`);
      assert.ok(at.shown.includes(`## Chapter ${name}`), `the typing side shows ${JSON.stringify(at.shown.slice(0, 3))}`);
      assert.equal(at.cursor, `## Chapter ${name}`);
      assert.ok(Math.abs(at.apart) <= 30, `Chapter ${name} is ${at.apart}px apart`);
    }
  });

  await step('a heading inside a quote is found too', async () => {
    await choose('A heading inside a quote');
    const at = await look('a-heading-inside-a-quote', '> ## A heading inside a quote');
    assert.ok(at.shown.includes('> ## A heading inside a quote'), `the typing side shows ${JSON.stringify(at.shown.slice(-3))}`);
  });

  /** How far apart, on screen, the start of the line with `text` is on the typing side and its block on the reading side. */
  const apart = (text) => win.evaluate((wanted) => {
    const view = window.__editorKit.findView(document.querySelector('.cm-editor'));
    const line = view.state.doc.lineAt(view.state.doc.toString().indexOf(wanted));
    const typing = view.coordsAtPos(line.from)?.top ?? view.documentTop + view.lineBlockAt(line.from).top;
    const node = [...document.querySelectorAll('.page:not([hidden]) [data-line]')].filter((n) => Number(n.dataset.line) === line.number - 1).pop();
    return { apart: Math.round(node.getBoundingClientRect().top - typing), marked: node.classList.contains('cursor-block'), marks: document.querySelectorAll('.cursor-block').length };
  }, text);
  /** The paragraph nearest a third of the way down the typing side. */
  const middle = () => win.evaluate(() => {
    const view = window.__editorKit.findView(document.querySelector('.cm-editor'));
    const box = view.scrollDOM.getBoundingClientRect();
    let line = view.state.doc.lineAt(view.lineBlockAtHeight(box.top + box.height * 0.3 - view.documentTop).from);
    while (!line.text.startsWith('Paragraph') && line.number > 1) line = view.state.doc.line(line.number - 1);
    return line.text.slice(0, 40);
  });
  const clickLine = async (text) => { await win.locator('.cm-line', { hasText: text }).first().click(); await settled(); };
  const wheel = async (side, by) => {
    const box = await win.locator(side).boundingBox();
    await win.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await win.mouse.wheel(0, by);
    await settled();
  };

  await step('clicking a paragraph puts it level on both sides and marks it on the reading side', async () => {
    await choose('Chapter Two');
    for (const text of ['Paragraph 3 of chapter Two.', 'Paragraph 5 of chapter Two.', 'Paragraph 2 of chapter Two.']) {
      await clickLine(text);
      const got = await apart(text);
      assert.ok(Math.abs(got.apart) <= 30, `${text} is ${got.apart}px apart`);
      assert.ok(got.marked && got.marks === 1, 'it is the one marked');
    }
  });

  await step('list items, code and tables are matched too', async () => {
    await choose('Chapter Three');
    await wheel('.cm-scroller', -500);
    for (const [click, text] of [['the second thing', '- the second thing'], ['const lamp', '```js'], ['| a | b |', '| a | b |']]) {
      await clickLine(click);
      const got = await apart(text);
      assert.ok(Math.abs(got.apart) <= 60, `${text} is ${got.apart}px apart`);
      assert.ok(got.marked, `${text} is marked`);
    }
  });

  await step('scrolling the typing side keeps the paragraphs level', async () => {
    await choose('Chapter Three');
    for (const by of [600, 900, -350]) {
      await wheel('.cm-scroller', by);
      const text = await middle();
      const got = await apart(text);
      assert.ok(Math.abs(got.apart) <= 90, `after scrolling ${by}: ${text} is ${got.apart}px apart`);
    }
  });

  await step('scrolling the reading side moves the typing side with it', async () => {
    const before = await win.$eval('.cm-scroller', (e) => e.scrollTop);
    await wheel('#desk', 900);
    assert.ok(await win.$eval('.cm-scroller', (e) => e.scrollTop) > before + 300, 'the typing side moved on');
    const got = await apart(await middle());
    assert.ok(Math.abs(got.apart) <= 120, `they are ${got.apart}px apart`);
  });

  await step('the View menu switch stops the two sides moving each other', async () => {
    const toggle = () => app.evaluate(({ Menu }) => Menu.getApplicationMenu().getMenuItemById('scroll-together').click());
    await toggle();
    await settled();
    const read = await win.$eval('#desk', (e) => e.scrollTop);
    await wheel('.cm-scroller', 700);
    assert.equal(await win.$eval('#desk', (e) => e.scrollTop), read, 'the reading side stayed');
    const typed = await win.$eval('.cm-scroller', (e) => e.scrollTop);
    await wheel('#desk', 500);
    assert.equal(await win.$eval('.cm-scroller', (e) => e.scrollTop), typed, 'the typing side stayed');
    await toggle();
    await settled();
    const text = await middle();
    await clickLine(text);
    const got = await apart(text);
    assert.ok(Math.abs(got.apart) <= 90, `switched on again they are level: ${got.apart}px`);
  });

  await step('==highlighted== words are marked on the typing side, over two lines too, and not inside code', async () => {
    await choose('Chapter Four');
    await win.waitForSelector('.cm-highlight');
    const marked = await win.$$eval('.cm-highlight', (els) => els.map((e) => e.textContent).join('|'));
    assert.match(marked, /==The part to rewrite, on one line\.==/);
    assert.match(marked, /==A mark that runs/);
    assert.match(marked, /over two lines\.==/);
    assert.doesNotMatch(marked, /not a mark/);
    assert.doesNotMatch(marked, /words that are not marked/);
    const colour = await win.$eval('.cm-highlight', (e) => getComputedStyle(e).backgroundColor);
    assert.notEqual(colour, 'rgba(0, 0, 0, 0)', 'it has a colour behind it');
  });

  await step('clicking a paragraph on the reading side puts the cursor on it', async () => {
    const para = win.locator('.page:not([hidden]) p', { hasText: 'Paragraph 9 of chapter Five.' });
    await para.evaluate((p) => p.scrollIntoView({ block: 'center' }));
    await win.waitForTimeout(600);
    const before = (await para.boundingBox()).y;
    await para.click({ position: { x: 5, y: 5 } });
    await win.waitForFunction(() => {
      const view = window.__editorKit.findView(document.querySelector('.cm-editor'));
      return view.hasFocus && view.state.doc.lineAt(view.state.selection.main.head).text.startsWith('Paragraph 9 of chapter Five.');
    });
    await win.waitForTimeout(600);
    assert.ok(Math.abs((await para.boundingBox()).y - before) < 2, 'the reading side stays put');
    const cursor = await win.evaluate(() => { const view = window.__editorKit.findView(document.querySelector('.cm-editor')); return view.coordsAtPos(view.state.selection.main.head).top; });
    assert.ok(Math.abs(cursor - before) < 30, `the cursor is level with the paragraph (${cursor} and ${before})`);
  });

  await step('Edit opens the typing side where you were reading', async () => {
    await win.click('#btn-edit');                                   // Done
    await win.waitForSelector('.cm-editor', { state: 'detached' });
    assert.equal((await win.$$('.cursor-block')).length, 0, 'no mark left behind');
    await win.$eval('.page:not([hidden]) #chapter-four', (h) => h.scrollIntoView());
    await win.waitForTimeout(600);
    await win.click('#btn-edit');
    await win.waitForSelector('.cm-editor');
    await settled();
    const at = await look('chapter-four', '## Chapter Four');
    assert.ok(at.shown.some((l) => l.includes('Chapter Four')), `the typing side shows ${JSON.stringify(at.shown.slice(0, 3))}`);
  });

  assert.deepEqual(errors, []);
  await app.close();
  console.log('edit follow e2e: all passed');
})().catch((err) => { console.error('edit follow e2e FAILED:', err); process.exit(1); });
