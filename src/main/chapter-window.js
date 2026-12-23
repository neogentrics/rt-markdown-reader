'use strict';
// A chapter from another app, to edit and send back (3.17.2, docs/app-link.md "A trip"). It has a window of its own with an
// editor, a preview and Send Back, and nothing else: no save, export, print, history or session. That's on purpose. The
// chapter may come from a password-protected book, so it's held in memory and this window has no way to put it on disk.
const path = require('node:path');

const MAX_TEXT = 6 * 1024 * 1024;   // it has to fit one App Link line going back

function createChapterWindows({ BrowserWindow, Menu, ipcMain, dialog, session, root, look, send, linkMessage, watch = () => {} }) {
  const trips = new Map();          // webContents id -> what the window holds
  let partition = null;

  // Its own session, never written to disk: nothing about the page is cached or stored.
  function ownSession() {
    if (!partition) {
      partition = session.fromPartition('rtmd-chapter', { cache: false });
      partition.setPermissionRequestHandler((_wc, permission, done) => done(permission === 'clipboard-sanitized-write'));
    }
    return partition;
  }

  function editMenu(win, params) {
    const items = [];
    if (params.misspelledWord) {
      for (const word of params.dictionarySuggestions.slice(0, 5)) items.push({ label: word, click: () => win.webContents.replaceMisspelling(word) });
      if (items.length) items.push({ type: 'separator' });
    }
    if (params.isEditable) items.push({ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' });
    else if (params.selectionText) items.push({ role: 'copy' });
    if (items.length) Menu.buildFromTemplate(items).popup({ window: win });
  }

  /** Open a window for this chapter. A chapter that's already open is brought forward and left as it is. */
  function open({ fromId, from, name, text, trip }) {
    for (const t of trips.values()) {
      if (t.fromId === fromId && t.trip === trip) { if (t.win.isMinimized()) t.win.restore(); t.win.focus(); return { already: true }; }
    }
    const { background } = look();
    const win = new BrowserWindow({
      width: 1100, height: 780, minWidth: 560, minHeight: 420, show: false, title: `${name} — from ${from}`,
      backgroundColor: background, icon: path.join(root, 'dist', 'icon.png'), autoHideMenuBar: true,
      webPreferences: { preload: path.join(__dirname, 'chapter-preload.js'), session: ownSession(), contextIsolation: true, sandbox: true, nodeIntegration: false, webviewTag: false, spellcheck: true, navigateOnDragDrop: false },
    });
    const id = win.webContents.id;
    const held = { win, fromId, from, name, trip, text, sent: text, unsent: false };
    trips.set(id, held);
    win.once('ready-to-show', () => { win.show(); win.focus(); });
    win.webContents.on('will-navigate', (e) => e.preventDefault());
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('context-menu', (_e, params) => editMenu(win, params));
    // Reloading would put the chapter back the way it arrived.
    win.webContents.on('before-input-event', (e, input) => { if (input.key === 'F5' || ((input.control || input.meta) && input.key.toLowerCase() === 'r')) e.preventDefault(); });
    win.on('page-title-updated', (e) => e.preventDefault());
    watch(win);   // closing, quitting and shutting down wait until the chapter has gone back (core/close-guard)
    win.on('closed', () => trips.delete(id));
    win.loadFile(path.join(root, 'dist', 'chapter.html'));
    return { already: false };
  }

  const of = (e) => trips.get(e.sender.id);

  ipcMain.handle('chapter:init', (e) => {
    const t = of(e);
    return t ? { name: t.name, from: t.from, text: t.text, look: look(), platform: process.platform } : null;
  });
  // The page keeps main's copy up to date, so it's there to compare with and the close question is right.
  ipcMain.on('chapter:text', (e, text) => {
    const t = of(e);
    if (!t || typeof text !== 'string' || text.length > MAX_TEXT) return;
    t.text = text;
    t.unsent = text !== t.sent;
  });
  ipcMain.handle('chapter:send', async (e, text) => {
    const t = of(e);
    if (!t || typeof text !== 'string') return { ok: false, error: 'That didn’t work.' };
    if (text.length > MAX_TEXT) return { ok: false, error: 'This is too long to send back in one piece.' };
    t.text = text;
    try {
      await send(t.fromId, { trip: t.trip, text });
    } catch (err) {
      t.unsent = text !== t.sent;
      return { ok: false, error: linkMessage(err) };
    }
    t.sent = text;
    t.unsent = t.text !== text;
    return { ok: true, from: t.from };
  });

  // Closing couldn't send it: say why. There's nowhere else it may be put, so it stays open.
  ipcMain.handle('chapter:not-sent', async (e, reason) => {
    const t = of(e);
    if (!t) return;
    await dialog.showMessageBox(t.win, {
      type: 'warning', title: 'Not sent', noLink: true, buttons: ['Go Back'], defaultId: 0, cancelId: 0,
      message: `Your changes couldn’t be sent to ${t.from}, so this window stays open.`,
      detail: typeof reason === 'string' ? reason.slice(0, 400) : '',
    });
  });

  return { open, count: () => trips.size };
}

module.exports = { createChapterWindows };
