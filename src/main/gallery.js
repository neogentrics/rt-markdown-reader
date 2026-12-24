'use strict';
// The add-on gallery (3.24): a list of add-ons kept in the Reader's own repository (gallery/). Nothing is
// read from it until the reader opens the gallery. A download has to be the size and have the SHA-256 the
// list gives, and then goes through the same checks and the same approval as a package opened from a file.
const crypto = require('node:crypto');
const { ID_RE } = require('./addons');

const CATALOGUE = 'https://raw.githubusercontent.com/neogentrics/rt-markdown-reader/main/gallery/catalogue.json';
const MAX_LIST = 256 * 1024;
const MAX_PACKAGE = 4 * 1024 * 1024;
const FILE_RE = /^packages\/[a-z0-9][a-z0-9.-]{0,80}\.nmraddon$/;
const VERSION_RE = /^\d+(\.\d+){0,3}(-[a-z0-9.]+)?$/i;

const UNREACHABLE = 'The gallery couldn’t be reached. Check your connection and try again.';
const BAD_LIST = 'The gallery’s list can’t be read. Update the Reader, or try again later.';
const BAD_DOWNLOAD = 'That download didn’t match the gallery’s list, so it wasn’t installed.';

/** The address to read: the real one, or a test's own server on this computer. */
function catalogueUrl(env = process.env) {
  const local = env.NMR_GALLERY_URL;
  return local && /^http:\/\/127\.0\.0\.1:\d+\//.test(local) ? local : CATALOGUE;
}

const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** The list's entries that are complete and safe to offer; anything else in it is left out. */
function parseCatalogue(source) {
  let data;
  try { data = JSON.parse(source); } catch { return { error: BAD_LIST }; }
  if (!data || data.format !== 1 || !Array.isArray(data.addons)) return { error: BAD_LIST };
  const addons = [];
  for (const a of data.addons.slice(0, 200)) {
    if (!a || !ID_RE.test(a.id) || !VERSION_RE.test(a.version) || !FILE_RE.test(a.file) || !/^[0-9a-f]{64}$/.test(a.sha256)
      || !Number.isInteger(a.size) || a.size < 1 || a.size > MAX_PACKAGE || !text(a.name, 60) || addons.some((x) => x.id === a.id)) continue;
    addons.push({ id: a.id, name: text(a.name, 60), version: a.version, author: text(a.author, 80), description: text(a.description, 300), file: a.file, sha256: a.sha256, size: a.size });
  }
  return { addons };
}

/** Negative, zero or positive: is version `a` older than, the same as or newer than `b`? */
function compareVersions(a, b) {
  const parts = (v) => String(v).split('-')[0].split('.').map(Number);
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < 4; i += 1) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return (String(b).includes('-') ? 1 : 0) - (String(a).includes('-') ? 1 : 0);     // 1.0.0-beta is before 1.0.0
}

/** What the gallery offers for this entry: 'new', 'update' or 'installed'. */
const status = (entry, installedVersion) => (!installedVersion ? 'new' : compareVersions(entry.version, installedVersion) > 0 ? 'update' : 'installed');

async function download(fetch, url, max) {
  const res = await fetch(url, { redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const chunks = [];
  let total = 0;
  for await (const chunk of res.body) {
    total += chunk.length;
    if (total > max) throw new Error('too large');
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

/** { addons } or { error }. */
async function readGallery(fetch, url = catalogueUrl()) {
  let bytes;
  try { bytes = await download(fetch, url, MAX_LIST); } catch { return { error: UNREACHABLE }; }
  return parseCatalogue(bytes.toString('utf8'));
}

/** The package for one entry: { bytes } or { error }. */
async function fetchPackage(fetch, entry, url = catalogueUrl()) {
  let bytes;
  try { bytes = await download(fetch, new URL(entry.file, url).href, MAX_PACKAGE); } catch { return { error: UNREACHABLE }; }
  const same = bytes.length === entry.size && crypto.createHash('sha256').update(bytes).digest('hex') === entry.sha256;
  return same ? { bytes } : { error: BAD_DOWNLOAD };
}

module.exports = { CATALOGUE, catalogueUrl, parseCatalogue, compareVersions, status, readGallery, fetchPackage, UNREACHABLE, BAD_LIST, BAD_DOWNLOAD };
