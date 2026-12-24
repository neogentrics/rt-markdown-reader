'use strict';
// Where Claude may create, move and export (issue 113), and how links keep working when a file moves.
// The rule for all of it: inside a folder the person opened, never over a file that is there, and nothing is ever deleted.
const fs = require('node:fs');
const path = require('node:path');
const core = require('./notes-core');
const { SKIP_DIRS } = require('./folders');

const BAD_NAME = /[<>:"|?*\u0000-\u001f]|[. ]$/;

const same = (a, b, platform = process.platform) => (platform === 'win32' || platform === 'darwin' ? a.toLowerCase() === b.toLowerCase() : a === b);

/** True when `p` is inside `root` (not the root itself). */
function within(root, p, platform = process.platform) {
  const low = platform === 'win32' || platform === 'darwin';
  const r = path.resolve(root);
  const full = path.resolve(p);
  const rel = path.relative(low ? r.toLowerCase() : r, low ? full.toLowerCase() : full);
  return !!rel && rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}

/** A link inside the folder that leads out of it mustn't carry a new file out with it. */
function reallyWithin(root, p) {
  let at = path.resolve(p);
  while (!fs.existsSync(at) && path.dirname(at) !== at) at = path.dirname(at);
  try {
    const real = fs.realpathSync(at);
    const base = fs.realpathSync(root);
    return same(real, base) || within(base, real);
  } catch { return false; }
}

/** The names below `root` leading to `p` are ordinary ones: nothing hidden, nothing the app leaves out of its folders. */
function ordinary(root, p) {
  return path.relative(path.resolve(root), path.resolve(p)).split(path.sep)
    .every((part) => part && !part.startsWith('.') && !SKIP_DIRS.has(part) && !BAD_NAME.test(part));
}

/** A name that isn't taken: "story.pdf", then "story (2).pdf" and so on. */
function freeName(file, exists = fs.existsSync) {
  const ext = path.extname(file);
  const stem = file.slice(0, file.length - ext.length);
  let out = file;
  for (let n = 2; exists(out) && n < 1000; n++) out = `${stem} (${n})${ext}`;
  return out;
}

const LINK = [
  /(\]\(\s*<)([^<>\n]+)(>)/g,                                  // [a](<b c.md>)
  /(\]\(\s*)([^<>()\s]+(?:\([^()\s]*\))?[^<>()\s]*)()/g,       // [a](b.md "title")
  /^( {0,3}\[[^\]\n]+\]:\s*<?)([^<>\s]+)(>?)/g,                // [a]: b.md
  /(\s(?:src|href)\s*=\s*["'])([^"'\n]+)(["'])/g,              // <img src="b.png">
];

/**
 * A document that moved from `oldDir` to `newDir`, with its relative links still leading where they did.
 * `moves(target)` says a target moved along with it, so its link stays as it is.
 */
function rebaseLinks(text, oldDir, newDir, moves = () => false) {
  if (same(path.resolve(oldDir), path.resolve(newDir))) return { text, count: 0 };
  let count = 0;
  const lines = String(text).split('\n');
  const code = core.blankCode(text).split('\n');
  /** The link as it should now be written, or null to leave it. */
  const rebased = (target, before) => {
    if (/^(?:[a-z][a-z0-9+.-]*:|\/|\\|#|\?)/i.test(target)) return null;     // a web address, a place in this document, or a whole path
    const [, file, tail] = /^([^#?]*)(.*)$/.exec(target);
    if (!file) return null;
    let name;
    try { name = decodeURIComponent(file); } catch { name = file; }
    const abs = path.resolve(oldDir, name);
    if (moves(abs)) return null;
    let rel = path.relative(newDir, abs).split(path.sep).join('/');
    if (!rel) return null;
    if (file !== name || (/\s/.test(rel) && !before.endsWith('<') && !/=\s*["']$/.test(before))) rel = encodeURI(rel);
    return rel === file ? null : `${rel}${tail}`;
  };
  const out = lines.map((line, i) => {
    const scan = code[i];
    if (scan !== line && !scan.trim()) return line;                    // inside a code block
    const edits = [];
    for (const re of LINK) {
      for (const m of line.matchAll(re)) {
        const [, before, target] = m;
        const at = m.index + before.length;
        if (scan.slice(m.index, at) !== before) continue;              // inside `code`
        const rel = rebased(target, before);
        if (rel !== null && !edits.some((e) => e.at === at)) edits.push({ at, end: at + target.length, rel });
      }
    }
    count += edits.length;
    return edits.sort((a, b) => b.at - a.at).reduce((next, e) => next.slice(0, e.at) + e.rel + next.slice(e.end), line);
  });
  return { text: out.join('\n'), count };
}

module.exports = { within, reallyWithin, ordinary, freeName, rebaseLinks, same };
