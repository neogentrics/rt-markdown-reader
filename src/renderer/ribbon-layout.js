// Reader's part of the ribbon layout: which tab and group each command is in, what it is called and what its pop-up says.
// The ribbon itself (tabs, minimise, hide, narrow windows, the pop-ups) comes from the shared theme module; nothing here draws.
//
// An item does one of three things:
//   cmd    the same command the menus send (the onCommand switch in app.js)
//   fmt    a button of the editing bar (data-cmd in index.html); it works while editing
//   press  a button already on the page, by selector, so it behaves and enables exactly as it does there
// needs: 'doc' wants a document open; 'edit' wants the document open for editing.

const cmd = (name, label, hint, more = {}) => ({ cmd: name, label, hint, ...more });
const fmt = (name, label, hint, more = {}) => ({ fmt: name, label, hint, needs: 'edit', ...more });
const press = (selector, label, hint, more = {}) => ({ press: selector, label, hint, ...more });
const doc = { needs: 'doc' };
const width = (value, label, hint) => press(`#theme-menu [data-key="pageWidth"] [data-value="${value}"]`, label, hint);

const OPEN = press('#btn-open', 'Open', 'Open a Markdown file.');
const SAVE = cmd('save', 'Save', 'Save the changes to this document.', doc);

export const RIBBON_TABS = [
  { id: 'file', label: 'File', groups: [
    { label: 'Open', items: [
      OPEN,
      cmd('new-doc', 'New', 'Start a new document.'),
      cmd('open-folder', 'Open Folder', 'Browse and search every Markdown file in a folder.'),
      cmd('server-open', 'From Server', 'Open a file from a server you have added.'),
    ] },
    { label: 'Save', items: [SAVE, cmd('save-as', 'Save As', 'Save a copy under another name.', doc)] },
    { label: 'Export', items: [
      cmd('export-pdf', 'PDF', 'Lay the document out and save it as a PDF.', doc),
      cmd('export-docx', 'Word', 'Save as a Word document.', doc),
      cmd('export-html', 'Web Page', 'Save as a single web page.', doc),
      cmd('export-epub', 'E-book', 'Save as an EPUB e-book.', doc),
      cmd('export-pptx', 'PowerPoint', 'Save as a PowerPoint presentation.', doc),
      cmd('export-slides', 'Slides', 'Save as slides that play in a web browser.', doc),
      cmd('export-txt', 'Plain Text', 'Save the words without any formatting.', doc),
      cmd('export-site', 'Website', 'Make a website from a folder of documents.'),
      cmd('export-audio', 'Audiobook', 'Record the document being read aloud.', doc),
    ] },
    { label: 'Print', items: [press('#btn-print', 'Print', 'Print this document.', doc)] },
    { label: 'Send', items: [
      cmd('send-linked', 'Linked App', 'Send to another Recon Towers app.', doc),
      cmd('send-blog', 'Blog', 'Publish this document to your blog.', doc),
      cmd('send-discord', 'Discord', 'Post this document to a Discord channel.', doc),
    ] },
  ] },

  { id: 'home', label: 'Home', groups: [
    { label: 'File', items: [OPEN, SAVE] },
    { label: 'Edit', items: [
      press('#btn-edit', 'Edit', 'Change the document, or go back to reading it.', doc),
      fmt('undo', 'Undo', 'Take back the last change.'),
      fmt('redo', 'Redo', 'Put back what you just undid.'),
    ] },
    { label: 'Text', items: [
      fmt('bold', 'Bold', 'Make the selected words bold.', { glyph: 'B', glyphStyle: 'bold', toggle: true }),
      fmt('italic', 'Italic', 'Make the selected words italic.', { glyph: 'I', glyphStyle: 'italic', toggle: true }),
      fmt('strike', 'Strikethrough', 'Draw a line through the selected words.', { glyph: 'S', glyphStyle: 'strike', toggle: true }),
      fmt('code', 'Inline code', 'Show the selected words as code.'),
    ] },
    { label: 'Paragraph', items: [
      fmt('align-left', 'Align left', 'Line the text up on the left.'),
      fmt('align-center', 'Center', 'Center the text.'),
      fmt('align-right', 'Align right', 'Line the text up on the right.'),
      fmt('align-justify', 'Justify', 'Line the text up on both sides.'),
      fmt('bullet', 'Bulleted list', 'Start or end a list with bullets.'),
      fmt('numbered', 'Numbered list', 'Start or end a numbered list.'),
      fmt('task', 'Checklist', 'Start or end a list with tick boxes.'),
    ] },
    { label: 'Styles', items: [
      fmt('h1', 'Heading 1', 'The largest heading.'),
      fmt('h2', 'Heading 2', 'A section heading.'),
      fmt('h3', 'Heading 3', 'A smaller heading.'),
      fmt('quote', 'Quote', 'Set the paragraph apart as a quotation.'),
    ] },
    { label: 'Find', items: [
      cmd('search', 'Search', 'Search this document and your files.'),
      cmd('find', 'Find', 'Find words in this document.', doc),
    ] },
    { label: 'Speak', items: [cmd('dictate', 'Dictate', 'Type by speaking.', { needs: 'edit' })] },
  ] },

  { id: 'insert', label: 'Insert', groups: [
    { label: 'Insert', items: [
      fmt('link', 'Link', 'Add a link.'),
      fmt('image', 'Image', 'Add a picture.'),
      fmt('table', 'Table', 'Add a table, or edit the one you are in.'),
      fmt('codeblock', 'Code block', 'Add a block of code.'),
      fmt('hr', 'Divider line', 'Add a line across the page.'),
    ] },
    { label: 'Sources', items: [cmd('citations', 'Citations', 'Keep your sources and cite them.')] },
  ] },

  { id: 'review', label: 'Review', groups: [
    { label: 'Writing', items: [
      cmd('writing', 'Writing Patterns', 'Mark habits in the writing, such as repeated words.', doc),
      cmd('never-write', 'Never Write', 'Keep a list of phrases you want marked.'),
      cmd('highlight', 'Highlight', 'Highlight the selected words.', doc),
      cmd('check-links', 'Check Links', 'Find links that lead nowhere.'),
      cmd('pronunciation', 'Pronunciation', 'Teach read aloud how to say a word.'),
    ] },
    { label: 'Compare', items: [
      cmd('compare-saved', 'With Saved', 'See what you have changed since the last save.', doc),
      cmd('compare-file', 'With a File', 'Put this document beside another and mark what differs.', doc),
    ] },
    { label: 'AI', items: [
      cmd('ai-proofread', 'Proofread', 'Ask your AI model to proofread the selected words.', { needs: 'edit' }),
      cmd('ai-rewrite', 'Rewrite', 'Ask your AI model to rewrite the selected words.', { needs: 'edit' }),
      cmd('ai-shorten', 'Shorten', 'Ask your AI model to shorten the selected words.', { needs: 'edit' }),
      cmd('ai-translate', 'Translate', 'Ask your AI model to translate the selected words.', { needs: 'edit' }),
      cmd('ai-summarize', 'Summarize', 'Ask your AI model to sum the document up.', doc),
      cmd('ai-explain', 'Explain', 'Ask your AI model to explain the document.', doc),
    ] },
  ] },

  { id: 'read', label: 'Read', groups: [
    { label: 'Read aloud', items: [cmd('read-aloud', 'Play', 'Read the document aloud.', { needs: 'doc', act: 'play' }), press('#speak-stop', 'Stop', 'Stop reading aloud.', { needs: 'speaking', act: 'stop' })] },
    { label: 'Follow', items: [
      press('#btn-bookmark', 'Bookmark', 'Keep this document in your bookmarks.', doc),
      cmd('panel-outline', 'Outline', 'Show the headings of this document.', doc),
    ] },
    { label: 'Show', items: [
      cmd('present', 'Present', 'Show the document as slides.', doc),
      cmd('split-toggle', 'Split view', 'Put two documents side by side.', doc),
      cmd('focus-mode', 'Focus', 'Dim everything but the part you are reading.', doc),
      cmd('fold-all', 'Fold All', 'Close every section down to its heading.', doc),
      cmd('unfold-all', 'Unfold All', 'Open every section again.', doc),
    ] },
    { label: 'Page width', items: [
      width('narrow', 'Narrow', 'A narrow column of text.'),
      width('normal', 'Normal', 'The usual width.'),
      width('wide', 'Wide', 'A wide column of text.'),
      width('full', 'Full', 'Use the whole window.'),
    ] },
  ] },

  { id: 'view', label: 'View', groups: [
    { label: 'Panels', items: [
      cmd('panel-files', 'Files', 'Show the files of the open folder.'),
      cmd('panel-highlights', 'Notes', 'Show your highlights and notes.'),
      cmd('panel-history', 'History', 'Show the documents you have opened.'),
      cmd('panel-tasks', 'Tasks', 'Show the tick boxes from your documents.'),
      cmd('link-map', 'Link Map', 'See how your documents link to each other.'),
    ] },
    { label: 'Go to', items: [
      cmd('quick-open', 'Go to', 'Jump to a file or a heading.'),
      cmd('command-palette', 'All Commands', 'Find any command by name.'),
    ] },
    { label: 'Text size', items: [
      press('#btn-smaller', 'Smaller', 'Make the text smaller.'),
      press('#btn-larger', 'Larger', 'Make the text larger.'),
    ] },
  ] },
];

/** Every item, with the tab and group it is in and an id of its own (a command can be on two tabs). */
export const ribbonItems = (tabs = RIBBON_TABS) => tabs.flatMap((t) => t.groups.flatMap((g) => g.items.map((item) => ({ id: itemId(t, item), tab: t.id, group: g.label, ...item }))));

const itemId = (tab, item) => `${tab.id}.${item.cmd || item.fmt || item.press.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')}`;
const slug = (label) => label.toLowerCase().replace(/[^a-z0-9]+/g, '-');

/** The list as the shared ribbon takes it (recon-theme's ribbon.js): ids, names and pop-up lines in the reader's language. */
export function forSharedRibbon(say = (s) => s, tabs = RIBBON_TABS) {
  return tabs.map((t) => ({
    id: t.id,
    label: say(t.label),
    groups: t.groups.map((g) => ({
      id: `${t.id}.${slug(g.label)}`,
      label: say(g.label),
      items: g.items.map((item) => ({
        id: itemId(t, item), label: say(item.label), tip: say(item.hint),
        ...(item.glyph ? { glyph: item.glyph, glyphStyle: item.glyphStyle } : {}),
        ...(item.act ? { act: item.act, show: 'big' } : {}),
        ...(item.fmt && item.toggle ? { toggle: true } : {}),
      })),
    })),
  }));
}

/** Whether an item can be used now. */
export const usable = (item, { hasDoc = false, editing = false, speaking = false } = {}) => (item.needs === 'edit' ? editing : item.needs === 'doc' ? hasDoc : item.needs === 'speaking' ? speaking : true);

/** Do what an item says. `run` is the app's command handler; `press` presses a button on the page. */
export function activate(item, { run, format, press: pressIt }) {
  if (item.cmd) run({ cmd: item.cmd });
  else if (item.fmt) format(item.fmt);
  else pressIt(item.press);
}
