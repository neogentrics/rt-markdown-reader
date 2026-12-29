// The Book window (4.0): a folder's chapters in order, front and back matter, word goals, and the whole book
// as a print PDF, an e-book or a Word file. Changes are saved as they're made.
import { buildModel } from './export-model.js';
import { prepareForEpub, graphicsOf } from './publish-ui.js';

const $ = (id) => document.getElementById(id);
const PARTS = [['front', 'Front matter'], ['chapters', 'Chapters'], ['back', 'Back matter']];

const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
};
const named = (s) => s.charAt(0).toLocaleUpperCase() + s.slice(1);
const stem = (file) => named(file.split('/').pop().replace(/\.[^.]+$/, '').replace(/^\d+[\s._-]*/, '').replace(/[_-]+/g, ' ').trim() || file);
const join = (folder, file) => `${folder.replace(/[\\/]+$/, '')}/${file}`;

export function createBookUi({ api, toast, translate, renderDocument, openPath, themeCss }) {
  const dlg = $('book-dlg');
  let state = null;
  let busy = false;
  let dragged = null;
  const t = (s, ...args) => args.reduce((out, a, i) => out.replace(`{${i}}`, a), translate(s));
  const number = (n) => n.toLocaleString();

  async function open() {
    await refresh();
    if (!dlg.open) dlg.showModal();
  }
  async function refresh() {
    await saving;
    state = await api.bookStatus();
    draw();
  }

  // ---------------------------------------------------------------- the window
  function draw() {
    const has = !!state?.book;
    $('book-empty').hidden = has;
    $('book-main').hidden = !has;
    $('book-folder').textContent = state?.name || '';
    if (!has) {
      $('book-empty-text').textContent = !state?.folder ? t('A book is a folder of chapters. Open the folder first.')
        : state.error ? t(state.error)
          : t('Make a book from this folder: its documents become the chapters, in order. It is saved as book.rtbook in the folder.');
      $('book-open-folder').hidden = !!state?.folder;
      $('book-make').hidden = !state?.folder || !!state.error || !state.files.length;
      return;
    }
    const { book } = state;
    for (const [id, key] of [['book-title', 'title'], ['book-subtitle', 'subtitle'], ['book-author', 'author'], ['book-chapter-goal', 'chapterGoal'], ['book-daily-goal', 'dailyGoal'], ['book-trim', 'trim']]) {
      const input = $(id);
      if (document.activeElement !== input) input.value = book[key] || '';
    }
    drawList();
    drawProgress();
  }

  function drawProgress() {
    const { book, words, today } = state;
    $('book-total').textContent = t('{0} words in {1} chapters', number(words), number(book.chapters.length));
    $('book-today').textContent = book.dailyGoal ? t('Today: {0} of {1} words', number(today), number(book.dailyGoal)) : t('Today: {0} words', number(today));
    const bar = $('book-today-bar');
    bar.hidden = !book.dailyGoal;
    bar.max = book.dailyGoal || 1;
    bar.value = Math.max(0, today);
  }

  function row(part, item, index, count) {
    const li = el('li', 'book-row');
    li.draggable = true;
    li.dataset.file = item.file;
    const gone = state.missing.includes(item.file);
    const name = el('button', 'book-name', stem(item.file));
    name.type = 'button';
    name.title = item.file;
    name.setAttribute('translate', 'no');
    name.disabled = gone;
    name.onclick = () => { dlg.close(); openPath(join(state.folder, item.file)); };
    const words = state.counts[item.file] ?? 0;
    const target = part === 'chapters' ? (item.goal || state.book.chapterGoal) : 0;
    const info = el('span', 'book-words', gone ? t('file not found') : target ? t('{0} of {1}', number(words), number(target)) : number(words));
    const meter = el('progress', 'book-meter');
    meter.max = target || 1;
    meter.value = words;
    meter.hidden = !target || gone;
    meter.setAttribute('aria-hidden', 'true');
    const goalInput = el('input', 'book-goal');
    goalInput.type = 'number';
    goalInput.min = '0';
    goalInput.step = '100';
    goalInput.value = item.goal || '';
    goalInput.placeholder = t('Goal');
    goalInput.setAttribute('aria-label', t('Word goal for {0}', stem(item.file)));
    goalInput.hidden = part !== 'chapters';
    goalInput.onchange = () => change((b) => { const it = b[part].find((x) => x.file === item.file); if (it) it.goal = Number(goalInput.value) || 0; });
    const button = (label, text, fn, disabled = false) => {
      const b = el('button', 'tb-btn sm', text);
      b.type = 'button';
      b.title = t(label);
      b.setAttribute('aria-label', `${t(label)}: ${stem(item.file)}`);
      b.disabled = disabled;
      b.onclick = fn;
      return b;
    };
    const where = el('select', 'book-where');
    where.setAttribute('aria-label', t('Part of the book for {0}', stem(item.file)));
    for (const [id, label] of PARTS) { const o = el('option', '', t(label)); o.value = id; where.append(o); }
    where.value = part;
    where.onchange = () => change((b) => move(b, item.file, where.value, b[where.value].length));
    li.append(name, info, meter, goalInput,
      button('Move up', '↑', () => change((b) => move(b, item.file, part, index - 1)), index === 0),
      button('Move down', '↓', () => change((b) => move(b, item.file, part, index + 1)), index === count - 1),
      where,
      button('Leave out of the book (the file stays)', '✕', () => change((b) => { b[part] = b[part].filter((x) => x.file !== item.file); })));
    li.ondragstart = (e) => { dragged = item.file; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', item.file); };
    li.ondragend = () => { dragged = null; };
    li.ondragover = (e) => { if (dragged) { e.preventDefault(); e.stopPropagation(); } };
    li.ondrop = (e) => { if (!dragged) return; e.preventDefault(); e.stopPropagation(); const file = dragged; dragged = null; change((b) => move(b, file, part, index)); };
    return li;
  }

  function move(book, file, part, index) {
    let item = null;
    for (const [id] of PARTS) {
      const at = book[id].findIndex((x) => x.file === file);
      if (at >= 0) [item] = book[id].splice(at, 1);
    }
    if (item) book[part].splice(Math.max(0, Math.min(index, book[part].length)), 0, item);
  }

  function drawList() {
    const list = $('book-list');
    const scroll = list.scrollTop;
    list.replaceChildren();
    for (const [part, label] of PARTS) {
      const items = state.book[part];
      list.append(el('h4', 'book-part', t(label)));
      const ul = el('ul', 'book-items');
      ul.dataset.part = part;
      ul.append(...items.map((item, i) => row(part, item, i, items.length)));
      if (!items.length) ul.append(el('li', 'book-none hint-text', t('Nothing here.')));
      ul.ondragover = (e) => { if (dragged) e.preventDefault(); };
      ul.ondrop = (e) => { if (!dragged) return; e.preventDefault(); const file = dragged; dragged = null; change((b) => move(b, file, part, b[part].length)); };
      list.append(ul);
    }
    list.scrollTop = scroll;
    const used = new Set(PARTS.flatMap(([p]) => state.book[p]).map((i) => i.file));
    const spare = state.files.filter((f) => !used.has(f));
    const add = $('book-add');
    add.replaceChildren();
    const first = el('option', '', spare.length ? t('Add a document…') : t('Every document is in the book'));
    first.value = '';
    add.append(first, ...spare.map((f) => { const o = el('option', '', f); o.value = f; o.setAttribute('translate', 'no'); return o; }));
    add.disabled = !spare.length;
  }

  // Each change is made to the book at once and saved in turn, so a second one can't undo the first.
  let saving = Promise.resolve();
  let edits = 0;
  function change(edit) {
    edit(state.book);
    const book = structuredClone(state.book);
    const mine = ++edits;
    saving = saving.then(async () => {
      const next = await api.bookSave(book);
      if (next?.error) toast(translate(next.error));
      else if (next && mine === edits) state = next;
      draw();
    }).catch((err) => toast(err.message));
    draw();
  }

  // ---------------------------------------------------------------- the whole book
  /** Each document of the book as a page off screen, with names that can't clash with another's. */
  async function parts(stage) {
    const out = [];
    for (const [part] of PARTS) {
      for (const { file } of state.book[part]) {
        if (state.missing.includes(file)) continue;
        const res = await api.readDoc(join(state.folder, file), { remember: false });
        if (!res?.doc) throw new Error(t('Couldn’t read {0}.', file));
        const { element, result } = await renderDocument(res.doc, stage);
        element.querySelectorAll('.copy-btn, .run-output, .fold-btn, .doc-meta').forEach((n) => n.remove());
        element.querySelectorAll('mark[data-hl]').forEach((m) => m.replaceWith(...m.childNodes));
        element.querySelectorAll('[data-line]').forEach((n) => n.removeAttribute('data-line'));
        out.push({ part, file, doc: res.doc, element, result, index: out.length });
      }
    }
    for (const p of out) {
      let head = p.element.querySelector('h1, h2, h3');
      if (!head && p.part === 'chapters') {
        head = el('h1', '', stem(p.file));
        head.id = 'title';
        p.element.prepend(head);
      }
      for (const n of p.element.querySelectorAll('[id]:not(svg [id]):not(svg)')) n.id = `b${p.index}-${n.id}`;
      p.title = head?.textContent.trim() || '';
      p.headId = head ? (head.id || (head.id = `b${p.index}-title`)) : '';
    }
    // Links: between the book's chapters they stay; to other files on this computer they can't work.
    const address = new Map(out.map((p) => [decodeURIComponent(new URL(encodeURIComponent(p.doc.name), p.doc.baseUrl).pathname).toLowerCase(), p]));
    for (const p of out) {
      for (const a of p.element.querySelectorAll('a[href]')) {
        if (a.closest('svg')) continue;
        const href = a.getAttribute('href');
        if (href.startsWith('#')) { a.setAttribute('href', `#b${p.index}-${href.slice(1)}`); continue; }
        if (/^(https?|mailto):/i.test(href)) continue;
        let to = null;
        let hash = '';
        try { const u = new URL(href, p.doc.baseUrl); to = address.get(decodeURIComponent(u.pathname).toLowerCase()); hash = decodeURIComponent(u.hash.slice(1)); } catch { /* not a link we can follow */ }
        if (to) a.setAttribute('href', `#${hash ? `b${to.index}-${hash}` : to.headId}`);
        else a.removeAttribute('href');
      }
    }
    return out;
  }

  const info = (name) => ({
    name, title: state.book.title || state.name,
    frontMatter: { title: state.book.title || state.name, subtitle: state.book.subtitle, author: state.book.author },
  });

  function epubPayload(list) {
    const graphics = [];
    const clones = list.map((p) => prepareForEpub(p.element, graphics, graphicsOf(p.element)));
    const where = new Map();
    clones.forEach((c, i) => c.querySelectorAll('[id]').forEach((n) => where.set(n.id, i)));
    const ser = new XMLSerializer();
    const toc = [];
    const chapters = clones.map((c, i) => {
      for (const a of c.querySelectorAll('a[href^="#"]')) {
        const id = decodeURIComponent(a.getAttribute('href').slice(1));
        const j = where.get(id);
        if (j != null && j !== i) a.setAttribute('href', `chapter-${j + 1}.xhtml#${encodeURIComponent(id)}`);
      }
      for (const h of c.querySelectorAll('h1[id], h2[id], h3[id]')) if (!h.closest('.footnotes')) toc.push({ chapter: i, id: h.id, text: h.textContent.trim(), level: Number(h.tagName[1]) });
      return { title: list[i].title || stem(list[i].file), html: [...c.children].map((n) => ser.serializeToString(n)).join('\n') };
    });
    return { chapters, toc, graphics };
  }

  function docxModel(list) {
    const model = [{ t: 'bookTitle', title: state.book.title || state.name, subtitle: state.book.subtitle, author: state.book.author }];
    for (const p of list) model.push({ t: 'pageBreak' }, ...buildModel(p.element));
    return model;
  }

  function pdfPayload(list) {
    const rights = list.find((p) => p.part === 'front' && /copyright/i.test(stem(p.file)));
    const body = list.filter((p) => p !== rights);
    return {
      content: body.map((p) => `<section class="book-section book-${p.part}">${p.element.innerHTML}</section>`).join('\n'),
      rights: rights ? rights.element.innerHTML : '',
      // The contents page lists what has a heading, from the chapters and the back matter.
      toc: body.filter((p) => p.part !== 'front' && p.title).map((p) => ({ id: p.headId, text: p.title, level: 1 })),
    };
  }

  /** Make the whole book as one file. Returns what the app answered. */
  async function exportBook(format) {
    if (busy) return { ok: false, error: 'An export is already running.' };
    await refresh();                       // the chapters as they are now
    if (!state?.book) return { ok: false, error: 'There is no book in the open folder.' };
    busy = true;
    const stage = el('div');
    stage.style.cssText = 'position:fixed;left:-40000px;top:0;width:720px;visibility:hidden;pointer-events:none';
    document.body.append(stage);
    for (const b of dlg.querySelectorAll('[data-book-export]')) b.disabled = true;
    try {
      toast(translate('Making the book…'));
      const list = await parts(stage);
      if (!list.length) return { ok: false, error: 'The book has no documents yet.' };
      const root = document.documentElement;
      const payload = { format, book: { trim: state.book.trim, name: state.book.title || state.name }, css: themeCss(), theme: 'light', font: root.dataset.font || 'sans', meta: info(state.name) };
      const lang = list.find((p) => p.result.lang)?.result.lang || navigator.language || 'en';
      const dir = list.find((p) => p.result.dir)?.result.dir || '';
      Object.assign(payload.meta, { lang, dir });
      if (format === 'pdf') {
        const { content, rights, toc } = pdfPayload(list);
        Object.assign(payload, { content, rights });
        payload.meta.toc = toc;
      } else if (format === 'epub') {
        Object.assign(payload, epubPayload(list), { lang });
      } else {
        payload.model = docxModel(list);
      }
      const res = await api.exportDoc(payload);
      window.__lastExport = res;            // read by the end-to-end tests
      if (res?.ok) toast(translate('Saved {0}').replace('{0}', res.path.split(/[\\/]/).pop()));
      else toast(res?.error || translate('Export cancelled'));
      return res;
    } catch (err) {
      toast(err.message);
      return { ok: false, error: err.message };
    } finally {
      busy = false;
      stage.remove();
      for (const b of dlg.querySelectorAll('[data-book-export]')) b.disabled = false;
    }
  }

  // ---------------------------------------------------------------- controls
  $('book-close').onclick = () => dlg.close();
  $('book-make').onclick = async () => { const res = await api.bookCreate(); if (res?.error) toast(translate(res.error)); state = res?.error ? state : res; draw(); };
  $('book-open-folder').onclick = async () => { await api.openFolder(); await refresh(); };
  $('book-add').onchange = (e) => { const file = e.target.value; if (file) change((b) => b.chapters.push({ file })); };
  for (const [id, key] of [['book-title', 'title'], ['book-subtitle', 'subtitle'], ['book-author', 'author'], ['book-chapter-goal', 'chapterGoal'], ['book-daily-goal', 'dailyGoal'], ['book-trim', 'trim']]) {
    $(id).onchange = (e) => change((b) => { b[key] = e.target.type === 'number' ? Number(e.target.value) || 0 : e.target.value; });
  }
  $('book-form').onsubmit = (e) => e.preventDefault();
  for (const b of dlg.querySelectorAll('[data-book-export]')) b.onclick = () => exportBook(b.dataset.bookExport);

  return { open, refresh, exportBook };
}
