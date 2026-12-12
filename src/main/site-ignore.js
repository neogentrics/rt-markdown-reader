'use strict';
// Ignore files for a published folder (3.17): .gitignore and .publishignore, in the folder's top and in any folder inside it.
// The rules are the ones Git uses (the `ignore` package, MIT). A rule that can't be read leaves the file out: nothing private
// goes into a website because a rule was odd.
const fs = require('node:fs');
const path = require('node:path');
const ignore = require('ignore');

const IGNORE_FILES = ['.gitignore', '.publishignore'];

/**
 * The rules that sit in one folder. `null` if it has none. `{ failed: true }` if one exists and can't be read.
 * @returns {Promise<null | { failed: true } | { rules: { file: string, ig: any }[] }>}
 */
async function readRules(dir, names) {
  const rules = [];
  for (const file of IGNORE_FILES) {
    if (!names.has(file)) continue;
    let text;
    try { text = await fs.promises.readFile(path.join(dir, file), 'utf8'); } catch { return { failed: true }; }
    if (text.length > 1e6) return { failed: true };            // a rule file this big is not a rule file
    rules.push({ file, ig: ignore().add(text.replace(/^﻿/, '')) });
  }
  return rules.length ? { rules } : null;
}

/**
 * Is `rel` (a path from the source folder, with `/`) left out by the rules of the folders on the way down to it?
 * Deeper rules win over higher ones, as in Git. A folder that is left out is left out whole: a rule below it can't bring a file back.
 * @param {{ base: string, file: string, ig: any }[]} stack  rules from the top folder down; `base` is the folder they sit in
 * @returns {string | null} the name of the file whose rule did it, or null
 */
function ignoredBy(stack, rel, isDir) {
  let by = null;
  for (const { base, file, ig } of stack) {
    const inner = base ? rel.slice(base.length + 1) : rel;
    let verdict;
    try { verdict = ig.test(isDir ? `${inner}/` : inner); } catch { return file; }    // a path the rules can't read counts as ignored
    if (verdict.ignored) by = file;
    else if (verdict.unignored) by = null;
  }
  return by;
}

module.exports = { IGNORE_FILES, readRules, ignoredBy };
