// Writing Patterns (3.15): the panel, and the marks on the page and in the editor. The checks themselves are
// in src/main/writing/ and run here, in the page. Nothing in a document changes unless you accept a
// replacement you wrote into your own never-write list.
import writing from '../main/writing/index.js';
import { buildIndex, rangeFor } from './find.js';
import { locate } from './writing-marks.js';

const { check, applyChoices, placesOf, RULES, CONSTRUCTIONS, AI_RULE } = writing;

const PAGE = 100;               // cards shown at a time
const MOST_PAINTED = 3000;      // places marked on the page and in the editor
const nameOf = (rule) => (rule === AI_RULE.id ? AI_RULE.name : RULES.find((r) => r.id === rule)?.name || rule);
// These two are labelled with the app's own words; every other label is words from the document or your list.
const OUR_WORDS = new Set(['even-lengths', 'construction']);

function labelOf(finding) {
  if (finding.rule === 'even-lengths') return nameOf(finding.rule);
  if (finding.rule === 'construction') return CONSTRUCTIONS.find((c) => c.id === finding.key)?.label || finding.key;
  return finding.values.phrase || finding.key;
}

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

/**
 * @param {object} ctx
 * @param {any} ctx.api
 * @param {() => any} ctx.activeTab
 * @param {(msg: string) => void} ctx.toast
 * @param {(tab: any) => Promise<any>} ctx.enterEdit  start editing (asks permission as usual)
 * @param {(tab: any) => HTMLElement} ctx.deskFor
 * @param {(el: Element, tab: any) => void} ctx.reveal  unfold whatever hides an element
 * @param {(text: string) => string} ctx.translate
 * @param {() => void} ctx.openPhrases  open the never-write list
 * @param {(tab: any) => string} ctx.selectionIn  the words selected in the document, or ''
 */
export function createWritingUi({ api, activeTab, toast, enterEdit, deskFor, reveal, translate, openPhrases, selectionIn }) {
  const $ = (id) => document.getElementById(id);
  const els = {
    panel: $('writing-panel'), body: $('wp-body'), status: $('wp-status'), problem: $('wp-problem'), kept: $('wp-kept'),
    list: $('wp-list'), more: $('wp-more'), hidden: $('wp-hidden'), hiddenCount: $('wp-hidden-count'),
    hiddenList: $('wp-hidden-list'), rules: $('wp-rules'),
    aiOn: $('wp-ai-on'), aiBody: $('wp-ai-body'), aiSetup: $('wp-ai-setup'), aiSettings: $('wp-ai-settings'),
    aiRun: $('wp-ai-run'), aiStop: $('wp-ai-stop'), aiClear: $('wp-ai-clear'), aiStatus: $('wp-ai-status'),
  };
  const session = new WeakMap();   // tab -> choices that aren't saved (unsaved and locked documents)
  let open = false;
  let result = null;               // the last check: { tab, source, findings, context, shown, ignored, rejected }
  let current = null;              // { finding, place }
  let marks = null;                // where the shown findings are on the page: { index, ranges: Map<spot, Range> }
  let limit = PAGE;
  let run = 0;
  let timer = 0;
  let took = 0;                    // how long the last check took, in milliseconds
  let sessionIds = 0;
  const aiNotes = new WeakMap();   // tab -> { source, epoch, findings }: what the AI pass said about this document, kept only until it's closed
  let aiEpoch = 0;                 // turning the AI pass off forgets what it said
  let aiVersion = 0;               // changes when its notes do, so the checks are drawn again
  let aiAsk = null;                // { id } while a request is out
  let aiIds = 0;
  // A long document takes longer to check, so it waits for a longer pause in your typing.
  const pause = () => Math.max(600, Math.min(4000, took * 3));

  const checkable = (tab) => !!tab && !tab.doc.compare && !tab.doc.needsPassword && !tab.doc.data;
  const textOf = (tab) => (tab.editing && tab.editor ? tab.editor.getText() : tab.doc.content);
  const editorMatches = (tab) => tab.editing && !!tab.editor && tab.editor.getText() === result.source;
  const sessionOf = (tab) => {
    if (!session.has(tab)) session.set(tab, { ignored: [], rejected: [] });
    return session.get(tab);
  };

  // ---------------------------------------------------------------- marks
  const unpaint = () => {
    if (globalThis.CSS?.highlights) { CSS.highlights.delete('nmr-writing'); CSS.highlights.delete('nmr-writing-current'); }
  };

  const clearEditor = () => result?.tab.editor?.setMarks([]);

  /** Find the shown findings' places on the page again (after a check, or when the page is redrawn). */
  function place() {
    marks = null;
    if (!result) return;
    const { tab, source, shown } = result;
    const index = buildIndex(tab.el);
    const blocks = [];
    const seen = new Set();
    for (const { node, start } of index.nodes) {
      const el = node.parentElement?.closest('[data-line]');
      if (el && tab.el.contains(el) && !seen.has(el)) { seen.add(el); blocks.push({ line: Number(el.dataset.line), offset: start }); }
    }
    blocks.sort((a, b) => a.line - b.line);
    const spots = shown.flatMap((f) => f.spots).slice(0, MOST_PAINTED);
    const found = locate(index.text, blocks, source, spots);
    marks = { index, ranges: new Map() };
    found.forEach((at, i) => { if (at) marks.ranges.set(spots[i], rangeFor(index, at.start, at.end)); });
  }

  function paint() {
    const now = result && current ? current.finding.spots[current.place] : null;
    if (globalThis.CSS?.highlights && globalThis.Highlight) {
      unpaint();
      if (marks?.ranges.size) {
        const all = new Highlight();
        for (const [spot, range] of marks.ranges) if (spot !== now) all.add(range);
        all.priority = 1;
        CSS.highlights.set('nmr-writing', all);
        const range = marks.ranges.get(now);
        if (range) {
          const one = new Highlight(range);
          one.priority = 2;
          CSS.highlights.set('nmr-writing-current', one);
        }
      }
    }
    if (!result?.tab.editor) return;
    if (!editorMatches(result.tab)) return;      // the text moved on: the editor's marks move with it until the next check
    const list = [];
    for (const finding of result.shown) {
      const title = `${translate(nameOf(finding.rule))}: ${translate(finding.reason)}`;
      for (const spot of finding.spots) {
        if (list.length >= MOST_PAINTED) break;
        list.push({ from: spot.start, to: spot.end, title, current: spot === now });
      }
    }
    result.tab.editor.setMarks(list);
  }

  // ---------------------------------------------------------------- the panel
  function card(finding, i) {
    const here = current?.finding === finding ? current.place : 0;
    const item = make('li', { cls: current?.finding === finding ? 'wp-card current' : 'wp-card', 'data-i': i });
    item.append(
      make('p', { cls: 'wp-rule', text: nameOf(finding.rule) }),
      make('button', { type: 'button', cls: 'wp-quote', own: true, text: finding.spots[here].quote, 'data-do': 'show' }),
      make('p', { cls: 'wp-reason', text: finding.reason, ...(finding.rule === AI_RULE.id ? { own: true } : {}) }),
    );
    const instead = finding.rule === 'banned-phrase' ? finding.values.instead : '';
    if (instead) item.append(make('p', { cls: 'wp-instead' }, make('span', { text: 'Use instead:' }), ' ', make('strong', { own: true, text: instead })));
    if (finding.spots.length > 1) {
      item.append(make('div', { cls: 'wp-places' },
        make('button', { type: 'button', cls: 'tb-btn wp-step', text: '‹', title: 'Previous place', 'aria-label': 'Previous place', 'data-do': 'prev' }),
        make('span', { text: `Place ${here + 1} of ${finding.spots.length}` }),
        make('button', { type: 'button', cls: 'tb-btn wp-step', text: '›', title: 'Next place', 'aria-label': 'Next place', 'data-do': 'next' })));
    }
    item.append(make('div', { cls: 'wp-actions' },
      make('button', { type: 'button', cls: 'tb-btn wp-do', text: 'Accept', title: instead ? 'Put your replacement in' : 'Fix it: go to these words in the editor', 'data-do': 'accept' }),
      make('button', { type: 'button', cls: 'tb-btn wp-do', text: 'Reject', title: 'It’s fine here: hide this mark in this spot', 'data-do': 'reject' }),
      make('button', { type: 'button', cls: 'tb-btn wp-do', text: 'Ignore', title: 'It’s fine in this folder: stop marking this here and in the folders inside', 'data-do': 'ignore' })));
    return item;
  }

  function hiddenRow(label, rule, where, undo) {
    const button = make('button', { type: 'button', cls: 'link-btn', text: 'Show again' });
    button.onclick = undo;
    const about = make('p', { cls: 'wp-reason' }, make('span', { text: where.folder ? 'Fine in this folder:' : 'Fine here' }));
    if (where.folder) about.append(' ', make('span', { own: true, text: where.folder }));
    return make('li', {}, make('p', { cls: 'wp-rule', text: nameOf(rule) }), make('p', { cls: 'wp-label', own: !OUR_WORDS.has(rule), text: label }), about, button);
  }

  function renderHidden() {
    const { tab, ignored, rejected } = result;
    const again = async (change) => { await change(); await reload(); (els.hidden.hidden ? els.body : els.hidden.querySelector('summary')).focus(); };
    const rows = [
      ...ignored.map((c) => hiddenRow(c.label, c.rule, { folder: c.folder }, () => again(() => {
        if (c.local) { const mine = sessionOf(tab); mine.ignored = mine.ignored.filter((x) => x.id !== c.id); return null; }
        return api.writingUnignore(c.folder, c.rule, c.key);
      }))),
      ...rejected.map((c) => hiddenRow(c.label, c.rule, {}, () => again(() => {
        if (c.local) { const mine = sessionOf(tab); mine.rejected = mine.rejected.filter((x) => x.id !== c.id); return null; }
        return api.writingUnreject(tab.doc.path, c.id);
      }))),
    ];
    els.hidden.hidden = !rows.length;
    els.hiddenCount.textContent = ` (${rows.length})`;
    els.hiddenList.replaceChildren(...rows);
  }

  function renderList() {
    const { shown, context } = result;
    els.status.textContent = !shown.length ? 'Nothing to mark.' : shown.length === 1 ? '1 mark' : `${shown.length} marks`;
    els.problem.textContent = context.problem;
    els.problem.hidden = !context.problem;
    els.kept.hidden = context.kept;
    els.list.replaceChildren(...shown.slice(0, limit).map(card));
    els.more.hidden = shown.length <= limit;
    renderHidden();
  }

  function blank(message) {
    unpaint();
    clearEditor();
    result = null;
    current = null;
    marks = null;
    els.status.textContent = message;
    els.list.replaceChildren();
    els.hiddenList.replaceChildren();
    for (const el of [els.problem, els.kept, els.more, els.hidden]) el.hidden = true;
  }

  /** Apply what you've said before to the findings, then show what's left. */
  function sift() {
    const mine = session.get(result.tab) || { ignored: [], rejected: [] };
    result.ignored = [...result.context.ignored, ...mine.ignored];
    result.rejected = [...result.context.rejected, ...mine.rejected];
    result.shown = applyChoices(result.findings, { ignored: result.ignored, rejected: result.rejected }).shown;
    if (current && !result.shown.includes(current.finding)) current = null;
    renderList();
    place();
    paint();
  }

  async function reload() {
    if (!result) return;
    const mine = result;
    const context = await api.writingContext(mine.tab.doc.path || '');
    if (result !== mine) return;
    result.context = context;
    sift();
  }

  async function refresh() {
    clearTimeout(timer);
    if (!open) return;
    const id = ++run;
    const tab = activeTab();
    if (!checkable(tab)) {
      if (tab?.doc.needsPassword) session.delete(tab);           // locking drops what was read from it
      blank(tab ? 'This kind of view isn’t checked.' : 'Open a document first');
      return;
    }
    if (result && result.tab !== tab) blank('Checking…');
    if (!result) els.status.textContent = 'Checking…';
    const context = await api.writingContext(tab.doc.path || '');
    if (id !== run || !checkable(tab)) return;
    for (const box of els.rules.querySelectorAll('input')) box.checked = !context.off.includes(box.value);
    const source = textOf(tab);
    const asked = JSON.stringify([context.off, context.banned, context.stock, context.ai, aiVersion]);
    paintAi(tab, context);
    if (result?.tab === tab && result.source === source && result.asked === asked) {
      // Nothing to check again. The page may have been redrawn, or a choice changed in another window.
      const same = JSON.stringify(result.context) === JSON.stringify(context);
      result.context = context;
      if (same) { place(); paint(); } else sift();
      return;
    }
    els.status.textContent = 'Checking…';
    await new Promise((done) => setTimeout(done, 20));        // let that be drawn first
    if (id !== run) return;
    let findings;
    try {
      const began = performance.now();
      ({ findings } = check(source, { off: context.off, banned: context.banned, stock: context.stock }));
      took = performance.now() - began;
    } catch (err) {
      console.error(err);
      blank('The check couldn’t finish.');
      return;
    }
    if (context.ai) findings = [...findings, ...freshNotes(aiNotes.get(tab), source)];
    const was = current && result?.tab === tab ? current.finding : null;
    if (result?.tab !== tab) limit = PAGE;
    result = { tab, source, asked, context, findings };
    const again = was && findings.find((f) => f.rule === was.rule && f.key === was.key);
    current = again ? { finding: again, place: 0 } : null;
    sift();
  }

  // ---------------------------------------------------------------- the optional AI pass
  const isLocked = (tab) => /\.mdlock$/i.test(tab?.doc?.path || '');
  const flat = (text) => text.replace(/\s+/g, ' ');

  /** What the AI pass said about this document, as far as it still holds in the text as it is now. */
  function freshNotes(saved, source) {
    if (!saved || saved.epoch !== aiEpoch) return [];
    const out = [];
    for (const finding of saved.findings) {
      const [spot] = finding.spots;
      let start = spot.start;
      if (saved.source !== source && flat(source.slice(start, spot.end)) !== spot.quote) {
        start = source.indexOf(spot.quote);
        if (start < 0) continue;
      }
      out.push({ ...finding, spots: [{ ...spot, start, end: start + (spot.end - spot.start) }] });
    }
    return out;
  }

  function aiMessage(...lines) {
    els.aiStatus.replaceChildren(...lines.filter(Boolean).map((text) => make('span', { text, cls: 'wp-line' })));
  }

  /** The AI pass's controls: its own switch, and whether it can run now. */
  async function paintAi(tab, context) {
    els.aiOn.checked = !!context.ai;
    els.aiBody.hidden = !context.ai;
    if (!context.ai) return;
    els.aiClear.hidden = !(aiNotes.get(tab)?.epoch === aiEpoch);
    els.aiRun.hidden = !!aiAsk;
    els.aiStop.hidden = !aiAsk;
    const status = await api.aiStatus();
    const locked = isLocked(tab);
    els.aiSetup.hidden = status.ready || locked;
    els.aiSettings.hidden = status.ready || locked;
    if (!status.ready) els.aiSetup.textContent = 'AI Assist isn’t set up yet. Choose a service and add your key in AI Assist Settings, and the AI pass uses it.';
    els.aiRun.disabled = !status.ready || locked || !!aiAsk;
    if (locked && !aiAsk) aiMessage('AI assist is off for locked documents, so their text never leaves this computer.');
  }

  async function askAi() {
    const tab = activeTab();
    if (!tab || !checkable(tab) || isLocked(tab) || aiAsk) return;
    const source = textOf(tab);
    const selection = selectionIn(tab);
    const id = `writing-${++aiIds}`;
    aiAsk = { id };
    els.aiRun.hidden = true;
    els.aiStop.hidden = false;
    aiMessage('Asking the AI…');
    let res;
    try {
      res = await api.writingAi({ id, path: tab.doc.path || '', text: source, selection, title: tab.doc.name });
    } catch (err) {
      res = { error: err.message };
    }
    aiAsk = null;
    els.aiRun.hidden = false;
    els.aiStop.hidden = true;
    if (res.error) { aiMessage(res.error); return; }
    if (res.unreadable) { aiMessage('The AI’s answer couldn’t be read, so nothing was marked. You can try again.'); return; }
    aiNotes.set(tab, { source, epoch: aiEpoch, findings: res.findings });
    aiVersion++;
    const n = res.findings.length;
    aiMessage(
      !n ? 'The AI found nothing to point out.' : n === 1 ? '1 note from the AI.' : `${n} notes from the AI.`,
      res.dropped ? (res.dropped === 1 ? '1 was left out because its words aren’t in the text.' : `${res.dropped} were left out because their words aren’t in the text.`) : '',
    );
    if (tab === activeTab()) refresh();
  }

  /** The document, or the page showing it, may have changed. */
  function schedule() {
    if (!open) return;
    const tab = activeTab();
    if (!tab) { close(); return; }
    if (!checkable(tab)) { refresh(); return; }                 // clear at once: the document may just have locked
    const same = result?.tab === tab;
    if (result && !same) { run++; blank('Checking…'); }
    clearTimeout(timer);
    timer = setTimeout(refresh, same ? pause() : 60);
  }

  /** Text is being typed. The page's marks go until the next check: keeping them up to date slows the typing. */
  function typing(tab) {
    if (!open || result?.tab !== tab) return;
    clearTimeout(timer);
    timer = setTimeout(refresh, pause() + 400);     // the redrawn page asks again; this covers it if nothing is redrawn
    if (marks) { marks = null; unpaint(); }
  }

  // ---------------------------------------------------------------- going to a place
  function select(finding, placeAt) {
    current = { finding, place: placeAt };
    const i = result.shown.indexOf(finding);
    const old = els.list.querySelector(`[data-i="${i}"]`);
    for (const el of els.list.querySelectorAll('.wp-card.current')) el.classList.remove('current');
    if (!old) return null;
    const next = card(finding, i);
    const focused = old.contains(document.activeElement) ? document.activeElement.dataset.do : null;
    old.replaceWith(next);
    if (focused) next.querySelector(`[data-do="${focused}"]`)?.focus();
    return next;
  }

  function show(finding, placeAt) {
    select(finding, placeAt);
    const { tab } = result;
    const spot = finding.spots[placeAt];
    const range = marks?.ranges.get(spot);
    if (range?.startContainer.isConnected) {
      reveal(range.startContainer.parentElement, tab);
      const desk = deskFor(tab);
      const r = range.getBoundingClientRect();
      const d = desk.getBoundingClientRect();
      if (r.top < d.top + 48 || r.bottom > d.bottom - 48) desk.scrollTo({ top: Math.max(0, desk.scrollTop + (r.top - d.top) - desk.clientHeight / 3), behavior: 'auto' });
    }
    if (editorMatches(tab)) tab.editor.reveal(spot.start);
    paint();
  }

  // ---------------------------------------------------------------- accept, reject, ignore
  /** Go to the words in the editor; a replacement you wrote into your list is put in for you. */
  async function accept(finding, placeAt) {
    const { tab, source } = result;
    const spot = finding.spots[placeAt];
    const wanted = source.slice(spot.start, spot.end);
    if (!tab.editing) await enterEdit(tab);
    if (!tab.editing || tab !== activeTab()) return;
    if (tab.editor.getText().slice(spot.start, spot.end) !== wanted) {
      toast('The text has changed, so it was checked again');
      refresh();
      return;
    }
    const instead = finding.rule === 'banned-phrase' ? finding.values.instead : '';
    if (!instead) { tab.editor.select(spot.start, spot.end); return; }
    if (wanted.replace(/\s+/g, ' ') !== spot.quote) {
      tab.editor.select(spot.start, spot.end);
      toast('There’s formatting inside these words, so change them yourself');
      return;
    }
    const capital = /^\p{Lu}/u.test(wanted) && /^\p{Ll}/u.test(instead);
    tab.editor.replaceRange(spot.start, spot.end, capital ? instead[0].toUpperCase() + instead.slice(1) : instead);
    toast('Changed. Undo with Ctrl+Z; nothing is saved until you save or close');
  }

  /** "Fine here" (reject) or "fine in this folder" (ignore). */
  async function dismiss(kind, finding) {
    const { tab, context } = result;
    const at = result.shown.indexOf(finding);
    const choice = { rule: finding.rule, key: finding.key, label: labelOf(finding) };
    if (kind === 'reject') choice.spots = placesOf(finding);
    const stored = context.kept && await (kind === 'reject' ? api.writingReject : api.writingIgnore)(tab.doc.path, choice);
    if (!stored) sessionOf(tab)[kind === 'reject' ? 'rejected' : 'ignored'].push({ ...choice, id: `here-${++sessionIds}`, local: true });
    await reload();
    // Keyboard users carry on from the card that took its place.
    const next = els.list.children[Math.min(at, els.list.children.length - 1)];
    (next?.querySelector('.wp-quote') || els.body).focus();
  }

  // ---------------------------------------------------------------- opening and closing
  function openPanel() {
    open = true;
    limit = PAGE;
    els.panel.hidden = false;
    document.body.classList.add('writing-open');
    els.body.focus({ preventScroll: true });
    refresh();
  }

  function close() {
    if (!open) return;
    const hadFocus = els.panel.contains(document.activeElement);
    open = false;
    run++;
    clearTimeout(timer);
    blank('');
    els.panel.hidden = true;
    document.body.classList.remove('writing-open');
    if (hadFocus) activeTab()?.editor?.focus();
  }

  function toggle() {
    if (open) close();
    else if (!activeTab()) toast('Open a document first');
    else openPanel();
  }

  /** Something asked for the sidebar. On a narrow window the panel is in its place, so it closes. */
  function makeRoom() {
    if (!open || !matchMedia('(max-width: 1100px)').matches) return false;
    close();
    return true;
  }

  els.rules.replaceChildren(...RULES.map((rule) => {
    const box = make('input', { type: 'checkbox', value: rule.id });
    box.onchange = async () => {
      await api.writingSetOff([...els.rules.querySelectorAll('input')].filter((b) => !b.checked).map((b) => b.value));
      refresh();
    };
    return make('label', { cls: 'wp-check' }, box, make('span', { text: rule.name }));
  }));
  $('wp-close').onclick = close;
  $('wp-phrases').onclick = () => openPhrases?.();
  els.aiOn.onchange = async () => {
    await api.writingAiSet(els.aiOn.checked);
    if (!els.aiOn.checked) { aiEpoch++; aiVersion++; aiMessage(); if (aiAsk) api.aiCancel(aiAsk.id); }
    refresh();
  };
  els.aiRun.onclick = askAi;
  els.aiStop.onclick = () => { if (aiAsk) api.aiCancel(aiAsk.id); };
  els.aiClear.onclick = () => { aiEpoch++; aiVersion++; aiMessage(); refresh(); };
  els.aiSettings.onclick = () => api.runCommand('ai-settings');
  $('wp-again').onclick = () => { result = result && { ...result, asked: null }; refresh(); };
  els.more.onclick = () => { limit += PAGE; renderList(); };

  els.list.addEventListener('click', (e) => {
    const button = e.target.closest('[data-do]');
    const finding = button && result?.shown[Number(button.closest('[data-i]').dataset.i)];
    if (!finding) return;
    const here = current?.finding === finding ? current.place : 0;
    const count = finding.spots.length;
    switch (button.dataset.do) {
      case 'show': show(finding, here); break;
      case 'prev': show(finding, (here + count - 1) % count); break;
      case 'next': show(finding, (here + 1) % count); break;
      case 'accept': select(finding, here); accept(finding, here); break;
      default: dismiss(button.dataset.do, finding);
    }
  });

  // Clicking a marked place on the page picks out its card.
  document.addEventListener('click', (e) => {
    if (!open || !result || !marks || !result.tab.el.contains(e.target) || e.target.closest('a, button, input, summary')) return;
    if (!getSelection().isCollapsed) return;
    const point = document.caretRangeFromPoint(e.clientX, e.clientY);
    if (!point) return;
    for (const finding of result.shown) {
      const placeAt = finding.spots.findIndex((spot) => marks.ranges.get(spot)?.isPointInRange(point.startContainer, point.startOffset));
      if (placeAt < 0) continue;
      const i = result.shown.indexOf(finding);
      if (i >= limit) { limit = (Math.floor(i / PAGE) + 1) * PAGE; renderList(); }
      select(finding, placeAt)?.scrollIntoView({ block: 'nearest' });
      paint();
      return;
    }
  });

  return {
    toggle,
    close,
    schedule,
    typing,
    makeRoom,
    isOpen: () => open,
    contains: (el) => els.panel.contains(el),
  };
}
