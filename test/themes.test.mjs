// The themes the app offers come from the shared list (recon-theme's themes.json), not from a list written in the code.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
const themes = require('../src/main/themes.js');
const { sanitize } = require('../src/main/settings.js');
const list = JSON.parse(fs.readFileSync(new URL('../src/renderer/shared/theme/themes.json', import.meta.url), 'utf8'));
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('themes: every theme in the shared list is a choice, in the list’s order, and the ten the app had are first', () => {
  assert.deepEqual(themes.THEMES.map((t) => t.id), list.themes.map((t) => t.id));
  assert.deepEqual(themes.THEMES.slice(0, 10).map((t) => t.id), ['light', 'sepia', 'mist', 'dark', 'forest', 'dusk', 'blue', 'red', 'yellow', 'contrast']);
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
  assert.equal(themes.labelOf(themes.byId.get('light')), 'Paper (light)');
  assert.equal(themes.labelOf(themes.byId.get('cyber')), 'Cyber');
});

test('themes: the settings keep any listed theme, Auto and an add-on’s theme, and fall back for anything else', () => {
  for (const id of themes.THEMES.map((t) => t.id)) assert.equal(sanitize({ theme: id }).theme, id, id);
  assert.equal(sanitize({ theme: 'colorblind-cyan-magenta' }).theme, 'colour-blind-cyan-magenta');
  assert.equal(sanitize({ theme: 'system' }).theme, 'system');
  assert.equal(sanitize({ theme: 'addon:ocean-pack:deep' }).theme, 'addon:ocean-pack:deep');
  assert.equal(sanitize({ theme: 'neon' }).theme, 'system');
});

test('themes: no other list of themes is written in the code, and the packaged app carries the shared list', () => {
  for (const file of ['src/main/settings.js', 'src/main/main.js', 'src/main/publish.js', 'src/renderer/app.js', 'src/renderer/theme-picker.js']) {
    assert.ok(!/['"]forest['"]\s*,\s*['"]dusk['"]/.test(read(file)), `${file} lists themes`);
  }
  assert.ok(JSON.parse(read('package.json')).build.files.includes('src/renderer/shared/theme/themes.json'));
});
