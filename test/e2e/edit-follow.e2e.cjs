// Edit mode on a long document (issue #74): choosing a heading in the Outline moves both the typing side and the reading side
// to it, and ==highlighted== words are marked on the typing side too. All the text is made up.
const { _electron: electron } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
require('../helpers/clean-temp.cjs'); // removes the temporary folders this test makes when it ends

const root = path.join(__dirname, '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-follow-'));
const book = path.join(tmp, 'book.md');
const filler = (n) => Array.from({ length: n }, (_, i) => `Paragraph ${i + 1}. The lamp-keeper climbed the stairs, one at a time, and the sea went on as it always had, whether or not anyone was listening to it that night.`).join('\n\n');
const chapters = ['One', 'Two', 'Three', 'Four', 'Five', 'Six'];
fs.writeFileSync(book, [
  '---', 'title: A long book', '---', '',
  '# A long book', '',
  ...chapters.flatMap((c) => [`## Chapter ${c}`, '', ...(c === 'Four' ? ['==The part to rewrite, on one line.== And words that are not marked.', '', '==A mark that runs', 'over two lines.==', '', 'A `==not a mark==` in code.', ''] : []), filler(14), '']),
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
  await win.click('#btn-edit');
  await win.waitForSelector('.cm-editor', { timeout: 10000 });
  await win.waitForSelector('.page:not([hidden]) #chapter-six');

  /** The text of the line at the top of the typing side, and how far the named heading is from the top of the reading side. */
  const look = (id) => win.evaluate((headingId) => {
    const scroller = document.querySelector('.cm-scroller');
    const view = window.__editorKit.findView(document.querySelector('.cm-editor'));
    const block = view.lineBlockAtHeight(scroller.scrollTop - view.documentTop + scroller.getBoundingClientRect().top + 4);
    const desk = document.getElementById('desk');
    const heading = document.querySelector(`.page:not([hidden]) [id="${headingId}"]`);
    const lines = [...document.querySelectorAll('.cm-line')].filter((l) => l.getBoundingClientRect().bottom > scroller.getBoundingClientRect().top && l.getBoundingClientRect().top < scroller.getBoundingClientRect().bottom).map((l) => l.textContent);
    return { top: view.state.doc.lineAt(block.from).text, shown: lines, headingFromTop: Math.round(heading.getBoundingClientRect().top - desk.getBoundingClientRect().top), cursor: view.state.doc.lineAt(view.state.selection.main.head).text };
  }, id);
  /** Wait until neither side is still moving (a long smooth scroll can take seconds in a test window). */
  const settled = async () => {
    let prev = '';
    for (let same = 0, i = 0; same < 4 && i < 80; i++) {
      await win.waitForTimeout(200);
      const now = await win.evaluate(() => `${document.getElementById('desk').scrollTop},${document.querySelector('.cm-scroller').scrollTop}`);
      same = now === prev ? same + 1 : 0;
      prev = now;
    }
  };
  const choose = async (text) => { await win.click(`.toc-item:has-text("${text}")`); await settled(); };

  await step('choosing a chapter in the Outline moves the typing side and the reading side to it', async () => {
    await choose('Chapter Five');
    let at = await look('chapter-five');
    assert.ok(at.shown.includes('## Chapter Five'), `the typing side shows ${JSON.stringify(at.shown.slice(0, 3))}`);
    assert.equal(at.cursor, '## Chapter Five');
    assert.ok(at.headingFromTop >= -5 && at.headingFromTop < 80, `the reading side has the heading ${at.headingFromTop}px from its top`);
    await choose('Chapter Two');
    at = await look('chapter-two');
    assert.ok(at.shown.includes('## Chapter Two'), `the typing side shows ${JSON.stringify(at.shown.slice(0, 3))}`);
    assert.ok(at.headingFromTop >= -5 && at.headingFromTop < 80, `the reading side: ${at.headingFromTop}px`);
  });

  await step('the last chapter, with little below it, and a heading inside a quote, are found too', async () => {
    await choose('Chapter Six');
    let at = await look('chapter-six');
    assert.ok(at.shown.includes('## Chapter Six'));
    assert.ok(at.headingFromTop >= -5 && at.headingFromTop < 80, `the reading side: ${at.headingFromTop}px`);
    await choose('A heading inside a quote');
    at = await look('a-heading-inside-a-quote');
    assert.ok(at.shown.includes('> ## A heading inside a quote'), `the typing side shows ${JSON.stringify(at.shown.slice(-3))}`);
  });

  await step('the typing side still leads the reading side when you scroll it', async () => {
    await win.$eval('.cm-scroller', (e) => { e.scrollTop = 0; });
    await settled();
    const at = await look('a-long-book');
    assert.ok(at.headingFromTop > -5 && at.headingFromTop < 200, `back at the top: ${at.headingFromTop}px`);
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

  assert.deepEqual(errors, []);
  await app.close();
  console.log('edit follow e2e: all passed');
})().catch((err) => { console.error('edit follow e2e FAILED:', err); process.exit(1); });
