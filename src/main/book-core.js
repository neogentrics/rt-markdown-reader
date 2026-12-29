'use strict';
// Book projects (4.0): a folder's chapters in order, with front and back matter and word goals. The book is a
// small file in the folder itself (book.rtbook), so it travels with the chapters. Everything here is pure.

const BOOK_FILE = 'book.rtbook';
const PARTS = ['front', 'chapters', 'back'];
/** Print trim sizes, width and height in inches. */
const TRIMS = Object.freeze({ '5x8': [5, 8], '5.25x8': [5.25, 8], '5.5x8.5': [5.5, 8.5], '6x9': [6, 9], '7x10': [7, 10], '8.5x11': [8.5, 11] });
const MARKDOWN = /\.(md|markdown|mdown|mkd|mdwn|txt)$/i;
const MAX_ITEMS = 1000;
const MAX_GOAL = 10_000_000;

const FRONT = /^(half[ -]?title|title[ -]?page|title|copyright|dedication|epigraph|foreword|preface|prologue note|introduction|acknowledge?ments)$/i;
const BACK = /^(about( the author)?|afterword|appendix( .*)?|glossary|notes|bibliography|index|also by.*)$/i;

/** A chapter's file as the book writes it: forward slashes, inside the folder, a text document. '' if it isn't. */
function cleanRel(file) {
  if (typeof file !== 'string' || !file || file.length > 1000 || /[\0-\x1f]/.test(file)) return '';
  const rel = file.replace(/\\/g, '/').replace(/^(\.\/)+/, '');
  if (rel.startsWith('/') || /^[a-z]:/i.test(rel) || rel.split('/').some((s) => s === '..' || s === '.' || !s)) return '';
  return MARKDOWN.test(rel) ? rel : '';
}

const goal = (n) => { const v = Math.floor(Number(n)); return Number.isFinite(v) && v > 0 ? Math.min(v, MAX_GOAL) : 0; };
const line = (s) => String(s ?? '').replace(/[\0-\x1f]+/g, ' ').trim().slice(0, 300);

/** Whatever was in the file, as a well-formed book. A file that appears twice stays where it appeared first. */
function cleanBook(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const seen = new Set();
  const book = {
    rtbook: 1,
    title: line(src.title), subtitle: line(src.subtitle), author: line(src.author),
    chapterGoal: goal(src.chapterGoal), dailyGoal: goal(src.dailyGoal),
    trim: Object.hasOwn(TRIMS, src.trim) ? src.trim : '6x9',
  };
  for (const part of PARTS) {
    book[part] = [];
    for (const item of Array.isArray(src[part]) ? src[part] : []) {
      const file = cleanRel(typeof item === 'string' ? item : item?.file);
      if (!file || seen.has(file.toLowerCase()) || seen.size >= MAX_ITEMS) continue;
      seen.add(file.toLowerCase());
      const g = goal(item?.goal);
      book[part].push(g ? { file, goal: g } : { file });
    }
  }
  return book;
}

const stem = (file) => file.split('/').pop().replace(MARKDOWN, '').replace(/^\d+[\s._-]*/, '').replace(/[_-]+/g, ' ').trim();

/** A new book from the documents in a folder: chapters in natural order, the usual front and back pages set apart. */
function newBook(files, folderName = '') {
  const sorted = files.map(cleanRel).filter((f) => f && !/(^|\/)readme\.[a-z]+$/i.test(f))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
  const part = (f) => (FRONT.test(stem(f)) ? 'front' : BACK.test(stem(f)) ? 'back' : 'chapters');
  return cleanBook({
    title: folderName, front: sorted.filter((f) => part(f) === 'front'), chapters: sorted.filter((f) => part(f) === 'chapters'), back: sorted.filter((f) => part(f) === 'back'),
  });
}

/** Words the way the status bar counts them: front matter, fenced code and tags left out. */
function countWords(text) {
  const plain = String(text || '').replace(/^\ufeff?---\r?\n[\s\S]*?\r?\n---[ \t]*(\r?\n|$)/, ' ')
    .replace(/```[\s\S]*?```/g, ' ').replace(/<[^>]+>/g, ' ');
  return (plain.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).length;
}

/**
 * Words written today. `record` is what was kept from the last look: each chapter's count at the start of its
 * day and when last seen. A chapter not seen before counts from now, so adding one isn't a day's writing.
 */
function dayProgress(record, counts, day) {
  const base = { ...((record?.day === day ? record.base : record?.last) || {}) };
  let written = 0;
  for (const [file, n] of Object.entries(counts)) {
    if (!Object.hasOwn(base, file)) base[file] = n;
    written += n - base[file];
  }
  return { written, record: { day, base, last: { ...(record?.last || {}), ...counts } } };
}

/** The smallest inside margin for a printed book of this many pages, in inches (KDP's published table). */
function gutterFor(pages) {
  return pages <= 150 ? 0.375 : pages <= 300 ? 0.5 : pages <= 500 ? 0.625 : pages <= 700 ? 0.75 : 0.875;
}

/** Page margins for a trim: the outside is the same on every page, the inside grows with the page count. */
function bookMargins(pages) {
  return { top: 0.75, bottom: 0.75, outside: 0.5, inside: gutterFor(pages) + 0.25 };
}

module.exports = { BOOK_FILE, PARTS, TRIMS, cleanRel, cleanBook, newBook, stem, countWords, dayProgress, gutterFor, bookMargins };
