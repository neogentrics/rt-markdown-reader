// Packs each add-on folder in samples/addons into gallery/packages and writes gallery/catalogue.json, which
// the app reads from the repository. The same input gives the same bytes (fixed dates and order), so a test
// can tell when the gallery is behind the samples.
//   node scripts/gallery-build.mjs
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** { catalogue, packages: { 'packages/<id>-<version>.nmraddon': bytes } } */
export function buildGallery() {
  const packages = {};
  const addons = [];
  const samples = join(root, 'samples/addons');
  for (const folder of readdirSync(samples).sort()) {
    const read = (name) => readFileSync(join(samples, folder, name));
    const m = JSON.parse(read('addon.json'));
    const scripts = [...(m.codeBlocks ?? []), ...(m.exports ?? [])].map((x) => x.script);
    const files = {};
    for (const name of [...new Set(['addon.json', ...scripts])].sort()) files[name] = [new Uint8Array(read(name)), { mtime: new Date(2000, 0, 1), level: 9 }];
    const bytes = Buffer.from(zipSync(files));
    const file = `packages/${m.id}-${m.version}.nmraddon`;
    packages[file] = bytes;
    addons.push({ id: m.id, name: m.name, version: m.version, author: m.author ?? '', description: m.description ?? '', file, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });
  }
  return { catalogue: `${JSON.stringify({ format: 1, addons }, null, 2)}\n`, packages };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { catalogue, packages } = buildGallery();
  const out = join(root, 'gallery');
  rmSync(join(out, 'packages'), { recursive: true, force: true });
  mkdirSync(join(out, 'packages'), { recursive: true });
  for (const [file, bytes] of Object.entries(packages)) writeFileSync(join(out, file), bytes);
  writeFileSync(join(out, 'catalogue.json'), catalogue);
  console.log(`gallery: ${Object.keys(packages).length} add-on(s)`);
}
