// The ribbon layout: every command in it must be one Reader really has, and every word in it must be translated.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RIBBON_TABS, ribbonItems, forSharedRibbon, usable, activate } from '../src/renderer/ribbon-layout.js';

const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
const app = read('renderer/app.js');
const page = read('renderer/index.html');
const items = ribbonItems();

test('the tabs are the ones in the mock-up, in order', () => {
  assert.deepEqual(RIBBON_TABS.map((t) => t.label), ['File', 'Home', 'Insert', 'Review', 'Read', 'View']);
});

test('every item does exactly one thing and says what', () => {
  for (const item of items) {
    assert.equal([item.cmd, item.fmt, item.press].filter(Boolean).length, 1, `${item.tab}: ${item.label}`);
    assert.ok(item.label && item.hint.endsWith('.'), `${item.tab}: ${item.label} needs a name and a line about it`);
  }
});

test('no name appears twice in a tab', () => {
  for (const tab of RIBBON_TABS) {
    const names = tab.groups.flatMap((g) => g.items.map((i) => i.label));
    assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), [], tab.label);
  }
});

test('every command is one the app answers', () => {
  const answered = new Set([...app.matchAll(/case '([a-z0-9-]+)':/g)].map((m) => m[1]));
  assert.deepEqual(items.filter((i) => i.cmd && !answered.has(i.cmd)).map((i) => i.cmd), []);
});

test('every editing button is on the editing bar', () => {
  const bar = new Set([...page.matchAll(/data-cmd="([a-z0-9-]+)"/g)].map((m) => m[1]));
  assert.deepEqual(items.filter((i) => i.fmt && !bar.has(i.fmt)).map((i) => i.fmt), []);
  assert.deepEqual([...bar].filter((c) => !items.some((i) => i.fmt === c)), [], 'and nothing on the bar is missing from the ribbon');
});

test('every pressed button is on the page', () => {
  for (const item of items.filter((i) => i.press)) {
    const ids = [...item.press.matchAll(/#([a-z0-9-]+)/g)].map((m) => m[1]);
    const values = [...item.press.matchAll(/data-value="([a-z]+)"/g)].map((m) => m[1]);
    for (const id of ids) assert.ok(page.includes(`id="${id}"`), item.press);
    for (const v of values) assert.ok(page.includes(`data-value="${v}"`), item.press);
  }
});

test('the shared buttons are not repeated on a tab', () => {
  assert.deepEqual(items.filter((i) => /^(Theme|Preferences|Help|Accessibility)$/.test(i.label)).map((i) => i.label), []);
});

test('every name and line is in Spanish, French and German', () => {
  const words = [...new Set([...RIBBON_TABS.flatMap((t) => [t.label, ...t.groups.map((g) => g.label)]), ...items.flatMap((i) => [i.label, i.hint])])];
  const same = new Set(['PDF', 'Word', 'PowerPoint', 'Discord', 'Blog', 'E-book']);   // names that may be left as they are
  for (const lang of ['es', 'fr', 'de']) {
    const dict = JSON.parse(read(`locales/${lang}.json`));
    assert.deepEqual(words.filter((w) => !same.has(w) && !dict[w]), [], lang);
  }
});

test('what needs a document, or editing, says so', () => {
  const bold = items.find((i) => i.fmt === 'bold');
  const save = items.find((i) => i.cmd === 'save');
  const open = items.find((i) => i.press === '#btn-open');
  assert.equal(usable(bold, { hasDoc: true }), false);
  assert.equal(usable(bold, { hasDoc: true, editing: true }), true);
  assert.equal(usable(save), false);
  assert.equal(usable(save, { hasDoc: true }), true);
  assert.equal(usable(open), true);
});

test('pressing an item calls the right handler', () => {
  const did = [];
  const on = { run: (c) => did.push(['cmd', c.cmd]), format: (f) => did.push(['fmt', f]), press: (s) => did.push(['press', s]) };
  for (const item of [items.find((i) => i.cmd === 'save'), items.find((i) => i.fmt === 'bold'), items.find((i) => i.press === '#btn-open')]) activate(item, on);
  assert.deepEqual(did, [['cmd', 'save'], ['fmt', 'bold'], ['press', '#btn-open']]);
});

test('the shared ribbon gets an id of its own for every item and group', () => {
  const tabs = forSharedRibbon((s) => `«${s}»`);
  const ids = tabs.flatMap((t) => t.groups.flatMap((g) => g.items.map((i) => i.id)));
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(ids, items.map((i) => i.id), 'so what it runs can be found again');
  const groups = tabs.flatMap((t) => t.groups.map((g) => g.id));
  assert.equal(new Set(groups).size, groups.length);
  for (const t of tabs) for (const g of t.groups) for (const i of g.items) assert.ok(i.label.startsWith('«') && i.tip.startsWith('«'), i.id);
  assert.equal(items.find((i) => i.cmd === 'save' && i.tab === 'home').id, 'home.save');
});

