// Keeping the two sides of Edit view in step (issue #74): the paragraph you are on sits at the same height on the typing
// side and on the reading side. Lines of the source are matched to the blocks of the reading side that came from them
// (data-line), and between two such blocks the place is shared out evenly. Never by percentage of the whole document.

const HOME = 0.25;       // how far down the view the two sides agree when the cursor is out of sight

/** The blocks of the reading side that know their source line and are on show, in order. */
export function blocksOf(el) {
  const out = [];
  for (const node of el.querySelectorAll('[data-line]')) {
    const line = Number(node.dataset.line);
    const last = out[out.length - 1];
    if (last && line < last.line) continue;                  // a footnote, moved to the end of the page
    if (!node.getClientRects().length) continue;             // inside a folded section
    if (last && line === last.line) last.node = node;        // a list and its first item: the item is the closer one
    else out.push({ node, line });
  }
  return out;
}

/** The last index for which `ok` holds, in a list where it holds up to some point and not after; -1 for none. */
export function lastIndex(length, ok) {
  let lo = 0;
  let hi = length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (ok(mid)) { found = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return found;
}

const lineStart = (view, line) => view.state.doc.line(Math.min(line + 1, view.state.doc.lines)).from;
const lineTop = (view, line) => view.lineBlockAt(lineStart(view, line)).top;
const share = (at, from, to) => Math.min(1, Math.max(0, (at - from) / (to - from || 1)));

/**
 * The height on the screen at which the two sides are made to agree: the cursor's line while it is in view; once it has
 * scrolled away, a place that moves smoothly from that edge to a quarter of the way down.
 */
export function referenceY(view, desk) {
  const a = view.scrollDOM.getBoundingClientRect();
  const b = desk.getBoundingClientRect();
  const top = Math.max(a.top, b.top);
  const bottom = Math.min(a.bottom, b.bottom);
  const head = view.state.selection.main.head;
  const cursor = view.coordsAtPos(head)?.top ?? view.documentTop + view.lineBlockAt(head).top;
  if (cursor >= top && cursor <= bottom - 16) return cursor;
  const edge = cursor < top ? top : bottom - 16;
  const gone = Math.min(1, Math.abs(cursor - edge) / Math.max(1, bottom - top));
  return edge + (top + (bottom - top) * HOME - edge) * gone;
}

/** A stretch between two blocks: where it starts and ends in the source (editor heights) and on the page (screen heights). */
function stretch(view, el, blocks, i) {
  const here = blocks[i];
  const next = blocks[i + 1];
  const box = (here?.node || el).getBoundingClientRect();
  return {
    fromEdit: here ? lineTop(view, here.line) : 0,
    toEdit: next ? lineTop(view, next.line) : view.contentHeight,
    fromRead: box.top,
    toRead: next ? next.node.getBoundingClientRect().top : box.bottom,
  };
}

/** Scroll the reading side so that what the typing side has at screen height `y` is at `y` there too. */
export function toReading(view, el, desk, y) {
  const blocks = blocksOf(el);
  if (!blocks.length) return;
  const at = y - view.documentTop;
  const line = view.state.doc.lineAt(view.lineBlockAtHeight(at).from).number - 1;
  const s = stretch(view, el, blocks, lastIndex(blocks.length, (i) => blocks[i].line <= line));
  desk.scrollTop += s.fromRead + share(at, s.fromEdit, s.toEdit) * (s.toRead - s.fromRead) - y;
}

/** The other way round: scroll the typing side to match what the reading side has at screen height `y`. */
export function toTyping(view, el, desk, y) {
  const blocks = blocksOf(el);
  if (!blocks.length) return;
  const s = stretch(view, el, blocks, lastIndex(blocks.length, (i) => blocks[i].node.getBoundingClientRect().top <= y));
  view.scrollDOM.scrollTop += view.documentTop + s.fromEdit + share(y, s.fromRead, s.toRead) * (s.toEdit - s.fromEdit) - y;
}

/** Lightly mark the block of the reading side that the cursor is in (none on an empty line). */
export function markCursorBlock(view, el) {
  for (const node of el.querySelectorAll('.cursor-block')) node.classList.remove('cursor-block');
  if (!view) return;
  const line = view.state.doc.lineAt(view.state.selection.main.head);
  if (!line.text.trim()) return;
  const blocks = blocksOf(el);
  blocks[lastIndex(blocks.length, (i) => blocks[i].line <= line.number - 1)]?.node.classList.add('cursor-block');
}
