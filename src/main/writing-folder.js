'use strict';
// Counting your never-write phrases across the folder that's open (3.15), so a habit shows across a whole
// book or series. The counting is in writing/; this part knows about Reader's folders and locked documents.
const fs = require('node:fs');
const path = require('node:path');
const { isLockedPath, isMarkdownPath } = require('./files');
const { createCounter } = require('./writing');

const MAX_BYTES = 4 * 1024 * 1024;

/**
 * @param {{root: string, files: string[], truncated?: boolean}} scan  a folder the person opened (folders.js)
 * @param {import('./writing/phrase-store').PhraseStore} store
 * @returns {Promise<{files: number, total: number, phrases: object[], skipped: {path: string, why: string}[], truncated: boolean, problem: object|null}>}
 *   a phrase's `groups` are the folders directly inside the one that's open ('' for files outside them)
 */
async function countFolder(scan, store, { maxBytes = MAX_BYTES } = {}) {
  const lists = store.read();
  const counter = createCounter();
  const skipped = [];
  for (const file of scan.files) {
    if (isLockedPath(file)) { skipped.push({ path: file, why: 'locked' }); continue; }     // never opened
    if (!isMarkdownPath(file)) continue;
    const entries = lists.rulesFor(file);
    if (!entries.length) continue;
    const parts = path.relative(scan.root, file).split(path.sep);
    try {
      if ((await fs.promises.stat(file)).size > maxBytes) { skipped.push({ path: file, why: 'big' }); continue; }
      counter.add({ path: file, group: parts.length > 1 ? parts[0] : '' }, await fs.promises.readFile(file, 'utf8'), entries);
    } catch { skipped.push({ path: file, why: 'unreadable' }); }
    await new Promise((resolve) => setImmediate(resolve));       // the app stays responsive through a long series
  }
  return { ...counter.result(), skipped, truncated: !!scan.truncated, problem: lists.problem };
}

module.exports = { countFolder };
