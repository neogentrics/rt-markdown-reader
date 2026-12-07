'use strict';
// Finding listed phrases in sentences, whatever their capitals or apostrophes. In a listed phrase "*" stands
// for any one word. A phrase isn't found across punctuation, unless it's written with punctuation there.
const { wordsIn } = require('./text.js');

const ANY = '*';

/** A listed phrase as words to look for, or null if there's nothing to look for. */
function compilePhrase(phrase) {
  const text = String(phrase ?? '').replace(/(^|\s)\*(?=\s|$)/g, '$1qqanyqq');
  const words = wordsIn(text).map((w) => ({ norm: w.norm === 'qqanyqq' ? ANY : w.norm, breakBefore: w.breakBefore }));
  const anchor = words.findIndex((w) => w.norm !== ANY);
  return anchor < 0 ? null : { words, anchor };
}

/** What makes two listed phrases the same one: their words, however they're typed. Null if there are none. */
const phraseId = (phrase) => compilePhrase(phrase)?.words.map((w) => w.norm).join(' ') ?? null;

/**
 * A matcher for a list of phrases. Each entry is { phrase, ... }; whatever else it carries comes back with a hit.
 * Where one hit lies inside a longer one only the longer is given, unless `all` is asked for.
 * @returns {(sentence: object) => {entry: object, first: number, last: number}[]} word numbers within the sentence
 */
function createMatcher(entries, { all = false } = {}) {
  const byWord = new Map();
  const had = new Set();
  for (const entry of entries) {
    const compiled = compilePhrase(entry?.phrase);
    if (!compiled) continue;
    const id = compiled.words.map((w) => w.norm).join(' ');
    if (had.has(id)) continue;
    had.add(id);
    const key = compiled.words[compiled.anchor].norm;
    if (!byWord.has(key)) byWord.set(key, []);
    byWord.get(key).push({ entry, ...compiled });
  }

  return (sentence) => {
    const { words } = sentence;
    const hits = [];
    for (let i = 0; i < words.length; i++) {
      for (const p of byWord.get(words[i].norm) || []) {
        const first = i - p.anchor;
        const last = first + p.words.length - 1;
        if (first < 0 || last >= words.length) continue;
        const fits = p.words.every((want, k) => {
          const word = words[first + k];
          return (want.norm === ANY || want.norm === word.norm) && (k === 0 || !word.breakBefore || want.breakBefore);
        });
        if (fits) hits.push({ entry: p.entry, first, last });
      }
    }
    if (all) return hits;
    // Where one hit lies inside another, the longer one says it all.
    hits.sort((a, b) => a.first - b.first || b.last - a.last);
    let reached = -1;
    return hits.filter((hit) => {
      if (hit.last <= reached) return false;
      reached = hit.last;
      return true;
    });
  };
}

module.exports = { createMatcher, compilePhrase, phraseId };
