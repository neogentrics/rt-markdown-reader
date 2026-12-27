'use strict';
// JSON settings store kept in the per-user app-data folder
// (Windows: %APPDATA%\RT Markdown Reader\settings.json, or Neo Markdown Reader for anyone who used the app under that name).
const automations = require('./automations');
const { cleanServers } = require('./servers');
const fs = require('node:fs');
const { cleanAiSettings } = require('./ai-providers');
const { DEFAULT_READING, cleanReading } = require('./core/read-aloud/voice-tone');
const { DEFAULT_TOOLBAR, cleanToolbar } = require('./toolbar-tools');
const { VERSION } = require('./core/whats-new-notes/notes');
const path = require('node:path');

const DEFAULTS = Object.freeze({
  theme: 'light',         // the id of a theme in the shared list (themes.json), or an add-on's
  mode: 'auto',           // light, dark, or auto (what the computer uses): which of the theme's two versions shows
  font: 'sans',           // one of FONTS
  surface: 'solid',       // one of LOOKS
  layout: 'classic',      // or 'ribbon'; Classic stays the default until the owner has tried the ribbon
  ribbon: 'full',         // how much of the ribbon shows: full, minimised or hidden
  crystal: false,         // Crystal's blue version, with the Crystal look
  toolbar: DEFAULT_TOOLBAR,   // the buttons on the right: their order, the hidden ones, small, names beside icons (3.14)
  colorSafe: false,       // colours that stay apart with colour blindness
  fontScale: 1,           // 0.7 – 1.8
  pageWidth: 'normal',    // narrow | normal | wide | full
  showToc: true,
  scrollTogether: true,   // Edit view: the typing side and the reading side scroll level with each other (3.16.2)
  suggestMarks: true,     // Edit view: what a mark does, as it is typed (#, ==, *, [)
  suggestWords: true,     // Edit view: finish the word being typed, from the document's words and an English dictionary
  showMenuBar: true,      // Windows/Linux: always-visible menu bar (false = press Alt)
  restoreSession: true,   // reopen last windows/tabs on launch
  gitMarks: true,         // mark changed files in a folder that is a Git repository (3.16)
  recent: [],             // most-recent-first absolute paths
  positions: {},          // path -> scroll ratio (0..1), remembered reading positions
  session: [],            // [{ bounds, tabs: [{ path, scroll }], active }]
  editGrants: { files: [], folders: [] },   // "Always allow editing" choices; "Just this time" is never saved
  bookmarks: [],          // starred files (shown in the Files panel and Quick Open)
  recentFolders: [],      // most-recent-first folders opened with File > Open Folder
  siteChoices: {},        // last choices when publishing a folder as a website (3.17), by folder; never synced
  exportOptions: null,    // last choices in the PDF designer (see EXPORT_DEFAULTS)
  claudeConnector: false, // the Claude connector (3.4): off until you turn it on
  appLink: false,         // App Link (3.6): off until you turn it on
  shareLook: true,        // change theme, look and colour-safe together with linked apps
  tutorial: 'todo',       // todo | done — shown when the app starts until it's finished or declined, including after updating from an older version
  tutorialStep: 0,        // where to resume
  ai: null,               // AI assist: { enabled, provider, models, quick, localUrl } — off by default; API keys are stored separately, encrypted
  runCode: 'ask',         // ask | off — running code blocks (always asks before each run)
  brand: null,            // custom theme: accent, panel and background colours, fonts, brand stylesheet (see BRAND_DEFAULTS)
  shortcuts: {},          // your own keyboard shortcuts: menu command id -> accelerator ('' = none)
  wikiLinks: 'wiki',      // wiki | markdown — what the editor inserts when you pick a document after [[
  automations: [],        // your webhooks as commands (3.7); any secrets are kept apart, encrypted
  n8nUrl: '',             // your n8n server, for listing workflows by name
  servers: [],            // your home servers (3.9); passwords and keys are kept apart, encrypted
  serverFolders: [],      // folders on those servers, with where this computer keeps its copy
  inbound: false,         // let workflows open documents (3.7): off until you turn it on
  inboundNetwork: false,  // ...from other computers on your network as well
  smartSearch: false,     // search by meaning (3.6): off until you turn it on; never synced
  citeStyle: 'apa',       // apa | mla | chicago | ieee | harvard — unless a document sets its own
  citeLibrary: '',        // your sources: a .bib or .json file, or 'zotero'; never synced
  readAloud: { rate: 1, voice: '', ...DEFAULT_READING },   // + pace, quality, warmth and breathing for the natural voices (3.12)
  speakBar: null,         // where the read-aloud bar was left: { x, y }, each 0–1 of the room it has
  audioOutput: '',        // the device natural voices play through ('' = the computer's default); never synced
  audioInput: '',         // the microphone for dictation ('' = the computer's default); never synced
  language: 'system',     // system | en | es | fr | de — the app's menus and dialogs
  addonsOff: [],          // ids of installed add-ons that are switched off   // read aloud: speed (0.5–2) and the chosen voice's name ('' = the system's default)
  windowBounds: null,
  seenVersion: '',        // the version whose What's new is dealt with; only the app writes it; never synced
});

const EXPORT_DEFAULTS = Object.freeze({
  paper: 'auto',          // auto (Letter in the US & Canada, A4 elsewhere) | letter | a4 | legal | a5
  margins: 'normal',      // narrow | normal | wide
  cover: true,            // title page from the front matter
  contents: true,         // table-of-contents page with page numbers
  header: true,           // document title at the top of each page
  pageNumbers: true,      // "3 / 12" at the bottom of each page
  chapterBreaks: false,   // start every top-level heading on a new page
  colors: 'paper',        // paper (always light) | theme (the theme you read in)
});
const EXPORT_CHOICES = { paper: ['auto', 'letter', 'a4', 'legal', 'a5'], margins: ['narrow', 'normal', 'wide'], colors: ['paper', 'theme'] };

const BRAND_DEFAULTS = Object.freeze({ accent: '', panel: '', background: '', bodyFont: '', headingFont: '', codeFont: '', stylesheet: '' });

const themes = require('./themes');
// The two the app has always had, then fonts by name. FONT_NAMES also sets the font of Word and PowerPoint exports.
const FONT_NAMES = Object.freeze({ times: 'Times New Roman', georgia: 'Georgia', century: 'Century Schoolbook', garamond: 'Garamond', palatino: 'Palatino Linotype', cambria: 'Cambria', arial: 'Arial', calibri: 'Calibri', verdana: 'Verdana', tahoma: 'Tahoma', gothic: 'Century Gothic', trebuchet: 'Trebuchet MS', courier: 'Courier New' });
const FONTS = ['sans', 'serif', ...Object.keys(FONT_NAMES)];
// What the reading typeface can be: the app's own list above, 'mono', 'theme' (whatever the theme sets), the families that come with
// the shared theme (recon-theme's fonts.json), and a font the person added (user:<its file name>, kept in the app's data folder).
const FAMILY_IDS = require('../renderer/shared/theme/fonts.json').families.map((f) => f.id);
const READING_FONTS = Object.freeze([...FONTS, 'mono', 'theme', ...FAMILY_IDS]);
const USER_FONT = /^user:[\p{L}\p{N}][\p{L}\p{N} .]{0,70}\.(woff2|woff|ttf|otf)$/u;
// The looks recon-theme has (v0.6.0), in the order the pickers show them.
const LOOKS = ['solid', 'metallic', 'glass', 'crystal', 'neon', 'matte', 'retro', 'holographic', 'carbon'];
const WIDTHS = ['narrow', 'normal', 'wide', 'full'];
const MAX_RECENT = 15;
const MAX_POSITIONS = 200;
const MAX_SESSION_WINDOWS = 12;
const MAX_TABS = 60;

const isPath = (p) => typeof p === 'string' && p.length > 0 && p.length < 4096;
const ratio = (n) => (Number.isFinite(n) ? Math.min(1, Math.max(0, Math.round(n * 1000) / 1000)) : 0);

function cleanBounds(b) {
  if (!b || !['x', 'y', 'width', 'height'].every((k) => Number.isFinite(b[k]))) return null;
  return { x: b.x, y: b.y, width: b.width, height: b.height, maximized: !!b.maximized };
}

function cleanSession(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, MAX_SESSION_WINDOWS).map((w) => {
    const tabs = (Array.isArray(w?.tabs) ? w.tabs : []).filter((t) => isPath(t?.path)).slice(0, MAX_TABS)
      .map((t) => ({ path: t.path, scroll: ratio(t.scroll) }));
    const active = Number.isInteger(w?.active) && w.active >= 0 && w.active < tabs.length ? w.active : 0;
    return { bounds: cleanBounds(w?.bounds), tabs, active, folder: isPath(w?.folder) ? w.folder : null };
  }).filter((w) => w.tabs.length || w.folder);
}

function cleanPositions(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
  const entries = Object.entries(obj).filter(([k, v]) => isPath(k) && Number.isFinite(v));
  return Object.fromEntries(entries.slice(-MAX_POSITIONS).map(([k, v]) => [k, ratio(v)]));
}

function cleanGrants(g) {
  const list = (v) => [...new Set((Array.isArray(v) ? v : []).filter(isPath))].slice(0, 500);
  return { files: list(g?.files), folders: list(g?.folders) };
}

function cleanExportOptions(o) {
  const out = { ...EXPORT_DEFAULTS };
  if (!o || typeof o !== 'object') return out;
  for (const [k, list] of Object.entries(EXPORT_CHOICES)) if (list.includes(o[k])) out[k] = o[k];
  for (const k of ['cover', 'contents', 'header', 'pageNumbers', 'chapterBreaks']) if (typeof o[k] === 'boolean') out[k] = o[k];
  return out;
}

/** A font family name safe to put in CSS: letters, digits, spaces and a few punctuation marks. */
function cleanFont(v) {
  if (typeof v !== 'string') return '';
  return v.replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 60);
}

/** What the "publish a folder as a website" dialog remembers for each folder: its name, theme, place, and two switches. */
function cleanSiteChoices(input) {
  const out = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out;
  for (const [root, c] of Object.entries(input).slice(0, 50)) {
    if (!isPath(root) || !c || typeof c !== 'object') continue;
    out[root] = {
      name: typeof c.name === 'string' ? c.name.slice(0, 200) : '',
      theme: typeof c.theme === 'string' && /^[a-z0-9:-]{1,80}$/.test(c.theme) ? c.theme : '',
      out: isPath(c.out) ? c.out : '',
      zip: c.zip === true,
      footer: c.footer !== false,
    };
  }
  return out;
}

function cleanBrand(b) {
  const out = { ...BRAND_DEFAULTS };
  if (!b || typeof b !== 'object') return out;
  for (const k of ['accent', 'panel', 'background']) if (typeof b[k] === 'string' && /^#[0-9a-f]{6}$/i.test(b[k])) out[k] = b[k].toLowerCase();
  for (const k of ['bodyFont', 'headingFont', 'codeFont']) out[k] = cleanFont(b[k]);
  if (isPath(b.stylesheet) && /\.css$/i.test(b.stylesheet)) out.stylesheet = b.stylesheet;
  return out;
}

const MODIFIERS = new Set(['CmdOrCtrl', 'CommandOrControl', 'Ctrl', 'Control', 'Cmd', 'Command', 'Alt', 'Option', 'AltGr', 'Shift', 'Super', 'Meta']);
const NAMED_KEYS = new Set(['Plus', 'Space', 'Tab', 'Backspace', 'Delete', 'Insert', 'Return', 'Enter', 'Up', 'Down', 'Left', 'Right', 'Home', 'End', 'PageUp', 'PageDown', 'Escape', 'Esc']);

/** A valid Electron accelerator ("CmdOrCtrl+Shift+K"), or null. A shortcut needs a modifier unless it's a function key. */
function cleanAccelerator(v) {
  if (typeof v !== 'string' || v.length > 40) return null;
  const parts = v.split('+');
  if (v.endsWith('++')) { parts.splice(-2, 2, '+'); }
  const key = parts.pop();
  if (!parts.every((p) => MODIFIERS.has(p)) || new Set(parts).size !== parts.length) return null;
  const fn = /^F([1-9]|1\d|2[0-4])$/.test(key);
  const ok = fn || NAMED_KEYS.has(key) || /^[A-Z0-9]$/.test(key) || /^[`~!@#$%^&*()_\-=+[\]{}\\|;:'",<.>/?]$/.test(key);
  if (!ok || (!fn && !parts.length)) return null;
  return [...parts, key].join('+');
}

function cleanShortcuts(o) {
  const out = {};
  if (!o || typeof o !== 'object' || Array.isArray(o)) return out;
  for (const [id, acc] of Object.entries(o).slice(0, 300)) {
    if (!/^[a-z0-9-]{1,48}$/.test(id)) continue;
    if (acc === '') out[id] = '';
    else { const a = cleanAccelerator(acc); if (a) out[id] = a; }
  }
  return out;
}

function sanitize(input) {
  const s = { ...DEFAULTS, recent: [], positions: {}, session: [], editGrants: { files: [], folders: [] }, bookmarks: [], recentFolders: [] };
  s.exportOptions = cleanExportOptions(null);
  s.brand = cleanBrand(null);
  s.shortcuts = {};
  s.ai = cleanAiSettings(null);
  if (!input || typeof input !== 'object') return s;
  // "system" is how Follow System was saved before the colours and light or dark were chosen apart.
  if (input.theme === 'system' || input.theme === 'auto') s.mode = 'auto';
  else if (/^addon:[a-z0-9][a-z0-9-]{1,39}:[a-z0-9][a-z0-9-]{1,39}$/.test(input.theme || '')) { s.theme = input.theme; s.mode = ''; }
  else if (themes.resolve(input.theme)) {
    s.theme = themes.resolve(input.theme);
    s.mode = input.mode === 'auto' ? 'auto' : themes.toneOf(s.theme);
  }
  if (READING_FONTS.includes(input.font) || (typeof input.font === 'string' && USER_FONT.test(input.font))) s.font = input.font;
  if (LOOKS.includes(input.surface)) s.surface = input.surface;
  if (['classic', 'ribbon'].includes(input.layout)) s.layout = input.layout;
  if (['full', 'minimised', 'hidden'].includes(input.ribbon)) s.ribbon = input.ribbon;
  s.toolbar = cleanToolbar(input.toolbar);
  if (WIDTHS.includes(input.pageWidth)) s.pageWidth = input.pageWidth;
  for (const k of ['showToc', 'scrollTogether', 'suggestMarks', 'suggestWords', 'showMenuBar', 'restoreSession', 'claudeConnector', 'appLink', 'shareLook', 'colorSafe', 'gitMarks', 'crystal']) if (typeof input[k] === 'boolean') s[k] = input[k];
  const scale = Number(input.fontScale);
  if (Number.isFinite(scale)) s.fontScale = Math.min(1.8, Math.max(0.7, Math.round(scale * 100) / 100));
  if (Array.isArray(input.recent)) s.recent = input.recent.filter(isPath).slice(0, MAX_RECENT);
  s.positions = cleanPositions(input.positions);
  s.session = cleanSession(input.session);
  s.editGrants = cleanGrants(input.editGrants);
  if (Array.isArray(input.bookmarks)) s.bookmarks = [...new Set(input.bookmarks.filter(isPath))].slice(0, 300);
  if (Array.isArray(input.recentFolders)) s.recentFolders = [...new Set(input.recentFolders.filter(isPath))].slice(0, 10);
  if (['ask', 'off'].includes(input.runCode)) s.runCode = input.runCode;
  if (['todo', 'done'].includes(input.tutorial)) s.tutorial = input.tutorial;
  if (typeof input.seenVersion === 'string' && input.seenVersion.length <= 40 && VERSION.test(input.seenVersion)) s.seenVersion = input.seenVersion;
  if (Number.isInteger(input.tutorialStep) && input.tutorialStep >= 0 && input.tutorialStep < 100) s.tutorialStep = input.tutorialStep;
  if (['wiki', 'markdown'].includes(input.wikiLinks)) s.wikiLinks = input.wikiLinks;
  if (['apa', 'mla', 'chicago', 'ieee', 'harvard'].includes(input.citeStyle)) s.citeStyle = input.citeStyle;
  if (typeof input.smartSearch === 'boolean') s.smartSearch = input.smartSearch;
  s.automations = automations.cleanActions(input.automations);
  s.servers = cleanServers(input.servers);
  s.serverFolders = (Array.isArray(input.serverFolders) ? input.serverFolders : [])
    .filter((f) => f && typeof f.server === 'string' && typeof f.remote === 'string' && typeof f.root === 'string' && f.root.length <= 4096 && f.remote.length <= 4096)
    .map((f) => ({ server: f.server, remote: f.remote, root: f.root })).slice(0, 100);
  if (typeof input.n8nUrl === 'string') s.n8nUrl = automations.n8nBase(input.n8nUrl);
  if (typeof input.inbound === 'boolean') s.inbound = input.inbound;
  if (typeof input.inboundNetwork === 'boolean') s.inboundNetwork = input.inboundNetwork;
  if (typeof input.citeLibrary === 'string' && input.citeLibrary.length <= 4096) s.citeLibrary = input.citeLibrary;
  if (['system', 'en', 'es', 'fr', 'de'].includes(input.language)) s.language = input.language;
  if (Array.isArray(input.addonsOff)) s.addonsOff = [...new Set(input.addonsOff.filter((x) => typeof x === 'string' && /^[a-z0-9][a-z0-9-]{1,39}$/.test(x)))].slice(0, 200);
  if (input.readAloud && typeof input.readAloud === 'object') {
    const rate = Number(input.readAloud.rate);
    s.readAloud = {
      rate: Number.isFinite(rate) ? Math.min(2, Math.max(0.5, Math.round(rate * 100) / 100)) : 1,
      voice: typeof input.readAloud.voice === 'string' ? input.readAloud.voice.slice(0, 200) : '',
      ...cleanReading(input.readAloud),
    };
  }
  const bar = input.speakBar;
  if (bar && [bar.x, bar.y].every((n) => Number.isFinite(n) && n >= 0 && n <= 1)) s.speakBar = { x: bar.x, y: bar.y };
  if (typeof input.audioOutput === 'string') s.audioOutput = input.audioOutput.slice(0, 200);
  if (typeof input.audioInput === 'string') s.audioInput = input.audioInput.slice(0, 200);
  s.ai = cleanAiSettings(input.ai);
  s.exportOptions = cleanExportOptions(input.exportOptions);
  s.siteChoices = cleanSiteChoices(input.siteChoices);
  s.brand = cleanBrand(input.brand);
  s.shortcuts = cleanShortcuts(input.shortcuts);
  s.windowBounds = cleanBounds(input.windowBounds);
  return s;
}

class Settings {
  constructor(dir) {
    this.file = path.join(dir, 'settings.json');
    this.fresh = !fs.existsSync(this.file);   // a first run, not an update (What's new stays shut)
    let saved = null;
    try { saved = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { /* none yet, or unreadable */ }
    this.data = sanitize(saved);
    this._timer = null;
    this.replaced = themes.replaced(saved?.theme);      // said once: the new name is saved straight away
    // AI assist was on with a model on this computer, which is switched off for now: said once.
    this.localOff = saved?.ai?.provider === 'local' && saved.ai.enabled === true && !this.data.ai.enabled;
    if (this.replaced || this.localOff) this.save();
  }
  get() { return structuredClone(this.data); }
  /** The theme that was replaced since the last run, the first time it is asked for. */
  takeReplaced() { const r = this.replaced; this.replaced = null; return r; }
  /** True the first time it is asked after AI assist was switched off for using a model on this computer. */
  takeLocalOff() { const r = this.localOff; this.localOff = false; return r; }
  update(patch) {
    // readAloud has several parts, and each part of a change only names the ones it changes.
    const readAloud = patch.readAloud && typeof patch.readAloud === 'object' ? { ...this.data.readAloud, ...patch.readAloud } : this.data.readAloud;
    const next = { ...this.data, ...patch, readAloud };
    if ('theme' in patch && !('mode' in patch)) delete next.mode;          // choosing one theme turns Auto off
    else if (patch.mode === 'light' || patch.mode === 'dark') next.theme = themes.inTone(next.theme, patch.mode);
    this.data = sanitize(next);
    this.save();
    this.onChange?.();          // sync (3.1) listens for changes made on this computer
    return this.get();
  }
  addRecent(file) {
    const recent = [file, ...this.data.recent.filter((p) => p.toLowerCase() !== file.toLowerCase())];
    return this.update({ recent });
  }
  setPositions(map) {
    // Re-insert updated keys at the end so the oldest positions are the ones trimmed.
    const positions = { ...this.data.positions };
    for (const [k, v] of Object.entries(map)) { delete positions[k]; positions[k] = v; }
    this.update({ positions });
  }
  save() {
    clearTimeout(this._timer);
    this._timer = setTimeout(() => this.flush(), 300);
  }
  flush() {
    clearTimeout(this._timer);
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2));
    } catch { /* non-fatal */ }
  }
}

module.exports = { Settings, sanitize, FONTS, FONT_NAMES, DEFAULTS, EXPORT_DEFAULTS, BRAND_DEFAULTS, LOOKS, cleanExportOptions, cleanBrand, cleanFont, cleanAccelerator, cleanShortcuts };
