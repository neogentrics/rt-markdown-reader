// What to offer while someone types in Edit view (#75): the Markdown marks they have just started, and words.
// Plain functions, so they can be tested without an editor.

const OPEN = '(?:^|[\\s(\\["\'“‘—–])';                    // a mark that opens: a closing one follows a word
const opens = (mark) => new RegExp(`${OPEN}${mark}$`);
const HEADING = /^ {0,3}(?:> ?)*(#{1,6})$/;
const HEADINGS = ['Title, the biggest heading', 'Section heading', 'Smaller heading', 'Small heading'];

const around = (mark, words = 'words') => ({ text: `${mark}${words}${mark}`, insert: `${mark}${words}${mark}`, sel: [mark.length, mark.length + words.length] });

/**
 * The mark being started just before the cursor, from the line up to the cursor:
 * { typed, heading, options: [{ text, what, insert, sel?, then? }] } or null.
 * `typed` is what the chosen option replaces; `sel` is the part of the inserted text left selected, to type over.
 */
export function markOptions(before) {
  let m = HEADING.exec(before);
  if (m) {
    const n = m[1].length;
    const levels = n === 1 ? [1, 2, 3] : n === 2 ? [2, 3] : [n];
    return { typed: m[1], heading: true, options: levels.map((l) => ({ text: `${'#'.repeat(l)} Heading`, what: HEADINGS[Math.min(l, 4) - 1], insert: `${'#'.repeat(l)} ` })) };
  }
  if (opens('==').test(before)) return { typed: '==', options: [{ ...around('=='), what: 'Highlight the words' }] };
  if (opens('\\*\\*').test(before)) return { typed: '**', options: [{ ...around('**'), what: 'Bold' }, { ...around('***'), what: 'Bold and italic' }] };
  if (opens('\\*').test(before)) {
    const options = [{ ...around('*'), what: 'Italic' }, { ...around('**'), what: 'Bold' }];
    if (/^\s*\*$/.test(before)) options.push({ text: '* item', insert: '* ', what: 'A bulleted list' });
    return { typed: '*', options };
  }
  if (/(?:^|[^\\[])!\[$/.test(before)) return { typed: '![', options: [{ text: '![description](picture.png)', insert: '![description](picture.png)', sel: [2, 13], what: 'A picture' }] };
  m = /(?:^|[^\\[!])\[$/.exec(before);
  if (m) {
    const options = [
      { text: '[text](address)', insert: '[text](https://)', sel: [1, 5], what: 'A link to a web page' },
      { text: '[[Page name]]', insert: '[[', what: 'A link to another document', then: 'documents' },
    ];
    if (/^\s*[-*+] \[$/.test(before)) options.unshift({ text: '[ ] task', insert: '[ ] ', what: 'A task with a box to tick' });
    return { typed: '[', options };
  }
  return null;
}

const WORD = /\p{L}[\p{L}\p{M}'’-]*[\p{L}\p{M}]/gu;
export const MIN_TYPED = 3;       // letters before a word is suggested
export const MIN_SAVED = 3;       // a suggestion has to save at least this many

/**
 * The words of a document, for suggesting them again: lower-case word → { word, count }. The word the cursor is in (at
 * `skipAt`) is left out. A word is offered in lower case if it is ever written so (a capital may only be the start of a
 * sentence); otherwise it keeps its capitals, as a name does.
 */
export function documentWords(text, skipAt = -1) {
  const found = new Map();
  for (const m of text.matchAll(WORD)) {
    const w = m[0];
    if (w.length < MIN_TYPED + MIN_SAVED || (skipAt >= m.index && skipAt <= m.index + w.length)) continue;
    const key = w.toLowerCase();
    const had = found.get(key);
    if (!had) found.set(key, { word: w, count: 1 });
    else { had.count++; if (w === key) had.word = w; }
  }
  return found;
}

const shaped = (typed, word) => {
  if (typed.length > 1 && typed === typed.toUpperCase() && typed !== typed.toLowerCase()) return word.toUpperCase();
  return typed[0] !== typed[0].toLowerCase() ? word[0].toUpperCase() + word.slice(1) : word;
};

/**
 * Up to `max` words that start with `typed`: the document's own first (the most used first), then the dictionary's,
 * `levels` being lists from the most common words to the less common. When what is typed is already a whole word of the
 * dictionary, only the document can offer a longer one: a list after every finished word would be in the way.
 */
export function wordOptions(typed, words, levels = [], max = 6) {
  if (typed.length < MIN_TYPED) return [];
  const start = typed.toLowerCase();
  const fits = (w) => w.length >= start.length + MIN_SAVED && w.toLowerCase().startsWith(start);
  const byLength = (a, b) => a.length - b.length || (a < b ? -1 : 1);
  const out = new Map();                                     // lower-case → as it will be typed
  const add = (w) => { if (out.size < max && !out.has(w.toLowerCase())) out.set(w.toLowerCase(), shaped(typed, w)); };
  [...words].filter(([key]) => fits(key)).sort((a, b) => b[1].count - a[1].count || byLength(a[0], b[0])).forEach(([, v]) => add(v.word));
  const whole = levels.some((list) => list.includes(start));
  for (const list of whole ? [] : levels) {
    if (out.size >= max) break;
    list.filter(fits).sort(byLength).forEach(add);
  }
  return [...out.values()];
}
