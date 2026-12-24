// Edit mode: a Markdown editor beside the live preview, for one tab at a time.
// Permission, saving, backups and conflict checks all happen in the main process (src/main/editing.js);
// this module only asks for them and keeps the editor, preview and tab state in step.
import { TEMPLATES } from './templates.js';
import { parseTable, formatTable, blankTable } from './tables.js';
import { alignmentAt } from '../main/core/align/align.js';
import { swapSentPictures, pictureBytes } from './sent-pictures.js';
import { createTableUi } from './table-ui.js';
import { blocksOf, lastIndex, referenceY, toReading, toTyping, markCursorBlock } from './scroll-sync.js';

/**
 * @param {object} ctx  hooks into the tab system in app.js
 * @param {any} ctx.api
 * @param {() => any} ctx.activeTab
 * @param {(doc:any, opts?:any) => Promise<any>} ctx.openInTab
 * @param {(tab:any, doc:any, opts?:{preview?:boolean}) => Promise<void>} ctx.renderInto
 * @param {(tab:any) => void} ctx.updateTabButton
 * @param {() => void} ctx.showActiveDoc
 * @param {(msg:string) => void} ctx.toast
 * @param {() => void} ctx.syncSoon
 * @param {(tab:any) => void} [ctx.onShow]  the editor for a tab (or none) is now on screen
 * @param {(tab:any) => void} [ctx.onTyping]  the text in a tab's editor changed
 * @param {() => string} ctx.platform
 * @param {HTMLElement} ctx.desk
 */
export function createEditMode(ctx) {
  const { api } = ctx;
  const $ = (id) => document.getElementById(id);
  const els = {
    pane: $('editor-pane'), editors: $('editors'), fmt: $('fmt-bar'), status: $('edit-status'),
    edit: $('btn-edit'), editLabel: document.querySelector('#btn-edit .edit-label'), save: $('btn-save'),
    banner: $('disk-banner'), grants: $('grants'), grantsBody: $('grants-body'),
  };
  let untitledCount = 0;
  const tableUi = createTableUi();

  // ---------------------------------------------------------------- loading the editor bundle
  let kitLoading = null;
  function loadKit() {
    kitLoading ??= new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'editor.js';
      s.onload = () => resolve(window.__editorKit);
      s.onerror = () => { kitLoading = null; reject(new Error('The editor failed to load')); };
      document.head.appendChild(s);
    });
    return kitLoading;
  }

  // ---------------------------------------------------------------- the two sides in step
  let lead = 'editor';                              // the side last touched: its scrolling moves the other one
  const live = (tab) => !!tab?.editing && !!tab.editor && tab === ctx.activeTab();
  const held = (tab) => performance.now() < (tab.holdSync || 0);

  /** Bring the reading side into line with the typing side. */
  function fromEditor(tab, { ends = false } = {}) {
    if (!live(tab) || !ctx.scrollTogether()) return;
    const { view } = tab.editor;
    const box = view.scrollDOM;
    if (ends && box.scrollTop <= 1) ctx.desk.scrollTop = 0;
    else if (ends && box.scrollTop >= box.scrollHeight - box.clientHeight - 1) ctx.desk.scrollTop = ctx.desk.scrollHeight;
    else toReading(view, tab.el, ctx.desk, referenceY(view, tab.el, ctx.desk));
  }

  /** And the other way, when it is the reading side that is being scrolled. */
  function fromReading(tab) {
    if (!live(tab) || !ctx.scrollTogether() || lead !== 'reading' || held(tab)) return;
    const { view } = tab.editor;
    const desk = ctx.desk.getBoundingClientRect();
    if (ctx.desk.scrollTop <= 1) view.scrollDOM.scrollTop = 0;
    else toTyping(view, tab.el, ctx.desk, desk.top + desk.height * 0.25);
  }

  function onEditorScroll(tab) {
    if (lead === 'editor' && !held(tab)) fromEditor(tab, { ends: true });
  }

  let cursorFrame = 0;
  /** Light the alignment button that matches the block the cursor is in. */
  function paintAlign(tab) {
    if (!tab?.editing || !tab.editor) return;
    const { state } = tab.editor.view;
    const how = alignmentAt(state.doc.toString(), state.selection.main.head);
    for (const b of els.fmt.querySelectorAll('[data-cmd^="align-"]')) {
      b.setAttribute('aria-pressed', String(b.dataset.cmd === `align-${how}`));
      b.classList.toggle('active', b.dataset.cmd === `align-${how}`);
    }
  }

  function onCursor(tab) {
    cancelAnimationFrame(cursorFrame);
    cursorFrame = requestAnimationFrame(() => {
      if (!live(tab)) return;
      markCursorBlock(tab.editor.view, tab.el);
      paintAlign(tab);
      if (!held(tab)) fromEditor(tab);
    });
  }

  let readingFrame = 0;
  ctx.desk.addEventListener('scroll', () => {
    if (readingFrame) return;
    readingFrame = requestAnimationFrame(() => { readingFrame = 0; fromReading(ctx.activeTab()); });
  }, { passive: true });
  for (const type of ['wheel', 'pointerdown', 'keydown', 'touchstart']) {
    ctx.desk.addEventListener(type, () => { lead = 'reading'; }, { passive: true, capture: true });
    els.editors.addEventListener(type, () => { lead = 'editor'; }, { passive: true, capture: true });
  }

  // A click on a paragraph of the reading side puts the cursor on it, level with it (#74). The reading side stays where it
  // is; links, controls, pictures and selecting words keep their own job.
  ctx.desk.addEventListener('click', (e) => {
    const tab = ctx.activeTab();
    if (!live(tab) || e.defaultPrevented || !window.getSelection().isCollapsed) return;
    if (e.target.closest('a, button, input, select, textarea, summary, label, img, video, audio, svg')) return;
    const block = e.target.closest('[data-line]');
    if (!block || !tab.el.contains(block)) return;
    tab.holdSync = performance.now() + 600;
    tab.editor.placeCursor(Number(block.dataset.line), block.getBoundingClientRect().top);
  });

  // ---------------------------------------------------------------- live preview
  function schedulePreview(tab) {
    clearTimeout(tab.previewTimer);
    tab.previewTimer = setTimeout(async () => {
      const at = ctx.desk.scrollTop;
      await ctx.renderInto(tab, { ...tab.doc, content: tab.editor.getText() }, { preview: true });
      if (tab !== ctx.activeTab()) return;
      ctx.showActiveDoc();
      markCursorBlock(tab.editor?.view, tab.el);
      if (ctx.scrollTogether()) { lead = 'editor'; fromEditor(tab); } else ctx.desk.scrollTop = at;
    }, 220);
  }

  /**
   * The reading side was sent to a target (a heading in the Outline, or a link): bring the typing side there too, then
   * set the two level with each other.
   */
  function follow(tab, target) {
    if (!tab?.editing || !tab.editor) return;
    const block = target.closest('[data-line]');
    if (!block) return;
    goToLine(tab, Number(block.dataset.line), block === target ? '' : target.textContent.trim().slice(0, 30));
  }

  /** Put a source line at the top of the typing side, the cursor on it, and the reading side level with it. */
  function goToLine(tab, line, heading = '') {
    tab.holdSync = performance.now() + 600;
    lead = 'editor';
    tab.editor.scrollToLine(line, heading);
    requestAnimationFrame(() => requestAnimationFrame(() => { fromEditor(tab); if (live(tab)) markCursorBlock(tab.editor.view, tab.el); }));
  }

  // ---------------------------------------------------------------- entering / leaving edit mode
  async function enter(tab) {
    if (!tab || tab.editing) { tab?.editor?.focus(); return; }
    if (tab.doc.compare) { ctx.toast('A comparison can’t be edited — open the document itself to edit it'); return; }
    if (tab.doc.needsPassword) { ctx.toast('Unlock the document first'); return; }
    if (tab.doc.data) { ctx.toast('Data files and notebooks open read-only here — edit them in their own app'); return; }
    ctx.beforeEdit?.();                      // e.g. close split view to make room for the editor
    if (!tab.untitled) {
      const res = await api.requestEdit(tab.doc.path);
      if (!res.ok) {
        if (res.reason === 'cancelled') ctx.toast('Still read-only — nothing was changed');
        if (res.reason === 'readonly') { tab.doc.writable = false; refresh(); }
        return;
      }
      if (res.scope === 'file' || res.scope === 'folder') ctx.toast(`Editing allowed — remembered for this ${res.scope}`);
    }
    // Where the reader had got to, so the typing side can open at the same place.
    let readingAt = null;
    if (ctx.desk.scrollTop > 40 && tab === ctx.activeTab()) {
      const blocks = blocksOf(tab.el);
      const top = ctx.desk.getBoundingClientRect().top + 60;
      readingAt = blocks[lastIndex(blocks.length, (i) => blocks[i].node.getBoundingClientRect().top <= top)]?.line ?? null;
    }
    let kit;
    try { kit = await loadKit(); } catch (err) { ctx.toast(err.message); return; }
    tab.host = document.createElement('div');
    tab.host.className = 'editor-host';
    els.editors.appendChild(tab.host);
    tab.savedText = tab.doc.content;
    tab.baseMtime = tab.doc.mtime;
    tab.editing = true;
    tab.dirty = false;
    tab.editor = kit.create(tab.host, {
      doc: tab.doc.content,
      onChange: (text) => {
        const dirty = text !== tab.savedText;
        if (dirty !== tab.dirty) { tab.dirty = dirty; ctx.updateTabButton(tab); }
        refresh();
        schedulePreview(tab);
        ctx.onTyping?.(tab);
      },
      onScroll: () => onEditorScroll(tab),
      onCursor: () => onCursor(tab),
      onImages: (files, pos) => addImages(tab, files, pos),
      onPasted: (kind) => ctx.toast(kind === 'table' ? 'Pasted as a table' : 'Pasted as Markdown — Ctrl+Shift+V pastes plain text'),
      linkTargets: () => ctx.linkTargets(tab),
      citeTargets: ctx.citeTargets,
      suggest: ctx.suggest,
    });
    show(tab);
    tab.editor.focus();
    if (readingAt != null && ctx.scrollTogether()) goToLine(tab, readingAt);
  }

  /** Leave edit mode ("Done"). Asks about unsaved changes first. Resolves to false if cancelled. */
  async function exit(tab, { force = false } = {}) {
    if (!tab?.editing) return true;
    if (tab.dirty && !force) {
      const choice = await api.confirmUnsaved({ name: tab.doc.name });
      if (choice === 'cancel') return false;
      if (choice === 'save' && !(await save(tab))) return false;
    }
    clearTimeout(tab.previewTimer);
    tab.editor.destroy();
    tab.host.remove();
    tab.editor = null;
    tab.host = null;
    tab.editing = false;
    tab.dirty = false;
    markCursorBlock(null, tab.el);
    ctx.updateTabButton(tab);
    if (force) return true;                    // the tab is closing anyway
    await ctx.renderInto(tab, tab.doc);        // show the saved version (drops edits that were discarded)
    if (tab === ctx.activeTab()) { ctx.showActiveDoc(); show(tab); }
    return true;
  }

  async function toggle(tab = ctx.activeTab()) {
    if (!tab) return;
    if (tab.editing) await exit(tab); else await enter(tab);
  }

  // ---------------------------------------------------------------- saving
  let failure = {};                          // why the last save didn't happen
  const NOT_SAVED = {
    conflict: 'Not saved — the file was changed by another program',
    readonly: 'Not saved — the file is read-only',
    'not-allowed': 'Not saved — editing wasn’t allowed',
    missing: 'Not saved — the file is no longer there',
  };
  /** For closing: whether it saved, and if not, whether the user cancelled or what went wrong. */
  async function resultOf(action, tab) {
    failure = {};
    return (await action(tab)) ? { ok: true } : { ok: false, ...failure };
  }

  async function save(tab = ctx.activeTab()) {
    if (!tab) return false;
    if (tab.untitled || !tab.doc.path) return saveAs(tab);
    if (!tab.editing) { ctx.toast('Nothing to save — click Edit to make changes'); return true; }
    const content = tab.editor.getText();
    const payload = { path: tab.doc.path, content, baseMtime: tab.baseMtime, eol: tab.doc.eol, bom: tab.doc.bom };
    let res = await api.save(payload).catch(() => ({ ok: false }));
    if (!res.ok && res.reason === 'not-allowed') {
      // e.g. the tab moved to another window: ask again, then retry once.
      const again = await api.requestEdit(tab.doc.path);
      if (again.ok) res = await api.save(payload).catch(() => ({ ok: false }));
    }
    if (!res.ok) {
      failure = { reason: NOT_SAVED[res.reason] || 'Couldn’t save the file' };
      ctx.toast(failure.reason);
      return false;
    }
    tab.savedText = content;
    tab.baseMtime = res.mtime;
    tab.doc = { ...tab.doc, content, mtime: res.mtime };
    tab.dirty = tab.editor.getText() !== tab.savedText;
    els.banner.hidden = true;
    ctx.updateTabButton(tab);
    refresh();
    ctx.onSaved?.(tab);
    ctx.toast(res.backup ? 'Saved — the original was backed up first' : 'Saved');
    return true;
  }

  async function saveAs(tab = ctx.activeTab()) {
    if (!tab) return false;
    const content = tab.editing ? tab.editor.getText() : tab.doc.content;
    let name = tab.doc.name;
    if (!/\.(md|markdown)$/i.test(name)) name = name.replace(/\.[^.]*$/, '') + '.md';     // .txt → .md
    const res = await api.saveAs({ content, suggestedName: name, defaultDir: tab.doc.dir || undefined, eol: tab.doc.eol, bom: tab.doc.bom }).catch(() => ({ ok: false }));
    if (!res.ok) {
      failure = res.reason === 'cancelled' ? { cancelled: true } : { reason: NOT_SAVED[res.reason] || 'Couldn’t save the file' };
      if (failure.reason) ctx.toast(failure.reason);
      return false;
    }
    const { doc } = res;
    const sent = tab.doc.pictures;
    tab.untitled = false;
    tab.doc = { ...doc, content };
    tab.savedText = content;
    tab.baseMtime = doc.mtime;
    tab.dirty = tab.editing ? tab.editor.getText() !== content : false;
    tab.history = [];
    await ctx.renderInto(tab, tab.editing ? { ...tab.doc, content: tab.editor.getText() } : tab.doc, { preview: tab.editing });
    ctx.updateTabButton(tab);
    if (tab === ctx.activeTab()) ctx.showActiveDoc();
    refresh();
    ctx.keepDrafts();                        // it has a place now; its recovery copy goes before the window can
    ctx.syncSoon();
    ctx.toast(`Saved as ${doc.name}`);
    if (sent?.length) await keepSentPictures(tab, sent);
    return true;
  }

  /** A document from another app has just been saved: its pictures go beside it, and its links follow them. */
  async function keepSentPictures(tab, pictures) {
    const saved = new Map();
    for (const p of pictures) {
      const res = await api.saveImage({ path: tab.doc.path, name: p.name, data: pictureBytes(p.url) });
      if (res.ok) saved.set(p.name, res.rel);
    }
    if (saved.size < pictures.length) ctx.toast('Some pictures couldn’t be saved with this document');
    if (!saved.size) return;
    if (!tab.editing) await enter(tab);
    if (!tab.editing) return;
    tab.editor.setText(swapSentPictures(tab.editor.getText(), saved));
    await save(tab);
  }

  // ---------------------------------------------------------------- pictures & tables
  const IMAGE_WHY = {
    'not-allowed': 'Pictures can only be added while you’re allowed to edit this file',
    'too-large': 'That picture is larger than 25 MB',
    'not-image': 'That isn’t a picture the app can use (PNG, JPEG, GIF, WebP, BMP or AVIF)',
    locked: 'Pictures can’t be added to a locked document — they would be saved unencrypted',
  };
  const altText = (name) => {
    const base = String(name || '').replace(/\.[^.]*$/, '');
    return !base || /^image$/i.test(base) ? 'Pasted image' : base.replace(/[-_]+/g, ' ').replace(/[[\]]/g, '').trim();
  };

  /** Save pasted or dropped pictures next to the document and link them at `pos` (or the cursor). */
  async function addImages(tab, files, pos = null) {
    if (!tab?.editing || !files?.length) return;
    if (tab.doc.locked) { ctx.toast(IMAGE_WHY.locked); return; }
    if (tab.untitled || !tab.doc.path) {
      ctx.toast('Save the document first, so its pictures can be kept next to it');
      if (!(await saveAs(tab))) return;
      pos = null;
    }
    const links = [];
    for (const f of files) {
      const res = await api.saveImage({ path: tab.doc.path, name: f.name, data: new Uint8Array(await f.arrayBuffer()) });
      if (!res.ok) { ctx.toast(IMAGE_WHY[res.reason] || res.message || 'Couldn’t save that picture'); continue; }
      links.push(`![${altText(f.name)}](${res.rel})`);
    }
    if (!links.length) return;
    tab.editor.insert(links.join('\n\n'), { pos, block: true });
    ctx.toast(links.length === 1 ? 'Picture saved in the images folder next to this document' : `${links.length} pictures saved in the images folder`);
  }

  /** Edit the table the cursor is in, or insert a new one. */
  async function editTable(tab = ctx.activeTab()) {
    if (!tab?.editing) { ctx.toast('Click Edit first, then put the cursor in a table'); return; }
    const found = tab.editor.tableAtCursor();
    let model = blankTable(3, 2);
    if (found) { try { model = parseTable(found.text); } catch { /* not a well-formed table: start a new one */ } }
    const out = await tableUi.open(model, { isNew: !found });
    if (!out) { tab.editor.focus(); return; }
    const md = formatTable(out);
    if (found) tab.editor.replaceRange(found.from, found.to, md); else tab.editor.insert(md, { block: true });
  }

  // ---------------------------------------------------------------- new documents
  /** A new unsaved document from a template, or (with `given`) from text such as an AI-written report. */
  async function newDocument(templateKey = 'blank', given = null) {
    const t = TEMPLATES[templateKey] || TEMPLATES.blank;
    untitledCount += 1;
    if (given) templateKey = 'given';
    const name = given ? (given.name || `Untitled-${untitledCount}.md`) : templateKey === 'blank' ? `Untitled-${untitledCount}.md` : `${t.name}.md`;
    const doc = {
      path: null, name, dir: '', baseUrl: '', content: given ? String(given.content || '') : t.content(), mtime: NaN,
      eol: ctx.platform() === 'win32' ? '\r\n' : '\n', bom: false, writable: true, position: 0,
      ...(given?.pictures?.length ? { pictures: given.pictures } : {}),
    };
    const tab = await ctx.openInTab(doc, { duplicate: true, scroll: 0 });
    tab.untitled = true;
    tab.draftId = given?.draftId || null;    // recovered work keeps the copy it came from
    ctx.updateTabButton(tab);
    await enter(tab);
    // A template starts "unsaved" so closing it asks first; a blank document doesn't until you type.
    if (templateKey !== 'blank') { tab.savedText = ''; tab.dirty = true; ctx.updateTabButton(tab); refresh(); }
    return tab;
  }

  // ---------------------------------------------------------------- outside changes while editing
  /** The file changed on disk. Returns true if edit mode handled it (so the reader must not re-render). */
  function onDiskChange(tab, doc) {
    if (!tab.editing) return false;
    if (!tab.dirty) {
      // Nothing to lose: take the new version quietly.
      tab.doc = { ...tab.doc, ...doc };
      tab.savedText = doc.content;
      tab.baseMtime = doc.mtime;
      tab.editor.setText(doc.content);
      tab.dirty = false;
      ctx.updateTabButton(tab);
      refresh();
      return true;
    }
    tab.pendingDisk = doc;
    if (tab === ctx.activeTab()) els.banner.hidden = false;
    return true;
  }
  $('disk-load').onclick = () => {
    const tab = ctx.activeTab();
    const doc = tab?.pendingDisk;
    if (!doc) return;
    tab.pendingDisk = null;
    els.banner.hidden = true;
    tab.doc = { ...tab.doc, ...doc };
    tab.savedText = doc.content;
    tab.baseMtime = doc.mtime;
    tab.editor.setText(doc.content);
    tab.dirty = false;
    ctx.updateTabButton(tab);
    refresh();
  };
  $('disk-keep').onclick = () => {
    // Keep editing; saving later will warn that it replaces the other program's changes.
    const tab = ctx.activeTab();
    if (tab) tab.pendingDisk = null;
    els.banner.hidden = true;
  };

  // ---------------------------------------------------------------- chrome
  /** Show the right editor (or none) for the active tab and update the toolbar. */
  function show(tab = ctx.activeTab()) {
    for (const host of els.editors.children) host.hidden = host !== tab?.host;
    const editing = !!tab?.editing;
    document.body.classList.toggle('editing', editing);
    els.pane.hidden = !editing;
    els.banner.hidden = !(editing && tab.pendingDisk);
    refresh();
    ctx.onShow?.(tab);
  }

  function refresh() {
    const tab = ctx.activeTab();
    els.edit.hidden = !tab || !!tab.doc.compare || !!tab.doc.data;           // comparisons and data files are read-only views
    els.save.hidden = !tab?.editing;
    if (!tab) return;
    paintAlign(tab);
    const locked = !tab.untitled && tab.doc.writable === false && !tab.editing;
    els.edit.classList.toggle('editing', !!tab.editing);
    els.edit.classList.toggle('locked', locked);
    els.editLabel.textContent = tab.editing ? 'Done' : locked ? 'Read-only' : 'Edit';
    els.edit.title = tab.editing ? 'Finish editing (Ctrl+E)' : locked ? 'This file is read-only. Use File → Save As… to edit a copy.' : 'Edit this document (Ctrl+E)';
    els.save.disabled = !!tab.editing && !tab.dirty && !tab.untitled;
    if (tab.editing) {
      els.status.textContent = tab.untitled ? 'Not saved yet' : tab.dirty ? 'Unsaved changes' : 'All changes saved';
      els.status.classList.toggle('dirty', !!tab.dirty || !!tab.untitled);
    }
  }

  els.edit.onclick = () => toggle();
  els.save.onclick = () => save();
  els.fmt.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });   // keep editor focus
  els.fmt.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-cmd]');
    const tab = ctx.activeTab();
    if (!b || !tab?.editing) return;
    if (b.dataset.cmd === 'table') editTable(tab);
    else if (!tab.editor.run(b.dataset.cmd) && /^(un|re)do$/.test(b.dataset.cmd)) ctx.toast(b.dataset.cmd === 'undo' ? 'Nothing to undo' : 'Nothing to redo');
  });

  // ---------------------------------------------------------------- editing permissions dialog
  async function showGrants() {
    const g = await api.listGrants();
    const section = (title, kind, list) => {
      const wrap = document.createElement('div');
      wrap.className = 'grants-group';
      wrap.innerHTML = `<h4>${title}</h4>`;
      if (!list.length) { wrap.insertAdjacentHTML('beforeend', '<div class="grants-empty">None</div>'); return wrap; }
      const ul = document.createElement('ul');
      for (const value of list) {
        const li = document.createElement('li');
        const span = document.createElement('span');
        span.textContent = value;
        const btn = document.createElement('button');
        btn.className = 'link-btn';
        btn.textContent = 'Remove';
        btn.onclick = async () => { await api.revokeGrant(kind, value); showGrants(); };
        li.append(span, btn);
        ul.appendChild(li);
      }
      wrap.appendChild(ul);
      return wrap;
    };
    els.grantsBody.replaceChildren(section('Always allowed files', 'files', g.files), section('Always allowed folders', 'folders', g.folders));
    if (!els.grants.open) els.grants.showModal();
  }
  $('grants-close').onclick = () => els.grants.close();
  $('grants-backups').onclick = () => api.openBackups();

  return {
    enter, exit, follow, realign: () => fromEditor(ctx.activeTab()), toggle, save, saveAs, newDocument,
    saveResult: (tab) => resultOf(save, tab),
    tableDirty: () => tableUi.changed(),
    saveAsResult: (tab) => resultOf(saveAs, tab), onDiskChange, show, refresh, showGrants, editTable,
    /** Pictures dropped on the window while editing go into the active document. */
    dropImages: (files) => addImages(ctx.activeTab(), files),
    /** Does this tab hold work that would be lost if it closed now? A new document counts, editing or not, unless empty. */
    hasUnsaved: (t) => (!!t.editing && t.dirty) || (!!t.untitled && !!(t.editing ? t.editor.getText() : t.doc.content).trim()),
  };
}
