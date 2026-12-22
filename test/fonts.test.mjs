// Typefaces and the fonts a person adds (recon-theme v0.7.0): what the settings keep, and how the folder of added fonts guards itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { sanitize, DEFAULTS } = require('../src/main/settings.js');
const root = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const { createFolderStorage } = await import(pathToFileURL(path.join(root, 'src/renderer/shared/theme/fonts-folder.mjs')).href);

test('settings keep the app’s own typefaces, the shared families, "the theme’s own", and an added font — and nothing else', () => {
  const fonts = JSON.parse(fs.readFileSync(path.join(root, 'src/renderer/shared/theme/fonts.json'), 'utf8'));
  for (const family of fonts.families) assert.equal(sanitize({ font: family.id }).font, family.id, family.id);
  for (const own of ['sans', 'serif', 'mono', 'times', 'georgia', 'courier', 'theme']) assert.equal(sanitize({ font: own }).font, own, own);
  assert.equal(sanitize({ font: 'user:My Font.woff2' }).font, 'user:My Font.woff2');
  for (const bad of ['user:../evil.ttf', 'user:a/b.woff2', 'user:x.exe', 'user:.hidden.ttf', 'user:' + 'a'.repeat(80) + '.otf', 'comic-sans', '', 5, null]) {
    assert.equal(sanitize({ font: bad }).font, DEFAULTS.font, `${String(bad).slice(0, 20)} falls back to the default`);
  }
});

test('Crystal’s blue version is a setting that is a true or false and defaults to off', () => {
  assert.equal(DEFAULTS.crystal, false);
  assert.equal(sanitize({ crystal: true }).crystal, true);
  assert.equal(sanitize({ crystal: 'yes' }).crystal, false);
});

test('the folder of added fonts keeps real font files by name, refuses anything else, and never leaves its folder', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fonts-'));
  try {
    const store = createFolderStorage(path.join(dir, 'fonts'));
    assert.deepEqual(await store.list(), []);
    const woff2 = new Uint8Array([0x77, 0x4f, 0x46, 0x32, 0, 1, 0, 0, 0, 0, 0, 0]);
    await store.write({ id: 'My Font.woff2' }, woff2);
    assert.deepEqual((await store.list()).map((f) => [f.id, f.family, f.format]), [['My Font.woff2', 'My Font', 'woff2']]);
    assert.deepEqual([...await store.read('My Font.woff2')], [...woff2]);
    // not a font, named like one; a name that climbs out of the folder; a folder-like name; a collection
    await assert.rejects(store.write({ id: 'Fake.ttf' }, new TextEncoder().encode('just some text, not a font')));
    for (const id of ['../escape.woff2', 'sub/dir.woff2', 'a\\b.woff2', '.hidden.woff2']) {
      await assert.rejects(store.write({ id }, woff2), id);
      await assert.rejects(store.read(id), id);
    }
    await assert.rejects(store.write({ id: 'Pack.ttc' }, woff2));
    assert.equal((await store.list()).length, 1);
    await store.remove('My Font.woff2');
    assert.deepEqual(await store.list(), []);
    assert.deepEqual(fs.readdirSync(path.join(dir, 'fonts')), [], 'nothing left behind, no temporary files');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('the typefaces and their licences are packaged, and added fonts go only through the app’s own handlers', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  for (const file of ['src/renderer/shared/theme/fonts.json', 'src/renderer/shared/theme/fonts-folder.mjs', 'src/renderer/shared/theme/fonts-user.js', 'src/renderer/shared/theme/fonts/*/LICENSE.txt']) assert.ok(pkg.build.files.includes(file), file);
  const preload = fs.readFileSync(path.join(root, 'src/main/preload.js'), 'utf8');
  for (const channel of ['fonts:list', 'fonts:read', 'fonts:write', 'fonts:remove']) {
    assert.ok(preload.includes(`'${channel}'`), `${channel} in the bridge`);
    assert.ok(fs.readFileSync(path.join(root, 'src/main/main.js'), 'utf8').includes(`ipcMain.handle('${channel}'`), `${channel} handled`);
  }
  assert.match(fs.readFileSync(path.join(root, 'THIRD_PARTY_NOTICES.md'), 'utf8'), /Fonts that come with the app/);
});
