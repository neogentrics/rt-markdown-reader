import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const core = require('../src/main/book-core.js');
const { createBooks } = require('../src/main/book.js');
const { scanFolder } = require('../src/main/folders.js');

test('book: only documents inside the folder are chapters, each once', () => {
  const book = core.cleanBook({ title: ' My\nBook ', trim: 'huge', dailyGoal: -5, front: ['../out.md', '/etc/x.md', 'C:/x.md', 'a/../b.md', 'p.png', 'one.md'], chapters: [{ file: 'ONE.md' }, { file: '.\\two.md'.replace('\\', '/'), goal: '2500' }], back: 'no' });
  assert.equal(book.title, 'My Book');
  assert.equal(book.trim, '6x9');
  assert.equal(book.dailyGoal, 0);
  assert.deepEqual(book.front, [{ file: 'one.md' }]);
  assert.deepEqual(book.chapters, [{ file: 'two.md', goal: 2500 }]);
  assert.deepEqual(book.back, []);
});

test('book: a new book puts chapters in natural order, with the usual front and back pages apart', () => {
  const book = core.newBook(['10-end.md', '2-middle.md', 'README.md', '00-copyright.md', 'about-the-author.md', '1-start.md'], 'Night');
  assert.equal(book.title, 'Night');
  assert.deepEqual(book.front.map((i) => i.file), ['00-copyright.md']);
  assert.deepEqual(book.chapters.map((i) => i.file), ['1-start.md', '2-middle.md', '10-end.md']);
  assert.deepEqual(book.back.map((i) => i.file), ['about-the-author.md']);
});

test('book: words are counted without front matter, code or tags', () => {
  assert.equal(core.countWords('---\ntitle: Not counted\n---\n# Two words\n\n```\nnor these\n```\n<!-- nor this -->It’s well-known.'), 4);
});

test('book: today’s words count from the start of the day, and adding a chapter is not writing', () => {
  let r = core.dayProgress(undefined, { a: 100 }, '2026-01-01');
  assert.equal(r.written, 0);
  r = core.dayProgress(r.record, { a: 160 }, '2026-01-01');
  assert.equal(r.written, 60);
  r = core.dayProgress(r.record, { a: 160, b: 900 }, '2026-01-01');
  assert.equal(r.written, 60);
  r = core.dayProgress(r.record, { a: 200, b: 910 }, '2026-01-02');       // written since it was last looked at
  assert.equal(r.written, 50);
  r = core.dayProgress(r.record, { a: 150, b: 910 }, '2026-01-02');
  assert.equal(r.written, 0);
});

test('book: the inside margin grows with the page count, as KDP asks', () => {
  assert.deepEqual([24, 150, 151, 301, 501, 701].map(core.gutterFor), [0.375, 0.375, 0.5, 0.625, 0.75, 0.875]);
  assert.ok(core.bookMargins(10).inside > core.bookMargins(10).outside);
});

test('book: the file is made, saved with the old one kept, and a damaged one is left alone', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-book-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, '01.md'), '# One\n\nfirst chapter words here');
  fs.writeFileSync(path.join(root, 'secret.mdlock'), 'x');
  const kept = [];
  const books = createBooks({ memoryFile: path.join(root, 'memory.json'), keepVersion: async (p, bytes) => kept.push(bytes.toString()), today: () => '2026-01-01' });
  const scan = await scanFolder(root);
  assert.equal((await books.status(scan)).book, null);
  const made = await books.create(scan);
  assert.deepEqual(made.book.chapters, [{ file: '01.md' }]);
  assert.equal(made.words, 5);
  await books.write(root, { ...made.book, dailyGoal: 500 });
  assert.equal(kept.length, 1);
  await books.write(root, { ...made.book, dailyGoal: 500 });
  assert.equal(kept.length, 1, 'saving what is already there keeps nothing new');
  fs.writeFileSync(path.join(root, core.BOOK_FILE), '{ not json');
  assert.match((await books.status(scan)).error, /damaged/);
  assert.match((await books.create(scan)).error, /damaged/);
  assert.equal(fs.readFileSync(path.join(root, core.BOOK_FILE), 'utf8'), '{ not json');
});
