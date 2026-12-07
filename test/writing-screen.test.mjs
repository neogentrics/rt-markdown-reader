// Writing Patterns on screen (3.15): what's remembered about your choices, and finding a spot on the page.
// All the text here is made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { locate, plainForm } from '../src/renderer/writing-marks.js';

const require = createRequire(import.meta.url);
const { check, applyChoices, placesOf } = require('../src/main/writing');
const { WritingMemory } = require('../src/main/writing-memory');

const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-wm-'));
const stock = (source) => check(source).findings.filter((f) => f.rule === 'stock-phrase');
const rejectionOf = (f) => ({ rule: f.rule, key: f.key, spots: placesOf(f) });

test('ignored: nothing with that rule and key is shown', () => {
  const findings = stock('Needless to say, it rained. At the end of the day we left.');
  const { shown, hidden } = applyChoices(findings, { ignored: [{ rule: 'stock-phrase', key: 'needless to say' }] });
  assert.deepEqual(shown.map((f) => f.key), ['at the end of the day']);
  assert.equal(hidden, 1);
});

test('rejected: that place stays quiet after the text around it is edited, and a new place doesn’t', () => {
  const before = 'The gulls came in low. At the end of the day the pier was quiet and cold.';
  const rejected = [rejectionOf(stock(before)[0])];
  const edited = `A new first paragraph about pears.\n\nThe gulls came in low. At the end of the day the pier was quiet and wet.`;
  assert.deepEqual(applyChoices(stock(edited), { rejected }).shown, []);
  const elsewhere = `${before}\n\nNobody asked the miller. At the end of the day he went home.`;
  const { shown } = applyChoices(stock(elsewhere), { rejected });
  assert.equal(shown.length, 1);
  assert.match(shown[0].spots[0].suffix, /he went home/);
});

test('rejected: one remembered place answers for one place, not for every copy', () => {
  const line = 'The gulls came in low. At the end of the day the pier was quiet and cold.';
  const rejected = [rejectionOf(stock(line)[0])];
  assert.equal(applyChoices(stock(`${line}\n\n${line}`), { rejected }).shown.length, 1);
});

test('memory: a folder’s choices cover the folders inside it, and last', () => {
  const dir = temp();
  const file = path.join(dir, 'writing.json');
  const doc = path.join(dir, 'book', 'one.md');
  const memory = new WritingMemory(file);
  assert.equal(memory.ignore(doc, { rule: 'stock-phrase', key: 'needless to say', label: 'needless to say' }), true);
  const again = new WritingMemory(file);
  const inside = again.choices(path.join(dir, 'book', 'part', 'two.md')).ignored;
  assert.deepEqual(inside.map((c) => [c.key, c.folder]), [['needless to say', path.join(dir, 'book')]]);
  assert.deepEqual(again.choices(path.join(dir, 'other.md')).ignored, []);
  again.unignore(path.join(dir, 'book'), 'stock-phrase', 'needless to say');
  assert.deepEqual(new WritingMemory(file).choices(doc).ignored, []);
});

test('memory: rejections belong to a document, keep only new places, and can be taken back', () => {
  const dir = temp();
  const file = path.join(dir, 'writing.json');
  const doc = path.join(dir, 'one.md');
  const memory = new WritingMemory(file);
  const a = { quote: 'ferry', prefix: 'The ', suffix: ' left.' };
  const b = { quote: 'ferry', prefix: 'A slow ', suffix: ' came.' };
  memory.reject(doc, { rule: 'repeated-word', key: 'ferry', spots: [a] });
  memory.reject(doc, { rule: 'repeated-word', key: 'ferry', spots: [a, b] });
  memory.reject(doc, { rule: 'repeated-word', key: 'ferry', spots: [a, b] });
  const kept = new WritingMemory(file).choices(doc).rejected;
  assert.deepEqual(kept.map((r) => r.spots), [[a], [b]]);
  assert.deepEqual(new WritingMemory(file).choices(path.join(dir, 'two.md')).rejected, []);
  memory.unreject(doc, kept[0].id);
  assert.deepEqual(new WritingMemory(file).choices(doc).rejected.map((r) => r.spots), [[b]]);
});

test('memory: nothing about a locked document, or one that isn’t saved, is ever written', () => {
  const dir = temp();
  const file = path.join(dir, 'writing.json');
  const memory = new WritingMemory(file);
  for (const doc of [path.join(dir, 'secret.mdlock'), path.join(dir, 'SECRET.MDLOCK'), '', null]) {
    assert.equal(memory.ignore(doc, { rule: 'repeated-word', key: 'vermilion' }), false);
    assert.equal(memory.reject(doc, { rule: 'repeated-word', key: 'vermilion', spots: [{ quote: 'vermilion' }] }), false);
  }
  assert.equal(fs.existsSync(file), false);
});

test('memory: choices that say nothing are dropped, and a damaged file is put aside', () => {
  const dir = temp();
  const file = path.join(dir, 'writing.json');
  fs.writeFileSync(file, 'not json');
  const memory = new WritingMemory(file);
  assert.equal(memory.ignore(path.join(dir, 'a.md'), { rule: 'no-such-rule', key: 'x' }), false);
  assert.equal(memory.reject(path.join(dir, 'a.md'), { rule: 'repeated-word', key: 'x', spots: [] }), false);
  assert.equal(fs.readFileSync(file, 'utf8'), 'not json', 'left alone until there’s something to save');
  memory.setOff(['repeated-word', 'nonsense', 'repeated-word']);
  assert.equal(fs.readFileSync(`${file}.damaged`, 'utf8'), 'not json');
  assert.deepEqual(new WritingMemory(file).choices(null).off, ['repeated-word']);
});

test('page text is compared in one plain form', () => {
  assert.equal(plainForm('“It’s…” — she\n  said').text, plainForm('"It\'s..." -- she said').text);
});

test('a spot is found on the page, which curls quotes and wraps differently', () => {
  const source = "# Notes\n\nIt's worth noting -- the tide was out.\n";
  const found = stock(source)[0].spots;
  const page = 'Notes\nIt’s worth\nnoting – the tide was out.';
  const [at] = locate(page, [{ line: 0, offset: 0 }, { line: 2, offset: 6 }], source, found);
  assert.equal(page.slice(at.start, at.end), 'It’s worth\nnoting');
});

test('the same words in two places are each found in their own block, and whole words only', () => {
  const source = 'Needless to say, one.\n\nNeedless to say, one.\n';
  const spots = stock(source).flatMap((f) => f.spots);
  const page = 'Needless to say, one.\nNeedless to say, one.';
  const found = locate(page, [{ line: 0, offset: 0 }, { line: 2, offset: 22 }], source, spots);
  assert.deepEqual(found.map((f) => f.start), [0, 22]);
  const spot = { start: 0, quote: 'ferry', prefix: '', suffix: '' };
  assert.deepEqual(locate('ferryman ferry', [], 'ferry', [spot]), [{ start: 9, end: 14 }]);
  assert.deepEqual(locate('nothing alike', [], 'ferry', [spot]), [null]);
});

test('memory: stock phrase changes are kept, cleaned, and change what is checked', () => {
  const file = path.join(temp(), 'writing.json');
  const memory = new WritingMemory(file);
  assert.deepEqual(memory.stock(), { add: [], remove: [] });
  memory.setStock({ add: ['  in due   course ', 'IN DUE COURSE', '', 7, '***'], remove: ['At the end of the day', 'at the end of the day'] });
  assert.deepEqual(memory.stock(), { add: ['in due course'], remove: ['At the end of the day'] });
  assert.deepEqual(new WritingMemory(file).stock(), memory.stock());
  const source = 'At the end of the day we left. In due course we came back.';
  const phrases = (options) => check(source, options).findings.filter((f) => f.rule === 'stock-phrase').map((f) => f.values.phrase.toLowerCase());
  assert.ok(phrases({}).includes('at the end of the day'));
  assert.deepEqual(phrases({ stock: memory.stock() }), ['in due course']);
});
