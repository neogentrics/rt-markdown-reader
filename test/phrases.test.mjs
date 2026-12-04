// Writing patterns (3.15): your own never-write list, the shared file it's kept in, and counting it across a
// folder. All the text here is made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { check, neverWriteBlock, createCounter, STOCK_PHRASES } = require('../src/main/writing/index.js');
const { PhraseStore, fileIn } = require('../src/main/writing/phrase-store.js');
const { countFolder } = require('../src/main/writing-folder.js');
const { scanFolder } = require('../src/main/folders.js');

const posix = process.platform !== 'win32';
const asRoot = process.getuid?.() === 0;

function setUp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtmr-phrases-'));
  t.after(() => { fs.chmodSync(dir, 0o700); fs.rmSync(dir, { recursive: true, force: true }); });
  const make = (...parts) => { const p = path.join(dir, ...parts); fs.mkdirSync(p, { recursive: true }); return p; };
  const store = new PhraseStore(fileIn(path.join(dir, 'shared')));
  const onDisk = () => JSON.parse(fs.readFileSync(store.file, 'utf8'));
  return { dir, make, store, onDisk };
}
const phrases = (rules) => rules.map((r) => r.phrase);
const code = (wanted) => (err) => err.name === 'PhraseError' && err.code === wanted;

test('phrases: with no file there’s an empty list, and looking creates nothing', (t) => {
  const { store } = setUp(t);
  const lists = store.read();
  assert.equal(lists.problem, null);
  assert.deepEqual(lists.rulesFor(null), []);
  assert.deepEqual(store.folders(), []);
  assert.ok(!fs.existsSync(path.dirname(store.file)));
  assert.equal(path.basename(path.dirname(store.file)), 'writing', 'in its own folder, so no app takes it for another app’s file');
});

test('phrases: one list for everywhere and one for a folder, saved in the shared file', (t) => {
  const { make, store, onDisk } = setUp(t);
  const series = make('Series');
  assert.equal(store.add(null, { phrase: '  the   lantern sighed ' }), 'added');
  assert.equal(store.add(series, { phrase: 'a hush of ochre', instead: 'quiet' }), 'added');
  assert.deepEqual(onDisk(), {
    format: 'recon-towers-writing-phrases', version: 1,
    everywhere: [{ phrase: 'the lantern sighed' }],
    folders: [{ path: series, phrases: [{ phrase: 'a hush of ochre', instead: 'quiet' }] }],
  });
  assert.deepEqual(fs.readdirSync(path.dirname(store.file)), ['phrases.json'], 'no half-written files left');
  if (posix) assert.equal(fs.statSync(store.file).mode & 0o777, 0o600, 'only you can read it');
});

test('phrases: the same words are the same phrase, and changing one keeps what you didn’t change', (t) => {
  const { store, onDisk } = setUp(t);
  store.add(null, { phrase: 'it didn’t matter', instead: 'cut it' });
  assert.equal(store.add(null, { phrase: 'It didn\'t  matter' }), 'changed', 'how it’s typed');
  assert.deepEqual(onDisk().everywhere, [{ phrase: 'It didn\'t matter', instead: 'cut it' }]);
  assert.equal(store.add(null, { phrase: 'It didn\'t matter' }), 'same');
  assert.equal(store.add(null, { phrase: 'It didn\'t matter', instead: '' }), 'changed');
  assert.deepEqual(onDisk().everywhere, [{ phrase: 'It didn\'t matter' }]);
  assert.equal(store.remove(null, 'IT DIDN’T MATTER'), true);
  assert.equal(store.remove(null, 'it didn’t matter'), false);
  assert.deepEqual(onDisk().everywhere, []);
});

test('phrases: nothing to look for, or too long, is refused', (t) => {
  const { store } = setUp(t);
  for (const phrase of ['', '   ', '—', '*', '* *', undefined]) assert.throws(() => store.add(null, { phrase }), code('empty'), String(phrase));
  assert.throws(() => store.add(null, { phrase: 'ochre '.repeat(50) }), code('long'));
  assert.ok(!fs.existsSync(store.file));
});

test('phrases: a folder’s list covers the folders inside it, and the nearer list wins', (t) => {
  const { make, store } = setUp(t);
  const series = make('Series');
  const book = make('Series', 'Book One');
  const other = make('Series Two');
  store.add(null, { phrase: 'suddenly', instead: 'cut it' });
  store.add(series, { phrase: 'a hush of ochre' });
  store.add(book, { phrase: 'suddenly', instead: 'then' });
  const lists = store.read();
  assert.deepEqual(phrases(lists.rulesFor(path.join(book, 'drafts', 'one.md'))), ['suddenly', 'a hush of ochre']);
  assert.equal(lists.rulesFor(path.join(book, 'one.md'))[0].instead, 'then');
  assert.equal(lists.rulesFor(path.join(book, 'one.md'))[0].folder, book);
  assert.equal(lists.rulesFor(path.join(series, 'notes.md'))[0].instead, 'cut it');
  assert.deepEqual(phrases(lists.rulesFor(path.join(other, 'one.md'))), ['suddenly'], 'a folder with a name that starts the same isn’t inside it');
  assert.deepEqual(phrases(lists.rulesFor(null)), ['suddenly'], 'an unsaved document gets the list for everywhere');
  assert.deepEqual(phrases(lists.rulesIn(series)), ['suddenly', 'a hush of ochre']);
  assert.equal(lists.rulesIn(path.join(book, 'a')), lists.rulesIn(path.join(book, 'b')), 'folders under the same lists share one');
});

test('phrases: folder names can ignore capitals, as Windows does', (t) => {
  const { make, store } = setUp(t);
  const series = make('Series');
  const loose = new PhraseStore(store.file, { caseless: true });
  loose.add(series, { phrase: 'ochre' });
  loose.add(series.toUpperCase(), { phrase: 'umber' });
  assert.deepEqual(phrases(loose.read().rulesIn(series.toLowerCase())), ['ochre', 'umber']);
  assert.equal(loose.folders().length, 1);
});

test('phrases: what another app wrote is kept, even parts Reader doesn’t know', (t) => {
  const { make, store, onDisk } = setUp(t);
  const series = make('Series');
  fs.mkdirSync(path.dirname(store.file), { recursive: true });
  fs.writeFileSync(store.file, `\ufeff${JSON.stringify({
    format: 'recon-towers-writing-phrases', version: 1, madeBy: 'another app',
    everywhere: [{ phrase: 'ochre', colour: 'yellow' }, { odd: true }],
    folders: [{ path: series, label: 'mine', phrases: [] }, 'odd'],
  })}`);
  const stale = store.read();
  // Another app adds a phrase after Reader has looked.
  const doc = JSON.parse(fs.readFileSync(store.file, 'utf8').slice(1));
  doc.everywhere.push({ phrase: 'umber' });
  fs.writeFileSync(store.file, JSON.stringify(doc));
  store.add(null, { phrase: 'sienna' });
  store.add(null, { phrase: 'ochre', instead: 'gold' });
  assert.deepEqual(phrases(stale.everywhere), ['ochre']);
  assert.deepEqual(onDisk(), {
    format: 'recon-towers-writing-phrases', version: 1, madeBy: 'another app',
    everywhere: [{ phrase: 'ochre', colour: 'yellow', instead: 'gold' }, { odd: true }, { phrase: 'umber' }, { phrase: 'sienna' }],
    folders: [{ path: series, label: 'mine', phrases: [] }, 'odd'],
  });
});

test('phrases: a list that can’t be read is reported, and never written over', (t) => {
  const { dir, store } = setUp(t);
  fs.mkdirSync(path.dirname(store.file), { recursive: true });
  const plainFile = path.join(dir, 'import.txt');
  const cases = [
    ['damaged', ''], ['damaged', '{ "format": "recon-towers-writing-ph'], ['damaged', '[]'], ['damaged', '{"everywhere":[]}'],
    ['damaged', '{"format":"recon-towers-writing-phrases","version":1,"everywhere":{}}'],
    ['damaged', '{"format":"recon-towers-writing-phrases","version":1,"folders":[{"path":"/x","phrases":"ochre"}]}'],
    ['newer', '{"format":"recon-towers-writing-phrases","version":2,"everywhere":[]}'],
  ];
  fs.writeFileSync(plainFile, 'ochre');
  for (const [wanted, text] of cases) {
    fs.writeFileSync(store.file, text);
    const lists = store.read();
    assert.equal(lists.problem?.code, wanted, text);
    assert.ok(lists.problem.message);
    assert.deepEqual(lists.rulesFor(null), []);
    for (const change of [() => store.add(null, { phrase: 'ochre' }), () => store.remove(null, 'ochre'), () => store.importText('ochre'), () => store.exportText(), () => store.reconnect(dir, dir)]) {
      assert.throws(change, code(wanted), text);
    }
    assert.equal(fs.readFileSync(store.file, 'utf8'), text);
  }
  fs.rmSync(store.file);
  fs.mkdirSync(store.file);           // something that can't be read at all
  assert.equal(store.read().problem.code, 'unreadable');
  assert.throws(() => store.add(null, { phrase: 'ochre' }), code('unreadable'));
});

test('phrases: a link to the file stays a link, and a link that leads nowhere isn’t an empty list', { skip: !posix }, (t) => {
  const { dir, make, store } = setUp(t);
  const elsewhere = path.join(make('synced'), 'phrases.json');
  fs.mkdirSync(path.dirname(store.file), { recursive: true });
  fs.symlinkSync(elsewhere, store.file);
  assert.equal(store.read().problem.code, 'unreadable');
  assert.throws(() => store.add(null, { phrase: 'ochre' }), code('unreadable'));
  fs.writeFileSync(elsewhere, '{"format":"recon-towers-writing-phrases","version":1}');
  store.add(null, { phrase: 'ochre' });
  assert.ok(fs.lstatSync(store.file).isSymbolicLink());
  assert.match(fs.readFileSync(elsewhere, 'utf8'), /ochre/);
  assert.deepEqual(fs.readdirSync(path.join(dir, 'synced')), ['phrases.json']);
});

test('phrases: if saving fails, the old list is still whole', { skip: !posix || asRoot }, (t) => {
  const { store } = setUp(t);
  store.add(null, { phrase: 'ochre' });
  const before = fs.readFileSync(store.file, 'utf8');
  fs.chmodSync(path.dirname(store.file), 0o500);
  try {
    assert.throws(() => store.add(null, { phrase: 'umber' }), code('unwritable'));
  } finally { fs.chmodSync(path.dirname(store.file), 0o700); }
  assert.equal(fs.readFileSync(store.file, 'utf8'), before);
  assert.deepEqual(fs.readdirSync(path.dirname(store.file)), ['phrases.json']);
});

test('phrases: after a folder is moved, its list and the ones inside can be reconnected', (t) => {
  const { dir, make, store } = setUp(t);
  const old = make('Series');
  const book = make('Series', 'Book One');
  const neighbour = make('Series Two');
  store.add(old, { phrase: 'ochre' });
  store.add(book, { phrase: 'umber' });
  store.add(neighbour, { phrase: 'sienna' });
  const moved = path.join(dir, 'Renamed');
  fs.renameSync(old, moved);
  assert.deepEqual(store.folders().map((f) => f.missing), [true, true, false]);
  assert.throws(() => store.reconnect(old, path.join(dir, 'nowhere')), code('missing'));
  store.add(moved, { phrase: 'madder' });            // a list already started at the new place
  assert.equal(store.reconnect(old + path.sep, moved), 2);
  assert.deepEqual(store.folders().map((f) => [f.path, f.count, f.missing]).sort(),
    [[moved, 2, false], [path.join(moved, 'Book One'), 1, false], [neighbour, 1, false]].sort());
  assert.deepEqual(phrases(store.read().rulesIn(path.join(moved, 'Book One'))).sort(), ['madder', 'ochre', 'umber']);
  assert.equal(store.reconnect(old, moved), 0);
});

test('phrases: joining two records for a folder keeps what Reader doesn’t know', (t) => {
  const { dir, make, store, onDisk } = setUp(t);
  const there = make('Series');
  const old = path.join(dir, 'Old');
  fs.mkdirSync(path.dirname(store.file), { recursive: true });
  fs.writeFileSync(store.file, JSON.stringify({ format: 'recon-towers-writing-phrases', version: 1, folders: [
    { path: old, label: 'old', phrases: [{ phrase: 'ochre' }, { odd: 1 }] },
    { path: there, phrases: [{ phrase: 'umber' }] }, { path: there, colour: 'red', phrases: [{ odd: 2 }] },
  ] }));
  assert.equal(store.reconnect(old, there), 1);
  assert.deepEqual(onDisk().folders, [{ path: there, phrases: [{ phrase: 'umber' }, { odd: 2 }, { phrase: 'ochre' }, { odd: 1 }], colour: 'red', label: 'old' }]);
  const saved = fs.statSync(store.file).mtimeMs;
  assert.equal(store.remove(there, 'never there'), false);
  assert.equal(store.add(there, { phrase: 'ochre' }), 'same');
  assert.equal(fs.statSync(store.file).mtimeMs, saved, 'nothing to change, nothing written');
});

test('phrases: export, and import on another computer without losing anything there', (t) => {
  const { make, store } = setUp(t);
  const series = make('Series');
  store.add(null, { phrase: 'ochre', instead: 'gold' });
  store.add(null, { phrase: 'umber', instead: 'brown' });
  store.add(series, { phrase: 'sienna' });
  const file = store.exportText();

  const there = new PhraseStore(path.join(make('laptop'), 'phrases.json'));
  there.add(null, { phrase: 'ochre', instead: 'yellow' });
  assert.equal(there.importText(file), 2);
  assert.deepEqual(there.read().everywhere, [{ phrase: 'ochre', instead: 'yellow' }, { phrase: 'umber', instead: 'brown' }], 'what was there wins');
  assert.deepEqual(there.folders().map((f) => f.path), [series]);
  assert.equal(there.importText(file), 0);
  there.add(null, { phrase: 'umber', instead: '' });
  assert.equal(there.importText(file), 0);
  assert.equal(there.read().everywhere[1].instead, 'brown', 'a missing “instead” is filled in, and saved');

  // A folder from another kind of computer keeps its path until it's reconnected.
  const foreign = posix ? 'C:\\Writing\\Series' : '/home/nobody/series';
  const book = foreign + (posix ? '\\Book' : '/Book');
  there.importText(JSON.stringify({ format: 'recon-towers-writing-phrases', version: 1, folders: [{ path: foreign, phrases: [{ phrase: 'madder' }] }, { path: book, phrases: [{ phrase: 'weld' }] }] }));
  assert.ok(there.folders().some((f) => f.path === foreign && f.missing));
  const here = make('laptop', 'Series');
  assert.equal(there.reconnect(foreign, here), 2);
  assert.deepEqual(phrases(there.read().rulesIn(path.join(here, 'Book'))), ['ochre', 'umber', 'madder', 'weld']);
});

test('phrases: plain text can be imported, one phrase a line, into either list', (t) => {
  const { make, store } = setUp(t);
  const series = make('Series');
  const text = '\ufeff# my habits\r\n- the lantern sighed\r\n\r\nsuddenly => then\r\n* knew it\r\n—\r\nSuddenly\r\n';
  assert.equal(store.importText(text, { into: series }), 3);
  assert.deepEqual(store.read().rulesIn(series).map(({ phrase, instead }) => [phrase, instead]), [['the lantern sighed', ''], ['suddenly', 'then'], ['* knew it', '']]);
  assert.deepEqual(store.read().everywhere, []);
  assert.throws(() => store.importText('{ "some": "other file" }'), code('damaged'));
  assert.equal(store.importText(''), 0);
});

test('phrases: the block for an AI session holds your phrases, and stock phrases only when asked', () => {
  const mine = [{ phrase: 'suddenly', instead: 'then' }, { phrase: 'a hush of *' }];
  const block = neverWriteBlock(mine);
  assert.equal(block, 'Never write any of the words or phrases listed below. If one comes to mind, say it another way.\nA * stands for any one word.\n\n- suddenly (instead: then)\n- a hush of *\n');
  assert.ok(!block.includes('delve into'), 'stock phrases are off unless you ask');
  const more = neverWriteBlock(mine, { stock: STOCK_PHRASES });
  assert.ok(more.includes('Avoid these stock phrases too:'));
  assert.ok(more.includes('- delve into'));
  assert.equal(neverWriteBlock([]), '');
  assert.ok(neverWriteBlock([], { stock: ['delve into'] }).includes('- delve into'));
});

test('phrases: the check marks your phrases, with what to say instead', () => {
  const banned = [{ phrase: 'the lantern sighed', instead: 'the lantern guttered', folder: null }, { phrase: '—' }];
  const source = '# The lantern sighed\n\nThe **lantern** sighed. `the lantern sighed`';
  const found = check(source, { banned }).findings.filter((f) => f.rule === 'banned-phrase');
  assert.equal(found.length, 2, 'headings too, but not code');
  assert.equal(found[0].reason, 'On your never-write list');
  assert.deepEqual(found[0].values, { phrase: 'the lantern sighed', instead: 'the lantern guttered', folder: null });
  assert.equal(source.slice(found[1].spots[0].start, found[1].spots[0].end), 'The **lantern** sighed');
  assert.deepEqual(check(source, { banned, off: ['banned-phrase'] }).findings.filter((f) => f.rule === 'banned-phrase'), []);
  assert.deepEqual(check(source).findings.filter((f) => f.rule === 'banned-phrase'), []);
});

test('phrases: each phrase is counted wherever it is, even inside a longer one', () => {
  const counter = createCounter();
  const entries = [{ phrase: 'ochre' }, { phrase: 'a hush of ochre' }, { phrase: 'never used' }];
  counter.add({ path: 'one.md' }, 'A hush of ochre. Ochre again.', entries);
  assert.deepEqual(counter.result().phrases.map((p) => [p.phrase, p.count]), [['ochre', 2], ['a hush of ochre', 1], ['never used', 0]]);
});

test('phrases: counted across a series folder, book by book, never opening a locked document', async (t) => {
  const { make, store } = setUp(t);
  const series = make('Series');
  const one = make('Series', 'Book One');
  const two = make('Series', 'Book Two', 'drafts');
  const put = (dir, name, text) => fs.writeFileSync(path.join(dir, name), text);
  put(series, 'notes.md', 'Suddenly, ochre.');
  put(one, 'a.md', 'Suddenly it rained. Suddenly it stopped.\n\n```\nsuddenly\n```\n');
  put(one, 'b.txt', 'Umber, then suddenly umber.');
  put(two, 'c.md', 'Umber everywhere.');
  put(two, 'secret.mdlock', 'suddenly suddenly');
  put(two, 'long.md', `suddenly ${'x'.repeat(500)}`);
  put(series, 'picture.json', '{"a":"suddenly"}');
  store.add(series, { phrase: 'suddenly' });
  store.add(one, { phrase: 'umber' });               // Book One's own habit: not counted in Book Two

  const result = await countFolder(await scanFolder(series), store, { maxBytes: 400 });
  assert.equal(result.problem, null);
  assert.equal(result.files, 4);
  assert.equal(result.total, 6);
  const [suddenly, umber] = result.phrases;
  assert.deepEqual([suddenly.phrase, suddenly.count], ['suddenly', 4]);
  assert.deepEqual(suddenly.groups, [{ name: 'Book One', count: 3 }, { name: '', count: 1 }]);
  assert.deepEqual(suddenly.files.map((f) => [path.basename(f.path), f.count]), [['a.md', 2], ['b.txt', 1], ['notes.md', 1]]);
  assert.deepEqual([umber.phrase, umber.count], ['umber', 2]);
  assert.deepEqual(result.skipped.map((s) => [path.basename(s.path), s.why]).sort(), [['long.md', 'big'], ['secret.mdlock', 'locked']]);

  fs.writeFileSync(store.file, 'not a list');
  const broken = await countFolder(await scanFolder(series), store);
  assert.equal(broken.problem.code, 'damaged');
  assert.equal(broken.total, 0);
});
