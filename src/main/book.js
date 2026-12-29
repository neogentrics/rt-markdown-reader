'use strict';
// Book projects (4.0): reading and writing a folder's book.rtbook, and counting its words.
const fs = require('node:fs');
const path = require('node:path');
const core = require('./book-core');
const { isLockedPath, isMarkdownPath } = require('./files');

const MAX_BOOK_FILE = 1_000_000;

/**
 * @param {{ memoryFile: string, keepVersion: (p: string, bytes: Buffer) => Promise<unknown>, today?: () => string }} deps
 */
function createBooks({ memoryFile, keepVersion, today }) {
  const day = today || (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
  let memory = null;
  const recall = () => {
    if (!memory) { try { memory = JSON.parse(fs.readFileSync(memoryFile, 'utf8')); } catch { memory = {}; } }
    return memory;
  };
  const remember = () => { try { fs.writeFileSync(memoryFile, JSON.stringify(memory)); } catch { /* the count starts again next time */ } };

  /** The folder's documents as the book names them; password-locked ones are never part of a book. */
  const documents = (scan) => scan.files.filter((f) => isMarkdownPath(f) && !isLockedPath(f)).map((f) => path.relative(scan.root, f).replace(/\\/g, '/')).filter(core.cleanRel);

  async function stored(root) {
    let text;
    try {
      const file = path.join(root, core.BOOK_FILE);
      if ((await fs.promises.stat(file)).size > MAX_BOOK_FILE) return { error: 'The book file is too large to read.' };
      text = await fs.promises.readFile(file, 'utf8');
    } catch (err) { return err.code === 'ENOENT' ? { book: null } : { error: 'The book file couldn’t be read.' }; }
    try { return { book: core.cleanBook(JSON.parse(text.replace(/^\ufeff/, ''))) }; } catch { return { error: 'The book file is damaged, so it was left as it is.' }; }
  }

  /** Everything the Book window shows: the book, what else is in the folder, and the word counts. */
  async function status(scan) {
    const files = documents(scan);
    const base = { folder: scan.root, name: scan.name, files };
    const { book, error } = await stored(scan.root);
    if (error) return { ...base, error };
    if (!book) return { ...base, book: null };
    const here = new Set(files);
    const counts = {};
    for (const part of core.PARTS) {
      for (const { file } of book[part]) {
        if (!here.has(file)) continue;
        const text = await fs.promises.readFile(path.join(scan.root, file), 'utf8').catch(() => null);
        if (text !== null) counts[file] = core.countWords(text);
      }
    }
    const chapterWords = book.chapters.reduce((n, c) => n + (counts[c.file] || 0), 0);
    const mine = Object.fromEntries(book.chapters.filter((c) => c.file in counts).map((c) => [c.file, counts[c.file]]));
    const key = path.resolve(scan.root);
    const { written, record } = core.dayProgress(recall()[key], mine, day());
    if (JSON.stringify(memory[key]) !== JSON.stringify(record)) { memory[key] = record; remember(); }
    return { ...base, book, counts, words: chapterWords, today: written, missing: core.PARTS.flatMap((p) => book[p]).map((i) => i.file).filter((f) => !here.has(f)) };
  }

  /** Make the book for a folder that has none. */
  async function create(scan) {
    const { book, error } = await stored(scan.root);
    if (error) return { error };
    if (book) return status(scan);
    await write(scan.root, core.newBook(documents(scan), scan.name));
    return status(scan);
  }

  /** Save the book. The earlier book file goes to version history first. */
  async function write(root, next) {
    const file = path.join(root, core.BOOK_FILE);
    const text = `${JSON.stringify(core.cleanBook(next), null, 2)}\n`;
    const before = await fs.promises.readFile(file).catch(() => null);
    if (before && before.toString('utf8') === text) return;
    if (before) await keepVersion(file, before).catch(() => {});
    await fs.promises.writeFile(`${file}.tmp`, text);
    await fs.promises.rename(`${file}.tmp`, file);
  }

  return { status, create, write, stored, documents };
}

module.exports = { createBooks };
