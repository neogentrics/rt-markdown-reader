// Lists as Markdown needs them: a sub-item starts under its parent’s words (2 spaces under "- ", 3 under "1. "),
// numbers count per level, and a new numbered sub-list starts at 1 (any other number there isn’t read as a list).
// Pure text functions, so they’re easy to test.

const ITEM = /^( *)(?:([-*+])|(\d{1,9})([.)]))( +|$)(\[[ xX]\](?: +|$))?(.*)$/;
const FENCE = /^ *(\x60{3}|~~~)/;

export const isItem = (line) => ITEM.test(line);

/** First and last line (0-based) of the list around line `at`, or null when `at` isn’t part of one. */
export function listAround(lines, at) {
  const part = (i) => {
    if (i < 0 || i >= lines.length) return false;
    if (isItem(lines[i]) || /^ +\S/.test(lines[i])) return true;
    if (lines[i].trim()) return false;
    let j = i;
    while (j < lines.length && !lines[j].trim()) j += 1;
    return j < lines.length && (isItem(lines[j]) || /^ +\S/.test(lines[j]));
  };
  if (!part(at)) return null;
  let from = at;
  let to = at;
  while (part(from - 1)) from -= 1;
  while (part(to + 1)) to += 1;
  while (from <= to && !isItem(lines[from])) from += 1;
  return from <= to && at >= from ? { from, to } : null;
}

/** Each line of a list block: an item with its depth, or a line that belongs to the item above it. */
function parse(block) {
  const rows = [];
  const indents = [];
  let fenced = false;
  for (const line of block) {
    const m = !fenced && ITEM.exec(line);
    if (FENCE.test(line.replace(ITEM, '$7'))) fenced = !fenced;
    if (!m) { rows.push({ text: line }); continue; }
    const [, indent, bullet, number, delim, gap, task = '', rest] = m;
    while (indents.length && indent.length < indents[indents.length - 1] + 2) {
      if (indent.length >= indents[indents.length - 1]) break;
      indents.pop();
    }
    if (!indents.length || indent.length >= indents[indents.length - 1] + 2) indents.push(indent.length);
    rows.push({ item: true, level: indents.length - 1, indent: indent.length, bullet, number: number && Number(number), delim, gap: gap || ' ', task, rest });
  }
  return rows;
}

function write(rows) {
  const columns = [];                                  // where each level’s words start
  const counts = [];
  let shift = 0;
  return rows.map((r) => {
    if (!r.item) return r.text.trim() ? ' '.repeat(Math.max(0, /^ */.exec(r.text)[0].length + shift)) + r.text.trimStart() : r.text;
    const level = Math.max(0, Math.min(r.level, columns.length));
    columns.length = level;
    counts.length = level + 1;
    const indent = level ? columns[level - 1] : 0;
    let marker = r.bullet;
    if (r.number !== undefined) {
      counts[level] = counts[level] === undefined ? (level === 0 ? r.number : 1) : counts[level] + 1;
      marker = `${counts[level]}${r.delim}`;
    } else counts[level] = undefined;
    shift = indent - r.indent;
    columns.push(indent + marker.length + 1);
    return `${' '.repeat(indent)}${marker}${r.gap}${r.task}${r.rest}`;
  });
}

/** The list block with its indents and numbers put right. */
export const tidy = (block) => write(parse(block));

/**
 * Move the items on block lines `first`..`last` one level in (by = 1) or out (by = -1), their sub-items with them.
 * Returns the new block.
 */
export function shiftItems(block, first, last, by) {
  const rows = parse(block);
  const picked = [];
  for (let i = 0; i < rows.length; i += 1) if (rows[i].item && i >= first && i <= last) picked.push(i);
  if (!picked.length) {                                // the cursor is on an item’s second line: its item moves
    for (let i = Math.min(first, rows.length - 1); i >= 0; i -= 1) if (rows[i].item) { picked.push(i); break; }
  }
  const moved = new Set();
  for (const i of picked) {
    if (moved.has(i)) continue;                        // already went along with the item above
    const { level } = rows[i];
    const above = rows.slice(0, i).reverse().find((r) => r.item);
    if (by > 0 && (!above || above.level < level)) continue;   // the first item of a level has nothing to go under
    if (by < 0 && level === 0) continue;
    for (let j = i; j < rows.length; j += 1) {
      if (j > i && rows[j].item && rows[j].level <= level) break;
      if (!rows[j].item) continue;
      rows[j].level += by;
      moved.add(j);
    }
  }
  return write(rows);
}

/**
 * An empty numbered item (line `at`) is about to go: the numbers that moved up to make room for it move back.
 * Returns the lines after it as they should now read, up to the last one that changes, or null.
 */
export function numbersBack(lines, at) {
  const empty = ITEM.exec(lines[at]);
  if (!empty || empty[3] === undefined) return null;
  const [, indent, , number, delim] = empty;
  let expect = Number(number) + 1;
  const out = lines.slice(at + 1);
  let changed = 0;
  for (let i = 0; i < out.length; i += 1) {
    const line = out[i];
    if (!line.trim()) continue;
    const m = ITEM.exec(line);
    if (m && m[1] === indent) {
      if (m[3] === undefined || m[4] !== delim || Number(m[3]) !== expect) break;
      out[i] = `${indent}${expect - 1}${delim}${line.slice(indent.length + m[3].length + delim.length)}`;
      expect += 1;
      changed = i + 1;
    } else if (line.search(/\S/) <= indent.length) break;
  }
  return changed ? out.slice(0, changed) : null;
}

/**
 * The last numbered item of the list around line `at`, at the level of the item on that line: { indent, delim, number, line }, where
 * `line` is the list block’s last line. Null when `at` isn’t a numbered item at the list’s own level.
 */
export function listEnd(lines, at) {
  const block = listAround(lines, at);
  const here = block && ITEM.exec(lines[at]);
  if (!here || here[3] === undefined || here[1] !== ITEM.exec(lines[block.from])[1]) return null;
  for (let i = block.to; i >= block.from; i -= 1) {
    const m = ITEM.exec(lines[i]);
    if (m && m[1] === here[1]) return m[3] === undefined ? null : { indent: here[1], delim: m[4], number: Number(m[3]), line: block.to };
  }
  return null;
}

/**
 * Numbering that carries on further down (under the next heading) moves with a list that gained (`by` = 1) or lost (`by` = -1) an
 * item. `end` is where that list ended before the change in number. Returns [{ line, text }] for the lines that change.
 */
export function carriedOn(lines, end, by) {
  const changes = [];
  let expect = end.number + 1;
  let fenced = false;
  for (let i = end.line + 1; i < lines.length; i += 1) {
    if (FENCE.test(lines[i])) fenced = !fenced;
    const m = !fenced && ITEM.exec(lines[i]);
    if (!m || m[1] !== end.indent || m[3] === undefined) continue;
    if (m[4] !== end.delim || Number(m[3]) !== expect) break;          // a list that starts its own count stays as it is
    changes.push({ line: i, text: `${m[1]}${expect + by}${m[4]}${lines[i].slice(m[1].length + m[3].length + 1)}` });
    expect += 1;
  }
  return changes;
}
