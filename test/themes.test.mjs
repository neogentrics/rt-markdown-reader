// The themes the app offers come from the shared list (recon-theme's themes.json), not from a list written in the code.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const themes = require('../src/main/themes.js');
const { sanitize, Settings } = require('../src/main/settings.js');
const list = JSON.parse(fs.readFileSync(new URL('../src/renderer/shared/theme/themes.json', import.meta.url), 'utf8'));
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('themes: every theme in the shared list is a choice, in the list’s order, and every set of colours has a light and a dark one', () => {
  assert.deepEqual(themes.THEMES.map((t) => t.id), list.themes.map((t) => t.id));
  for (const f of themes.FAMILIES) {
    assert.equal(themes.byId.get(f.light)?.tone, 'light', f.id);
    assert.equal(themes.byId.get(f.dark)?.tone, 'dark', f.id);
    assert.equal(themes.inTone(f.light, 'dark'), f.dark);
    assert.equal(themes.inTone(f.dark, 'light'), f.light);
  }
  assert.ok(themes.THEMES.length >= 26);
  assert.deepEqual(themes.GROUPS.map((g) => g.id), list.groups.map((g) => g.id));
  assert.equal(themes.GROUPS.flatMap((g) => g.themes).length, themes.THEMES.length, 'every theme is in a group');
});

test('themes: a saved name is moved to its theme, an unknown one is refused, and the tone comes from the list', () => {
  assert.equal(themes.resolve('cyber'), 'cyber');
  assert.equal(themes.resolve('colorblind-blue-orange'), 'colour-blind-blue-orange');
  assert.equal(themes.resolve('blueOrange'), 'blue-orange');
  for (const bad of ['', 'nope', null, undefined, 4, '__proto__', 'constructor']) assert.equal(themes.resolve(bad), null, String(bad));
  assert.equal(themes.toneOf('contrast'), 'dark');
  assert.equal(themes.toneOf('aero'), 'light');
  assert.equal(themes.toneOf('evergreen'), 'dark');
  assert.equal(themes.toneOf('light'), 'light');
  assert.equal(themes.labelOf(themes.byId.get('light')), 'Recon (light)');
  assert.equal(themes.inTone('addon:ocean-pack:deep', 'dark'), 'addon:ocean-pack:deep');
  assert.deepEqual(themes.replaced('dusk'), { from: 'Dusk', to: 'Plum' });
  assert.equal(themes.resolve('dusk'), 'plum');
  for (const kept of ['light', 'sepia', 'system', 'nope', undefined]) assert.equal(themes.replaced(kept), null, String(kept));
});

test('themes: the settings keep any listed theme, Auto and an add-on’s theme, and fall back for anything else', () => {
  for (const id of themes.THEMES.map((t) => t.id)) assert.equal(sanitize({ theme: id }).theme, id, id);
  assert.equal(sanitize({ theme: 'colorblind-cyan-magenta' }).theme, 'colour-blind-cyan-magenta');
  // Follow System, as it was saved before the colours and light or dark were chosen apart.
  assert.deepEqual([sanitize({ theme: 'system' }).theme, sanitize({ theme: 'system' }).mode], ['light', 'auto']);
  assert.equal(sanitize({ theme: 'forest' }).mode, 'dark', 'a saved theme keeps the version it had');
  assert.equal(sanitize({ theme: 'forest', mode: 'auto' }).mode, 'auto');
  assert.equal(sanitize({ theme: 'forest', mode: 'light' }).mode, 'dark', 'the mode never disagrees with the theme');
  assert.equal(sanitize({ theme: 'addon:ocean-pack:deep' }).theme, 'addon:ocean-pack:deep');
  assert.deepEqual([sanitize({ theme: 'neon' }).theme, sanitize({ theme: 'neon' }).mode], ['light', 'auto']);
});

test('themes: choosing a theme turns Auto off, and Light or Dark keeps the colours', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'theme-mode-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ theme: 'dusk' }));
  const settings = new Settings(dir);
  t.after(() => settings.flush());
  assert.deepEqual([settings.get().theme, settings.get().mode], ['plum', 'dark']);
  assert.deepEqual(settings.takeReplaced(), { from: 'Dusk', to: 'Plum' });
  assert.equal(settings.takeReplaced(), null, 'said once');
  assert.equal(settings.update({ mode: 'light' }).theme, 'plum-light');
  assert.equal(settings.update({ mode: 'auto' }).theme, 'plum-light', 'Auto keeps the colours');
  assert.equal(settings.update({ fontScale: 1.2 }).mode, 'auto');
  assert.equal(settings.update({ theme: 'forest' }).mode, 'dark');
  assert.equal(settings.update({ theme: 'system' }).mode, 'auto');
  settings.flush();
  assert.equal(new Settings(dir).takeReplaced(), null, 'the new name was saved');
});

test('themes: no other list of themes is written in the code, and the packaged app carries the shared list', () => {
  for (const file of ['src/main/settings.js', 'src/main/main.js', 'src/main/publish.js', 'src/renderer/app.js', 'src/renderer/theme-picker.js']) {
    assert.ok(!/['"]forest['"]\s*,\s*['"]dusk['"]/.test(read(file)), `${file} lists themes`);
  }
  assert.ok(JSON.parse(read('package.json')).build.files.includes('src/renderer/shared/theme/themes.json'));
});
