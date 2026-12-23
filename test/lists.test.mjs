// Lists as Markdown needs them: the pure text rules behind Enter and Tab in the editor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { numbersBack } from '../src/renderer/lists.js';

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
