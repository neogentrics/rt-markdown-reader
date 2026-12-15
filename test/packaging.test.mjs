// An installed copy only has the packages listed in "dependencies". The app runs from source in every other test, where the
// development packages are there too, so a missing one shows up only after release (3.17.0 could not start: issue #84).
// This follows every require the main process and the preload make from the source files.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, builtinModules } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
// Bundled into dist/ with their packages inside (scripts/build-renderer.mjs); the installed app never loads the source.
const BUNDLED = ['src/main/export-tools.js', 'src/main/core/read-aloud/voice-worker.js', 'src/main/dictate-worker.js', 'src/main/smart-worker.js'];
const REQUIRE = /(?:\brequire(?:\.resolve)?|\bimport)\(\s*['"]([^'"]+)['"]\s*\)/g;

function walk(entries) {
  const seen = new Set();
  const packages = new Map();
  const queue = entries.map((e) => join(root, e));
  while (queue.length) {
    const file = queue.pop();
    const name = relative(root, file).replaceAll('\\', '/');
    if (seen.has(name) || BUNDLED.includes(name) || !/\.[cm]?js$/.test(file)) continue;
    seen.add(name);
    const code = readFileSync(file, 'utf8').replace(/^\s*(\/\/|\*|\/\*).*$/gm, '');
    for (const [, spec] of code.matchAll(REQUIRE)) {
      if (spec.startsWith('.')) queue.push(createRequire(file).resolve(spec));
      else if (spec !== 'electron' && !spec.startsWith('node:') && !builtinModules.includes(spec)) {
        packages.set(spec.split('/').slice(0, spec.startsWith('@') ? 2 : 1).join('/'), name);
      }
    }
  }
  return { seen, packages };
}

test('every package the installed app loads is in "dependencies"', () => {
  const { seen, packages } = walk(['src/main/main.js', 'src/main/preload.js']);
  assert.ok(seen.has('src/main/site-run.js'), 'the walk follows main.js into its files');
  const missing = [...packages].filter(([p]) => !pkg.dependencies[p]).map(([p, from]) => `${p} (required by ${from})`);
  assert.deepEqual(missing, []);
});
