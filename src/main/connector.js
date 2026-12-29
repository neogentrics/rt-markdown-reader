'use strict';
// The Claude connector (3.4): lets Claude Desktop and Claude Code work with your documents.
//
// Claude starts connector-bridge.js, a small program that speaks MCP over stdin and stdout. The bridge
// talks to the running app here, over a named pipe (a socket on macOS and Linux) that exists only while
// the connector is on. The token that opens it is in a file in this user's app-data folder, and changes
// every time the connector starts.
//
// What Claude can reach: documents open in a tab and documents in an open folder, never anything else,
// and never a password-locked document. It never deletes and never writes over a file: a change to a document's
// words is a suggestion the person accepts in the app; creating, moving, renaming and exporting stay inside the
// open folders (issue 113).
const crypto = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const { isLockedPath, isMarkdownPath } = require('./files');
const places113 = require('./claude-places');
const bookCore = require('./book-core');

/** The export formats Claude can write without a window: the file's ending for each. */
const EXPORTS = Object.freeze({ pdf: 'pdf', docx: 'docx', html: 'html', txt: 'txt', epub: 'epub', slides: 'pdf', pptx: 'pptx' });

/**
 * The app's commands Claude may start: each opens its window or does its job in front of the person. Left out on purpose:
 * settings and keys, editing permissions, password protection, add-ons, running code, removing downloads and quitting.
 */
const COMMANDS = Object.freeze(['new-doc', 'new-window', 'open', 'open-folder', 'daily-note', 'close-folder', 'close-tab', 'save', 'save-as', 'reload', 'reveal', 'copy-path',
  'send-linked', 'send-story', 'send-blog', 'send-discord', 'sent-list', 'import-docx', 'export-pdf', 'export-site', 'export-audio', 'book',
  'template-meeting', 'template-readme', 'template-checklist', 'template-report', 'check-links',
  'compare-tabs', 'move-tab-to-window', 'close-other-tabs', 'close-tabs-right', 'toggle-outline', 'panel-history-view', 'about', 'ai-guide',
  'notion-bring', 'notion-send', 'notion-compare', 'notion-open', 'server-open', 'server-publish', 'server-publish-folder', 'print',
  'toggle-edit', 'copy-rich', 'search', 'find', 'find-next', 'find-prev', 'find-in-folder', 'replace-in-folder', 'highlight', 'bookmark', 'edit-table', 'citations', 'dictate',
  'compare-saved', 'compare-file', 'panel-history', 'ai-summarize', 'ai-explain', 'ai-report', 'ai-cards', 'ai-folder', 'ai-proofread', 'ai-rewrite', 'ai-shorten', 'ai-translate',
  'read-aloud', 'present', 'study', 'focus-mode', 'split-toggle', 'split-link', 'writing', 'never-write', 'pronunciation', 'panel-outline', 'panel-files', 'panel-highlights', 'panel-tasks',
  'link-map', 'fold-all', 'unfold-all', 'quick-open', 'back', 'next-tab', 'prev-tab', 'reopen-closed-tab', 'duplicate-tab', 'open-side', 'text-larger', 'text-smaller', 'text-reset',
  'automations', 'open-backups', 'help-center', 'tutorial', 'whats-new', 'shortcuts', 'command-palette', 'showcase', 'apps', 'check-updates']);

const INFO_FILE = 'connector.json';
const MAX_LINE = 8 * 1024 * 1024;
const MAX_TEXT = 1_000_000;
const MAX_LISTED = 500;
const SERVER_NAME = 'rt-markdown-reader';

/** A problem to report to Claude in plain words, as opposed to a bug. */
class ToolError extends Error {}

/** Where the bridge finds the app: a named pipe on Windows, a socket file elsewhere. */
function endpointFor(dir, platform = process.platform) {
  if (platform !== 'win32') return path.join(dir, 'connector.sock');
  return `\\\\.\\pipe\\neo-markdown-reader-${crypto.createHash('sha256').update(dir.toLowerCase()).digest('hex').slice(0, 16)}`;
}

class ConnectorServer {
  /** @param {{ dir: string, handle: (method: string, params: object) => Promise<any> }} o */
  constructor({ dir, handle }) {
    this.dir = dir;
    this.handle = handle;
    this.server = null;
    this.token = '';
    this.info = path.join(dir, INFO_FILE);
  }

  async start() {
    if (this.server) return;
    this.token = crypto.randomBytes(32).toString('hex');
    const endpoint = endpointFor(this.dir);
    if (process.platform !== 'win32') fs.rmSync(endpoint, { force: true });      // left behind by a crash
    const server = net.createServer((sock) => this.serve(sock));
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(endpoint, resolve); });
    server.removeAllListeners('error');
    server.on('error', () => {});
    if (process.platform !== 'win32') fs.chmodSync(endpoint, 0o600);
    fs.writeFileSync(this.info, JSON.stringify({ endpoint, token: this.token }), { mode: 0o600 });
    this.server = server;
  }

  async stop() {
    const server = this.server;
    this.server = null;
    this.token = '';
    fs.rmSync(this.info, { force: true });
    if (server) await new Promise((resolve) => server.close(resolve));
  }

  allowed(token) {
    const a = Buffer.from(String(token));
    const b = Buffer.from(this.token);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  serve(sock) {
    let buf = '';
    sock.setEncoding('utf8');
    sock.on('error', () => {});
    sock.on('data', (chunk) => {
      buf += chunk;
      if (buf.length > MAX_LINE) { sock.destroy(); return; }
      for (let at = buf.indexOf('\n'); at >= 0; at = buf.indexOf('\n')) {
        const line = buf.slice(0, at);
        buf = buf.slice(at + 1);
        this.answer(sock, line);
      }
    });
  }

  async answer(sock, line) {
    let req;
    try { req = JSON.parse(line); } catch { sock.destroy(); return; }
    if (!this.allowed(req?.token)) { sock.destroy(); return; }
    let reply;
    try {
      reply = { id: req.id, result: await this.handle(req.method, req.params || {}) };
    } catch (err) {
      reply = { id: req.id, error: err instanceof ToolError ? err.message : 'RT Markdown Reader couldn’t do that.' };
    }
    if (!sock.destroyed) sock.write(`${JSON.stringify(reply)}\n`);
  }
}

/**
 * The tools themselves, given what the app knows:
 *   places()      → { open: [paths], folders: [{ root, name, files: [paths] }] }
 *   read(p)       → the document's text
 *   search(folder, query) → { results, total, truncated }
 *   notes(p)      → the document's highlights
 *   suggest(o)    → { outcome } once the person answers
 */
function createTools({ places, read, search, notes, suggest, act = {}, platform = process.platform }) {
  const key = (p) => { const r = path.resolve(p); return platform === 'win32' || platform === 'darwin' ? r.toLowerCase() : r; };
  const shared = (p) => isMarkdownPath(p) && !isLockedPath(p);

  function reachable(p) {
    if (typeof p !== 'string' || !p || p.length > 4096) throw new ToolError('Give the document’s full path, as list_documents shows it.');
    if (isLockedPath(p)) throw new ToolError('Password-locked documents are never shared.');
    const { open, folders } = places();
    const k = key(p);
    const inFolder = folders.some((f) => f.files.some((x) => key(x) === k));
    if (!shared(p) || !(open.some((x) => key(x) === k) || inFolder)) throw new ToolError('That document isn’t open in RT Markdown Reader or in its open folder.');
    return path.resolve(p);
  }

  const tools = {
    list_documents() {
      const { open, folders } = places();
      return {
        open: open.filter(shared).map((p) => ({ path: p, name: path.basename(p) })),
        folders: folders.map((f) => {
          const files = f.files.filter(shared);
          return { root: f.root, name: f.name, documents: files.slice(0, MAX_LISTED), total: files.length };
        }),
      };
    },

    async read_document({ path: p }) {
      const full = reachable(p);
      const text = await read(full);
      return { path: full, text: text.slice(0, MAX_TEXT), truncated: text.length > MAX_TEXT };
    },

    async search_folder({ query }) {
      if (typeof query !== 'string' || !query.trim() || query.length > 200) throw new ToolError('Give some words to search for.');
      const { folders } = places();
      if (!folders.length) throw new ToolError('No folder is open in RT Markdown Reader.');
      const out = [];
      for (const f of folders) out.push({ root: f.root, ...(await search(f, query)) });
      return { folders: out };
    },

    get_highlights({ path: p }) {
      const full = reachable(p);
      return { path: full, highlights: notes(full).map(({ quote, color, note }) => ({ quote, color, note })) };
    },

    async suggest_edit({ path: p, old_text: oldText, new_text: newText, note }) {
      const full = reachable(p);
      if (typeof oldText !== 'string' || !oldText || typeof newText !== 'string') throw new ToolError('Give old_text, copied exactly from the document, and new_text.');
      if (oldText.length > MAX_TEXT || newText.length > MAX_TEXT) throw new ToolError('That change is too long to show. Suggest it in smaller pieces.');
      if (oldText === newText) throw new ToolError('old_text and new_text are the same.');
      const text = await read(full);
      applyEdit(text, oldText, newText);
      return suggest({ path: full, oldText, newText, note: typeof note === 'string' ? note.slice(0, 2000) : '' });
    },
  };

  // ---------------------------------------------------------------- doing things (issue 113)
  const roots = () => places().folders.map((f) => f.root);

  /** The open folder a book tool works on: the one named, or the only (first) open one. */
  function bookFolder(folder) {
    const all = roots();
    if (!all.length) throw new ToolError('No folder is open in RT Markdown Reader. A book is a folder of chapters.');
    if (folder === undefined || folder === '') return all[0];
    const found = typeof folder === 'string' && all.find((r) => places113.same(path.resolve(r), path.resolve(folder)));
    if (!found) throw new ToolError('That folder isn’t open in RT Markdown Reader.');
    return found;
  }

  /** A place for a new or moved file: inside an open folder, or beside the document it comes from. */
  function newPlace(p, beside = '') {
    if (typeof p !== 'string' || !p || p.length > 4096 || !path.isAbsolute(p)) throw new ToolError('Give the full path.');
    const full = path.resolve(p);
    const root = roots().find((r) => places113.within(r, full, platform))
      || (beside && key(path.dirname(beside)) === key(path.dirname(full)) ? path.dirname(full) : '');
    if (!root) throw new ToolError('Only inside a folder that is open in RT Markdown Reader.');
    if (!places113.ordinary(root, full)) throw new ToolError('That name can’t be used.');
    if (!places113.reallyWithin(root, full)) throw new ToolError('Only inside a folder that is open in RT Markdown Reader.');
    if (isLockedPath(full)) throw new ToolError('Password-locked documents are left to the person.');
    return full;
  }

  const taken = (full) => new ToolError(`There is already something called “${path.basename(full)}” there. Nothing is ever written over.`);

  Object.assign(tools, {
    async open_document({ path: p }) {
      await act.open(reachable(p));
      return { opened: true };
    },

    async create_document({ path: p, text = '' }) {
      const full = newPlace(p);
      if (!isMarkdownPath(full)) throw new ToolError('A new document’s name ends in .md.');
      if (typeof text !== 'string' || text.length > MAX_TEXT) throw new ToolError('That text is too long for one call.');
      if (fs.existsSync(full)) throw taken(full);
      await act.create(full, text);
      return { created: full };
    },

    async move({ path: p, new_path: to, update_links: updateLinks = true }) {
      if (typeof p !== 'string' || !path.isAbsolute(p)) throw new ToolError('Give the full path of what to move or rename.');
      let from = path.resolve(p);
      let folder = false;
      try { folder = fs.statSync(from).isDirectory(); } catch { throw new ToolError('There is nothing at that path.'); }
      if (folder) {
        if (!roots().some((r) => places113.within(r, from, platform) && places113.ordinary(r, from) && places113.reallyWithin(r, from))) {
          throw new ToolError('Only a folder inside an open folder can be moved or renamed.');
        }
        if (act.holdsLocked(from)) throw new ToolError('That folder holds password-locked documents, so it is left to the person.');
      } else {
        from = reachable(p);
      }
      let target = newPlace(to, folder ? '' : from);
      if (!folder && !isMarkdownPath(target)) target += path.extname(from) || '.md';
      if (folder && places113.within(from, target, platform)) throw new ToolError('A folder can’t be moved into itself.');
      if (path.resolve(from) === target) throw new ToolError('That’s already where it is.');
      if (fs.existsSync(target) && key(target) !== key(from)) throw taken(target);
      const done = await act.move(from, target, { folder, updateLinks: updateLinks !== false });
      return { moved: { from, to: target }, ...done };
    },

    async add_highlight({ path: p, quote, note = '', color = 'yellow' }) {
      const full = reachable(p);
      if (typeof quote !== 'string' || !quote.trim() || quote.length > 2000) throw new ToolError('Give the words to highlight, copied exactly.');
      const text = await read(full);
      // A highlight is found by the words as the page shows them, so Markdown’s own marks come off both sides.
      const raw = text.replace(/\r\n?/g, '\n');
      const bare = (s) => s.replace(/!?\[([^\]\n]*)\]\([^)\n]*\)/g, '$1').replace(/^ {0,3}(?:#{1,6}|>|[-*+]|\d+\.)\s+/gm, '')
        .replace(/\*\*|__|~~|`|(?<![\p{L}\p{N}])[*_](?=\S)|(?<=\S)[*_](?![\p{L}\p{N}])/gu, '');
      const shown = bare(raw).includes(quote) ? quote : raw.includes(quote) ? bare(quote) : '';
      if (!shown) throw new ToolError('Those words aren’t in the document. Read it again and copy them exactly.');
      return act.highlight(full, { quote: shown, note: typeof note === 'string' ? note.slice(0, 2000) : '', color });
    },

    async bookmark_document({ path: p }) {
      await act.bookmark(reachable(p));
      return { bookmarked: true };
    },

    async export_document({ path: p, format, save_to: saveTo }) {
      const full = reachable(p);
      const ext = Object.hasOwn(EXPORTS, format) ? EXPORTS[format] : '';
      if (!ext) throw new ToolError(`The format is one of: ${Object.keys(EXPORTS).join(', ')}.`);
      let to;
      if (saveTo === undefined || saveTo === '') {
        to = places113.freeName(`${full.slice(0, full.length - path.extname(full).length)}${format === 'slides' ? ' (slides)' : ''}.${ext}`);
      } else {
        to = newPlace(saveTo, full);
        if (path.extname(to).toLowerCase() !== `.${ext}`) to += `.${ext}`;
        if (fs.existsSync(to)) throw taken(to);
      }
      return act.exportDocument(full, format, to);
    },

    async list_versions({ path: p }) {
      const full = reachable(p);
      return { path: full, versions: await act.versions(full) };
    },

    async read_version({ path: p, id }) {
      const full = reachable(p);
      const text = await act.version(full, String(id || ''));
      return { path: full, id, text: text.slice(0, MAX_TEXT), truncated: text.length > MAX_TEXT };
    },

    async folder_report({ kind }) {
      if (!['links', 'tasks', 'tags'].includes(kind)) throw new ToolError('The kind is links, tasks or tags.');
      if (!roots().length) throw new ToolError('No folder is open in RT Markdown Reader.');
      return { kind, folders: await act.report(kind) };
    },

    async backlinks({ path: p }) {
      const full = reachable(p);
      return { path: full, backlinks: await act.backlinks(full) };
    },

    async check_writing({ path: p }) {
      const full = reachable(p);
      return { path: full, findings: await act.writing(full, await read(full)) };
    },

    async get_book({ folder }) {
      const res = await act.book(bookFolder(folder));
      if (res.error) throw new ToolError(res.error);
      if (!res.book) return { folder: res.folder, book: null, documents: res.files, message: 'There is no book in this folder yet. set_book makes one.' };
      return { folder: res.folder, book: res.book, words_by_document: res.counts, words_in_chapters: res.words, words_today: res.today, missing: res.missing };
    },

    async set_book({ folder, title, subtitle, author, trim, chapter_goal: chapterGoal, daily_goal: dailyGoal, front, chapters, back }) {
      const root = bookFolder(folder);
      const now = await act.book(root);
      if (now.error) throw new ToolError(now.error);
      const next = now.book ? structuredClone(now.book) : bookCore.newBook(now.files, now.name);
      for (const [key, value] of Object.entries({ title, subtitle, author, trim, chapterGoal, dailyGoal })) if (value !== undefined) next[key] = value;
      if (trim !== undefined && !Object.hasOwn(bookCore.TRIMS, trim)) throw new ToolError(`The trim size is one of: ${Object.keys(bookCore.TRIMS).join(', ')}.`);
      const lists = { front, chapters, back };
      const named = new Set();
      for (const [part, list] of Object.entries(lists)) {
        if (list === undefined) continue;
        if (!Array.isArray(list)) throw new ToolError(`${part} is a list of documents.`);
        lists[part] = list.map((file) => {
          const rel = bookCore.cleanRel(file);
          if (!rel || !now.files.includes(rel)) throw new ToolError(`“${file}” isn’t a document in this folder. Name documents by their path inside it.`);
          named.add(rel);
          return rel;
        });
      }
      const goals = new Map(bookCore.PARTS.flatMap((p) => next[p]).map((i) => [i.file, i.goal]));
      for (const part of bookCore.PARTS) next[part] = lists[part] === undefined ? next[part].filter((i) => !named.has(i.file)) : lists[part].map((file) => ({ file, goal: goals.get(file) }));
      const res = await act.bookWrite(root, next);
      return { folder: res.folder, book: res.book, words_in_chapters: res.words };
    },

    async export_book({ folder, format }) {
      const root = bookFolder(folder);
      if (!['pdf', 'epub', 'docx'].includes(format)) throw new ToolError('The format is one of: pdf, epub, docx.');
      const now = await act.book(root);
      if (!now.book) throw new ToolError(now.error || 'There is no book in this folder yet. set_book makes one.');
      const name = (now.book.title || now.name).replace(/[\\/:*?"<>|\x00-\x1f]+/g, ' ').trim().slice(0, 120) || 'book';
      return act.bookExport(root, format, places113.freeName(path.join(root, `${name}.${format}`)));
    },

    list_commands() {
      return { commands: act.commands().filter((c) => COMMANDS.includes(c.command)) };
    },

    async run_command({ command: name, path: p }) {
      if (!COMMANDS.includes(name)) throw new ToolError('That isn’t one of the commands. list_commands shows them.');
      const full = p === undefined || p === '' ? '' : reachable(p);
      const seen = (await act.run(name, full)) || {};
      const message = ['Started in the app. Anything it asks is for the person to answer there.'];
      if (seen.open?.length) message.push(`A window was already open in the app (${seen.open.join(', ')}), so this may be behind it until the person closes it.`);
      if (seen.said) message.push(`The app then said: “${seen.said}”`);
      return { started: name, message: message.join(' ') };
    },
  });

  return async (method, params) => {
    if (!Object.hasOwn(tools, method)) throw new ToolError('Unknown tool.');
    return tools[method](params);
  };
}

/** The document with old text replaced by new. It must appear exactly once, so the change can't land in the wrong place. */
function applyEdit(text, oldText, newText) {
  const norm = (s) => s.replace(/\r\n?/g, '\n');
  const doc = norm(text);
  const from = norm(oldText);
  const at = doc.indexOf(from);
  if (at < 0) throw new ToolError('old_text isn’t in the document. Read it again and copy the text exactly.');
  if (doc.indexOf(from, at + 1) >= 0) throw new ToolError('old_text appears more than once. Include more of the text around it.');
  return doc.slice(0, at) + norm(newText) + doc.slice(at + from.length);
}

// ---------------------------------------------------------------- adding the connector to Claude

/** How Claude starts the bridge: this app's own program, run as plain Node. */
function serverEntry({ exe, bridge, dir }) {
  return { command: exe, args: [bridge, '--dir', dir], env: { ELECTRON_RUN_AS_NODE: '1' } };
}

/** Claude Desktop's settings file with this connector added; everything else in it is kept. */
function mergeDesktopConfig(text, entry) {
  let conf = {};
  if (text.trim()) {
    try { conf = JSON.parse(text); } catch { throw new ToolError('Claude Desktop’s settings file couldn’t be read, so it was left alone.'); }
    if (!conf || typeof conf !== 'object' || Array.isArray(conf)) throw new ToolError('Claude Desktop’s settings file couldn’t be read, so it was left alone.');
  }
  const servers = conf.mcpServers && typeof conf.mcpServers === 'object' ? conf.mcpServers : {};
  return `${JSON.stringify({ ...conf, mcpServers: { ...servers, [SERVER_NAME]: entry } }, null, 2)}\n`;
}

/** Where Claude Desktop keeps its settings on this computer: the folders that exist, as it may be installed either way. */
function desktopConfigPaths({ env = process.env, platform = process.platform, home, exists = fs.existsSync }) {
  if (env.NMR_CLAUDE_DESKTOP_CONFIG) return [env.NMR_CLAUDE_DESKTOP_CONFIG];
  const dirs = [];
  if (platform === 'win32') {
    if (env.APPDATA) dirs.push(path.join(env.APPDATA, 'Claude'));
    if (env.LOCALAPPDATA) dirs.push(path.join(env.LOCALAPPDATA, 'Packages', 'Claude_pzs8sxrjxfjjc', 'LocalCache', 'Roaming', 'Claude'));   // the Microsoft Store install
  } else if (platform === 'darwin') dirs.push(path.join(home, 'Library', 'Application Support', 'Claude'));
  else dirs.push(path.join(home, '.config', 'Claude'));
  return dirs.filter((d) => exists(d)).map((d) => path.join(d, 'claude_desktop_config.json'));
}

/** Add the connector to Claude Desktop. The settings file's earlier version is kept beside it. */
function addToDesktop(files, entry) {
  if (!files.length) throw new ToolError('Claude Desktop doesn’t seem to be installed.');
  for (const file of files) {
    const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    const next = mergeDesktopConfig(text, entry);
    if (text) fs.writeFileSync(`${file}.bak`, text);
    fs.writeFileSync(file, next);
  }
}

function inDesktop(files) {
  return files.some((f) => { try { return !!JSON.parse(fs.readFileSync(f, 'utf8'))?.mcpServers?.[SERVER_NAME]; } catch { return false; } });
}

module.exports = { COMMANDS, EXPORTS, ConnectorServer, ToolError, SERVER_NAME, INFO_FILE, endpointFor, createTools, applyEdit, serverEntry, mergeDesktopConfig, desktopConfigPaths, addToDesktop, inDesktop };
