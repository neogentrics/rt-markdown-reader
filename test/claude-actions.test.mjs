// What Claude may create, move and export (issue 113): inside the open folders, never over a file, never deleting.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { createTools, COMMANDS, EXPORTS } = require('../src/main/connector.js');
const { TOOLS } = require('../src/main/connector-bridge.js');
const { rebaseLinks, within, freeName } = require('../src/main/claude-places.js');
const { AnnotationStore } = require('../src/main/annotations.js');
const { HistoryStore } = require('../src/main/history.js');

function setup(t) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-claude-')));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const root = path.join(base, 'notes');
  const outside = path.join(base, 'private');
  fs.mkdirSync(path.join(root, 'sub'), { recursive: true });
  fs.mkdirSync(outside);
  const file = (p, text = '# x\n') => { fs.writeFileSync(p, text); return p; };
  const doc = file(path.join(root, 'a.md'), '# A\n\nSome **bold** words.\n');
  const other = file(path.join(root, 'b.md'));
  const locked = file(path.join(root, 'sub', 'secret.mdlock'), 'x');
  const secret = file(path.join(outside, 'diary.md'));
  const calls = [];
  const note = (name) => (...args) => { calls.push([name, ...args]); return name === 'commands' ? COMMANDS.map((command) => ({ command, label: command })).concat({ command: 'quit', label: 'Quit' }) : {}; };
  const act = Object.fromEntries(['open', 'create', 'move', 'highlight', 'bookmark', 'exportDocument', 'versions', 'version', 'report', 'backlinks', 'writing', 'commands', 'run'].map((n) => [n, note(n)]));
  act.holdsLocked = (dir) => fs.readdirSync(dir, { recursive: true }).some((n) => String(n).endsWith('.mdlock'));
  const call = createTools({
    places: () => ({ open: [], folders: [{ root, name: 'notes', files: [doc, other] }] }),
    read: async (p) => fs.readFileSync(p, 'utf8'), search: async () => ({}), notes: () => [], suggest: async () => ({}), act,
  });
  return { base, root, outside, doc, other, locked, secret, calls, call };
}

test('claude: every tool offered is one the app answers, and none of them deletes', async (t) => {
  const { call } = setup(t);
  for (const tool of TOOLS) {
    await call(tool.name, {}).catch((err) => assert.notEqual(err.message, 'Unknown tool.', tool.name));
    assert.doesNotMatch(tool.name, /delete|remove|trash|erase/);
  }
  assert.ok(TOOLS.length >= 18);
  for (const command of COMMANDS) assert.doesNotMatch(command, /delete|remove|clear|trash|lock|grant|preferences|setting|claude$|addons|quit|run-code/);
  assert.ok(!COMMANDS.includes('connect-claude') && !COMMANDS.includes('sync'));
});

test('claude: new files go only inside an open folder, and never over one that is there', async (t) => {
  const { call, calls, root, outside, doc } = setup(t);
  await call('create_document', { path: path.join(root, 'new', 'plan.md'), text: 'hello' });
  assert.equal(calls.at(-1)[0], 'create');
  await assert.rejects(call('create_document', { path: doc, text: 'x' }), /written over/i);
  for (const bad of [path.join(outside, 'x.md'), path.join(root, '..', 'x.md'), path.join(root, '.git', 'x.md'), path.join(root, 'node_modules', 'x.md'), 'x.md', path.join(root, 'x.exe'), path.join(root, 'x.mdlock')]) {
    await assert.rejects(call('create_document', { path: bad }), undefined, bad);
  }
  if (process.platform !== 'win32') {
    fs.symlinkSync(outside, path.join(root, 'way-out'));
    await assert.rejects(call('create_document', { path: path.join(root, 'way-out', 'x.md') }), /inside a folder/);
  }
});

test('claude: move and rename stay inside, keep locked documents out, and refuse a taken name', async (t) => {
  const { call, calls, root, outside, doc, other, locked, secret } = setup(t);
  const done = await call('move', { path: doc, new_path: path.join(root, 'sub', 'renamed') });
  assert.equal(done.moved.to, path.join(root, 'sub', 'renamed.md'));
  assert.deepEqual(calls.at(-1).slice(0, 3), ['move', doc, path.join(root, 'sub', 'renamed.md')]);
  await assert.rejects(call('move', { path: doc, new_path: other }), /written over/i);
  await assert.rejects(call('move', { path: doc, new_path: path.join(outside, 'a.md') }), /inside a folder/);
  await assert.rejects(call('move', { path: secret, new_path: path.join(root, 'd.md') }), /isn’t open/);
  await assert.rejects(call('move', { path: locked, new_path: path.join(root, 'd.md') }), /Password-locked/);
  await assert.rejects(call('move', { path: path.join(root, 'sub'), new_path: path.join(root, 'sub2') }), /password-locked/);
  await assert.rejects(call('move', { path: root, new_path: path.join(root, 'sub', 'x') }), /inside an open folder/);
  fs.rmSync(locked);
  await assert.rejects(call('move', { path: path.join(root, 'sub'), new_path: path.join(root, 'sub', 'inner') }), /into itself/);
  await call('move', { path: path.join(root, 'sub'), new_path: path.join(root, 'sub2') });
  assert.equal(calls.at(-1)[3].folder, true);
});

test('claude: an export is a new file, beside the document unless a place is given', async (t) => {
  const { call, calls, root, outside, doc } = setup(t);
  fs.writeFileSync(path.join(root, 'a.pdf'), 'old');
  await call('export_document', { path: doc, format: 'pdf' });
  assert.equal(calls.at(-1)[3], path.join(root, 'a (2).pdf'));
  await call('export_document', { path: doc, format: 'docx', save_to: path.join(root, 'sub', 'out') });
  assert.equal(calls.at(-1)[3], path.join(root, 'sub', 'out.docx'));
  await assert.rejects(call('export_document', { path: doc, format: 'pdf', save_to: path.join(root, 'a.pdf') }), /written over/i);
  await assert.rejects(call('export_document', { path: doc, format: 'pdf', save_to: path.join(outside, 'a.pdf') }), /inside a folder/);
  await assert.rejects(call('export_document', { path: doc, format: 'exe' }), /format is one of/);
  assert.equal(Object.keys(EXPORTS).length, 7);
});

test('claude: highlights need words that are in the document; commands outside the list are refused', async (t) => {
  const { call, calls, doc } = setup(t);
  await call('add_highlight', { path: doc, quote: 'Some bold words.' });
  assert.equal(calls.at(-1)[0], 'highlight');
  await assert.rejects(call('add_highlight', { path: doc, quote: 'not there' }), /aren’t in the document/);
  await call('run_command', { command: 'send-story', path: doc });
  assert.equal(calls.at(-1)[0], 'run');
  assert.doesNotMatch((await call('run_command', { command: 'send-story' })).message, /already open|then said/);
  for (const command of ['quit', 'grants', 'preferences', 'lock-remove', '__proto__']) await assert.rejects(call('run_command', { command }), /isn’t one of the commands/);
  assert.ok(!(await call('list_commands', {})).commands.some((c) => c.command === 'quit'));
});

test('claude: a moved document keeps its links, its highlights and its versions', async (t) => {
  const { root } = setup(t);
  const text = '[b](b.md) ![p](img/a%20b.png) [web](https://example.org) [top](#a) `[code](b.md)`\n\n```\n[code](b.md)\n```\n\n[ref]: ./b.md "B"\n<img src="img/c.png">\n';
  const moved = rebaseLinks(text, root, path.join(root, 'deep', 'er'));
  assert.equal(moved.count, 4);
  assert.match(moved.text, /\[b\]\(\.\.\/\.\.\/b\.md\)/);
  assert.match(moved.text, /!\[p\]\(\.\.\/\.\.\/img\/a%20b\.png\)/);
  assert.match(moved.text, /\[ref\]: \.\.\/\.\.\/b\.md "B"/);
  assert.match(moved.text, /src="\.\.\/\.\.\/img\/c\.png"/);
  assert.match(moved.text, /`\[code\]\(b\.md\)`/);
  assert.equal(rebaseLinks(text, root, root).count, 0);
  assert.equal(rebaseLinks('[b](b.md)', root, path.join(root, 'x'), () => true).count, 0, 'what moves along keeps its link');
  assert.ok(within(root, path.join(root, 'a')) && !within(root, root) && !within(root, `${root}-2`));
  assert.equal(freeName('/x/a.pdf', (p) => p === '/x/a.pdf'), '/x/a (2).pdf');

  const store = new AnnotationStore(path.join(root, 'sub'));
  const from = path.join(root, 'a.md');
  const to = path.join(root, 'z.md');
  store.set(from, [{ quote: 'bold', note: 'n' }]);
  store.move(from, to);
  assert.equal(store.get(from).length, 0);
  assert.equal(store.get(to)[0].note, 'n');
  store.flush();

  const history = new HistoryStore(path.join(root, 'sub', 'history'));
  await history.add(from, 'one');
  await history.move(from, to);
  assert.equal((await history.list(from)).length, 0);
  assert.equal((await history.list(to)).length, 1);
});
