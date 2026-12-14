// Where ==highlighted== words are in Markdown source, for the typing side (issue #74). The reading side draws them with
// markdown-it-mark; this finds the same runs in the text: no space just inside the == signs, and never across a blank
// line or from one block (a heading, a list item, a table row) into the next.

const BLOCK_START = /^\s{0,3}(#{1,6}\s|[-*+]\s|\d{1,9}[.)]\s|\||\x60{3}|~~~)/;
const RUN = /==(?=[^\s=])([\s\S]*?[^\s=])==(?!=)/g;

/** @param {string} text  @returns {[number, number][]} each run, == signs included, as offsets into `text` */
export function highlightSpans(text) {
  const out = [];
  const flush = (from, to) => {
    for (const m of text.slice(from, to).matchAll(RUN)) {
      if (text[from + m.index - 1] === '=') continue;       // part of a longer row of = signs
      out.push([from + m.index, from + m.index + m[0].length]);
    }
  };
  let start = 0;
  let pos = 0;
  for (const line of text.split('\n')) {
    const end = pos + line.length;
    if (!line.trim()) { if (pos > start) flush(start, pos); start = end + 1; }
    else if (BLOCK_START.test(line) && pos > start) { flush(start, pos); start = pos; }
    pos = end + 1;
  }
  if (text.length > start) flush(start, text.length);
  return out;
}
