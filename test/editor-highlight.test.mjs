// Finding ==highlighted== words in the source, for the typing side (issue #74).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { highlightSpans } from '../src/renderer/editor-highlight.js';

const found = (text) => highlightSpans(text).map(([a, b]) => text.slice(a, b));

test('highlight spans: on one line, several to a line, and over lines of one paragraph', () => {
  assert.deepEqual(found('A ==marked== word and ==two more words== here.'), ['==marked==', '==two more words==']);
  assert.deepEqual(found('==starts here\nand ends here.== Then more.'), ['==starts here\nand ends here.==']);
  assert.deepEqual(found('==a=='), ['==a==']);
});

test('highlight spans: not across blank lines, headings, list items or table rows, and not loose == signs', () => {
  assert.deepEqual(found('==open\n\nclose=='), []);
  assert.deepEqual(found('- ==one\n- two=='), []);
  assert.deepEqual(found('text ==open\n## Heading\nclose=='), []);
  assert.deepEqual(found('| ==a |\n| b== |'), []);
  assert.deepEqual(found('a == b == c'), []);
  assert.deepEqual(found('===== underline'), []);
  assert.deepEqual(found(''), []);
});

test('highlight spans: a very long paragraph with no closing sign is checked quickly', () => {
  const text = `==${'word '.repeat(40000)}`;
  const start = Date.now();
  assert.deepEqual(found(text), []);
  assert.ok(Date.now() - start < 1000);
});
