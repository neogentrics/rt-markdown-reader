// Publish a folder as a website (3.17), the window side: the dialog, the progress, the result screen, and the part that
// makes each page when the main process asks (the pages are made here because the Reader's own renderer lives here).
import { createSiteHost } from './site-html.js';

const $ = (id) => document.getElementById(id);
const plural = (n, one, many) => (n === 1 ? one : many);
const megabytes = (b) => (b < 1048576 ? '1' : String(Math.round(b / 1048576)));

/** @param {{ api: any, toast: (m: string) => void, render: Function, loadMermaid: () => Promise<any>, currentTheme: () => string }} ctx */
export function createSiteUi(ctx) {
  const { api, toast } = ctx;
  const dlg = $('site-dlg');
  const parts = { ask: $('site-ask'), busy: $('site-busy'), done: $('site-done') };
  let state = null;                 // what site:start said, plus what you have chosen since
  let summary = null;
  let place = null;
  let built = null;                 // the last result
  let looking = 0;
  let host = null;

  const show = (name) => { for (const [k, el] of Object.entries(parts)) el.hidden = k !== name; };
  const say = (id, text) => { $(id).textContent = text; };
  const span = (text, cls) => { const s = document.createElement('span'); s.textContent = text; if (cls) s.className = cls; return s; };
  const named = (text) => { const s = span(text); s.setAttribute('translate', 'no'); return s; };

  // ---- the pages are made here when the main process asks
  api.onSiteHost(async ({ id, op, arg }) => {
    try {
      host ??= createSiteHost({ render: ctx.render, window, loadMermaid: ctx.loadMermaid });
      const result = await host[op](arg);
      if (op === 'end') host = null;
      await api.siteHostReply({ id, result });
    } catch (err) {
      await api.siteHostReply({ id, error: String(err?.message || err) });
    }
  });

  // ---- the questions
  function counts(box, s) {
    box.replaceChildren(
      span(`${s.pages} ${plural(s.pages, 'page', 'pages')}`),
      span(' · '),
      span(`${s.pictures} ${plural(s.pictures, 'picture', 'pictures')}`),
      span(' · '),
      span(`about ${megabytes(s.bytes)} MB`),
    );
  }

  function leftOutLine(box, left) {
    const bits = [];
    if (left.locked) bits.push(`${left.locked} locked with a password`);
    if (left.hidden) bits.push(`${left.hidden} hidden`);
    if (left.ignored) bits.push(`${left.ignored} ignored by an ignore file`);
    if (left.draft) bits.push(`${left.draft} marked as a draft`);
    if (left.big) bits.push(`${left.big} too big`);
    if (left.other) bits.push(`${left.other} that could not be used`);
    box.replaceChildren();
    if (!bits.length) return;
    box.append(span('Left out:'), span(' '));
    bits.forEach((b, i) => { if (i) box.append(span(', ')); box.append(span(b)); });
  }

  function refresh() {
    const ok = !!(state?.root && summary && summary.pages > 0 && state.out && place?.ok);
    $('site-go').disabled = !ok;
    let why = '';
    if (!state?.root) why = 'Choose a folder first.';
    else if (!summary) why = '';
    else if (summary.pages === 0) why = 'There are no documents in that folder to publish.';
    else if (!state.out) why = 'Choose where to save the site.';
    else if (place && !place.ok) why = place.message;
    say('site-why', why);
    $('site-big').hidden = !summary?.tooLarge;
  }

  async function look() {
    const mine = ++looking;
    summary = null; place = null;
    $('site-counts').replaceChildren();
    $('site-left').replaceChildren();
    $('site-list-wrap').hidden = true;
    if (!state.root) { refresh(); return; }
    say('site-counts', 'Looking at the folder…');
    const res = await api.siteLook({ root: state.root, out: state.out });
    if (mine !== looking) return;
    if (res.error) { say('site-counts', ''); say('site-why', res.error); $('site-go').disabled = true; return; }
    summary = res.summary; place = res.place;
    counts($('site-counts'), summary);
    leftOutLine($('site-left'), summary.leftOut);
    const list = $('site-list');
    list.replaceChildren(...summary.list.slice(0, 300).map((x) => {
      const li = document.createElement('li');
      li.append(named(`${x.rel}${x.kind === 'folder' ? '/' : ''}`), span(' '), span(whyText(x.why)));
      return li;
    }));
    $('site-list-wrap').hidden = !summary.list.length;
    refresh();
  }

  const WHY = {
    locked: 'locked with a password', hidden: 'hidden', link: 'a shortcut to somewhere else', ignored: 'ignored by an ignore file', draft: 'marked as a draft',
    big: 'too big', deep: 'too many folders down', many: 'over the limit of 5,000 documents', rules: 'an ignore file could not be read', unreadable: 'could not be read',
  };
  const whyText = (w) => WHY[w] || 'left out';

  function fillThemes() {
    const pick = $('site-theme');
    pick.replaceChildren(...state.themes.map((t) => {
      const o = new Option(t.id === state.current ? `${t.label} (as shown now)` : t.label, t.id);
      return o;
    }));
    pick.value = state.theme;
    swatch();
  }
  function swatch() {
    const t = state.themes.find((x) => x.id === $('site-theme').value);
    const el = $('site-swatch');
    if (t) el.style.cssText = `--sw-desk:${t.swatch.desk};--sw-page:${t.swatch.page};--sw-accent:${t.swatch.accent}`;
  }

  function fillAsk() {
    $('site-folder').value = state.root;
    $('site-name').value = state.name;
    $('site-out').value = state.out;
    $('site-zip').checked = state.zip;
    $('site-footer').checked = state.footer;
    fillThemes();
  }

  /** @param {string} [root]  a folder from the Files panel's right-click; else the open folder */
  async function open(root) {
    if (dlg.open) return;
    const res = await api.siteStart({ root: root || '', theme: ctx.currentTheme() });
    if (res.error) { toast(res.error); return; }
    state = res; summary = null; place = null; built = null;
    show('ask');
    fillAsk();
    dlg.showModal();
    look();
    (state.root ? $('site-name') : $('site-folder-pick')).focus();
  }

  async function chooseFolder() {
    const p = await api.siteChooseFolder();
    if (!p) return;
    state.root = p;
    state.name = p.split(/[\\/]/).filter(Boolean).pop() || 'Website';
    $('site-folder').value = p;
    $('site-name').value = state.name;
    look();
  }

  async function chooseOut() {
    const p = await api.siteChooseOut({ from: state.out });
    if (!p) return;
    state.out = p;
    $('site-out').value = p;
    look();
  }

  // ---- making it
  async function make() {
    state.name = $('site-name').value.trim() || state.name;
    state.theme = $('site-theme').value;
    state.zip = $('site-zip').checked;
    state.footer = $('site-footer').checked;
    show('busy');
    say('site-busy-what', 'Starting…');
    $('site-bar').value = 0;
    $('site-bar').max = 1;
    const off = api.onSiteProgress((p) => {
      $('site-bar').max = Math.max(1, p.total || 1);
      $('site-bar').value = p.done || 0;
      say('site-busy-what', p.total ? `Page ${Math.min(p.done + 1, p.total)} of ${p.total}` : 'Working…');
    });
    let res;
    try {
      res = await api.siteBuild({ root: state.root, out: state.out, name: state.name, theme: state.theme, zip: state.zip, footer: state.footer });
    } catch (err) { res = { error: String(err?.message || err) }; } finally { off?.(); }
    if (res.canceled) { show('ask'); toast('Stopped. Nothing was left behind.'); look(); return; }
    if (res.error) { show('ask'); say('site-why', res.error); toast(res.error); return; }
    built = res;
    $('site-dlg').dispatchEvent(new Event('formsaved'));
    done(res);
  }

  function done(res) {
    show('done');
    counts($('site-done-counts'), res);
    say('site-done-out', res.out);
    $('site-zip-note').textContent = '';
    if (res.zip?.path) $('site-zip-note').replaceChildren(span('Zip file:'), span(' '), named(res.zip.path));
    else if (res.zip?.error) say('site-zip-note', res.zip.error);
    const r = res.report;
    const items = [];
    for (const p of r.problems) items.push([p.page || p.target || '', p.page && p.target ? p.target : '', p.note || '']);
    for (const x of r.renamed) items.push([x.rel, '', `was renamed to ${x.to} so two pages do not share one`]);
    const notes = [];
    if (r.removed) notes.push(`${r.removed} unsafe parts were taken out of pages`);
    if (r.external) notes.push(`${r.external} pictures come from other websites, so a reader’s browser will contact them`);
    const total = items.length + notes.length + (r.more || 0);
    $('site-look').hidden = !total;
    if (total) {
      say('site-look-sum', `Needs a look (${total})`);
      const ul = $('site-look-list');
      ul.replaceChildren(...items.map(([a, b, c]) => {
        const li = document.createElement('li');
        if (a) li.append(named(a), span(' '));
        if (b) li.append(named(b), span(' '));
        li.append(span(c));
        return li;
      }), ...notes.map((n) => { const li = document.createElement('li'); li.append(span(n)); return li; }));
      if (r.more) { const li = document.createElement('li'); li.append(span(`and ${r.more} more (see the saved report)`)); ul.append(li); }
    }
    const left = res.leftOutTotal || 0;
    $('site-gone').hidden = !left;
    if (left) say('site-gone-sum', `Left out (${left})`);
    $('site-gone-list').replaceChildren(...res.leftOut.slice(0, 300).map((x) => {
      const li = document.createElement('li');
      li.append(named(`${x.rel}${x.kind === 'folder' ? '/' : ''}`), span(' '), span(whyText(x.why)));
      return li;
    }));
    if (res.tooLarge) say('site-done-big', 'This site is over 500 MB. Many web hosts will not take that much.');
    else say('site-done-big', '');
    $('site-zip-btn').hidden = !!res.zip?.path;
    $('site-open').focus();
  }

  // ---- buttons
  $('site-folder-pick').addEventListener('click', chooseFolder);
  $('site-out-pick').addEventListener('click', chooseOut);
  $('site-theme').addEventListener('change', () => { state.theme = $('site-theme').value; swatch(); });
  $('site-name').addEventListener('input', () => { state.name = $('site-name').value; });
  $('site-go').addEventListener('click', make);
  $('site-cancel').addEventListener('click', () => dlg.close());
  $('site-stop').addEventListener('click', async () => { $('site-stop').disabled = true; say('site-busy-what', 'Stopping…'); await api.siteCancel(); });
  $('site-close').addEventListener('click', () => dlg.close());
  $('site-open').addEventListener('click', () => api.siteOpen({ out: built.out }));
  $('site-show').addEventListener('click', () => api.siteReveal({ out: built.out }));
  $('site-zip-btn').addEventListener('click', async () => {
    const res = await api.siteZip({ out: built.out });
    if (res.error) { toast(res.error); return; }
    built.zip = res;
    $('site-zip-note').replaceChildren(span('Zip file:'), span(' '), named(res.path));
    $('site-zip-btn').hidden = true;
  });
  $('site-report').addEventListener('click', async () => {
    const res = await api.siteSaveReport({ out: built.out });
    if (res.error) toast(res.error);
    else if (res.path) toast('Report saved.');
  });
  dlg.addEventListener('cancel', (e) => { if (!parts.busy.hidden) e.preventDefault(); });      // Esc while it works does nothing; use Stop
  dlg.addEventListener('close', () => { $('site-stop').disabled = false; });

  return { open, busy: () => !parts.busy.hidden && dlg.open };
}
