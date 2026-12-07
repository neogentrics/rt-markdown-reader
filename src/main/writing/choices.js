'use strict';
// What a person has said about earlier findings, applied to new ones.
//
//   Ignore  "it's fine in this folder": nothing with that rule and key is shown.
//   Reject  "it's fine here": those places are remembered by their words and the words around them, so they're
//           still known after the text around them is edited. A finding comes back when it gains a new place.

const SAME_ENOUGH = 16;        // characters of surrounding text that must still match

const head = (a, b) => { let n = 0; while (n < a.length && n < b.length && a[n] === b[n]) n++; return n; };
const tail = (a, b) => { let n = 0; while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n++; return n; };
const named = (rule, key) => `${rule}\n${key}`;

/** What to remember when a finding is rejected. */
const placesOf = (finding) => finding.spots.map(({ quote, prefix, suffix }) => ({ quote, prefix, suffix }));

/**
 * @param {object[]} findings
 * @param {{ignored?: {rule: string, key: string}[], rejected?: {rule: string, key: string, spots: object[]}[]}} choices
 * @returns {{shown: object[], hidden: number}}
 */
function applyChoices(findings, { ignored = [], rejected = [] } = {}) {
  const skip = new Set(ignored.map((i) => named(i.rule, i.key)));
  const remembered = new Map();
  for (const group of rejected) {
    const id = named(group.rule, group.key);
    if (!remembered.has(id)) remembered.set(id, []);
    for (const spot of group.spots || []) remembered.get(id).push({ ...spot, used: false });
  }
  // Each remembered place answers for one place in the text: the one whose surroundings fit it best.
  const take = (list, spot) => {
    let best = null;
    let score = -1;
    for (const old of list) {
      if (old.used || old.quote !== spot.quote) continue;
      const fit = tail(old.prefix || '', spot.prefix) + head(old.suffix || '', spot.suffix);
      const needed = Math.min(SAME_ENOUGH, (old.prefix || '').length + (old.suffix || '').length);
      if (fit >= needed && fit > score) { best = old; score = fit; }
    }
    if (best) best.used = true;
    return !!best;
  };
  const shown = findings.filter((finding) => {
    const id = named(finding.rule, finding.key);
    if (skip.has(id)) return false;
    const list = remembered.get(id);
    if (!list) return true;
    return finding.spots.filter((spot) => take(list, spot)).length < finding.spots.length;
  });
  return { shown, hidden: findings.length - shown.length };
}

module.exports = { applyChoices, placesOf };
