// Your never-write list (3.15): the dialog for the list, counting it across a folder, the block for an AI
// session, the stock phrases, and keeping or sharing the file. The list is the shared file on disk (the main
// process reads and writes it, see src/main/writing/README.md); the page only asks.
const $ = (id) => document.getElementById(id);

/** A new element. `own` marks words that aren't the app's, so they're never translated. */
function make(tag, { cls, text, own, ...attrs } = {}, ...children) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (own) el.setAttribute('translate', 'no');
  if (text != null) el.textContent = text;
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  el.append(...children);
  return el;
}

const nameOf = (folder) => folder.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || folder;
const parentOf = (file) => file.replace(/[\\/][^\\/]*$/, '');
const sameFolder = (a, b) => a.replace(/[\\/]+$/, '').toLowerCase() === b.replace(/[\\/]+$/, '').toLowerCase();

/**
 * @param {object} ctx
 * @param {any} ctx.api
 * @param {() => any} ctx.activeTab
 * @param {(msg: string) => void} ctx.toast
 * @param {() => void} ctx.changed  the list or the stock phrases changed, so the checks should run again
 * @param {(text: string) => string} ctx.translate
 */
export function createPhrasesUi({ api, toast, activeTab, changed, translate }) {
  const dlg = $('phrases-dlg');
  const els = {
    problem: $('np-problem'), scope: $('np-scope'), note: $('np-scope-note'), reconnect: $('np-reconnect'),
    list: $('np-list'), empty: $('np-empty'), form: $('np-form'), phrase: $('np-phrase'), instead: $('np-instead'),
    msg: $('np-msg'), add: $('np-add'), stop: $('np-cancel-edit'), counts: $('np-counts'), countBtn: $('np-count'),
    countNote: $('np-count-note'), block: $('np-block'), stock: $('np-stock'), stockList: $('np-stock-list'),
    stockForm: $('np-stock-form'), stockNew: $('np-stock-new'), file: $('np-file'),
  };
  let view = null;               // what the main process last said: { problem, file, everywhere, folders, stock, starter, root }
  let scope = '';                // '' is the list for everywhere; otherwise a folder's path
  let editing = null;            // the phrase being changed, if any

  const folderList = (folder) => view.folders.find((f) => sameFolder(f.path, folder));
  const phrasesIn = (folder) => (folder ? folderList(folder)?.phrases ?? [] : view.everywhere);
  const docFolder = () => { const p = activeTab()?.doc?.path; return p ? parentOf(p) : ''; };

  function take(res) {
    if (res?.view) view = { ...view, ...res.view };
    return res;
  }

  // ---------------------------------------------------------------- the list
  function paintScopes() {
    const options = [{ value: '', label: 'Everywhere' }];
    const seen = new Set();
    const add = (folder, extra = '') => {
      if (!folder || [...seen].some((f) => sameFolder(f, folder))) return;
      seen.add(folder);
      const count = phrasesIn(folder).length;
      options.push({ value: folder, label: `${nameOf(folder)}${extra} (${count})`, own: true, title: folder });
    };
    for (const f of view.folders) add(f.path, f.missing ? ' – not found' : '');
    add(docFolder());
    add(view.root);
    els.scope.textContent = '';
    for (const o of options) {
      const opt = make('option', { text: o.label, value: o.value, title: o.title || '', ...(o.own ? { own: true } : {}) });
      els.scope.append(opt);
    }
    if (![...els.scope.options].some((o) => o.value === scope)) scope = '';
    els.scope.value = scope;
    els.scope.title = scope;
    els.note.textContent = scope
      ? 'This list applies to documents in this folder and the folders inside it, together with the list for everywhere.'
      : 'This list applies to every document, unless a folder’s list says otherwise.';
    els.reconnect.hidden = !(scope && folderList(scope)?.missing);
  }

  function paintList() {
    const entries = phrasesIn(scope);
    els.list.textContent = '';
    els.empty.hidden = entries.length > 0;
    for (const e of entries) {
      const row = make('li', { cls: 'np-row' });
      const words = make('span', { cls: 'np-words' }, make('strong', { text: e.phrase, own: true }));
      if (e.instead) words.append(' → ', make('span', { text: e.instead, own: true }));
      const change = make('button', { type: 'button', cls: 'link-btn', text: 'Change', 'aria-label': `Change “${e.phrase}”` });
      change.onclick = () => startEdit(e);
      const remove = make('button', { type: 'button', cls: 'link-btn', text: 'Remove', 'aria-label': `Remove “${e.phrase}”` });
      remove.onclick = async () => {
        const res = take(await api.writingPhraseRemove(scope || null, e.phrase));
        if (res?.error) els.msg.textContent = res.error; else { els.msg.textContent = ''; if (editing === e.phrase) stopEdit(); }
        paint();
        changed();
      };
      row.append(words, make('span', { cls: 'np-row-actions' }, change, remove));
      els.list.append(row);
    }
  }

  function startEdit(entry) {
    editing = entry.phrase;
    els.phrase.value = entry.phrase;
    els.instead.value = entry.instead || '';
    els.add.textContent = 'Save the change';
    els.stop.hidden = false;
    els.msg.textContent = '';
    els.phrase.focus();
  }
  function stopEdit() {
    editing = null;
    els.phrase.value = '';
    els.instead.value = '';
    els.add.textContent = 'Add to the list';
    els.stop.hidden = true;
  }

  els.form.onsubmit = async (e) => {
    e.preventDefault();
    els.msg.textContent = '';
    const phrase = els.phrase.value;
    if (!phrase.trim()) { els.msg.textContent = 'Type a word or phrase first.'; els.phrase.focus(); return; }
    // Changing a phrase's own words makes a new entry, so the old one goes first.
    const renamed = editing && editing.toLowerCase() !== phrase.trim().toLowerCase();
    const res = take(await api.writingPhraseAdd(scope || null, { phrase, instead: els.instead.value }));
    if (res?.error) { els.msg.textContent = res.error; return; }
    if (renamed) take(await api.writingPhraseRemove(scope || null, editing));
    stopEdit();
    paint();
    changed();
    els.phrase.focus();
  };
  els.stop.onclick = () => { stopEdit(); els.msg.textContent = ''; };
  els.scope.onchange = () => { scope = els.scope.value; stopEdit(); els.msg.textContent = ''; paint(); };
  $('np-reconnect-btn').onclick = async () => {
    const res = take(await api.writingPhraseReconnect(scope));
    if (res?.error) toast(res.error);
    else if (res?.moved) { toast(res.moved === 1 ? 'List reconnected' : `${res.moved} lists reconnected`); changed(); }
    // The list moved with the folder, so follow it.
    if (res?.moved && !folderList(scope)) scope = '';
    paint();
  };

  // ---------------------------------------------------------------- counting
  function paintCounts(res) {
    els.counts.textContent = '';
    if (res.none) { els.countNote.textContent = 'Open a folder to count your phrases across all of its documents. Locked documents are left out and never opened.'; return; }
    if (res.problem) { els.counts.append(make('p', { cls: 'lock-msg', text: res.problem.message })); return; }
    const left = res.skipped.length;
    els.countNote.textContent = '';
    els.counts.append(make('p', { cls: 'np-total' }, make('span', { text: nameOf(res.root), own: true })));
    els.counts.append(make('p', { text: res.files === 1 ? '1 document counted' : `${res.files} documents counted` }));
    els.counts.append(make('p', { text: res.total === 1 ? 'Found 1 time in all' : `Found ${res.total} times in all` }));
    if (left) els.counts.append(make('p', { cls: 'hint-text', text: left === 1 ? '1 document was left out (locked, too big or unreadable).' : `${left} documents were left out (locked, too big or unreadable).` }));
    if (res.truncated) els.counts.append(make('p', { cls: 'hint-text', text: 'The folder has more documents than the app lists, so this count is partial.' }));
    if (!res.phrases.length) { els.counts.append(make('p', { cls: 'hint-text', text: 'Your list has no phrases that apply in this folder yet.' })); return; }
    const table = make('ul', { cls: 'np-counts' });
    for (const row of res.phrases) {
      const li = make('li');
      const head = make('div', { cls: 'np-count-head' }, make('strong', { text: row.phrase, own: true }), make('span', { cls: 'np-n', text: String(row.count), own: true }));
      li.append(head);
      if (row.count) {
        const where = make('details');
        where.append(make('summary', { text: row.files.length === 1 ? 'In 1 document' : `In ${row.files.length} documents` }));
        const places = make('ul', { cls: 'np-where' });
        const groups = row.groups.filter((g) => g.name);
        for (const g of groups.slice(0, 12)) places.append(make('li', {}, make('span', { text: g.name, own: true }), ' ', make('span', { text: String(g.count), own: true })));
        if (groups.length) places.append(make('li', { cls: 'np-sep', 'aria-hidden': 'true' }));
        for (const f of row.files.slice(0, 8)) places.append(make('li', {}, make('span', { text: f.path.slice(res.root.length).replace(/^[\\/]+/, ''), own: true }), ' ', make('span', { text: String(f.count), own: true })));
        if (row.files.length > 8) places.append(make('li', { text: `and ${row.files.length - 8} more` }));
        where.append(places);
        li.append(where);
      }
      table.append(li);
    }
    els.counts.append(table);
  }
  els.countBtn.onclick = async () => {
    els.countBtn.disabled = true;
    els.countNote.textContent = 'Counting…';
    try { paintCounts(await api.writingPhraseCount()); } finally { els.countBtn.disabled = false; }
  };

  // ---------------------------------------------------------------- the block for an AI session
  async function paintBlock() {
    const text = await api.writingPhraseBlock(scope || null, els.stock.checked);
    els.block.value = text || translate('Your list is empty, so there is nothing to paste yet.');
    els.block.dataset.empty = text ? '' : '1';
  }
  els.stock.onchange = paintBlock;
  $('np-copy').onclick = async () => {
    if (els.block.dataset.empty) { toast('There is nothing to copy yet'); return; }
    await api.copyText(els.block.value);
    toast('Copied. Paste it at the start of your AI session.');
  };

  // ---------------------------------------------------------------- stock phrases
  function paintStock() {
    const { starter, stock } = view;
    const off = new Set(stock.remove.map((p) => p.toLowerCase()));
    els.stockList.textContent = '';
    const row = (phrase, { added }) => {
      const id = `np-s-${els.stockList.children.length}`;
      const box = make('input', { type: 'checkbox', id });
      box.checked = added || !off.has(phrase.toLowerCase());
      const label = make('label', { for: id, cls: 'np-check' }, box, make('span', { text: phrase, own: true }));
      box.onchange = async () => {
        const next = { add: [...stock.add], remove: [...stock.remove] };
        if (added) next.add = next.add.filter((p) => p !== phrase);
        else if (box.checked) next.remove = next.remove.filter((p) => p.toLowerCase() !== phrase.toLowerCase());
        else next.remove.push(phrase);
        await saveStock(next);
      };
      els.stockList.append(make('li', {}, label, ...(added ? [make('span', { cls: 'hint-text', text: 'yours' })] : [])));
    };
    for (const phrase of stock.add) row(phrase, { added: true });
    for (const phrase of starter) row(phrase, { added: false });
  }
  async function saveStock(next) {
    view.stock = await api.writingStockSet(next);
    paintStock();
    changed();
  }
  els.stockForm.onsubmit = async (e) => {
    e.preventDefault();
    const phrase = els.stockNew.value.replace(/\s+/g, ' ').trim();
    if (!phrase) return;
    const have = new Set([...view.starter, ...view.stock.add].map((p) => p.toLowerCase()));
    if (!have.has(phrase.toLowerCase())) await saveStock({ add: [...view.stock.add, phrase], remove: view.stock.remove });
    else if (view.stock.remove.some((p) => p.toLowerCase() === phrase.toLowerCase())) await saveStock({ add: view.stock.add, remove: view.stock.remove.filter((p) => p.toLowerCase() !== phrase.toLowerCase()) });
    els.stockNew.value = '';
  };

  // ---------------------------------------------------------------- keep and share
  $('np-import').onclick = async () => {
    const res = take(await api.writingPhraseImport(scope || null));
    if (res?.error) toast(res.error);
    else if (res?.added !== undefined) { toast(res.added === 1 ? '1 phrase added' : `${res.added} phrases added`); changed(); }
    paint();
  };
  $('np-export').onclick = async () => {
    const res = take(await api.writingPhraseExport());
    if (res?.error) toast(res.error); else if (res?.saved) toast('Copy saved');
  };

  // ---------------------------------------------------------------- the dialog
  function paint() {
    els.problem.hidden = !view.problem;
    els.problem.textContent = view.problem;
    paintScopes();
    paintList();
    paintStock();
    els.file.textContent = '';
    els.file.append('Every Recon Towers app on this computer reads the same file.', make('br'), make('code', { text: view.file, own: true }));
    // With a list that can't be read nothing is written, so the way in is shut rather than failing later.
    els.add.disabled = !!view.problem;
    $('np-import').disabled = !!view.problem;
    paintBlock();
  }

  async function open() {
    view = await api.writingPhrases();
    scope = '';
    stopEdit();
    els.msg.textContent = '';
    els.counts.textContent = '';
    els.countNote.textContent = view.root
      ? 'Counts how often each of your phrases appears in every document of the open folder, and which folders they’re in. Locked documents are left out and never opened.'
      : 'Open a folder to count your phrases across all of its documents. Locked documents are left out and never opened.';
    els.countBtn.disabled = !view.root;
    paint();
    if (!dlg.open) dlg.showModal();
    els.scope.focus();
  }
  $('np-close').onclick = () => dlg.close();
  $('np-done').onclick = () => dlg.close();

  return { open };
}
