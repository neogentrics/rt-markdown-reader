'use strict';
// What Reader remembers about Writing patterns (3.15): which checks are off, what you've said is fine in a
// folder, and which places you've said are fine in a document. Kept in the app's data folder, never in your
// folders. Nothing about a locked document is ever kept: its choices would hold some of its words.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { isLockedPath } = require('./files');
const { RULES, AI_RULE, phraseId } = require('./writing');

const LIMITS = Object.freeze({ perList: 2000, spots: 500, text: 2000, context: 64, stock: 500, phrase: 200 });
const RULE_IDS = new Set(RULES.map((r) => r.id));
const CHOICE_RULE_IDS = new Set([...RULE_IDS, AI_RULE.id]);      // the AI pass's notes can be rejected or ignored like any other

const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/** A choice as it's kept, or null if it says nothing. */
function cleanChoice(raw) {
  if (!isObject(raw) || !CHOICE_RULE_IDS.has(raw.rule)) return null;
  const key = text(raw.key, LIMITS.text);
  return key ? { rule: raw.rule, key, label: text(raw.label, 200) || key.slice(0, 200) } : null;
}

function cleanRejection(raw) {
  const choice = cleanChoice(raw);
  const spots = (Array.isArray(raw?.spots) ? raw.spots : []).slice(0, LIMITS.spots)
    .filter((s) => isObject(s) && typeof s.quote === 'string' && s.quote)
    .map((s) => ({ quote: s.quote.slice(0, LIMITS.text), prefix: text(s.prefix, LIMITS.context), suffix: text(s.suffix, LIMITS.context) }));
  return choice && spots.length ? { id: text(raw.id, 40) || crypto.randomUUID(), ...choice, spots } : null;
}

/** Changes to the starter list of stock phrases: ones taken off it and ones of your own. */
function cleanStock(raw) {
  const list = (v) => {
    const seen = new Set();
    const out = [];
    for (const item of Array.isArray(v) ? v : []) {
      const phrase = typeof item === 'string' ? item.replace(/\s+/g, ' ').trim().slice(0, LIMITS.phrase) : '';
      const id = phrase && phraseId(phrase);
      if (id && !seen.has(id)) { seen.add(id); out.push(phrase); }
      if (out.length >= LIMITS.stock) break;
    }
    return out;
  };
  return { add: list(raw?.add), remove: list(raw?.remove) };
}

const listsOf = (raw, clean) => Object.fromEntries(Object.entries(isObject(raw) ? raw : {})
  .map(([k, v]) => [k, (Array.isArray(v) ? v : []).map(clean).filter(Boolean).slice(-LIMITS.perList)])
  .filter(([, v]) => v.length));

class WritingMemory {
  constructor(file) {
    this.file = file;
    this.data = { version: 1, off: [], ai: false, stock: { add: [], remove: [] }, folders: {}, documents: {} };
    this.damaged = false;
    let saved;
    try { saved = fs.readFileSync(file, 'utf8'); } catch { return; }       // nothing remembered yet
    try {
      const raw = JSON.parse(saved);
      this.data.off = (Array.isArray(raw.off) ? raw.off : []).filter((id) => RULE_IDS.has(id));
      this.data.ai = raw.ai === true;
      this.data.stock = cleanStock(raw.stock);
      this.data.folders = listsOf(raw.folders, cleanChoice);
      this.data.documents = listsOf(raw.documents, cleanRejection);
    } catch { this.damaged = true; }
  }

  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    // A file that couldn't be read is put aside, not written over.
    if (this.damaged) { fs.renameSync(this.file, `${this.file}.damaged`); this.damaged = false; }
    fs.writeFileSync(`${this.file}.tmp`, JSON.stringify(this.data, null, 2));
    fs.renameSync(`${this.file}.tmp`, this.file);
  }

  /** The choices that apply to a document. A folder's choices cover the folders inside it. */
  choices(docPath) {
    const ignored = [];
    for (let dir = docPath ? path.dirname(docPath) : null; dir; dir = path.dirname(dir) === dir ? null : path.dirname(dir)) {
      for (const choice of this.data.folders[dir] || []) ignored.push({ ...choice, folder: dir });
    }
    return { off: [...this.data.off], ignored, rejected: (docPath && this.data.documents[docPath]) || [] };
  }

  setOff(rules) {
    this.data.off = [...new Set((Array.isArray(rules) ? rules : []).filter((id) => RULE_IDS.has(id)))];
    this.save();
  }

  /** Whether the optional AI pass is switched on. It is off until the person turns it on. */
  ai() {
    return this.data.ai === true;
  }

  setAi(on) {
    this.data.ai = on === true;
    this.save();
    return this.data.ai;
  }

  /** Changes to the starter stock phrases: { add: [...], remove: [...] }. */
  stock() {
    return { add: [...this.data.stock.add], remove: [...this.data.stock.remove] };
  }

  setStock(raw) {
    this.data.stock = cleanStock(raw);
    this.save();
    return this.stock();
  }

  /** "Fine in this folder". Returns false for a document nothing is kept about. */
  ignore(docPath, raw) {
    const choice = cleanChoice(raw);
    if (!docPath || isLockedPath(docPath) || !choice) return false;
    const dir = path.dirname(docPath);
    const list = (this.data.folders[dir] || []).filter((c) => c.rule !== choice.rule || c.key !== choice.key);
    this.data.folders[dir] = [...list, choice].slice(-LIMITS.perList);
    this.save();
    return true;
  }

  unignore(folder, rule, key) {
    const list = (this.data.folders[folder] || []).filter((c) => c.rule !== rule || c.key !== key);
    if (list.length) this.data.folders[folder] = list; else delete this.data.folders[folder];
    this.save();
  }

  /** "Fine here". Returns false for a document nothing is kept about. */
  reject(docPath, raw) {
    const rejection = cleanRejection({ ...raw, id: '' });
    if (!docPath || isLockedPath(docPath) || !rejection) return false;
    // A finding that was fine in some places and gained one brings the old places with it: keep only what's new.
    const before = this.data.documents[docPath] || [];
    const place = (s) => JSON.stringify([s.quote, s.prefix, s.suffix]);
    const known = new Set(before.filter((r) => r.rule === rejection.rule && r.key === rejection.key).flatMap((r) => r.spots.map(place)));
    rejection.spots = rejection.spots.filter((s) => !known.has(place(s)));
    if (!rejection.spots.length) return true;
    this.data.documents[docPath] = [...before, rejection].slice(-LIMITS.perList);
    this.save();
    return true;
  }

  unreject(docPath, id) {
    const list = (this.data.documents[docPath] || []).filter((r) => r.id !== id);
    if (list.length) this.data.documents[docPath] = list; else delete this.data.documents[docPath];
    this.save();
  }
}

module.exports = { WritingMemory };
