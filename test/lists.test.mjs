// Lists as Markdown needs them: the pure text rules behind Enter and Tab in the editor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { numbersBack, listEnd, carriedOn } from '../src/renderer/lists.js';

const lines = (s) => s.split('\n');

test('dropping an empty numbered item moves the later numbers back', () => {
  assert.deepEqual(numbersBack(lines('1. one\n2. \n3. two\n4. three\n\n## Next\n\n4. four'), 1), ['2. two', '3. three']);
});

test('items under a moved item stay as they are', () => {
  assert.deepEqual(numbersBack(lines('2) \n3) two\n   - detail\n\n   more\n4) three'), 0), ['2) two', '   - detail', '', '   more', '3) three']);
});

test('numbers that never made room are left alone', () => {
  assert.equal(numbersBack(lines('1. \n1. same\n1. same'), 0), null);
  assert.equal(numbersBack(lines('4. \n9. elsewhere'), 0), null);
  assert.equal(numbersBack(lines('2. \n\nprose\n\n3. later'), 0), null);
  assert.equal(numbersBack(lines('- \n- two'), 0), null);
});

test('numbering that carries on under the next heading moves with the list', () => {
  const doc = lines('1. a\n2. \n3. b\n4. c\n\n## Next\n\n4. d\n5. e\n\n1. own count');
  const end = listEnd(doc, 1);
  assert.deepEqual(end, { indent: '', delim: '.', number: 4, line: 3 });
  assert.deepEqual(carriedOn(doc, { ...end, number: 3 }, 1), [{ line: 7, text: '5. d' }, { line: 8, text: '6. e' }]);
});

test('lists with their own count are left alone', () => {
  const doc = lines('1. a\n2. b\n\nprose\n\n1. c\n3. d');
  assert.deepEqual(carriedOn(doc, listEnd(doc, 0), 1), []);
  assert.equal(listEnd(lines('- a\n- b'), 0), null);
});

