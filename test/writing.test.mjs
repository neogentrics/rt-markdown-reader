// Writing patterns (3.15): the checks that run on the computer, with no AI. All the text here is made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { check, RULES, STOCK_PHRASES, CONSTRUCTIONS, parseProse, createMatcher } = require('../src/main/writing/index.js');

const only = (source, rule, options) => check(source, options).findings.filter((f) => f.rule === rule);
const prose = (source) => parseProse(source).map((b) => b.text.replace(/\u0001/g, '…skipped…'));
const sentences = (source) => parseProse(source).flatMap((b) => b.sentences.map((s) => b.text.slice(s.start, s.end)));
// Sentences with nothing in common, of very different lengths: nothing should be found in them.
const PLAIN = 'Rain stopped. A heron lifted off the weir and flapped slowly toward the old mill. Nobody on the bridge bothered to watch it leave. Why would they?';

test('writing: ordinary prose has nothing to report', () => {
  assert.deepEqual(check(PLAIN).findings, []);
  assert.deepEqual(check(''), { findings: [], words: 0, sentences: 0 });
  assert.deepEqual(check(undefined).findings, []);
});

test('writing: an uncommon word used three times close together is found, and says how often', () => {
  const source = 'The lantern swung. Imre set the lantern on a crate. Later, much later, somebody moved the lantern again.';
  const [found, ...more] = only(source, 'repeated-word');
  assert.equal(more.length, 0);
  assert.equal(found.key, 'lantern');
  assert.equal(found.values.count, 3);
  assert.match(found.reason, /^This word is used 3 times within \d+ words$/);
  assert.deepEqual(found.spots.map((s) => source.slice(s.start, s.end)), ['lantern', 'lantern', 'lantern']);
});

test('writing: twice isn’t a habit, and neither is far apart or an everyday word', () => {
  assert.deepEqual(only('The lantern swung. Imre set the lantern down.', 'repeated-word'), []);
  const filler = Array.from({ length: 220 }, (_, i) => `w${i}`).join(' ');
  assert.deepEqual(only(`A lantern. ${filler}. A lantern. ${filler}. A lantern.`, 'repeated-word').filter((f) => f.key === 'lantern'), []);
  assert.deepEqual(only('She said no. He said yes. They said maybe. I didn’t look. I didn’t move. I didn’t care.', 'repeated-word'), []);
});

test('writing: likely names aren’t counted as repeated words, even at the start of a sentence', () => {
  const source = 'Tovah woke early. The others let Tovah sleep no longer. Tovah’s boots were gone, and so was Tovah.';
  assert.deepEqual(only(source, 'repeated-word'), []);
  // A word that is also written small isn't a name.
  const flint = 'Flint sparked. He struck the Flint stone, then more flint, then flint again.';
  assert.equal(only(flint, 'repeated-word')[0]?.key, 'flint');
});

test('writing: a repeated phrase is reported once, at its longest, not word by word', () => {
  const source = 'A gull circled the rusted signal tower twice. Hours went by before anyone climbed. At dusk it circled the rusted signal tower twice.';
  const phrases = only(source, 'repeated-phrase');
  assert.equal(phrases.length, 1);
  assert.equal(phrases[0].key, 'circled the rusted signal tower twice');
  assert.equal(phrases[0].values.count, 2);
  assert.deepEqual(phrases[0].spots.map((s) => s.quote), ['circled the rusted signal tower twice', 'circled the rusted signal tower twice']);
  assert.deepEqual(only(source, 'repeated-word'), [], 'the words inside the phrase aren’t reported again');
});

test('writing: phrases of everyday words, or broken by punctuation, aren’t reported', () => {
  assert.deepEqual(only('It was out of the way. Nothing more. It was out of the way.', 'repeated-phrase'), []);
  assert.deepEqual(only('We crossed the orchard, gate swinging. They crossed the orchard. Gate latches clicked.', 'repeated-phrase').map((f) => f.key), ['crossed the orchard']);
});

test('writing: three sentences in a row with the same first word are found; two aren’t', () => {
  const source = 'She lit the stove. She filled a kettle from the barrel outside the door. She waited. Steam came.';
  const [found] = only(source, 'same-opening');
  assert.equal(found.key, 'she');
  assert.equal(found.values.count, 3);
  assert.deepEqual(found.spots.map((s) => s.quote), ['She', 'She', 'She']);
  assert.deepEqual(only('She lit the stove. She waited. Steam came.', 'same-opening'), []);
});

test('writing: a run carries on into the next paragraph, but not past a heading or a list', () => {
  assert.equal(only('Then the bell rang.\n\nThen the dogs barked at it.\n\nThen quiet.', 'same-opening').length, 1);
  assert.deepEqual(only('Then the bell rang. Then the dogs barked.\n\n## Later\n\nThen quiet.', 'same-opening'), []);
  assert.deepEqual(only('- Add the flour\n- Add the salt\n- Add the water', 'same-opening'), [], 'lists often start alike on purpose');
});

test('writing: six sentences of about the same length are found; mixed lengths aren’t', () => {
  const even = 'The cart rolled down the lane. A boy ran along beside it. His mother called him from inside. The driver did not slow down. Mud flew up behind both wheels. The boy gave up and stopped.';
  const [found] = only(even, 'even-lengths');
  assert.equal(found.values.count, 6);
  assert.match(found.reason, /^6 sentences in a row are about the same length \(\d+ to \d+ words\)$/);
  assert.equal(found.spots.length, 6);
  assert.equal(found.spots[0].quote, 'The cart rolled down the lane.');
  assert.deepEqual(only(even.split('. ').slice(0, 5).join('. '), 'even-lengths'), []);
  assert.deepEqual(only(PLAIN + ' ' + PLAIN, 'even-lengths'), []);
});

test('writing: stock phrases are found whatever their capitals, apostrophes or middle word', () => {
  const found = only('Needless to say, it’s worth noting this. A shiver ran down my spine.', 'stock-phrase');
  assert.deepEqual(found.map((f) => f.key), ['needless to say', 'it\'s worth noting', 'a shiver ran down * spine']);
  assert.equal(found[1].spots[0].quote, 'it’s worth noting', 'the quote is as written');
  assert.match(found[0].reason, /^A stock phrase/);
  assert.deepEqual(only('He had no need. To say more was rude.', 'stock-phrase'), [], 'not across a full stop');
});

test('writing: you can take a phrase off the stock list, or add your own', () => {
  const source = 'Needless to say, we circle back.';
  assert.deepEqual(only(source, 'stock-phrase', { stock: { remove: ['Needless to say'] } }), []);
  assert.deepEqual(only(source, 'stock-phrase', { stock: { add: ['circle back'] } }).map((f) => f.key), ['needless to say', 'circle back']);
});

test('writing: where one listed phrase sits inside another, only the longer one is reported', () => {
  const match = createMatcher([{ phrase: 'a testament to' }, { phrase: 'stands as a testament' }, { phrase: 'stands as a testament to', note: 'mine' }, { phrase: '  ' }, { phrase: '* *' }]);
  const hits = match(parseProse('The wall stands as a testament to patience.')[0].sentences[0]);
  assert.deepEqual(hits.map((h) => [h.entry.note, h.first, h.last]), [['mine', 2, 6]]);
});

test('writing: a listed phrase written with a comma is found with its comma', () => {
  const match = createMatcher([{ phrase: 'well, actually' }]);
  assert.equal(match(parseProse('Well, actually the pump works.')[0].sentences[0]).length, 1);
  assert.equal(createMatcher([{ phrase: 'well actually' }])(parseProse('All is well, actually.')[0].sentences[0]).length, 0);
});

test('writing: overused sentence shapes are found, even over two sentences', () => {
  for (const source of ['It’s not just a map. It’s a promise.', 'This isn’t only a shed — it’s a workshop.', 'Not only did the roof leak, but the stairs gave way.']) {
    assert.equal(only(source, 'construction').length, 1, source);
  }
  assert.deepEqual(only('It was not a long walk. It was raining.', 'construction'), []);
  assert.deepEqual(only('It’s not just a map. It’s a promise.', 'construction', { off: ['not-just-its'] }), []);
});

test('writing: every rule can be switched off', () => {
  const source = 'Needless to say, the vellum tore. Needless to say, the vellum burned. Needless to say, the vellum was lost. It’s not just ink, it’s history.';
  const before = new Set(check(source).findings.map((f) => f.rule));
  for (const rule of ['repeated-phrase', 'same-opening', 'stock-phrase', 'construction']) assert.ok(before.has(rule), rule);
  assert.deepEqual(check(source, { off: RULES.map((r) => r.id) }).findings, []);
  for (const { id } of RULES) assert.ok(!check(source, { off: [id] }).findings.some((f) => f.rule === id), id);
});

test('writing: code, addresses, tables, comments, maths and the details block aren’t checked', () => {
  const source = [
    '---', 'title: needless to say', '---', '',
    'Run `needless to say` here.', '',
    '```', 'needless to say', '```', '',
    '~~~~', '```', 'needless to say', '~~~~', '',
    '    needless to say', '',
    '<!-- needless to say', 'needless to say -->', '',
    '| needless to say | x |', '| --- | --- |', '| needless to say | y |', '',
    '$$', 'needless to say', '$$', '',
    '<style>', '.needless-to-say { }', '</style>', '',
    '![needless to say](needless-to-say.png)', '',
    '[ref]: https://example.com/needless-to-say "needless to say"', '',
    'See https://example.com/needless/to/say and <https://example.com/x> [@needless2020, p. 4].',
  ].join('\n');
  assert.deepEqual(only(source, 'stock-phrase'), []);
  assert.deepEqual(prose(source), ['Run …skipped… here.', 'See …skipped… and …skipped… …skipped….']);
});

test('writing: what a reader sees is kept: links, wiki links, emphasis and escapes', () => {
  assert.deepEqual(prose('A [**very** old](https://example.com/a_(b)) door, [[Doors|painted]] [[green]], ~~not~~ ==quite== _shut_\\. See [the note][1] and snake_case.[^2]'),
    ['A very old door, painted green, not quite shut. See the note and snake_case.']);
  assert.deepEqual(prose('Fish &amp; chips<br>cost $5 or $10, <em>not</em> $x+y$.'), ['Fish & chips cost $5 or $10, not …skipped….']);
  assert.deepEqual(prose('A `<!--` mark is only text.\n\nStill here.'), ['A …skipped… mark is only text.', 'Still here.']);
});

test('writing: headings, quotations, lists and footnotes are told apart', () => {
  const blocks = parseProse('# One\n\nTwo\n===\n\n> [!NOTE]\n> Three\n> four.\n\n- [ ] Five\n  six.\n1. Seven\n\n[^a]: Eight.\n\n* * *\n\nNine.');
  assert.deepEqual(blocks.map((b) => [b.kind, b.text]), [['heading', 'One'], ['heading', 'Two'], ['quote', 'Three four.'], ['item', 'Five six.'], ['item', 'Seven'], ['note', 'Eight.'], ['paragraph', 'Nine.']]);
});

test('writing: headings are checked for stock phrases but don’t count as repeats', () => {
  const source = '## Harbour\n\nBoats.\n\n## Harbour\n\nNets.\n\n## Harbour needless to say';
  assert.deepEqual(only(source, 'repeated-word'), []);
  assert.equal(only(source, 'stock-phrase').length, 1);
});

test('writing: sentences aren’t split at titles, initials or inside a line of speech', () => {
  assert.deepEqual(sentences('Dr. Oduya met J. K. Ferro on Mt. Hollis. “Stop!” she said. So did I. Then we left... slowly. Why?'),
    ['Dr. Oduya met J. K. Ferro on Mt. Hollis.', '“Stop!” she said.', 'So did I.', 'Then we left... slowly.', 'Why?']);
});

test('writing: every place points at the right part of the file, with Windows line ends and Markdown in the way', () => {
  const source = '﻿# Title\r\n\r\nThe **copper** kettle sang. A [copper](x.md) pan hung by it,\r\nand copper wire lay there.\r\n\r\n> Needless to\r\n> say, it was warm.\r\n';
  const { findings } = check(source);
  const copper = findings.find((f) => f.key === 'copper');
  assert.deepEqual(copper.spots.map((s) => source.slice(s.start, s.end)), ['copper', 'copper', 'copper']);
  const stock = findings.find((f) => f.rule === 'stock-phrase').spots[0];
  assert.equal(source.slice(stock.start, stock.end), 'Needless to\r\n> say');
  assert.equal(stock.quote, 'Needless to say');
  assert.equal(stock.suffix, ', it was warm.');
  for (const f of findings) for (const s of f.spots) assert.ok(s.start >= 0 && s.end > s.start && s.end <= source.length);
  assert.deepEqual(findings.map((f) => f.spots[0].start), findings.map((f) => f.spots[0].start).sort((a, b) => a - b), 'in the order they appear');
});

test('writing: checking changes nothing and gives the same answer twice', () => {
  const options = { off: ['even-lengths'], stock: { add: ['circle back'], remove: [] }, limits: { wordTimes: 2 } };
  const copy = structuredClone(options);
  const source = 'We circle back to the ledger. The ledger is short.';
  assert.deepEqual(check(source, options), check(source, options));
  assert.deepEqual(options, copy);
});

test('writing: a long book, and a file of stray punctuation, are checked quickly', () => {
  const nouns = ['harbour', 'ledger', 'orchard', 'signal', 'kettle', 'lantern', 'bridge', 'furrow'];
  const book = Array.from({ length: 6000 }, (_, i) => `The ${nouns[i % 8]} by w${i} stood near the ${nouns[(i * 5 + 3) % 8]} while w${i + 1} waited, and nobody spoke of it again.`).join('\n\n');
  const strays = ['[', '`', '<', '$', '![', '[[', '<!--x-->', '](', '**', '&'].map((s) => s.repeat(20000)).join('\n\n');
  const long = 40000;
  const awkward = [`a ${'.'.repeat(long)}a`, `# a${' '.repeat(long)}x`, `http://${'.'.repeat(long)}a`, `a "${' '.repeat(long)}. a`,
    `x |${' '.repeat(long)}x\ny |${' '.repeat(long)}x`, 'needless to say '.repeat(20000), 'One two three four. '.repeat(20000),
    `${'`'.repeat(3000)} <!-- x`];
  const started = process.hrtime.bigint();
  for (const text of awkward) check(text);
  assert.ok(check(book).words > 100000);
  check(strays);
  const seconds = Number(process.hrtime.bigint() - started) / 1e9;
  assert.ok(seconds < 15, `took ${seconds.toFixed(1)}s`);       // generous: CI machines are slow
});

test('writing: the starter lists are sound', () => {
  assert.equal(new Set(STOCK_PHRASES).size, STOCK_PHRASES.length, 'no phrase twice');
  for (const phrase of STOCK_PHRASES) {
    assert.equal(phrase, phrase.toLowerCase());
    const example = phrase.replace(/\*/g, 'ochre');
    assert.ok(only(`Maybe ${example} here.`, 'stock-phrase').length, phrase);
  }
  assert.equal(new Set(CONSTRUCTIONS.map((c) => c.id)).size, CONSTRUCTIONS.length);
});

test('writing: the folder stands on its own, so it can be moved or shared', () => {
  // Only the file that saves the phrase list may use Node, and only its file and path parts.
  const node = { 'phrase-store.js': ['node:fs', 'node:path'] };
  const dir = new URL('../src/main/writing/', import.meta.url);
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js'));
  assert.ok(files.length >= 4);
  for (const file of files) {
    const code = fs.readFileSync(new URL(file, dir), 'utf8');
    for (const [, wanted] of code.matchAll(/\b(?:require|import)\s*\(\s*['"]([^'"]+)['"]|\bfrom\s+['"]([^'"]+)['"]/g)) {
      if (node[file]?.includes(wanted)) continue;
      assert.match(wanted || '', /^\.\/[\w-]+\.js$/, `${file} asks for ${wanted}`);
    }
    if (!node[file]) assert.ok(!code.includes("require('./phrase-store.js')"), `${file} would bring Node with it`);
    assert.doesNotMatch(code, /\b(?:process|window|document)\.\w|\b__dirname\b/, `${file} leans on Node or the page`);
  }
});
