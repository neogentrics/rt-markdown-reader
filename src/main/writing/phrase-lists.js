'use strict';
// Your own "never write these" list (3.15): what's in the shared file, merging lists, counting the phrases
// across documents, and the block to paste into an AI session. Nothing here touches the disk (phrase-store.js).
const { parseProse } = require('./text.js');
const { createMatcher, phraseId } = require('./match.js');

const FORMAT = 'recon-towers-writing-phrases';
const VERSION = 1;
const LIMITS = Object.freeze({ phrase: 200, perList: 5000, file: 4 * 1024 * 1024 });

/** Something the person should be told, with a code an app can act on. */
class PhraseError extends Error {
  constructor(code, message) { super(message); this.name = 'PhraseError'; this.code = code; }
}

const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
// eslint-disable-next-line no-control-regex
const tidy = (v) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim() : '');

/** An entry as it's used, or null if there's no phrase in it to look for. */
function cleanEntry(raw) {
  const phrase = tidy(isObject(raw) ? raw.phrase : raw);
  if (!phrase || phrase.length > LIMITS.phrase || !phraseId(phrase)) return null;
  const instead = isObject(raw) ? tidy(raw.instead).slice(0, LIMITS.phrase) : '';
  return { phrase, instead };
}

/** The usable entries of a list, each phrase once. */
function entriesOf(list) {
  const out = new Map();
  for (const raw of Array.isArray(list) ? list : []) {
    const entry = cleanEntry(raw);
    if (entry && !out.has(phraseId(entry.phrase))) out.set(phraseId(entry.phrase), entry);
  }
  return [...out.values()];
}

const emptyDoc = () => ({ format: FORMAT, version: VERSION, everywhere: [], folders: [] });

/**
 * Read the file's text. Everything in it is kept, including what this version doesn't know about, so that
 * saving never throws away something another app wrote.
 */
function parseDoc(text) {
  let doc;
  try { doc = JSON.parse(String(text).replace(/^﻿/, '')); } catch { throw new PhraseError('damaged', 'The phrase list can’t be read: the file is damaged.'); }
  if (!isObject(doc) || doc.format !== FORMAT || !Number.isInteger(doc.version) || doc.version < 1) {
    throw new PhraseError('damaged', 'The phrase list can’t be read: this isn’t a phrase list file.');
  }
  if (doc.version > VERSION) throw new PhraseError('newer', 'The phrase list was saved by a newer version of an app. Update this one to use it.');
  for (const part of ['everywhere', 'folders']) {
    if (doc[part] === undefined) doc[part] = [];
    if (!Array.isArray(doc[part])) throw new PhraseError('damaged', 'The phrase list can’t be read: the file is damaged.');
  }
  if (doc.folders.some((f) => isObject(f) && f.phrases !== undefined && !Array.isArray(f.phrases))) {
    throw new PhraseError('damaged', 'The phrase list can’t be read: the file is damaged.');
  }
  return doc;
}

const idOf = (raw) => { const e = cleanEntry(raw); return e && phraseId(e.phrase); };

/** Add a phrase to a list as it's stored, or change the one that's there. Says 'added', 'changed' or 'same'. */
function addEntry(list, input) {
  const phrase = tidy(input?.phrase);
  if (phrase.length > LIMITS.phrase) throw new PhraseError('long', `A phrase can be up to ${LIMITS.phrase} characters.`);
  const id = phraseId(phrase);
  if (!id) throw new PhraseError('empty', 'There’s no word in that to look for.');
  const instead = input.instead === undefined ? undefined : tidy(input.instead).slice(0, LIMITS.phrase);
  const at = list.findIndex((raw) => idOf(raw) === id);
  if (at < 0) {
    if (list.length >= LIMITS.perList) throw new PhraseError('full', 'That list is full.');
    list.push(instead ? { phrase, instead } : { phrase });
    return 'added';
  }
  const before = cleanEntry(list[at]);
  const entry = isObject(list[at]) ? list[at] : {};
  entry.phrase = phrase;
  if (instead !== undefined) { if (instead) entry.instead = instead; else delete entry.instead; }
  list[at] = entry;
  const after = cleanEntry(entry);
  return before.phrase === after.phrase && before.instead === after.instead ? 'same' : 'changed';
}

/** Take a phrase off a list as it's stored. Says whether it was there. */
function removeEntry(list, phrase) {
  const id = phraseId(phrase);
  let found = false;
  for (let i = list.length - 1; id && i >= 0; i--) {
    if (idOf(list[i]) === id) { list.splice(i, 1); found = true; }
  }
  return found;
}

/** Bring another list's phrases in. What's already here wins; returns how many were new. */
function mergeEntries(list, incoming) {
  const here = new Map(list.map((raw) => [idOf(raw), raw]));
  let added = 0;
  for (const raw of Array.isArray(incoming) ? incoming : []) {
    const entry = cleanEntry(raw);
    if (!entry) continue;
    const id = phraseId(entry.phrase);
    const had = here.get(id);
    if (had) {
      if (entry.instead && isObject(had) && !tidy(had.instead)) had.instead = entry.instead;
      continue;
    }
    if (list.length >= LIMITS.perList) throw new PhraseError('full', 'That list is full.');
    const copy = { ...(isObject(raw) ? raw : {}), phrase: entry.phrase };
    if (entry.instead) copy.instead = entry.instead; else delete copy.instead;
    list.push(copy);
    here.set(id, copy);
    added++;
  }
  return added;
}

/** A list typed or pasted as plain text: one phrase a line, "phrase => what to say instead", "#" for notes. */
function parsePlainList(text) {
  return String(text).replace(/^﻿/, '').split(/\r?\n/)
    .map((line) => line.trim().replace(/^[-•]\s+/, ''))
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => {
      const [phrase, ...instead] = line.split(/\s+(?:=>|→)\s+/);
      return cleanEntry({ phrase, instead: instead.join(' ') });
    })
    .filter(Boolean);
}

/**
 * The block to paste into an AI session. `entries` are your phrases; `stock` (empty unless you ask for it)
 * adds stock phrases under their own heading.
 */
function neverWriteBlock(entries, { stock = [] } = {}) {
  const mine = entriesOf(entries);
  const had = new Set(mine.map((e) => phraseId(e.phrase)));
  const others = entriesOf(stock).filter((e) => !had.has(phraseId(e.phrase)));
  if (!mine.length && !others.length) return '';
  const line = (e) => `- ${e.phrase}${e.instead ? ` (instead: ${e.instead})` : ''}`;
  const parts = ['Never write any of the words or phrases listed below. If one comes to mind, say it another way.'];
  if ([...mine, ...others].some((e) => /(?:^|\s)\*(?:\s|$)/.test(e.phrase))) parts.push('A * stands for any one word.');
  if (mine.length) parts.push('', ...mine.map(line));
  if (others.length) parts.push('', 'Avoid these stock phrases too:', '', ...others.map(line));
  return `${parts.join('\n')}\n`;
}

/**
 * Count phrases across documents. Give it each document with the phrases that apply to it; ask for the
 * result at the end. Every phrase is counted wherever it is, even inside a longer one on the list.
 */
function createCounter() {
  const rows = new Map();
  const matchers = new WeakMap();   // one for each list of entries, however many documents share it
  let files = 0;
  const rowFor = (entry) => {
    const id = phraseId(entry.phrase);
    if (!rows.has(id)) rows.set(id, { phrase: entry.phrase, count: 0, files: new Map(), groups: new Map() });
    return rows.get(id);
  };
  const bump = (map, key) => map.set(key, (map.get(key) || 0) + 1);
  const most = (map, name) => [...map].map(([key, count]) => ({ [name]: key, count })).sort((a, b) => b.count - a.count || String(a[name]).localeCompare(String(b[name])));

  return {
    /** @param {{path: string, group?: string}} file  `group` is the book or part it belongs to */
    add(file, text, entries) {
      files++;
      if (!entries.length) return;
      if (!matchers.has(entries)) {
        for (const entry of entries) rowFor(entry);              // so a phrase that's never used shows as 0
        matchers.set(entries, createMatcher(entries, { all: true }));
      }
      const match = matchers.get(entries);
      for (const block of parseProse(text)) {
        for (const sentence of block.sentences) {
          for (const { entry } of match(sentence)) {
            const row = rowFor(entry);
            row.count++;
            bump(row.files, file.path);
            bump(row.groups, file.group || '');
          }
        }
      }
    },
    result() {
      const phrases = [...rows.values()]
        .map((r) => ({ phrase: r.phrase, count: r.count, files: most(r.files, 'path'), groups: most(r.groups, 'name') }))
        .sort((a, b) => b.count - a.count || a.phrase.localeCompare(b.phrase));
      return { files, total: phrases.reduce((n, p) => n + p.count, 0), phrases };
    },
  };
}

module.exports = { FORMAT, VERSION, LIMITS, PhraseError, cleanEntry, entriesOf, emptyDoc, parseDoc, addEntry, removeEntry, mergeEntries, parsePlainList, neverWriteBlock, createCounter };
