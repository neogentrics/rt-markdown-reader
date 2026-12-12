'use strict';
// Publish a folder as a website (3.17), the part that talks to the window and the system: the folder and place dialogs, the
// build (whose pages are made in the window), the .zip, opening the result and saving the report. The deciding is in site.js.
const fs = require('node:fs');
const path = require('node:path');
const { Zip, ZipDeflate, ZipPassThrough } = require('fflate');
const site = require('./site');
const { isInside } = require('./files');
const themes = require('./themes');

const HOST_TIMEOUT_MS = 2 * 60 * 1000;
const PASS_THROUGH = /\.(png|jpe?g|gif|webp|avif|woff2?)$/i;      // already small: storing them is faster and no bigger

/** The words of each left-out reason, as the dialog and the report say them. */
const WHY = {
  locked: 'locked with a password', hidden: 'hidden', link: 'a shortcut to somewhere else', ignored: 'ignored by an ignore file', draft: 'marked as a draft',
  big: 'too big', deep: 'too many folders down', many: 'over the limit of 5,000 documents', rules: 'an ignore file could not be read', unreadable: 'could not be read',
};

/** The whole report as plain text, for "Save Report…". Never put inside the site: it names what was left out. */
function reportText(result) {
  const lines = [`Website made from a folder: ${result.pages} pages, ${result.pictures} pictures, ${(result.bytes / 1048576).toFixed(1)} MB.`, `Saved in: ${result.out}`, ''];
  const r = result.report;
  lines.push(`Needs a look (${r.problems.length}${r.more ? ` shown, ${r.more} more not listed` : ''}):`);
  for (const p of r.problems) lines.push(`  - ${p.page ? `${p.page}: ` : ''}${p.target ? `${p.target} ` : ''}${p.note || ''}`.trimEnd());
  for (const x of r.renamed) lines.push(`  - ${x.rel}: the name was changed to ${x.to} so two pages do not share one`);
  if (r.removed) lines.push(`  - ${r.removed} unsafe parts were taken out of pages`);
  if (r.external) lines.push(`  - ${r.external} pictures come from other websites, so a reader's browser will contact them`);
  lines.push('', `Left out (${result.leftOut.length}):`);
  for (const x of result.leftOut) lines.push(`  - ${x.rel}${x.kind === 'folder' ? '/' : ''}: ${WHY[x.why] || x.why}${x.note ? ` (${x.note})` : ''}`);
  return `${lines.join('\n')}\n`;
}

/** A zip of the files the build wrote, made a piece at a time so a big site does not sit in memory. */
async function zipSite(out, files, dest) {
  const fd = await fs.promises.open(dest, 'wx');
  let chain = Promise.resolve();
  let failed = null;
  const zip = new Zip((err, chunk) => {
    if (err) { failed = err; return; }
    chain = chain.then(() => fd.write(chunk)).catch((e) => { failed = e; });
  });
  try {
    for (const f of files) {
      const data = await fs.promises.readFile(path.join(out, ...f.path.split('/')));
      const entry = PASS_THROUGH.test(f.path) ? new ZipPassThrough(f.path) : new ZipDeflate(f.path, { level: 6 });
      zip.add(entry);
      entry.push(new Uint8Array(data.buffer, data.byteOffset, data.length), true);
      await chain;
      if (failed) throw failed;
    }
    zip.end();
    await chain;
    if (failed) throw failed;
  } catch (err) {
    await fd.close().catch(() => {});
    await fs.promises.rm(dest, { force: true }).catch(() => {});
    throw err;
  }
  await fd.close();
  return (await fs.promises.stat(dest)).size;
}

/** Beside the site, and never over anything: site.zip, then site-2.zip. */
async function zipPlace(out) {
  const trimmed = out.replace(/[\\/]+$/, '');
  for (let n = 1; n < 100; n++) {
    const dest = `${trimmed}${n === 1 ? '' : `-${n}`}.zip`;
    if (!fs.existsSync(dest)) return dest;
  }
  throw new Error('There are too many zip files here already.');
}

/**
 * @param {object} d
 * @param {Electron.IpcMain} d.ipcMain
 * @param {(e: any) => any} d.stateFor  the window's state for an event
 * @param {{ showOpenDialog: Function, showSaveDialog: Function }} d.dlg
 * @param {Electron.Shell} d.shell
 * @param {Electron.App} d.app
 * @param {{ get: () => any, update: (p: any) => any }} d.settings
 * @param {string} d.root  the app's folder (for dist/)
 */
function registerSite(d) {
  const { ipcMain, stateFor, dlg, shell, app, settings } = d;
  const bySender = new WeakMap();            // window -> { roots, outs, built, run }
  const mine = (e) => {
    const st = stateFor(e);
    if (!st) return null;
    if (!bySender.has(st)) bySender.set(st, { roots: new Set(), outs: new Set(), built: new Map(), run: null });
    return { st, mem: bySender.get(st) };
  };
  const themeList = () => themes.THEMES.map((t) => ({ id: t.id, label: themes.labelOf(t), tone: t.tone === 'dark' ? 'dark' : 'light', swatch: t.swatch }));
  const known = (id) => themes.resolve(id) || 'light';
  const norm = (p) => path.resolve(String(p));

  ipcMain.handle('site:start', (e, req = {}) => {
    const ctx = mine(e);
    if (!ctx) return { error: 'Open a window first.' };
    // A folder named by the page must be the open folder or inside it (the Files panel's right-click); anything else comes from the folder dialog.
    const asked = typeof req.root === 'string' && req.root && ctx.st.folder && isInside(ctx.st.folder.root, req.root) ? norm(req.root) : '';
    const root = asked || ctx.st.folder?.root || '';
    if (root) ctx.mem.roots.add(norm(root));
    const choices = root ? settings.get().siteChoices[root] || null : null;
    const theme = known(choices?.theme || req.theme);
    const base = path.basename(root) || 'Website';
    const out = choices?.out || (root ? path.join(app.getPath('documents'), 'Websites', `${base}-site`) : '');
    if (out) ctx.mem.outs.add(norm(out));
    return { root, name: choices?.name || base, theme, themes: themeList(), out, zip: !!choices?.zip, footer: choices ? choices.footer : true, current: known(req.theme) };
  });

  ipcMain.handle('site:choose-folder', async (e) => {
    const ctx = mine(e);
    if (!ctx) return null;
    const res = await dlg.showOpenDialog(ctx.st.win, { title: 'Folder to publish', properties: ['openDirectory'], defaultPath: ctx.st.folder?.root || settings.get().recentFolders[0] || app.getPath('documents') });
    if (res.canceled || !res.filePaths[0]) return null;
    ctx.mem.roots.add(norm(res.filePaths[0]));
    return res.filePaths[0];
  });

  ipcMain.handle('site:choose-out', async (e, req = {}) => {
    const ctx = mine(e);
    if (!ctx) return null;
    const res = await dlg.showOpenDialog(ctx.st.win, { title: 'Save the site in', buttonLabel: 'Use This Folder', properties: ['openDirectory', 'createDirectory'], defaultPath: typeof req.from === 'string' && req.from ? path.dirname(req.from) : path.join(app.getPath('documents')) });
    if (res.canceled || !res.filePaths[0]) return null;
    ctx.mem.outs.add(norm(res.filePaths[0]));
    return res.filePaths[0];
  });

  ipcMain.handle('site:look', async (e, req = {}) => {
    const ctx = mine(e);
    if (!ctx || typeof req.root !== 'string' || !ctx.mem.roots.has(norm(req.root))) return { error: 'Choose a folder first.' };
    let st;
    try { st = await fs.promises.stat(req.root); } catch { return { error: 'That folder can’t be opened.' }; }
    if (!st.isDirectory()) return { error: 'That is not a folder.' };
    const { summary } = await site.lookAt(req.root);
    const place = typeof req.out === 'string' && req.out && ctx.mem.outs.has(norm(req.out)) ? await site.checkOutput(req.out, req.root) : null;
    return { summary, place };
  });

  // The page is made in the window. Each request waits for the answer, and a window that goes away ends the wait.
  const callWindow = (st, run, op, arg) => new Promise((resolve, reject) => {
    const id = ++run.seq;
    const timer = setTimeout(() => { run.pending.delete(id); reject(new site.SiteError('The window stopped answering.', 'window')); }, HOST_TIMEOUT_MS);
    run.pending.set(id, { resolve: (v) => { clearTimeout(timer); resolve(v); }, reject: (er) => { clearTimeout(timer); reject(er); } });
    if (st.win.isDestroyed()) { clearTimeout(timer); run.pending.delete(id); reject(new site.SiteError('The window was closed.', 'window')); return; }
    st.win.webContents.send('site:host', { id, op, arg });
  });

  ipcMain.handle('site:host-reply', (e, msg = {}) => {
    const ctx = mine(e);
    const p = ctx?.mem.run?.pending.get(msg.id);
    if (!p) return false;
    ctx.mem.run.pending.delete(msg.id);
    if (msg.error) p.reject(new Error(String(msg.error).slice(0, 500))); else p.resolve(msg.result);
    return true;
  });

  ipcMain.handle('site:build', async (e, req = {}) => {
    const ctx = mine(e);
    if (!ctx) return { error: 'Open a window first.' };
    const { st, mem } = ctx;
    if (mem.run) return { error: 'A website is already being made.' };
    if (typeof req.root !== 'string' || !mem.roots.has(norm(req.root))) return { error: 'Choose a folder first.' };
    if (typeof req.out !== 'string' || !mem.outs.has(norm(req.out))) return { error: 'Choose where to save the site.' };
    const themeId = known(req.theme);
    const theme = themeList().find((t) => t.id === themeId);
    const name = typeof req.name === 'string' && req.name.trim() ? req.name.trim().slice(0, 200) : path.basename(req.root) || 'Website';
    const run = { cancelled: false, seq: 0, pending: new Map() };
    mem.run = run;
    const closed = () => { run.cancelled = true; for (const p of run.pending.values()) p.reject(new site.SiteError('The window was closed.', 'window')); run.pending.clear(); };
    st.win.webContents.once('destroyed', closed);
    let lastSent = 0;
    try {
      const css = await fs.promises.readFile(path.join(d.root, 'dist', 'export.css'), 'utf8');
      const host = {
        begin: (arg) => callWindow(st, run, 'begin', arg),
        page: (arg) => callWindow(st, run, 'page', arg),
        svg: (arg) => callWindow(st, run, 'svg', arg),
        end: () => callWindow(st, run, 'end', null).catch(() => {}),
      };
      const result = await site.buildSite({
        root: req.root, out: req.out, name, theme, footer: req.footer !== false, css, fontsDir: path.join(d.root, 'dist', 'fonts'), host,
        isCancelled: () => run.cancelled,
        onProgress: (p) => {
          const now = Date.now();
          if (now - lastSent < 60 && p.done < p.total) return;
          lastSent = now;
          if (!st.win.isDestroyed()) st.win.webContents.send('site:progress', p);
        },
      });
      if (result.canceled) return { canceled: true };
      const problems = result.report.problems;
      const shown = problems.slice(0, 500);
      const slim = { ...result.report, problems: shown, more: result.report.more + Math.max(0, problems.length - shown.length) };
      mem.built.set(norm(result.out), result);
      settings.update({ siteChoices: { ...settings.get().siteChoices, [norm(req.root)]: { name, theme: themeId, out: req.out, zip: !!req.zip, footer: req.footer !== false } } });
      let zip = null;
      if (req.zip) {
        try {
          const dest = await zipPlace(result.out);
          zip = { path: dest, size: await zipSite(result.out, result.files, dest) };
        } catch (err) { zip = { error: String(err?.message || err).slice(0, 200) }; }
      }
      return { ok: true, out: result.out, pages: result.pages, pictures: result.pictures, bytes: result.bytes, tags: result.tags, tooLarge: result.tooLarge, report: slim, leftOut: result.leftOut.slice(0, 2000), leftOutTotal: result.leftOut.length, truncated: result.truncated, warnings: result.warnings, zip };
    } catch (err) {
      return { error: err instanceof site.SiteError ? err.message : `The website could not be made. ${String(err?.message || err).slice(0, 200)}` };
    } finally {
      st.win.webContents.removeListener('destroyed', closed);
      mem.run = null;
    }
  });

  ipcMain.handle('site:cancel', (e) => { const ctx = mine(e); if (ctx?.mem.run) ctx.mem.run.cancelled = true; return true; });

  const builtOut = (ctx, out) => (typeof out === 'string' ? ctx?.mem.built.get(norm(out)) : null);

  ipcMain.handle('site:open', async (e, req = {}) => {
    const b = builtOut(mine(e), req.out);
    if (!b) return false;
    const err = await shell.openPath(path.join(b.out, ...b.front.split('/')));
    return !err;
  });

  ipcMain.handle('site:reveal', (e, req = {}) => {
    const b = builtOut(mine(e), req.out);
    if (!b) return false;
    shell.showItemInFolder(path.join(b.out, ...b.front.split('/')));
    return true;
  });

  ipcMain.handle('site:zip', async (e, req = {}) => {
    const b = builtOut(mine(e), req.out);
    if (!b) return { error: 'That website is not here any more.' };
    try {
      const dest = await zipPlace(b.out);
      return { path: dest, size: await zipSite(b.out, b.files, dest) };
    } catch (err) { return { error: String(err?.message || err).slice(0, 200) }; }
  });

  ipcMain.handle('site:save-report', async (e, req = {}) => {
    const ctx = mine(e);
    const b = builtOut(ctx, req.out);
    if (!b) return { error: 'That website is not here any more.' };
    const res = await dlg.showSaveDialog(ctx.st.win, { title: 'Save Report', defaultPath: path.join(path.dirname(b.out), 'website-report.txt'), filters: [{ name: 'Text', extensions: ['txt'] }] });
    if (res.canceled || !res.filePath) return { canceled: true };
    if (path.resolve(res.filePath).toLowerCase().startsWith(path.resolve(b.out).toLowerCase() + path.sep)) return { error: 'The report can’t go inside the website: it names the files that were left out.' };
    await fs.promises.writeFile(res.filePath, reportText(b));
    return { path: res.filePath };
  });
}

module.exports = { registerSite, reportText, zipSite, zipPlace, WHY };
