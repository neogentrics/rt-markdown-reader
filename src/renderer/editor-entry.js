// The Markdown editor (CodeMirror 6). Built as its own script (dist/editor.js) and only loaded the
// first time a document is edited, so reading stays fast.
import { alignText, isWrapperLine } from '../main/core/align/align.js';
import { EditorView, Decoration, ViewPlugin, keymap, drawSelection, highlightActiveLine, dropCursor, rectangularSelection, placeholder } from '@codemirror/view';
import { EditorState, EditorSelection, StateEffect, StateField, Prec } from '@codemirror/state';
import { defaultKeymap, history, historyKeymap, indentWithTab, undo, redo } from '@codemirror/commands';
import { markdown, markdownLanguage, insertNewlineContinueMarkup } from '@codemirror/lang-markdown';
import { yamlFrontmatter } from '@codemirror/lang-yaml';
import { syntaxHighlighting, HighlightStyle, indentOnInput, bracketMatching, syntaxTree } from '@codemirror/language';
import { highlightSpans } from './editor-highlight.js';
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import { autocompletion } from '@codemirror/autocomplete';
import { markSuggestions, wordSuggestions, suggestKeys } from './suggest.js';
import { tags as t } from '@lezer/highlight';
import { findTable } from './tables.js';
import { convertPaste } from './paste.js';
import { listAround, tidy, shiftItems, numbersBack, listEnd, carriedOn } from './lists.js';

const highlight = HighlightStyle.define([
  { tag: t.heading1, fontSize: '1.35em', fontWeight: '700', color: 'var(--heading)' },
  { tag: t.heading2, fontSize: '1.2em', fontWeight: '700', color: 'var(--heading)' },
  { tag: [t.heading3, t.heading4, t.heading5, t.heading6], fontWeight: '700', color: 'var(--heading)' },
  { tag: t.strong, fontWeight: '700', color: 'var(--heading)' },
  { tag: t.emphasis, fontStyle: 'italic' },
  { tag: t.strikethrough, textDecoration: 'line-through', color: 'var(--muted)' },
  { tag: [t.link, t.url], color: 'var(--link)' },
  { tag: t.monospace, fontFamily: 'var(--font-mono)', color: 'var(--inline-code-text)' },
  { tag: t.quote, color: 'var(--text-soft)', fontStyle: 'italic' },
  { tag: [t.processingInstruction, t.meta, t.contentSeparator], color: 'var(--accent)' },
  { tag: t.list, color: 'var(--accent)' },
  { tag: [t.comment, t.angleBracket, t.tagName, t.attributeName], color: 'var(--muted)' },
  // YAML front matter
  { tag: [t.propertyName, t.definition(t.propertyName)], color: 'var(--accent)' },
  { tag: [t.string, t.special(t.string)], color: 'var(--accent-2)' },
  { tag: [t.number, t.bool, t.null, t.keyword], color: 'var(--accent-2)' },
]);

// ---------------------------------------------------------------- ==highlighted== words
const LOOK = 100;                       // lines looked at beyond what is on screen, to find where a paragraph began
const inCode = (state, pos) => {
  for (let node = syntaxTree(state).resolveInner(pos, 1); node; node = node.parent) if (/Code|Frontmatter|Comment/.test(node.name)) return true;
  return false;
};
function highlightDecorations(view) {
  const { doc } = view.state;
  const ranges = [];
  let done = 0;
  for (const range of view.visibleRanges) {
    let first = doc.lineAt(range.from).number;
    let last = doc.lineAt(range.to).number;
    for (let i = 0; i < LOOK && first > 1 && doc.line(first - 1).text.trim(); i++) first--;
    for (let i = 0; i < LOOK && last < doc.lines && doc.line(last + 1).text.trim(); i++) last++;
    const from = Math.max(done, doc.line(first).from);
    const to = doc.line(last).to;
    if (to <= from) continue;
    done = to + 1;
    for (const [a, b] of highlightSpans(doc.sliceString(from, to))) {
      if (!inCode(view.state, from + a)) ranges.push(Decoration.mark({ class: 'cm-highlight' }).range(from + a, from + b));
    }
  }
  return Decoration.set(ranges, true);
}
const highlightedWords = ViewPlugin.fromClass(class {
  constructor(view) { this.decorations = highlightDecorations(view); }
  update(u) {
    if (u.docChanged || u.viewportChanged || syntaxTree(u.startState) !== syntaxTree(u.state)) this.decorations = highlightDecorations(u.view);
  }
}, { decorations: (v) => v.decorations });

const theme = EditorView.theme({
  '&': { height: '100%', fontSize: 'calc(14.5px * var(--font-scale))', background: 'var(--page)', color: 'var(--text)' },
  '.cm-scroller': { fontFamily: 'var(--font-mono)', lineHeight: '1.65', padding: '28px 0 80px' },
  '.cm-content': { padding: '0 34px', caretColor: 'var(--accent)', maxWidth: '900px' },
  '.cm-line': { padding: '0' },
  '&.cm-focused': { outline: 'none' },
  '.cm-cursor': { borderLeftColor: 'var(--accent)', borderLeftWidth: '2px' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection': { background: 'var(--sel) !important' },
  '.cm-activeLine': { background: 'color-mix(in srgb, var(--accent) 5%, transparent)' },
  '.cm-selectionMatch': { background: 'color-mix(in srgb, var(--accent-2) 22%, transparent)' },
  '.cm-panels': { background: 'var(--chrome)', color: 'var(--text)', borderColor: 'var(--chrome-border)' },
  '.cm-panel input, .cm-panel button': { font: 'inherit' },
  '.cm-placeholder': { color: 'var(--muted)' },
  // Pop-up lists (documents, sources, suggestions): solid, in the theme's colors.
  '.cm-tooltip': { background: 'var(--page)', color: 'var(--text)', border: '1px solid var(--chrome-border)', borderRadius: '8px', boxShadow: '0 6px 22px rgba(0, 0, 0, .22)' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li': { padding: '3px 10px' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]': { background: 'var(--sel)', color: 'var(--text)', boxShadow: 'inset 3px 0 0 var(--accent)' },
  '.cm-completionDetail': { marginLeft: '1.2em', fontStyle: 'normal', fontFamily: 'var(--font-sans, system-ui)' },
});

// ---------------------------------------------------------------- Writing patterns marks
// They move with the text as you type, until the next check replaces them.
const setWritingMarks = StateEffect.define();
const writingMarks = StateField.define({
  create: () => Decoration.none,
  update(marks, tr) {
    let next = marks.map(tr.changes);
    for (const effect of tr.effects) if (effect.is(setWritingMarks)) next = effect.value;
    return next;
  },
  provide: (field) => EditorView.decorations.from(field),
});

// ---------------------------------------------------------------- formatting commands
/** Left, center, right, justify: whole blocks, saved as an HTML wrapper (core/align). */
function alignBlocks(view, how) {
  const { from, to } = view.state.selection.main;
  const c = alignText(view.state.doc.toString(), from, to, how);
  if (c) view.dispatch({ changes: { from: c.from, to: c.to, insert: c.insert }, selection: EditorSelection.range(c.selFrom, c.selTo), userEvent: 'input', scrollIntoView: true });
  view.focus();
  return true;
}

function wrap(view, before, after = before, fallback = 'text') {
  view.dispatch(view.state.changeByRange((range) => {
    const text = view.state.sliceDoc(range.from, range.to);
    const outerFrom = range.from - before.length;
    const outerTo = range.to + after.length;
    // Toggle off if the selection is already wrapped.
    if (outerFrom >= 0 && view.state.sliceDoc(outerFrom, range.from) === before && view.state.sliceDoc(range.to, outerTo) === after) {
      return {
        changes: [{ from: outerFrom, to: range.from, insert: '' }, { from: range.to, to: outerTo, insert: '' }],
        range: EditorSelection.range(outerFrom, range.to - before.length),
      };
    }
    const inner = text || fallback;
    return {
      changes: { from: range.from, to: range.to, insert: before + inner + after },
      range: EditorSelection.range(range.from + before.length, range.from + before.length + inner.length),
    };
  }));
  view.focus();
  return true;
}

/** Toggle a prefix (heading, list, quote…) on every selected line. */
// ---------------------------------------------------------------- lists: Tab, Shift+Tab and Enter

/** Swap whole lines (from line index `from`) for new ones; the cursor stays on its line, as far from its end. */
function replaceLines(view, from, lines) {
  const { state } = view;
  const first = state.doc.line(from + 1);
  const last = state.doc.line(from + lines.length);
  const insert = lines.join('\n');
  if (insert === state.sliceDoc(first.from, last.to)) return;
  const place = (pos) => {
    if (pos < first.from) return pos;
    if (pos > last.to) return pos + insert.length - (last.to - first.from);
    const line = state.doc.lineAt(pos);
    const i = line.number - 1 - from;
    const start = first.from + lines.slice(0, i).reduce((n, x) => n + x.length + 1, 0);
    return start + Math.max(0, lines[i].length - (line.to - pos));
  };
  const { anchor, head } = state.selection.main;
  view.dispatch({ changes: { from: first.from, to: last.to, insert }, selection: EditorSelection.range(place(anchor), place(head)), userEvent: 'input' });
}

const inCodeBlock = (state, pos) => {
  for (let n = syntaxTree(state).resolveInner(pos, -1); n; n = n.parent) if (/FencedCode|CodeBlock|Frontmatter/.test(n.name)) return true;
  return false;
};

/** Tab and Shift+Tab move list items a level, with their sub-items. */
function listTab(view, by) {
  const { state } = view;
  const { from, to } = state.selection.main;
  if (inCodeBlock(state, from)) return false;
  const lines = state.doc.toString().split('\n');
  const first = state.doc.lineAt(from).number - 1;
  const last = state.doc.lineAt(to).number - 1;
  const block = listAround(lines, first);
  if (block) {
    replaceLines(view, block.from, shiftItems(lines.slice(block.from, block.to + 1), first - block.from, Math.min(last, block.to) - block.from, by));
    return true;
  }
  // Four spaces in front of a paragraph would turn it into a code block, so Tab stops short of that.
  const indent = /^ */.exec(lines[first])[0].length;
  return by > 0 && !!lines[first].trim() && indent + 2 >= 4 && (first === 0 || !lines[first - 1].trim());
}

const lineChanges = (doc, changes) => changes.map(({ line, text }) => ({ from: doc.line(line + 1).from, to: doc.line(line + 1).to, insert: text }));

/**
 * Enter inside a numbered item: the Markdown keymap adds the next item and renumbers its list. Lists further down that carried on
 * the numbering move along in the same step, so one Undo takes it all back.
 */
function numberedEnter(view) {
  const { state } = view;
  const at = state.doc.lineAt(state.selection.main.head).number - 1;
  const end = listEnd(state.doc.toString().split('\n'), at);
  if (!end) return false;
  let added = null;
  if (!insertNewlineContinueMarkup({ state, dispatch: (t) => { added = t; } }) || !added) return false;
  const lines = added.newDoc.toString().split('\n');
  const now = listEnd(lines, at);
  if (!now || now.number !== end.number + 1) return false;
  const carried = carriedOn(lines, { ...now, number: end.number }, 1);
  if (!carried.length) return false;                     // nothing further down to move: Enter as it always was
  view.dispatch(state.update(
    { changes: added.changes, selection: added.newSelection, userEvent: 'input', scrollIntoView: true },
    { changes: lineChanges(added.newDoc, carried), sequential: true },
  ));
  return true;
}

/** Enter on an empty item: a sub-item steps out a level; otherwise the list (or quote) ends, with a blank line after it. */
function listEnter(view) {
  const { state } = view;
  const { empty, head } = state.selection.main;
  if (!empty || inCodeBlock(state, head)) return false;
  const line = state.doc.lineAt(head);
  const item = head === line.to && /^( *)(?:[-*+]|\d{1,9}[.)])(?: +\[[ xX]\])? *$|^>(?: *>)* *$/.exec(line.text);
  if (!item) return numberedEnter(view);
  if (item[1]) return listTab(view, -1);
  // Without the blank lines, the next words would belong to the item above, or swallow the numbered item below.
  const before = line.number > 1 && state.doc.line(line.number - 1).text.trim() ? '\n' : '';
  const after = line.number < state.doc.lines && state.doc.line(line.number + 1).text.trim() ? '\n' : '';
  const changes = [{ from: line.from, to: line.to, insert: before + after }];
  const lines = state.doc.toString().split('\n');
  const back = numbersBack(lines, line.number - 1);
  if (back) changes.push({ from: state.doc.line(line.number + 1).from, to: state.doc.line(line.number + back.length).to, insert: back.join('\n') });
  const end = listEnd(lines, line.number - 1);
  if (end) changes.push(...lineChanges(state.doc, carriedOn(lines, end, -1)));
  view.dispatch({ changes, selection: { anchor: line.from + before.length }, userEvent: 'delete', scrollIntoView: true });
  return true;
}

function linePrefix(view, prefix, { numbered = false } = {}) {
  const { state } = view;
  const lines = new Set();
  for (const r of state.selection.ranges) {
    for (let n = state.doc.lineAt(r.from).number; n <= state.doc.lineAt(r.to).number; n++) lines.add(n);
  }
  const strip = /^(\s*)(#{1,6}\s|>\s?|[-*+]\s\[[ xX]\]\s|[-*+]\s|\d+[.)]\s)/;
  const all = [...lines].map((n) => state.doc.line(n)).filter((l) => !isWrapperLine(l.text));
  const allHave = all.every((l) => (numbered ? /^\s*\d+[.)]\s/.test(l.text) : l.text.startsWith(prefix)));
  const changes = all.map((l, i) => {
    const m = l.text.match(strip);
    const existing = m ? m[0].length - m[1].length : 0;
    const from = l.from + (m ? m[1].length : 0);
    if (allHave) return { from, to: from + existing, insert: '' };
    return { from, to: from + existing, insert: numbered ? `${i + 1}. ` : prefix };
  });
  view.dispatch({ changes });
  if (all.length && (numbered || /^[-*+] /.test(prefix))) {      // sub-items sit differently under "1." and under "-"
    const lines2 = view.state.doc.toString().split('\n');
    const block = listAround(lines2, all[0].number - 1);
    if (block) replaceLines(view, block.from, tidy(lines2.slice(block.from, block.to + 1)));
  }
  view.focus();
  return true;
}

function insertBlock(view, text, selectOffset = null, selectLength = 0) {
  const { from, to } = view.state.selection.main;
  const line = view.state.doc.lineAt(from);
  const needsBreak = line.text.trim().length > 0 && from === line.to ? '\n\n' : (line.text.trim().length > 0 ? '\n' : '');
  const insert = needsBreak + text;
  const anchor = from + needsBreak.length + (selectOffset ?? text.length);
  view.dispatch({ changes: { from, to, insert }, selection: EditorSelection.range(anchor, anchor + selectLength) });
  view.focus();
  return true;
}

function link(view, image = false) {
  const { from, to } = view.state.selection.main;
  const label = view.state.sliceDoc(from, to) || (image ? 'description' : 'link text');
  const url = image ? 'image.png' : 'https://';
  const text = `${image ? '!' : ''}[${label}](${url})`;
  const urlStart = from + label.length + (image ? 4 : 3);
  view.dispatch({ changes: { from, to, insert: text }, selection: EditorSelection.range(urlStart, urlStart + url.length) });
  view.focus();
  return true;
}

const COMMANDS = {
  bold: (v) => wrap(v, '**', '**', 'bold text'),
  italic: (v) => wrap(v, '*', '*', 'italic text'),
  strike: (v) => wrap(v, '~~', '~~', 'text'),
  code: (v) => wrap(v, '`', '`', 'code'),
  h1: (v) => linePrefix(v, '# '),
  h2: (v) => linePrefix(v, '## '),
  h3: (v) => linePrefix(v, '### '),
  bullet: (v) => linePrefix(v, '- '),
  numbered: (v) => linePrefix(v, '', { numbered: true }),
  task: (v) => linePrefix(v, '- [ ] '),
  quote: (v) => linePrefix(v, '> '),
  link: (v) => link(v),
  image: (v) => link(v, true),
  codeblock: (v) => insertBlock(v, '```\ncode\n```\n', 4, 4),
  table: (v) => insertBlock(v, '| Column 1 | Column 2 | Column 3 |\n| --- | --- | --- |\n| Cell | Cell | Cell |\n', 2, 8),
  hr: (v) => insertBlock(v, '---\n'),
  'align-left': (v) => alignBlocks(v, 'left'),
  'align-center': (v) => alignBlocks(v, 'center'),
  'align-right': (v) => alignBlocks(v, 'right'),
  'align-justify': (v) => alignBlocks(v, 'justify'),
  undo: (v) => undo(v),
  redo: (v) => redo(v),
};

// ---------------------------------------------------------------- pasting & dropping
const imageFiles = (list) => [...(list || [])].filter((f) => /^image\/(png|jpe?g|gif|webp|bmp|avif)$/i.test(f.type));

function insertAt(view, from, to, text, { block = false } = {}) {
  const doc = view.state.doc;
  let insert = text;
  if (block) {
    const before = doc.sliceString(Math.max(0, from - 2), from);
    const after = doc.sliceString(to, Math.min(doc.length, to + 2));
    if (from > 0 && !before.endsWith('\n\n')) insert = (before.endsWith('\n') ? '\n' : '\n\n') + insert;
    if (to < doc.length && !after.startsWith('\n\n')) insert += after.startsWith('\n') ? '\n' : '\n\n';
    else if (to >= doc.length) insert += '\n';
  }
  view.dispatch({ changes: { from, to, insert }, selection: { anchor: from + insert.length }, scrollIntoView: true });
  view.focus();
}

const stemOf = (p) => p.split(/[\\/]/).pop().replace(/\.[^.]+$/, '');
/** Relative path from the folder of `from` to `to`, with forward slashes (for standard links). */
function relPath(from, to) {
  const a = from.replace(/\\/g, '/').split('/').slice(0, -1);
  const b = to.replace(/\\/g, '/').split('/');
  let i = 0;
  while (i < a.length && i < b.length - 1 && a[i].toLowerCase() === b[i].toLowerCase()) i++;
  return [...a.slice(i).map(() => '..'), ...b.slice(i)].map((s) => encodeURIComponent(s).replace(/%2E/g, '.')).join('/');
}

/** After [[ : documents in the open folder. Picking one finishes the link, as [[Name]] or [Name](path.md). */
function wikiCompletions(linkTargets) {
  return (context) => {
    const m = context.matchBefore(/\[\[[^\]\n|#]*$/);
    if (!m || !linkTargets) return null;
    const { files, style, from } = linkTargets();
    if (!files.length) return null;
    const counts = new Map();
    for (const f of files) { const s = stemOf(f.path).toLowerCase(); counts.set(s, (counts.get(s) || 0) + 1); }
    const after = context.state.sliceDoc(context.pos, context.pos + 2);
    const options = files.filter((f) => f.path !== from && !/\.mdlock$/i.test(f.path)).slice(0, 2000).map((f) => {
      const stem = stemOf(f.path);
      const name = counts.get(stem.toLowerCase()) > 1 ? f.rel.replace(/\\/g, '/').replace(/\.[^.]+$/, '') : stem;
      return {
        label: stem,
        detail: f.rel.replace(/\\/g, '/').split('/').slice(0, -1).join('/') || undefined,
        apply(view, _c, start, end) {
          const close = after === ']]' ? 2 : 0;
          const text = style === 'markdown' ? `[${stem}](${relPath(from, f.path)})` : `[[${name}]]`;
          const s = start - 2;
          view.dispatch({ changes: { from: s, to: end + close, insert: text }, selection: { anchor: s + text.length } });
        },
      };
    });
    return { from: m.from + 2, options, validFor: /^[^\]\n|#]*$/ };
  };
}

/** After [@ : your sources. The list shows who and when, and picking one adds its key. */
function citeCompletions(citeTargets) {
  return (context) => {
    const m = context.matchBefore(/\[[^\]\n]*@[\p{L}\p{N}_:.-]*$/u);
    if (!m || !citeTargets) return null;
    const list = citeTargets();
    if (!list.length) return null;
    const at = m.text.lastIndexOf('@');
    const options = list.slice(0, 5000).map((s) => ({ label: s.key, detail: [s.who, s.year].filter(Boolean).join(' '), info: s.title }));
    return { from: m.from + at + 1, options, validFor: /^[\p{L}\p{N}_:.-]*$/u };
  };
}

/**
 * Create an editor in `parent`.
 * @param {HTMLElement} parent
 * @param {{ doc: string, onChange: (text: string) => void, onScroll: () => void, onCursor: () => void,
 *           onImages?: (files: File[], pos: number) => void, onPasted?: (kind: string) => void,
 *           linkTargets?: () => { files: { path: string, rel: string, name: string }[], style: 'wiki'|'markdown', from: string },
 *           suggest?: () => { marks: boolean, words: boolean, say: (s: string) => string } }} opts
 */
function create(parent, { doc, onChange, onScroll, onCursor, onImages, onPasted, linkTargets, citeTargets, suggest = () => ({ marks: false, words: false, say: (s) => s }) }) {
  let plainNext = 0;                 // Ctrl+Shift+V: paste as plain text
  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc,
      extensions: [
        history(),
        drawSelection(),
        dropCursor(),
        rectangularSelection(),
        indentOnInput(),
        bracketMatching(),
        highlightActiveLine(),
        highlightSelectionMatches(),
        writingMarks,
        highlightedWords,
        EditorView.lineWrapping,
        // The --- YAML block at the top (title, author, tags…) is highlighted as YAML, not as a heading.
        yamlFrontmatter({ content: markdown({ base: markdownLanguage }) }),
        syntaxHighlighting(highlight),
        theme,
        placeholder('Start writing in Markdown…'),
        autocompletion({ override: [wikiCompletions(linkTargets), citeCompletions(citeTargets), markSuggestions(suggest), wordSuggestions(suggest)], activateOnTyping: true, icons: false, defaultKeymap: false }),
        Prec.highest(keymap.of([                          // the pop-up list takes these first
          ...suggestKeys,
          { key: 'Enter', run: listEnter },
          { key: 'Tab', run: (v) => listTab(v, 1), shift: (v) => listTab(v, -1) },
        ])),
        EditorView.contentAttributes.of({ spellcheck: 'true', autocorrect: 'on', autocapitalize: 'sentences', 'aria-label': 'Markdown editor' }),
        keymap.of([
          { key: 'Mod-b', run: COMMANDS.bold },
          { key: 'Mod-i', run: COMMANDS.italic },
          { key: 'Mod-k', run: COMMANDS.link },
          { key: 'Mod-Shift-x', run: COMMANDS.strike },
          { key: 'Mod-`', run: COMMANDS.code },
          ...defaultKeymap,
          ...historyKeymap,
          ...searchKeymap,
          indentWithTab,
        ]),
        EditorView.updateListener.of((u) => { if (u.docChanged) onChange?.(u.state.doc.toString()); if (u.selectionSet || u.docChanged) onCursor?.(); }),
        EditorView.domEventHandlers({
          keydown(e) { if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'v') plainNext = Date.now(); return false; },
          paste(e, view) {
            const cd = e.clipboardData;
            if (!cd) return false;
            const text = cd.getData('text/plain');
            const pics = imageFiles(cd.files);
            if (pics.length && !text.trim()) {
              e.preventDefault();
              onImages?.(pics, view.state.selection.main.head);
              return true;
            }
            if (Date.now() - plainNext < 1500) return false;
            const out = convertPaste({ text, html: cd.getData('text/html') });
            if (!out) return false;
            e.preventDefault();
            const { from, to } = view.state.selection.main;
            insertAt(view, from, to, out.text, { block: out.block });
            onPasted?.(out.kind);
            return true;
          },
          drop(e, view) {
            const pics = imageFiles(e.dataTransfer?.files);
            if (!pics.length) return false;
            e.preventDefault();
            const pos = view.posAtCoords({ x: e.clientX, y: e.clientY }) ?? view.state.selection.main.head;
            onImages?.(pics, pos);
            return true;
          },
        }),
      ],
    }),
  });

  let raf = 0;
  view.scrollDOM.addEventListener('scroll', () => {
    if (raf) return;
    raf = requestAnimationFrame(() => { raf = 0; onScroll?.(); });
  }, { passive: true });

  return {
    view,
    getText: () => view.state.doc.toString(),
    setText(text) {
      const head = Math.min(view.state.selection.main.head, text.length);
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text }, selection: { anchor: head } });
    },
    run(name) { const fn = COMMANDS[name]; return fn ? fn(view) : false; },
    /** Insert text at `pos` (or replace the selection), as its own paragraph if `block`. */
    insert(text, { pos = null, block = false } = {}) {
      const sel = view.state.selection.main;
      const at = pos == null ? sel : { from: Math.min(pos, view.state.doc.length), to: Math.min(pos, view.state.doc.length) };
      insertAt(view, at.from, at.to, text, { block });
    },
    /** The Markdown table the cursor is in: { from, to, text }, or null. */
    tableAtCursor() {
      const { state } = view;
      const lineNo = state.doc.lineAt(state.selection.main.head).number - 1;
      const lines = state.doc.toString().split('\n');
      const found = findTable(lines, lineNo);
      if (!found) return null;
      const from = state.doc.line(found.start + 1).from;
      const to = state.doc.line(found.end + 1).to;
      return { from, to, text: state.sliceDoc(from, to) };
    },
    replaceRange(from, to, text) {
      view.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length }, scrollIntoView: true });
      view.focus();
    },
    /** Mark places: [{ from, to, title, current }]. An empty list clears them. */
    setMarks(list) {
      const end = view.state.doc.length;
      const ranges = list.filter((m) => m.from >= 0 && m.to > m.from && m.to <= end)
        .map((m) => Decoration.mark({ class: m.current ? 'cm-writing cm-writing-current' : 'cm-writing', attributes: { title: m.title } }).range(m.from, m.to));
      view.dispatch({ effects: setWritingMarks.of(Decoration.set(ranges, true)) });
    },
    /** Bring a place into view without moving the cursor. */
    reveal(from) { view.dispatch({ effects: EditorView.scrollIntoView(Math.min(from, view.state.doc.length), { y: 'center' }) }); },
    /**
     * Put a source line (counted from 0) at the top, with the cursor on it, without taking the keyboard. With a heading given,
     * the line of that heading is looked for from there on (a heading inside a quote or a list starts later than its block).
     */
    scrollToLine(line, heading = '') {
      const { doc: text } = view.state;
      let n = Math.max(1, Math.min(line + 1, text.lines));
      if (heading) for (let i = n; i <= Math.min(text.lines, n + 500); i++) { const t = text.line(i).text; if (t.includes('#') && t.includes(heading)) { n = i; break; } }
      const at = text.line(n).from;
      view.dispatch({ selection: { anchor: at }, effects: EditorView.scrollIntoView(at, { y: 'start', yMargin: 4 }) });
    },
    /** The cursor at the start of a source line (counted from 0), that line at screen height `y`, and the keyboard here. */
    placeCursor(line, y) {
      const { doc: text } = view.state;
      const at = text.line(Math.max(1, Math.min(line + 1, text.lines))).from;
      const yMargin = Math.max(4, y - view.scrollDOM.getBoundingClientRect().top);
      view.dispatch({ selection: { anchor: at }, effects: EditorView.scrollIntoView(at, { y: 'start', yMargin }) });
      view.focus();
    },
    select(from, to) {
      view.dispatch({ selection: EditorSelection.range(from, to), effects: EditorView.scrollIntoView(from, { y: 'center' }) });
      view.focus();
    },
    focus: () => view.focus(),
    hasFocus: () => view.hasFocus,
    destroy: () => view.destroy(),
  };
}

window.__editorKit = { create, convertPaste, commands: Object.keys(COMMANDS), findView: (dom) => EditorView.findFromDOM(dom) };
