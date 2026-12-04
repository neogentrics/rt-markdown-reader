'use strict';
// The shared phrase file on this computer: one list for everywhere and one for any folder, which also covers
// the folders inside it. README.md describes the file, so other apps can use the same one.
//
// Two promises: a file that can't be read is never written over, and every change starts by reading the file
// again, so what another app added since isn't lost.
const fs = require('node:fs');
const path = require('node:path');
const { LIMITS, PhraseError, cleanEntry, entriesOf, emptyDoc, parseDoc, addEntry, removeEntry, mergeEntries, parsePlainList } = require('./phrase-lists.js');
const { phraseId } = require('./match.js');

/** Where the file is, inside the folder the apps share. */
const fileIn = (sharedFolder) => path.join(sharedFolder, 'writing', 'phrases.json');

const isFolder = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
// Windows counts "/home/…" as a whole path too, so there it takes a drive or a server name to be one of its own.
const isOurs = (p) => (path.sep === '\\' ? /^(?:[a-z]:[\\/]|\\\\)/i.test(p) : path.isAbsolute(p));
/** A folder's path written one way. A path from another kind of computer is left as it is. */
const tidyPath = (folder) => (isOurs(folder) ? path.resolve(folder) : folder.replace(/(?<=[^\\/])[\\/]+$/, ''));
const isRecord = (r) => !!r && typeof r.path === 'string' && !!r.path;
/** Fields of a record this version doesn't know are carried over when two records become one. */
const keepExtras = (into, from) => { for (const [k, v] of Object.entries(from)) if (!Object.hasOwn(into, k)) into[k] = v; };
const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

class PhraseStore {
  /** @param {{caseless?: boolean}} [options]  whether folder names ignore capitals; they do on Windows */
  constructor(file, { caseless = path.sep === '\\' } = {}) {
    this.file = file;
    this.caseless = caseless;
  }

  /** A folder as it's compared. */
  key(folder) {
    return this.caseless ? tidyPath(folder).toLowerCase() : tidyPath(folder);
  }

  /** The file as it's stored. No file yet is an empty list; anything else that can't be read throws. */
  load() {
    let text;
    try {
      if (fs.statSync(this.file).size > LIMITS.file) throw new PhraseError('damaged', 'The phrase list can’t be read: the file is far too big.');
      text = fs.readFileSync(this.file, 'utf8');
    } catch (err) {
      if (err instanceof PhraseError) throw err;
      // A link that leads nowhere (a drive that isn't there, say) isn't the same as having no list.
      let link = false;
      try { link = fs.lstatSync(this.file).isSymbolicLink(); } catch { /* really not there */ }
      if (err.code === 'ENOENT' && !link) return emptyDoc();
      throw new PhraseError('unreadable', `The phrase list can’t be opened (${err.code || err.message}).`);
    }
    return parseDoc(text);
  }

  /** The lists as they are now, to look things up in. `problem` says why they're empty, if they can't be read. */
  read() {
    let doc = emptyDoc();
    let problem = null;
    try { doc = this.load(); } catch (err) { problem = { code: err.code, message: err.message }; }
    const everywhere = entriesOf(doc.everywhere);
    const byKey = new Map();
    for (const record of doc.folders.filter(isRecord)) {
      const key = this.key(record.path);
      const had = byKey.get(key);
      byKey.set(key, { path: had?.path ?? record.path, phrases: entriesOf([...(had?.phrases ?? []), ...(Array.isArray(record.phrases) ? record.phrases : [])]) });
    }
    const seen = new Map();
    const rulesIn = (dir) => {
      const chain = [];
      for (let d = dir ? path.resolve(dir) : null; d; d = path.dirname(d) === d ? null : path.dirname(d)) {
        const record = byKey.get(this.key(d));
        if (record) chain.unshift(record);
      }
      // Folders that come under the same lists share one answer.
      const cacheKey = chain.map((r) => this.key(r.path)).join('\n');
      if (seen.has(cacheKey)) return seen.get(cacheKey);
      const rules = new Map();
      for (const e of everywhere) rules.set(phraseId(e.phrase), { ...e, folder: null });
      // A list nearer the document wins over one further out.
      for (const record of chain) for (const e of record.phrases) rules.set(phraseId(e.phrase), { ...e, folder: record.path });
      const out = [...rules.values()];
      seen.set(cacheKey, out);
      return out;
    };
    return {
      problem,
      everywhere,
      folders: [...byKey.values()],
      /** Everything that applies in a folder, and in the folders it's inside. */
      rulesIn,
      /** Everything that applies to a document (or, for one that isn't saved, everywhere's list). */
      rulesFor: (docPath) => rulesIn(docPath ? path.dirname(docPath) : null),
    };
  }

  /** The folders that have lists, and whether each is still there. */
  folders() {
    return this.read().folders.map((f) => ({ path: f.path, count: f.phrases.length, missing: !isFolder(f.path) }));
  }

  /** Read, change, and save if that changed anything. */
  update(change) {
    const doc = this.load();
    const before = JSON.stringify(doc);
    change(doc);
    doc.folders = doc.folders.filter((r) => !isRecord(r) || !Array.isArray(r.phrases) || r.phrases.length || Object.keys(r).some((k) => k !== 'path' && k !== 'phrases'));
    if (JSON.stringify(doc) !== before) this.save(doc);
  }

  /** A folder's record, made if it's wanted and missing. Two records for one folder become one. */
  record(doc, folder, make) {
    const key = this.key(folder);
    const same = doc.folders.filter((r) => isRecord(r) && this.key(r.path) === key);
    if (!same.length) {
      if (!make) return null;
      const record = { path: tidyPath(folder), phrases: [] };
      doc.folders.push(record);
      return record;
    }
    const [first, ...more] = same;
    first.phrases = [first, ...more].flatMap((r) => (Array.isArray(r.phrases) ? r.phrases : []));
    for (const r of more) keepExtras(first, r);
    doc.folders = doc.folders.filter((r) => !more.includes(r));
    return first;
  }

  /**
   * Add a phrase, or change the one that's there.
   * @param {string|null} folder  the folder's list, or null for the list for everywhere
   * @param {{phrase: string, instead?: string}} entry
   */
  add(folder, entry) {
    let did = 'same';
    this.update((doc) => { did = addEntry(folder ? this.record(doc, folder, true).phrases : doc.everywhere, entry); });
    return did;
  }

  /** Take a phrase off a list. Says whether it was there. */
  remove(folder, phrase) {
    let found = false;
    this.update((doc) => {
      const list = folder ? this.record(doc, folder, false)?.phrases : doc.everywhere;
      found = !!list && removeEntry(list, phrase);
    });
    return found;
  }

  /** A folder was moved or renamed: point its list, and the lists of folders inside it, at where it is now. */
  reconnect(from, to) {
    if (!isFolder(to)) throw new PhraseError('missing', 'That folder isn’t there.');
    const old = this.key(from);
    const length = tidyPath(from).length;
    let moved = 0;
    this.update((doc) => {
      const going = doc.folders.filter((r) => {
        if (!isRecord(r)) return false;
        const key = this.key(r.path);
        return key === old || (key.startsWith(old) && /[\\/]/.test(key[old.length] || ''));
      });
      const places = going.map((r) => path.join(path.resolve(to), ...tidyPath(r.path).slice(length).split(/[\\/]+/).filter(Boolean)));
      doc.folders = doc.folders.filter((r) => !going.includes(r));
      going.forEach((record, i) => {
        const there = this.record(doc, places[i], false);
        if (there) {
          keepExtras(there, record);
          mergeEntries(there.phrases, record.phrases);
          there.phrases.push(...(record.phrases ?? []).filter((raw) => !cleanEntry(raw)));
        } else doc.folders.push({ ...record, path: places[i] });
        if (this.key(places[i]) !== this.key(record.path)) moved++;
      });
    });
    return moved;
  }

  /** The whole file, to keep a copy or take to another computer. */
  exportText() {
    return `${JSON.stringify(this.load(), null, 2)}\n`;
  }

  /**
   * Bring phrases in from an exported file, or from plain text with one phrase a line. What's already here wins;
   * only a missing "instead" is filled in. Lists for folders keep their paths; ones that aren't on this computer can be reconnected.
   * @param {{into?: string|null}} [options]  the list that plain text goes into
   * @returns {number} how many phrases were new
   */
  importText(text, { into = null } = {}) {
    if (String(text).length > LIMITS.file) throw new PhraseError('damaged', 'That file is far too big to be a phrase list.');
    const incoming = /^﻿?\s*\{/.test(text) ? parseDoc(text) : null;
    const plain = incoming ? [] : parsePlainList(text);
    let added = 0;
    this.update((doc) => {
      if (incoming) {
        added += mergeEntries(doc.everywhere, incoming.everywhere);
        for (const record of incoming.folders.filter(isRecord)) {
          if (entriesOf(record.phrases).length) added += mergeEntries(this.record(doc, record.path, true).phrases, record.phrases);
        }
      } else if (plain.length) added = mergeEntries(into ? this.record(doc, into, true).phrases : doc.everywhere, plain);
    });
    return added;
  }

  /** Write the whole file somewhere else first, then swap it in, so there's never half a list. */
  save(doc) {
    const text = `${JSON.stringify(doc, null, 2)}\n`;
    if (Buffer.byteLength(text) > LIMITS.file) throw new PhraseError('full', 'The phrase list is full.');
    let temp = null;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      let target = this.file;
      try { target = fs.realpathSync(this.file); } catch { /* a new file */ }     // a link stays a link
      let mode = 0o600;
      try { mode = fs.statSync(target).mode & 0o777; } catch { /* a new file */ }
      temp = `${target}.${Math.random().toString(36).slice(2, 10)}.tmp`;
      const file = fs.openSync(temp, 'wx', mode);
      try {
        fs.writeFileSync(file, text);
        try { fs.fsyncSync(file); } catch { /* some drives can't */ }
      } finally { fs.closeSync(file); }
      for (let attempt = 1; ; attempt++) {
        try { fs.renameSync(temp, target); break; } catch (err) {
          // On Windows a virus scanner or another app may be holding the file for a moment.
          if (attempt >= 5 || !['EPERM', 'EACCES', 'EBUSY'].includes(err.code)) throw err;
          pause(40);
        }
      }
    } catch (err) {
      if (temp) { try { fs.rmSync(temp, { force: true }); } catch { /* nothing more to do */ } }
      throw new PhraseError('unwritable', `The phrase list couldn’t be saved (${err.code || err.message}).`);
    }
  }
}

module.exports = { PhraseStore, fileIn };
