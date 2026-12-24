// A person's own themes, kept once for every Recon Towers app: one file each in app-link's themes/ folder
// (docs/app-link.md, "Shared themes"; the format is RT Press's). Anything running as this person can write there, so
// each file is read as a stranger's: one that doesn't fit is passed over, and never deleted or written over.
const fs = require('fs');
const path = require('path');
const { cleanFont } = require('./settings');
const { cleanName } = require('./app-link');

const KIND = 'recon-towers-theme';
const COLOURS = ['accent', 'panel', 'background'];
const FONTS = ['bodyFont', 'headingFont', 'codeFont'];
const MAX_BYTES = 4096;
const MAX_THEMES = 100;
const ID = /^[a-z0-9-]{1,64}$/;
const HEX = /^#[0-9a-f]{6}$/i;

const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** A panel has to carry words: 6.5:1 against white, or 5.3:1 against black, whichever reads better. */
function carriesWords(panel) {
  const white = contrast(panel, '#ffffff');
  const black = contrast(panel, '#000000');
  return white >= black ? white >= 6.5 : black >= 5.3;
}

/** The theme in a file's contents, or null if it doesn't fit the format. */
function readTheme(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data) || data.kind !== KIND || data.format !== 1) return null;
  if (Object.keys(data).some((k) => !['kind', 'format', 'name', ...COLOURS, ...FONTS].includes(k))) return null;
  const name = typeof data.name === 'string' ? cleanName(data.name) : '';
  if (!name) return null;
  const theme = { name };
  for (const k of COLOURS) {
    if (data[k] === undefined) continue;
    if (typeof data[k] !== 'string' || !HEX.test(data[k])) return null;
    theme[k] = data[k].toLowerCase();
  }
  for (const k of FONTS) {
    if (data[k] === undefined) continue;
    if (!data[k] || cleanFont(data[k]) !== data[k]) return null;
    theme[k] = data[k];
  }
  if (Object.keys(theme).length === 1 || (theme.panel && !carriesWords(theme.panel))) return null;
  return theme;
}

function readFile(file) {
  try {
    const stat = fs.lstatSync(file);
    return stat.isFile() && stat.size <= MAX_BYTES ? readTheme(JSON.parse(fs.readFileSync(file, 'utf8'))) : null;
  } catch { return null; }
}

/** Every theme that fits, by name. */
function list(folder) {
  let names = [];
  try { names = fs.readdirSync(folder); } catch { return []; }
  return names
    .filter((n) => n.endsWith('.json') && ID.test(n.slice(0, -5)))
    .slice(0, MAX_THEMES)
    .map((n) => { const theme = readFile(path.join(folder, n)); return theme && { id: n.slice(0, -5), ...theme }; })
    .filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Keep the colours and fonts of a custom theme under a name. The same name replaces its own file; a new name never writes
 * over any file, whether it's a theme or not.
 * @returns {{ saved: object, leftOut: string[] } | { error: 'name' | 'empty' | 'failed' }}
 */
function save(folder, name, brand = {}) {
  const shown = typeof name === 'string' ? cleanName(name).slice(0, 60).trim() : '';
  if (!shown) return { error: 'name' };
  const theme = { kind: KIND, format: 1, name: shown };
  const leftOut = [];
  for (const k of COLOURS) if (typeof brand[k] === 'string' && HEX.test(brand[k])) theme[k] = brand[k].toLowerCase();
  if (theme.panel && !carriesWords(theme.panel)) { delete theme.panel; leftOut.push('panel'); }
  for (const k of FONTS) if (cleanFont(brand[k])) theme[k] = cleanFont(brand[k]);
  if (Object.keys(theme).length === 3) return { error: 'empty' };
  try {
    fs.mkdirSync(folder, { recursive: true });
    let id = list(folder).find((t) => t.name.toLowerCase() === shown.toLowerCase())?.id;
    if (!id) {
      const base = shown.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 56) || 'theme';
      id = base;
      for (let n = 2; fs.existsSync(path.join(folder, `${id}.json`)); n += 1) id = `${base}-${n}`;
    }
    const file = path.join(folder, `${id}.json`);
    const next = `${file}.tmp`;
    fs.writeFileSync(next, `${JSON.stringify(theme, null, 2)}\n`);
    fs.renameSync(next, file);
    const { kind, format, ...values } = theme;
    return { saved: { id, ...values }, leftOut };
  } catch { return { error: 'failed' }; }
}

module.exports = { list, save, readTheme, carriesWords };
