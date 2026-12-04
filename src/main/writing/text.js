'use strict';
// Markdown → the prose in it, as sentences and words, each still knowing where it is in the file.
//
// A "block" is a paragraph, heading, list item, quotation or footnote. Its `text` is what a reader would
// see, and `at[i]` is where character i of that text is in the source. Code, tables, link addresses,
// pictures, HTML, comments, maths and front matter aren't prose, so they're left out.

/** Stands in a block's text for something left out (such as inline code), so the words either side aren't read as neighbours. */
const GAP = '\u0001';
/** Stands in a source line for part of an HTML comment, so everything after it keeps its place. */
const HIDDEN = '\u0000';

// ------------------------------------------------------------------ lines → blocks

const FENCE = /^\s*(`{3,}|~{3,})/;
const ATX = /^ {0,3}#{1,6}(?=\s|$)[ \t]*/;
const SETEXT = /^ {0,3}(=+|-+)[ \t]*$/;
const RULE_LINE = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const TABLE_DIVIDER = { test: (line) => /^[ \t|:-]+$/.test(line) && line.includes('-') };
const QUOTE = /^ {0,3}(?:>[ \t]?)+(?:\[![A-Za-z]+\][+-]?[ \t]*)?/;
const ITEM = /^[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]+(?:\[[ xX]\][ \t]+)?/;
const FOOTNOTE = /^ {0,3}\[\^[^\]\s]+\]:[ \t]*/;
const LINK_DEFINITION = /^ {0,3}\[[^\]^][^\]]*\]:[ \t]*(?:<[^<>]*>|\S+)(?:[ \t]+(?:"[^"]*"|'[^']*'|\([^()]*\)))?[ \t]*$/;
const RAW_HTML = /^ {0,3}<(script|style|pre)(?=[\s>]|$)/i;

function splitLines(source) {
  const lines = [];
  let from = source.charCodeAt(0) === 0xfeff ? 1 : 0;
  while (from <= source.length) {
    let to = source.indexOf('\n', from);
    if (to < 0) to = source.length;
    lines.push({ text: source.slice(from, source[to - 1] === '\r' ? to - 1 : to), from });
    from = to + 1;
  }
  return lines;
}

/** How long a heading is without the "#"s that may close it. */
function withoutClosingHashes(line) {
  const whole = line.trimEnd();
  let end = whole.length;
  while (end && whole[end - 1] === '#') end--;
  return end < whole.length && /\s/.test(whole[end - 1] || '') ? whole.slice(0, end).trimEnd().length : whole.length;
}

/** Hide HTML comments in a line. `state.open` carries a comment over to the next line. */
function hideComments(line, state) {
  if (!state.open && !line.includes('<!--')) return line;
  let out = '';
  let i = 0;
  while (i < line.length) {
    if (state.open) {
      const end = line.indexOf('-->', i);
      const stop = end < 0 ? line.length : end + 3;
      out += HIDDEN.repeat(stop - i);
      i = stop;
      if (end >= 0) state.open = false;
    } else {
      // A "<!--" inside `code` is only text.
      const next = /(`+)[\s\S]*?\1|<!--/g;
      next.lastIndex = i;
      const hit = next.exec(line);
      if (!hit) { out += line.slice(i); break; }
      const end = hit[0] === '<!--' ? hit.index : next.lastIndex;
      out += line.slice(i, end);
      i = end;
      if (hit[0] === '<!--') { state.open = true; out += HIDDEN.repeat(4); i += 4; }
    }
  }
  return out;
}

/** The blocks of prose, before the Markdown inside each is taken out. */
function rawBlocks(source) {
  const lines = splitLines(source);
  const blocks = [];
  const comment = { open: false };
  let current = null;
  let broken = true;       // something that isn't prose came since the last block
  let inList = false;
  let afterBlank = true;
  let i = 0;

  const close = () => { current = null; };
  const skipTo = (test) => { while (i < lines.length && !test(lines[i].text)) i++; };
  const add = (line, from) => {
    const text = line.text.slice(from);
    if (current.raw) { current.raw += ' '; current.at.push(line.from - 1); }
    current.raw += text;
    for (let k = 0; k < text.length; k++) current.at.push(line.from + from + k);
  };
  const open = (kind, line, from) => {
    current = { kind, raw: '', at: [], breakBefore: broken };
    broken = false;
    blocks.push(current);
    add(line, from);
  };
  const leftOut = () => { close(); broken = true; };

  // Front matter: the details block at the very top.
  const fence = lines[0]?.text.trimEnd();
  if (fence === '---' || fence === '+++') {
    const end = lines.findIndex((l, n) => n > 0 && (l.text.trimEnd() === fence || (fence === '---' && l.text.trimEnd() === '...')));
    if (end > 0) i = end + 1;
  }

  for (; i < lines.length; i++) {
    const original = lines[i];
    const wasOpen = comment.open;
    const bare = original.text.replace(QUOTE, '');
    const code = FENCE.exec(bare);
    if (code && !wasOpen) {
      leftOut();
      const closing = new RegExp(`^\\s*${code[1][0]}{${code[1].length},}\\s*$`);
      i++;
      skipTo((t) => closing.test(t.replace(QUOTE, '')));
      afterBlank = false;
      continue;
    }
    // Indented by four: code, unless it carries on a paragraph or a list item.
    if (!wasOpen && !current && !inList && /^(?: {4}|\t)/.test(original.text) && original.text.trim()) { leftOut(); continue; }

    const line = { text: hideComments(original.text, comment), from: original.from };
    const visible = line.text.split(HIDDEN).join('');
    if (!visible.trim()) {
      close();
      afterBlank = true;
      continue;
    }
    const blankBefore = afterBlank;
    afterBlank = false;

    const html = RAW_HTML.exec(line.text);
    if (html) {
      leftOut();
      const closing = new RegExp(`</${html[1]}\\s*>`, 'i');
      skipTo((t) => closing.test(t));
      continue;
    }
    if (line.text.trimStart().startsWith('$$')) {
      leftOut();
      if (!/\$\$.*\$\$/.test(line.text)) { i++; skipTo((t) => t.includes('$$')); }
      continue;
    }

    const quote = QUOTE.exec(line.text);
    const quoted = quote ? quote[0].length : 0;
    const rest = line.text.slice(quoted);
    if (!rest.trim()) { close(); afterBlank = true; continue; }

    if (current && SETEXT.test(rest) && current.kind === 'paragraph') { current.kind = 'heading'; close(); continue; }
    if (RULE_LINE.test(rest)) { leftOut(); inList = false; continue; }
    if (rest.includes('|') && i + 1 < lines.length && lines[i + 1].text.includes('|') && TABLE_DIVIDER.test(lines[i + 1].text.replace(QUOTE, ''))) {
      leftOut();
      i += 2;
      skipTo((t) => !t.includes('|'));
      i--;
      continue;
    }
    if (LINK_DEFINITION.test(rest)) { close(); continue; }

    const heading = ATX.exec(rest);
    if (heading) {
      const end = withoutClosingHashes(rest);
      open('heading', { text: line.text.slice(0, quoted + end), from: line.from }, quoted + Math.min(heading[0].length, end));
      close();
      inList = false;
      continue;
    }
    const note = FOOTNOTE.exec(rest);
    if (note) { open('note', line, quoted + note[0].length); continue; }
    const item = ITEM.exec(rest);
    if (item) { open('item', line, quoted + item[0].length); inList = true; continue; }

    const indent = /^[ \t]*/.exec(rest)[0].length;
    if (inList && blankBefore && indent === 0) inList = false;
    const kind = quote ? 'quote' : inList ? 'item' : 'paragraph';
    if (current && (!quote || current.kind === 'quote')) add(line, quoted + indent);
    else open(kind, line, quoted + indent);
  }
  return blocks;
}

// ------------------------------------------------------------------ inline Markdown

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”' };
const AUTOLINK = /<(?:[a-z][a-z0-9+.-]{1,31}:[^<>\s]*|[^<>\s@]+@[^<>\s@]+)>/iy;
const TAG = /<\/?([a-z][a-z0-9-]*)(?:\s[^<>]*)?\/?>/iy;
const URL_TEXT = /(?:https?:\/\/|www\.)[^\s<>"“”\u0000\u0001]+/iy;
const ENTITY = /&([a-z]+);/iy;
const sticky = (re, text, i) => { re.lastIndex = i; return re.exec(text); };
const isWordChar = (c) => !!c && /[\p{L}\p{N}]/u.test(c);

/** Where each "[" closes. */
function bracketPairs(raw) {
  const pairs = new Map();
  const stack = [];
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] === '\\') i++;
    else if (raw[i] === '[') stack.push(i);
    else if (raw[i] === ']' && stack.length) pairs.set(stack.pop(), i);
  }
  return pairs;
}

/** The ")" that closes the "(" at `from`, within a sensible length for an address. */
function closingParen(raw, from) {
  let depth = 0;
  for (let i = from; i < raw.length && i < from + 2000; i++) {
    if (raw[i] === '\\') i++;
    else if (raw[i] === '(') depth++;
    else if (raw[i] === ')' && --depth === 0) return i;
  }
  return -1;
}

/** Where each run of backticks starts, by its length. */
function backtickRuns(raw) {
  const runs = new Map();
  for (const m of raw.matchAll(/`+/g)) {
    if (!runs.has(m[0].length)) runs.set(m[0].length, { list: [], next: 0 });
    runs.get(m[0].length).list.push(m.index);
  }
  return runs;
}

/** Take the Markdown out of a block, keeping each remaining character's place in the source. */
function inline(raw, at) {
  let text = '';
  const where = [];
  const put = (chars, i) => { text += chars; for (let k = 0; k < chars.length; k++) where.push(at[i]); };
  const pairs = bracketPairs(raw);
  const ticks = backtickRuns(raw);
  const skip = new Map();   // the tail of a link: where it starts → where to carry on

  let i = 0;
  while (i < raw.length) {
    if (skip.has(i)) { i = skip.get(i); continue; }
    const c = raw[i];
    let m;
    if (c === HIDDEN) { i++; continue; }
    if (c === '\\' && i + 1 < raw.length && /[!-/:-@[-`{-~]/.test(raw[i + 1])) { put(raw[i + 1], i + 1); i += 2; continue; }
    if (c === '`') {
      let n = 1;
      while (raw[i + n] === '`') n++;
      const run = ticks.get(n);
      while (run && run.next < run.list.length && run.list[run.next] <= i) run.next++;
      const end = run?.list[run.next];
      if (end !== undefined) { put(GAP, i); i = end + n; continue; }
      put(raw.slice(i, i + n), i);
      i += n;
      continue;
    }
    if (c === '!' && raw[i + 1] === '[' && pairs.has(i + 1)) {
      const close = pairs.get(i + 1);
      let end = -1;
      if (raw[close + 1] === '(') end = closingParen(raw, close + 1);
      else if (raw[close + 1] === '[') end = pairs.get(close + 1) ?? -1;
      if (end >= 0 || raw[i + 2] === '[') { put(GAP, i); i = (end >= 0 ? end : close) + 1; continue; }
    }
    if (c === '[' && pairs.has(i)) {
      const close = pairs.get(i);
      if (raw[i + 1] === '[' && pairs.get(i + 1) === close - 1) {
        // [[Page]] or [[Page|shown words]]: keep what's shown.
        const bar = raw.indexOf('|', i + 2);
        const from = bar >= 0 && bar < close - 1 ? bar + 1 : i + 2;
        skip.set(close - 1, close + 1);
        i = from;
        continue;
      }
      if (raw[i + 1] === '^') { i = close + 1; continue; }                   // a footnote's number
      if (/^-?@/.test(raw.slice(i + 1, i + 3))) { put(GAP, i); i = close + 1; continue; }   // a citation
      let end = -1;
      if (raw[close + 1] === '(') end = closingParen(raw, close + 1);
      else if (raw[close + 1] === '[') end = pairs.get(close + 1) ?? -1;
      if (end >= 0) { skip.set(close, end + 1); i++; continue; }             // a link: keep its words
    }
    if (c === '<') {
      if ((m = sticky(AUTOLINK, raw, i))) { put(GAP, i); i += m[0].length; continue; }
      if ((m = sticky(TAG, raw, i))) { if (m[1].toLowerCase() === 'br') put(' ', i); i += m[0].length; continue; }
    }
    if ((c === 'h' || c === 'H' || c === 'w' || c === 'W') && !isWordChar(raw[i - 1]) && (m = sticky(URL_TEXT, raw, i))) {
      let length = m[0].length;
      while (/[.,;:!?)\]'’*_]/.test(m[0][length - 1] || '')) length--;   // punctuation after an address is the sentence's
      put(GAP, i);
      i += length;
      continue;
    }
    if (c === '$' && raw[i + 1] && !/\s|\$/.test(raw[i + 1])) {
      const end = raw.indexOf('$', i + 1);
      if (end > 0 && !/\s/.test(raw[end - 1]) && !/\d/.test(raw[end + 1] || '')) { put(GAP, i); i = end + 1; continue; }
    }
    if (c === '&' && (m = sticky(ENTITY, raw, i)) && Object.hasOwn(ENTITIES, m[1])) { put(ENTITIES[m[1]], i); i += m[0].length; continue; }
    if (c === '*') { i++; continue; }
    if ((c === '~' || c === '=') && raw[i + 1] === c) { i += 2; continue; }
    if (c === '_' && !(isWordChar(raw[i - 1]) && isWordChar(raw[i + 1]))) { i++; continue; }
    put(c, i);
    i++;
  }
  return { text, at: where };
}

// ------------------------------------------------------------------ sentences and words

const SENTENCE_END = /[.!?…]+["'”’»)\]]*/g;   // an end only if a space or nothing comes next
const NOT_AN_END = new Set(['mr', 'mrs', 'ms', 'dr', 'prof', 'sr', 'jr', 'st', 'mt', 'vs', 'capt', 'sgt', 'lt', 'col', 'gen', 'rev', 'hon', 'e.g', 'i.e']);
const WORD = /[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:['’\-_][\p{L}\p{N}][\p{L}\p{M}\p{N}]*)*/gu;
/** Punctuation that ends a phrase: words either side of it aren't one run of words. */
const PHRASE_BREAK = /[,;:.!?…—–()[\]{}"“”«»‘|/\u0001]|--|(?:^|\s)['’-]|['’-](?:\s|$)/;

/** A word as it's compared: lower case, with a plain apostrophe. */
const plain = (word) => word.toLowerCase().replace(/’/g, "'");

function sentenceRanges(text) {
  const ranges = [];
  let from = 0;
  SENTENCE_END.lastIndex = 0;
  for (let m = SENTENCE_END.exec(text); m; m = SENTENCE_END.exec(text)) {
    const end = m.index + m[0].length;
    if (end < text.length && !/\s/.test(text[end])) continue;
    // A new sentence starts with a capital or a number: "“Stop!” she said." is one.
    const next = /^\s*["'“‘«([\u0001]*\s*(.)/u.exec(text.slice(end, end + 40));
    if (next && /\p{Ll}/u.test(next[1])) continue;
    if (m[0] === '.') {
      const before = /(?:^|[^\p{L}.])([\p{L}.]{1,6})$/u.exec(text.slice(Math.max(0, m.index - 8), m.index));
      if (before && (NOT_AN_END.has(before[1].toLowerCase()) || /^(?!I$)\p{Lu}$/u.test(before[1]))) continue;
    }
    ranges.push([from, end]);
    from = end;
  }
  if (from < text.length) ranges.push([from, text.length]);
  return ranges;
}

/** The words in text[from, to). */
function wordsIn(text, from = 0, to = text.length) {
  const part = text.slice(from, to);
  const words = [];
  let last = 0;
  for (const m of part.matchAll(WORD)) {
    const between = part.slice(last, m.index);
    last = m.index + m[0].length;
    words.push({
      start: from + m.index,
      end: from + last,
      raw: m[0],
      norm: plain(m[0]),
      first: words.length === 0,
      afterQuote: /["“‘«]\s*$|(?:^|\s)'$/.test(between.slice(-8)),
      breakBefore: PHRASE_BREAK.test(between),
    });
  }
  return words;
}

/**
 * The prose in a Markdown (or plain text) document.
 * @returns {{kind: string, text: string, at: number[], breakBefore: boolean, sentences: object[]}[]}
 */
function parseProse(source) {
  return rawBlocks(String(source ?? '')).map((raw) => {
    const { text, at } = inline(raw.raw, raw.at);
    const block = { kind: raw.kind, text, at, breakBefore: raw.breakBefore, sentences: [] };
    for (const [from, to] of sentenceRanges(text)) {
      const words = wordsIn(text, from, to);
      if (!words.length) continue;
      const lead = text.slice(from, to).search(/[^\s\u0001]/);
      block.sentences.push({ block, start: from + Math.max(0, lead), end: from + text.slice(from, to).trimEnd().length, words });
    }
    return block;
  }).filter((b) => b.sentences.length);
}

const CONTEXT = 32;
const seen = (s) => s.split(GAP).join('');

/** One place a finding points at: where it is in the file, and its words as the page shows them. */
function spot(block, start, end) {
  return {
    start: block.at[start],
    end: block.at[end - 1] + 1,
    quote: seen(block.text.slice(start, end)),
    prefix: seen(block.text.slice(Math.max(0, start - CONTEXT), start)),
    suffix: seen(block.text.slice(end, end + CONTEXT)),
  };
}

module.exports = { parseProse, wordsIn, plain, spot, GAP };
