// What is offered while typing in Edit view (#75).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { markOptions, documentWords, wordOptions } from '../src/renderer/suggest-logic.js';

const texts = (before) => markOptions(before)?.options.map((o) => o.text) ?? null;

test('a mark just started says what it can be', () => {
  assert.deepEqual(texts('#'), ['# Heading', '## Heading', '### Heading']);
  assert.deepEqual(texts('##'), ['## Heading', '### Heading']);
  assert.deepEqual(texts('####'), ['#### Heading']);
  assert.deepEqual(texts('> #'), ['# Heading', '## Heading', '### Heading']);
  assert.deepEqual(texts('Some words =='), ['==words==']);
  assert.deepEqual(texts('Some words **'), ['**words**', '***words***']);
  assert.deepEqual(texts('Some words *'), ['*words*', '**words**']);
  assert.deepEqual(texts('*'), ['*words*', '**words**', '* item']);
  assert.deepEqual(texts('See ['), ['[text](address)', '[[Page name]]']);
  assert.deepEqual(texts('- ['), ['[ ] task', '[text](address)', '[[Page name]]']);
  assert.deepEqual(texts('A picture: !['), ['![description](picture.png)']);
});

test('nothing for a mark that closes, sits inside a word, is escaped or is something else', () => {
  for (const before of ['==marked==', '**bold**', '*slanted*', 'chapter #', 'a = b ==x', '2**', 'C#', '\\*', '\\[', '[[', '***', '######## ', '- ', 'a sentence.']) {
    assert.equal(markOptions(before), null, before);
  }
});

test('the chosen option leaves the words selected, to type over', () => {
  for (const before of ['=', 'x ==', '**', '*', '[', '![']) {
    for (const o of markOptions(before)?.options ?? []) {
      if (o.sel) assert.match(o.insert.slice(...o.sel), /^(words|text|description)$/);
    }
  }
});

test('the words of a document: names keep capitals, a sentence’s first word does not, the word being typed is left out', () => {
  const text = 'Lighthouse keepers. The lighthouse stood. Zerylon met Zerylon again. unfinis';
  const words = documentWords(text, text.length - 1);
  assert.equal(words.get('lighthouse').word, 'lighthouse');
  assert.deepEqual(words.get('zerylon'), { word: 'Zerylon', count: 2 });
  assert.equal(words.has('unfinis'), false);
  assert.equal(words.has('met'), false);      // too short to be worth suggesting
});

test('words: the document’s own first, then the dictionary’s, and only when a few letters are saved', () => {
  const words = documentWords('lantern lantern lanterns Lanyard');
  const levels = [['language', 'land', 'lantern'], ['lanolin']];
  assert.deepEqual(wordOptions('lan', words, levels), ['lantern', 'Lanyard', 'lanterns', 'language', 'lanolin']);
  assert.deepEqual(wordOptions('la', words, levels), []);
  assert.deepEqual(wordOptions('lante', words, levels), ['lanterns']);
  assert.deepEqual(wordOptions('Lang', words, levels), ['Language']);
  assert.deepEqual(wordOptions('LANG', words, levels), ['LANGUAGE']);
  assert.equal(wordOptions('lan', words, levels, 2).length, 2);
  // A finished word: the dictionary keeps quiet, the document still offers its own.
  assert.deepEqual(wordOptions('land', documentWords(''), [['land', 'landscape']]), []);
  assert.deepEqual(wordOptions('land', documentWords('Landingham'), [['land', 'landscape']]), ['Landingham']);
});
