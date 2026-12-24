// The add-on gallery: what it accepts from the list, what it accepts as a download, and that the gallery in
// the repository is the one the samples make.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
import { buildGallery } from '../scripts/gallery-build.mjs';

const require = createRequire(import.meta.url);
const gallery = require('../src/main/gallery.js');

const committed = (p) => readFileSync(new URL(`../gallery/${p}`, import.meta.url));
const entry = { id: 'neo-extras', name: 'Neo Extras', version: '1.0.0', file: 'packages/neo-extras-1.0.0.nmraddon', size: 3, sha256: 'a'.repeat(64) };
const list = (addons) => JSON.stringify({ format: 1, addons });
/** A stand-in for fetch: answers with `body`, or fails with `status`. */
const answer = (body, status = 200) => async (url, opts) => {
  assert.equal(opts.redirect, 'error', 'a redirect elsewhere is not followed');
  return { ok: status === 200, status, body: (async function* stream() { yield Buffer.from(body); }()) };
};

test('the repository’s gallery is what the samples make', () => {
  const { catalogue, packages } = buildGallery();
  assert.equal(committed('catalogue.json').toString(), catalogue, 'run: node scripts/gallery-build.mjs');
  for (const [file, bytes] of Object.entries(packages)) assert.ok(committed(file).equals(bytes), file);
  assert.deepEqual(readdirSync(new URL('../gallery/packages/', import.meta.url)).sort(), Object.keys(packages).map((p) => p.split('/')[1]).sort());
  assert.ok(gallery.parseCatalogue(catalogue).addons.length >= 1);
});

test('the list is read from this repository over https', () => {
  assert.equal(gallery.catalogueUrl({}), gallery.CATALOGUE);
  assert.ok(gallery.CATALOGUE.startsWith('https://raw.githubusercontent.com/neogentrics/rt-markdown-reader/'));
  assert.equal(gallery.catalogueUrl({ NMR_GALLERY_URL: 'http://127.0.0.1:5000/catalogue.json' }), 'http://127.0.0.1:5000/catalogue.json', 'a test’s own server');
  for (const other of ['http://example.com/c.json', 'https://example.com/c.json', 'file:///etc/passwd', 'http://127.0.0.1.example.com:1/c.json']) {
    assert.equal(gallery.catalogueUrl({ NMR_GALLERY_URL: other }), gallery.CATALOGUE, other);
  }
});

test('only complete, safe entries are offered', () => {
  const bad = [
    { ...entry, id: 'Bad Id' }, { ...entry, id: 'b1', file: '../secret' }, { ...entry, id: 'b2', file: 'packages/../x.nmraddon' },
    { ...entry, id: 'b3', file: 'https://example.com/x.nmraddon' }, { ...entry, id: 'b4', sha256: 'abc' }, { ...entry, id: 'b5', size: 9e9 },
    { ...entry, id: 'b6', name: ' ' }, { ...entry, id: 'b7', version: 'latest' }, null,
  ];
  assert.deepEqual(gallery.parseCatalogue(list([...bad, entry, { ...entry, name: 'Twice' }])).addons.map((a) => a.name), ['Neo Extras']);
  for (const source of ['nonsense', '{}', JSON.stringify({ format: 2, addons: [] })]) assert.equal(gallery.parseCatalogue(source).error, gallery.BAD_LIST, source);
});

test('new, update or installed', () => {
  assert.equal(gallery.status(entry, undefined), 'new');
  assert.equal(gallery.status(entry, '0.9'), 'update');
  assert.equal(gallery.status(entry, '1.0.0-beta.1'), 'update');
  assert.equal(gallery.status(entry, '1.0.0'), 'installed');
  assert.equal(gallery.status(entry, '2.0'), 'installed', 'never offers to go back');
});

test('a download must have the listed size and SHA-256', async () => {
  const { catalogue, packages } = buildGallery();
  const real = gallery.parseCatalogue(catalogue).addons[0];
  assert.ok((await gallery.fetchPackage(answer(packages[real.file]), real)).bytes.equals(packages[real.file]));
  const changed = Buffer.from(packages[real.file]);
  changed[changed.length - 1] ^= 1;
  assert.equal((await gallery.fetchPackage(answer(changed), real)).error, gallery.BAD_DOWNLOAD);
  assert.equal((await gallery.fetchPackage(answer('short'), real)).error, gallery.BAD_DOWNLOAD);
});

test('no connection, an error page or a huge list is “couldn’t be reached”', async () => {
  assert.equal((await gallery.readGallery(async () => { throw new Error('offline'); })).error, gallery.UNREACHABLE);
  assert.equal((await gallery.readGallery(answer('nope', 404))).error, gallery.UNREACHABLE);
  assert.equal((await gallery.readGallery(answer(Buffer.alloc(300 * 1024)))).error, gallery.UNREACHABLE);
});
