// Shared themes, and the appearance message between linked apps (docs/app-link.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const themes = require('../src/main/shared-themes.js');
const { AppLink, call } = require('../src/main/app-link.js');

const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-themes-'));
const file = (folder, name, data) => fs.writeFileSync(path.join(folder, name), typeof data === 'string' ? data : JSON.stringify(data));
const harbour = { kind: 'recon-towers-theme', format: 1, name: 'Harbour', accent: '#1f6f8b', panel: '#123042', background: '#f4f7f9', bodyFont: 'Literata' };

test('a theme is saved in the shared format and read back', () => {
  const folder = path.join(temp(), 'themes');
  const res = themes.save(folder, 'My Harbour!', { accent: '#1F6F8B', panel: '#123042', background: '', bodyFont: 'Literata', stylesheet: '/x.css' });
  assert.equal(res.saved.id, 'my-harbour');
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(folder, 'my-harbour.json'), 'utf8')), { kind: 'recon-towers-theme', format: 1, name: 'My Harbour!', accent: '#1f6f8b', panel: '#123042', bodyFont: 'Literata' });
  assert.deepEqual(themes.list(folder), [{ id: 'my-harbour', name: 'My Harbour!', accent: '#1f6f8b', panel: '#123042', bodyFont: 'Literata' }]);
});

test('files that don’t fit are passed over and left alone', () => {
  const folder = temp();
  file(folder, 'good.json', harbour);
  file(folder, 'extra.json', { ...harbour, name: 'Extra', script: 'x' });
  file(folder, 'colour.json', { ...harbour, name: 'Colour', accent: 'red; }' });
  file(folder, 'font.json', { ...harbour, name: 'Font', bodyFont: 'a"; }' });
  file(folder, 'grey.json', { ...harbour, name: 'Grey', panel: '#777777' });
  file(folder, 'bare.json', { kind: 'recon-towers-theme', format: 1, name: 'Bare' });
  file(folder, 'big.json', `${JSON.stringify(harbour)}${' '.repeat(5000)}`);
  file(folder, 'broken.json', '{');
  file(folder, 'UPPER.json', harbour);
  assert.deepEqual(themes.list(folder).map((t) => t.id), ['good']);
  assert.equal(fs.readdirSync(folder).length, 9);
});

test('the same name replaces its theme; a new one never writes over a file', () => {
  const folder = temp();
  file(folder, 'harbour.json', 'not a theme');
  assert.equal(themes.save(folder, 'Harbour', { accent: '#111111' }).saved.id, 'harbour-2');
  assert.equal(themes.save(folder, 'harbour', { accent: '#222222' }).saved.id, 'harbour-2');
  assert.equal(fs.readFileSync(path.join(folder, 'harbour.json'), 'utf8'), 'not a theme');
  assert.equal(themes.list(folder)[0].accent, '#222222');
});

test('a panel words can’t be read on is left out, and nothing at all isn’t saved', () => {
  const folder = temp();
  assert.deepEqual(themes.save(folder, 'Grey', { accent: '#111111', panel: '#777777' }).leftOut, ['panel']);
  assert.deepEqual(themes.save(folder, 'None', {}), { error: 'empty' });
  assert.deepEqual(themes.save(folder, '  ', { accent: '#111111' }), { error: 'name' });
});

test('appearance is taken from a linked app only, and sent to linked apps that are running', async () => {
  const shared = temp();
  const data = temp();
  const taken = [];
  const key = 'a'.repeat(64);
  const link = new AppLink({
    folder: shared, dataDir: data, version: '1.0.0', load: () => ({ other: { name: 'Other', key } }), save: () => {},
    ask: async () => false, open: async () => {}, appearance: (look) => { taken.push(look); return true; },
  });
  await link.start();
  const got = [];
  const net = require('node:net');
  const endpoint = process.platform === 'win32' ? '\\\\.\\pipe\\rt-look-test' : path.join(data, 'other.sock');
  const other = net.createServer((sock) => sock.on('data', (chunk) => {
    const req = JSON.parse(String(chunk).split('\n')[0]);
    if (req.method === 'appearance') got.push(req.params);
    sock.write(`${JSON.stringify({ id: req.id, result: req.method === 'hello' ? { protocol: 1 } : { applied: true } })}\n`);
  }));
  await new Promise((resolve) => other.listen(endpoint, resolve));
  file(shared, 'other.json', { protocol: 1, id: 'other', name: 'Other', version: '1.0.0', endpoint });
  try {
    const mine = JSON.parse(fs.readFileSync(path.join(shared, 'rt-markdown-reader.json'), 'utf8')).endpoint;
    await assert.rejects(call(mine, 'appearance', { app: 'other', key: 'b'.repeat(64), colorSafe: true }), { code: 'not_linked' });
    assert.deepEqual(await call(mine, 'appearance', { app: 'other', key, colorSafe: true, more: 1 }), { applied: true });
    assert.equal(taken.length, 1);
    assert.equal(taken[0].colorSafe, true);
    await link.shareAppearance({ theme: 'night', surface: 'glass', crystal: false, colorSafe: true });
    assert.deepEqual(got, [{ app: 'rt-markdown-reader', key, theme: 'night', surface: 'glass', crystal: false, colorSafe: true }]);
  } finally {
    other.close();
    await link.stop();
  }
});
