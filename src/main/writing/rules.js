'use strict';
// The checks. Each finding says which rule it is, why, and every place it points at. Nothing is changed.
//
//   finding = { rule, key, reason, values, spots: [{ start, end, quote, prefix, suffix }] }
//
// `key` says what was found (the word, the phrase, the listed entry), so it can be told apart from others.
// `reason` is a sentence in English; `values` holds its numbers, for an app that words it its own way.
const { parseProse, spot } = require('./text.js');
const { createMatcher, phraseId } = require('./match.js');
const { isCommon, STOCK_PHRASES, CONSTRUCTIONS } = require('./english.js');

const RULES = [
  { id: 'banned-phrase', name: 'Your never-write list' },
  { id: 'repeated-word', name: 'Repeated words' },
  { id: 'repeated-phrase', name: 'Repeated phrases' },
  { id: 'same-opening', name: 'Sentences that start the same way' },
  { id: 'even-lengths', name: 'Very even sentence lengths' },
  { id: 'stock-phrase', name: 'Stock phrases' },
  { id: 'construction', name: 'Overused sentence shapes' },
];

// Starting points. They're meant to be tuned.
const LIMITS = {
  wordTimes: 3, wordSpan: 200,                    // an uncommon word, this many times within this many words
  phraseTimes: 2, phraseSpan: 1000, phraseMin: 3, phraseMax: 6,
  openingRun: 3,                                  // sentences in a row starting with the same word
  evenRun: 6, evenSpread: 0.2,                    // sentences in a row, each within this share of their average length
};

const stem = (word) => (word.endsWith("'s") ? word.slice(0, -2) : word);

/** Words that look like names: capitalised in the middle of a sentence, and never written without a capital. */
function namesIn(words) {
  const capital = new Set();
  const small = new Set();
  for (const { word } of words) {
    if (/^\p{Ll}/u.test(word.raw)) small.add(stem(word.norm));
    else if (/^\p{Lu}/u.test(word.raw) && !word.first && !word.afterQuote) capital.add(stem(word.norm));
  }
  return new Set([...capital].filter((w) => !small.has(w)));
}

/** Groups of places that come close together: at least `times` of them within `span` words. */
function clusters(places, times, span, length = 1) {
  const groups = [];
  for (let i = 0; i + times <= places.length; i++) {
    const last = i + times - 1;
    if (places[last] + length - places[i] > span) continue;
    const group = groups[groups.length - 1];
    if (group && i <= group.to) group.to = last;
    else groups.push({ from: i, to: last });
  }
  return groups.map((g) => places.slice(g.from, g.to + 1));
}

function repeatedPhrases(words, names, limits) {
  const findings = [];
  const claimed = new Uint8Array(words.length);   // words already inside a longer repeated phrase
  const telling = words.map(({ word }) => !isCommon(word.norm) && !names.has(stem(word.norm)) && !/^\p{N}+$/u.test(word.norm));
  for (let n = limits.phraseMax; n >= limits.phraseMin; n--) {
    const found = new Map();
    for (let i = 0; i + n <= words.length; i++) {
      let whole = true;
      let worth = telling[i];
      for (let k = 1; k < n && whole; k++) {
        whole = words[i + k].sentence === words[i].sentence && !words[i + k].word.breakBefore;
        worth ||= telling[i + k];
      }
      if (!whole || !worth) continue;
      let key = words[i].word.norm;
      for (let k = 1; k < n; k++) key += ` ${words[i + k].word.norm}`;
      const places = found.get(key);
      if (!places) found.set(key, [i]);
      else if (i >= places[places.length - 1] + n) places.push(i);
    }
    const covered = [];
    for (const [key, places] of found) {
      if (places.length < limits.phraseTimes) continue;
      for (const group of clusters(places, limits.phraseTimes, limits.phraseSpan, n)) {
        const free = group.some((i) => !claimed.subarray(i, i + n).includes(1));
        if (!free) continue;
        const span = group[group.length - 1] + n - group[0];
        findings.push({
          rule: 'repeated-phrase',
          key,
          reason: `This phrase is used ${group.length} times within ${span} words`,
          values: { count: group.length, span },
          spots: group.map((i) => spot(words[i].sentence.block, words[i].word.start, words[i + n - 1].word.end)),
        });
        covered.push(...group.map((i) => [i, i + n]));
        for (const i of group) claimed.fill(1, i, i + n);
      }
    }
  }
  return { findings, claimed };
}

function repeatedWords(words, names, limits, claimed) {
  const places = new Map();
  words.forEach(({ word }, i) => {
    const w = stem(word.norm);
    if (w.length < 3 || isCommon(word.norm) || isCommon(w) || names.has(w) || /^\p{N}+(?:[-_]\p{N}+)*$/u.test(w)) return;
    if (!places.has(w)) places.set(w, []);
    places.get(w).push(i);
  });
  const findings = [];
  for (const [key, list] of places) {
    for (const group of clusters(list, limits.wordTimes, limits.wordSpan)) {
      // A word that only repeats because its whole phrase does is already said.
      if (group.every((i) => claimed[i])) continue;
      const span = group[group.length - 1] - group[0] + 1;
      findings.push({
        rule: 'repeated-word',
        key,
        reason: `This word is used ${group.length} times within ${span} words`,
        values: { count: group.length, span },
        spots: group.map((i) => spot(words[i].sentence.block, words[i].word.start, words[i].word.end)),
      });
    }
  }
  return findings;
}

/** Sentences that follow one another: through paragraphs, or through a quotation, with nothing in between. */
function stretches(blocks) {
  const out = [];
  let current = null;
  let kind = null;
  for (const block of blocks) {
    if (block.kind !== 'paragraph' && block.kind !== 'quote') {
      if (block.kind !== 'note') current = null;   // headings and lists end a stretch
      continue;
    }
    if (!current || block.kind !== kind || block.breakBefore) { current = []; out.push(current); }
    kind = block.kind;
    current.push(...block.sentences);
  }
  return out;
}

function sameOpenings(runs, limits) {
  const findings = [];
  for (const sentences of runs) {
    for (let i = 0, j; i < sentences.length; i = j) {
      const key = sentences[i].words[0].norm;
      for (j = i + 1; j < sentences.length && sentences[j].words[0].norm === key; j++);
      if (j - i < limits.openingRun) continue;
      findings.push({
        rule: 'same-opening',
        key,
        reason: `${j - i} sentences in a row start with this word`,
        values: { count: j - i },
        spots: sentences.slice(i, j).map((s) => spot(s.block, s.words[0].start, s.words[0].end)),
      });
    }
  }
  return findings;
}

function evenLengths(runs, limits) {
  const findings = [];
  for (const sentences of runs) {
    const lengths = sentences.map((s) => s.words.length);
    // The shortest and longest of lengths[i..j], if they're all close to their average; else null.
    const measure = (sum, min, max, count) => {
      const mean = sum / count;
      const room = Math.max(1, mean * limits.evenSpread);
      return max - mean <= room && mean - min <= room ? { min, max } : null;
    };
    for (let i = 0; i + limits.evenRun <= sentences.length;) {
      let sum = 0;
      let min = Infinity;
      let max = 0;
      let j = i;
      let run = null;
      while (j < sentences.length) {
        sum += lengths[j];
        min = Math.min(min, lengths[j]);
        max = Math.max(max, lengths[j]);
        j++;
        if (j - i < limits.evenRun) continue;
        const longer = measure(sum, min, max, j - i);
        if (!longer) { j--; break; }
        run = { ...longer, count: j - i };
      }
      if (!run) { i++; continue; }
      findings.push({
        rule: 'even-lengths',
        key: 'even-lengths',
        reason: `${run.count} sentences in a row are about the same length (${run.min} to ${run.max} words)`,
        values: run,
        spots: sentences.slice(i, i + run.count).map((s) => spot(s.block, s.start, s.end)),
      });
      i += run.count;
    }
  }
  return findings;
}

/** Findings with one place each, one for every time a listed phrase turns up. */
function listed(blocks, entries, describe) {
  const match = createMatcher(entries);
  const findings = [];
  for (const block of blocks) {
    for (const sentence of block.sentences) {
      for (const { entry, first, last } of match(sentence)) {
        findings.push({ ...describe(entry), spots: [spot(block, sentence.words[first].start, sentence.words[last].end)] });
      }
    }
  }
  return findings;
}

function bannedPhrases(blocks, banned = []) {
  return listed(blocks, banned.filter((e) => phraseId(e?.phrase)), (entry) => ({
    rule: 'banned-phrase',
    key: phraseId(entry.phrase),
    reason: 'On your never-write list',
    values: { phrase: entry.phrase, instead: entry.instead || '', folder: entry.folder ?? null },
  }));
}

function stockPhrases(blocks, stock = {}) {
  const off = new Set((stock.remove || []).map((p) => String(p).toLowerCase()));
  const entries = [...STOCK_PHRASES.filter((p) => !off.has(p.toLowerCase())), ...(stock.add || [])].map((phrase) => ({ phrase }));
  return listed(blocks, entries, (entry) => ({
    rule: 'stock-phrase',
    key: String(entry.phrase).toLowerCase(),
    reason: 'A stock phrase: it turns up in a lot of writing, and AI writing leans on phrases like it',
    values: { phrase: entry.phrase },
  }));
}

function constructions(blocks, off) {
  const findings = [];
  for (const block of blocks) {
    const text = block.text.replace(/’/g, "'");   // the same length, so places don't move
    for (const shape of CONSTRUCTIONS) {
      if (off.has(shape.id)) continue;
      for (const m of text.matchAll(shape.pattern)) {
        findings.push({
          rule: 'construction',
          key: shape.id,
          reason: `A sentence shape AI writing leans on: ${shape.label}`,
          values: { shape: shape.id },
          spots: [spot(block, m.index, m.index + m[0].length)],
        });
      }
    }
  }
  return findings;
}

/**
 * Check a Markdown or plain-text document.
 * @param {string} source
 * @param {object} [options]
 * @param {string[]} [options.off]  rules (or sentence shapes) switched off, by id
 * @param {{add?: string[], remove?: string[]}} [options.stock]  changes to the starter list of stock phrases
 * @param {{phrase: string, instead?: string, folder?: string}[]} [options.banned]  the person's own never-write list
 * @param {object} [options.limits]  changes to LIMITS
 * @returns {{findings: object[], words: number, sentences: number}} findings in the order they first appear
 */
function check(source, options = {}) {
  const limits = { ...LIMITS, ...options.limits };
  const off = new Set(options.off || []);
  const blocks = parseProse(source);

  // Headings and footnotes repeat words by their nature, so they're left out of the repeat and sentence checks.
  const body = blocks.filter((b) => b.kind !== 'heading' && b.kind !== 'note');
  const words = [];
  for (const block of body) for (const sentence of block.sentences) for (const word of sentence.words) words.push({ word, sentence });
  const names = namesIn(words);
  const runs = stretches(blocks);

  const findings = [];
  const phrases = off.has('repeated-phrase') ? { findings: [], claimed: new Uint8Array(words.length) } : repeatedPhrases(words, names, limits);
  findings.push(...phrases.findings);
  if (!off.has('repeated-word')) findings.push(...repeatedWords(words, names, limits, phrases.claimed));
  if (!off.has('same-opening')) findings.push(...sameOpenings(runs, limits));
  if (!off.has('even-lengths')) findings.push(...evenLengths(runs, limits));
  if (!off.has('banned-phrase')) findings.push(...bannedPhrases(blocks, options.banned));
  if (!off.has('stock-phrase')) findings.push(...stockPhrases(blocks, options.stock));
  if (!off.has('construction')) findings.push(...constructions(blocks, off));
  findings.sort((a, b) => a.spots[0].start - b.spots[0].start || a.spots[0].end - b.spots[0].end);

  return {
    findings,
    words: blocks.reduce((n, b) => n + b.sentences.reduce((m, s) => m + s.words.length, 0), 0),
    sentences: blocks.reduce((n, b) => n + b.sentences.length, 0),
  };
}

module.exports = { check, RULES, LIMITS };
