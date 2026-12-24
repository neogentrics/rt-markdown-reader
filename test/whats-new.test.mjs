import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { entryFor, sections } = require('../src/main/core/whats-new-notes/notes.js');
const { sanitize } = require('../src/main/settings.js');
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const pkg = JSON.parse(read('package.json'));

test('what’s new: this version has its notes, led by a short list, and they ship with the app', () => {
  const changelog = read('CHANGELOG.md');
  assert.equal(sections(changelog)[0].version, pkg.version, 'the newest release in CHANGELOG.md');
  const points = entryFor(changelog, pkg.version).points;
  assert.ok(points.length >= 1, 'add an “### In short” list to this release’s notes');
  for (const p of points) assert.ok(p.title && p.text, JSON.stringify(p));
  assert.ok(pkg.build.files.includes('CHANGELOG.md'));
});

test('what’s new: the last version seen is kept only if it reads as a version', () => {
  assert.equal(sanitize({ seenVersion: '3.21.0' }).seenVersion, '3.21.0');
  assert.equal(sanitize({ seenVersion: '3.21.0-beta.1' }).seenVersion, '3.21.0-beta.1');
  for (const bad of ['', 'latest', 3, null, '1.2', '<b>']) assert.equal(sanitize({ seenVersion: bad }).seenVersion, '');
});
