// Suggestions while typing in Edit view (#75): a short list of what the mark just typed does, and words to finish the
// one being typed (from the document itself, then an English dictionary). Arrows choose, Tab accepts, Escape closes;
// Enter always makes a new line. Each kind has its own switch.
import { EditorSelection } from '@codemirror/state';
import { syntaxTree } from '@codemirror/language';
import { completionKeymap, completionStatus, selectedCompletion, acceptCompletion, closeCompletion, startCompletion } from '@codemirror/autocomplete';
import { markOptions, documentWords, wordOptions } from './suggest-logic.js';
// SCOWL word lists, from the most common words to the less common (see THIRD_PARTY_NOTICES.md).
import en10 from 'wordlist-english/english-words-10.json';
import en20 from 'wordlist-english/english-words-20.json';
import en35 from 'wordlist-english/english-words-35.json';
import en40 from 'wordlist-english/english-words-40.json';
import us10 from 'wordlist-english/american-words-10.json';
import us20 from 'wordlist-english/american-words-20.json';
import us35 from 'wordlist-english/american-words-35.json';
import uk10 from 'wordlist-english/british-words-10.json';
import uk20 from 'wordlist-english/british-words-20.json';
import uk35 from 'wordlist-english/british-words-35.json';

const DICTIONARY = [[...en10, ...us10, ...uk10], [...en20, ...us20, ...uk20], [...en35, ...us35, ...uk35], en40];

/** Not inside code, the block of title and tags at the top, a comment, HTML or a web address. */
const inWords = (state, pos) => {
  for (let n = syntaxTree(state).resolveInner(pos, -1); n; n = n.parent) if (/Code|Frontmatter|Comment|HTML|URL|Autolink/.test(n.name)) return false;
  return true;
};
const lineBefore = (context) => {
  const line = context.state.doc.lineAt(context.pos);
  return { before: line.text.slice(0, context.pos - line.from), after: line.text.slice(context.pos - line.from) };
};

/** @param {() => { marks: boolean, words: boolean, say: (s: string) => string }} options */
export function markSuggestions(options) {
  return (context) => {
    const { marks, say } = options();
    if (!marks) return null;
    const { before, after } = lineBefore(context);
    const found = markOptions(before);
    if (!found || !inWords(context.state, context.pos)) return null;
    if (!found.heading && after && !/^[\s).,;:!?\]]/.test(after)) return null;     // putting a mark in front of words
    return {
      from: context.pos - found.typed.length,
      filter: false,
      options: found.options.map((o) => ({
        label: o.text,
        detail: say(o.what),
        type: 'suggest-mark',
        apply(view, _c, from, to) {
          const insert = o.insert.endsWith(' ') && view.state.sliceDoc(to, to + 1) === ' ' ? o.insert.slice(0, -1) : o.insert;
          const selection = o.sel ? EditorSelection.range(from + o.sel[0], from + o.sel[1]) : { anchor: from + insert.length };
          view.dispatch({ changes: { from, to, insert }, selection, userEvent: 'input.complete' });
          if (o.then === 'documents') startCompletion(view);
        },
      })),
    };
  };
}

export function wordSuggestions(options) {
  let kept = null;                                      // the document's words, counted again every few seconds
  return (context) => {
    if (!options().words) return null;
    const m = context.matchBefore(/\p{L}[\p{L}\p{M}'’]*/u);
    if (!m) return null;
    const { before, after } = lineBefore(context);
    const lead = before.slice(0, before.length - m.text.length);
    if (/^[\p{L}\p{N}_]/u.test(after) || /[\p{N}_#@\\<.:/]$/u.test(lead)) return null;      // inside a word, a tag, an address
    if (/\]\([^)]*$|\[\[[^\]]*$|\[[^\]]*@[^\s\]]*$|(?:https?:\/\/|www\.)\S*$/.test(lead)) return null;
    if (!inWords(context.state, context.pos)) return null;
    if (!kept || Date.now() - kept.at > 3000) kept = { at: Date.now(), words: documentWords(context.state.doc.toString(), m.from) };
    const list = wordOptions(m.text, kept.words, DICTIONARY);
    if (!list.length) return null;
    return { from: m.from, filter: false, options: list.map((word) => ({ label: word, type: 'suggest-word' })) };
  };
}

/**
 * The keys of every pop-up list in the editor. Enter accepts a document or a source picked after [[ or [@, as before,
 * but never a suggestion: there it makes a new line. Tab accepts either. Put this above the editor's own Enter and Tab.
 */
export const suggestKeys = [
  ...completionKeymap.filter((k) => k.key !== 'Enter'),
  {
    key: 'Enter',
    run(view) {
      if (completionStatus(view.state) === 'active' && !selectedCompletion(view.state)?.type?.startsWith('suggest')) return acceptCompletion(view);
      closeCompletion(view);
      return false;
    },
  },
  { key: 'Tab', run: acceptCompletion },
];
