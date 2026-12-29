'use strict';
// The program Claude Desktop and Claude Code start to reach RT Markdown Reader (3.4). It speaks MCP
// (JSON-RPC, one message per line) on stdin and stdout, and passes tool calls to the running app, which
// does all the work: see connector.js. Run as plain Node (ELECTRON_RUN_AS_NODE), so it mustn't use Electron.
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const readline = require('node:readline');

const PROTOCOLS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const NOT_RUNNING = 'RT Markdown Reader isn’t reachable. Open the app and turn on Connect Claude under Edit → AI Assist.';

const pathArg = { path: { type: 'string', description: 'The document’s full path, as list_documents shows it.' } };
const str = (description) => ({ type: 'string', description });
/** One tool's definition. Every property is required unless `required` says otherwise. */
function tool(name, description, properties, required = Object.keys(properties)) {
  return { name, description, inputSchema: { type: 'object', properties, ...(required.length ? { required } : {}) }, annotations: { destructiveHint: false } };
}
const readTool = (name, description, properties, required) => ({ ...tool(name, description, properties, required), annotations: { readOnlyHint: true } });

const TOOLS = [
  {
    name: 'list_documents',
    description: 'List the Markdown documents open in RT Markdown Reader, and the documents in its open folders. Password-locked documents are never listed.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'read_document',
    description: 'Read a document’s saved text. It must be open in the app or in an open folder.',
    inputSchema: { type: 'object', properties: pathArg, required: ['path'] },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'search_folder',
    description: 'Search the documents in the folders open in the app for words or a phrase.',
    inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'The words to look for.' } }, required: ['query'] },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'get_highlights',
    description: 'Get the highlights and notes the person has made on a document.',
    inputSchema: { type: 'object', properties: pathArg, required: ['path'] },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'suggest_edit',
    description: 'Suggest a change to a document. The person sees it in the app as a marked-up change and accepts or rejects it; nothing changes without their yes. old_text must be copied exactly from the document and appear in it only once.',
    inputSchema: {
      type: 'object',
      properties: {
        ...pathArg,
        old_text: { type: 'string', description: 'The text to replace, copied exactly.' },
        new_text: { type: 'string', description: 'The text to put in its place.' },
        note: { type: 'string', description: 'A short reason for the change, shown to the person.' },
      },
      required: ['path', 'old_text', 'new_text'],
    },
  },
  tool('open_document', 'Open a document in the app, in front of the person.', pathArg),
  tool('create_document', 'Create a new Markdown document inside a folder that is open in the app. It never writes over a file.',
    { path: str('The full path for the new document, ending in .md.'), text: str('What goes in it.') }, ['path']),
  tool('move', 'Move or rename a document or a folder inside the open folders. Links to it, and the links in it, are updated. Nothing is deleted or written over.',
    { path: str('The full path of the document or folder now.'), new_path: str('The full path it should have.'), update_links: { type: 'boolean', description: 'Update links to and in what moves (default true).' } }, ['path', 'new_path']),
  tool('add_highlight', 'Highlight words in a document, with an optional note.',
    { ...pathArg, quote: str('The words to highlight, as they read on the page.'), note: str('A note to keep with it.'), color: { type: 'string', enum: ['yellow', 'green', 'blue', 'pink'] } }, ['path', 'quote']),
  tool('bookmark_document', 'Bookmark a document.', pathArg),
  tool('export_document', 'Export a document as a new file: pdf, docx, html, txt, epub, slides (a PDF) or pptx. It is saved beside the document unless save_to is given, and never over a file.',
    { ...pathArg, format: { type: 'string', enum: ['pdf', 'docx', 'html', 'txt', 'epub', 'slides', 'pptx'] }, save_to: str('Optional full path for the new file, inside an open folder or beside the document.') }, ['path', 'format']),
  readTool('list_versions', 'List the earlier versions the app has kept of a document.', pathArg),
  readTool('read_version', 'Read one earlier version of a document.', { ...pathArg, id: str('The version’s id, from list_versions.') }, ['path', 'id']),
  readTool('folder_report', 'Report on the open folders: broken links, tasks or tags.', { kind: { type: 'string', enum: ['links', 'tasks', 'tags'] } }),
  readTool('backlinks', 'List the documents that link to this one.', pathArg),
  readTool('check_writing', 'Run the app’s writing-pattern check on a document.', pathArg),
  readTool('get_book', 'The book project of an open folder: its chapters in order, front and back matter, word goals and counts, including today’s.', { folder: str('The open folder, if more than one is open.') }, []),
  tool('set_book', 'Make or change the book project of an open folder. A list you give (front, chapters, back) replaces that part, with documents named by their path inside the folder; documents are never changed or deleted.',
    { folder: str('The open folder, if more than one is open.'), title: str('The book’s title.'), subtitle: str('Its subtitle.'), author: str('Its author.'), trim: { type: 'string', enum: ['5x8', '5.25x8', '5.5x8.5', '6x9', '7x10', '8.5x11'], description: 'Print trim size in inches.' },
      chapter_goal: { type: 'integer', description: 'Word goal for each chapter.' }, daily_goal: { type: 'integer', description: 'Words to write each day.' },
      front: { type: 'array', items: { type: 'string' } }, chapters: { type: 'array', items: { type: 'string' } }, back: { type: 'array', items: { type: 'string' } } }, []),
  tool('export_book', 'Export the whole book as a new file in its folder: a print-ready PDF at its trim size, an e-book (epub) or a Word file (docx). Never over a file.',
    { folder: str('The open folder, if more than one is open.'), format: { type: 'string', enum: ['pdf', 'epub', 'docx'] } }, ['format']),
  readTool('list_commands', 'List the app’s own commands that run_command can start: sending, publishing, printing, presenting, reading aloud, AI actions, views and more.', {}),
  tool('run_command', 'Start one of the app’s commands, as if chosen from its menu. Windows it opens are for the person to finish: for example, they press Send or Publish. The reply names a window that was already open in the app, and passes on any message the app showed.',
    { command: str('A command id from list_commands.'), ...pathArg }, ['command']),
];

function version() {
  try { return JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8')).version; } catch { return '0.0.0'; }
}

/** Ask the running app; one short connection per call. */
function askApp(dir, method, params) {
  return new Promise((resolve, reject) => {
    let info;
    try { info = JSON.parse(fs.readFileSync(path.join(dir, 'connector.json'), 'utf8')); } catch { reject(new Error(NOT_RUNNING)); return; }
    let buf = '';
    let settled = false;
    const finish = (fn, v) => { if (settled) return; settled = true; sock.destroy(); fn(v); };
    const sock = net.connect(info.endpoint, () => sock.write(`${JSON.stringify({ token: info.token, id: 1, method, params })}\n`));
    sock.setEncoding('utf8');
    sock.on('error', () => finish(reject, new Error(NOT_RUNNING)));
    sock.on('close', () => finish(reject, new Error(NOT_RUNNING)));
    sock.on('data', (chunk) => {
      buf += chunk;
      const at = buf.indexOf('\n');
      if (at < 0) return;
      let reply;
      try { reply = JSON.parse(buf.slice(0, at)); } catch { finish(reject, new Error(NOT_RUNNING)); return; }
      if (reply.error) finish(reject, new Error(reply.error));
      else finish(resolve, reply.result);
    });
  });
}

/** The answer to one JSON-RPC request, or null for a notification. */
async function respond(msg, ask) {
  const { id, method, params } = msg;
  if (id === undefined || id === null) return null;
  const ok = (result) => ({ jsonrpc: '2.0', id, result });
  switch (method) {
    case 'initialize':
      return ok({
        protocolVersion: PROTOCOLS.includes(params?.protocolVersion) ? params.protocolVersion : PROTOCOLS[1],
        capabilities: { tools: {} },
        serverInfo: { name: 'rt-markdown-reader', title: 'RT Markdown Reader', version: version() },
      });
    case 'ping': return ok({});
    case 'tools/list': return ok({ tools: TOOLS });
    case 'tools/call':
      try {
        const result = await ask(params?.name, params?.arguments || {});
        return ok({ content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] });
      } catch (err) {
        return ok({ content: [{ type: 'text', text: err.message }], isError: true });
      }
    default:
      return { jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } };
  }
}

function main() {
  const at = process.argv.indexOf('--dir');
  const dir = at > 0 ? process.argv[at + 1] : '';
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', async (line) => {
    if (!line.trim()) return;
    let msg;
    try { msg = JSON.parse(line); } catch {
      process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })}\n`);
      return;
    }
    const reply = await respond(msg, (name, args) => askApp(dir, name, args));
    if (reply) process.stdout.write(`${JSON.stringify(reply)}\n`);
  });
  rl.on('close', () => process.exit(0));
}

if (require.main === module) main();

module.exports = { TOOLS, PROTOCOLS, respond };
