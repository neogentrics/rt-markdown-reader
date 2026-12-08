// Git, built in (3.16). Real repositories in temporary folders, made up for these tests. The important half is the
// hostile one: a repository whose own settings try to run a program on every kind of Git call, and nothing may run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { createGit, findGit, looksLikeRepo, cleanEnv, baseGuards, driverGuards, parseStatus, ALLOWED } = require('../src/main/git.js');

const exe = findGit();
const haveGit = !!exe;
const fwd = (p) => p.split(path.sep).join('/');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-git-test-'));

// A Git of the test's own, with nothing from this computer's Git settings in it.
const plainEnv = (dir) => ({ ...cleanEnv(process.env), HOME: dir, USERPROFILE: dir, XDG_CONFIG_HOME: dir, GIT_CONFIG_GLOBAL: path.join(dir, 'none'), GIT_CONFIG_NOSYSTEM: '1' });
function git(repo, ...args) {
  return execFileSync(exe, ['-C', repo, '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...args], { env: plainEnv(path.dirname(repo)), stdio: 'pipe' }).toString();
}
function makeRepo({ identity = true } = {}) {
  const home = tmp();
  const repo = path.join(home, 'book');
  fs.mkdirSync(repo);
  git(repo, 'init', '-q', '-b', 'main');
  if (identity) { git(repo, 'config', 'user.name', 'Test Writer'); git(repo, 'config', 'user.email', 'writer@example.invalid'); }
  return repo;
}
const write = (repo, rel, text) => { const f = path.join(repo, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
const commitAll = (repo, msg = 'first') => { git(repo, 'add', '-A'); git(repo, '-c', 'user.name=Test Writer', '-c', 'user.email=writer@example.invalid', 'commit', '-q', '-m', msg); };
// The app's own Git, run in a home of its own, so this computer's Git settings can't change a result.
const appGit = (repo) => createGit({ exe, tmp: os.tmpdir(), env: plainEnv(path.dirname(repo)) });
const kinds = (st) => Object.fromEntries(st.files.map((f) => [f.inside, f.code]));

test('git: it is found at an absolute path; a folder in PATH that isn’t absolute is never used', () => {
  const seen = [];
  const exists = (p) => { seen.push(p); return p === '/opt/tools/git'; };
  assert.equal(findGit({ platform: 'linux', env: { PATH: ':.:bin:/opt/tools' }, exists }), '/opt/tools/git');
  assert.ok(seen.every((p) => path.isAbsolute(p)), `looked in ${seen}`);
  assert.equal(findGit({ platform: 'linux', env: { PATH: '.:bin' }, exists: () => false }), null);
  // Windows: an empty or "." entry means the current folder, so it is skipped, and only git.exe is looked for.
  const win = [];
  findGit({ platform: 'win32', env: { PATH: ';.;C:\\Tools', ProgramFiles: 'C:\\Program Files' }, exists: (p) => { win.push(p); return false; } });
  assert.ok(win.every((p) => /git\.exe$/.test(p) && /^[A-Za-z]:/.test(p)), `looked in ${win}`);
  // A Mac without developer tools has a stand-in at /usr/bin/git that opens an install window: it is not run.
  assert.equal(findGit({ platform: 'darwin', env: { PATH: '/usr/bin' }, exists: (p) => p === '/usr/bin/git' }), null);
  assert.equal(findGit({ platform: 'darwin', env: { PATH: '/usr/bin' }, exists: (p) => p === '/usr/bin/git' || p === '/Library/Developer/CommandLineTools/usr/bin/git' }), '/usr/bin/git');
});

test('git: Git’s steering variables are not passed on, and the settings that run programs are switched off first', () => {
  const env = cleanEnv({ PATH: '/bin', GIT_DIR: '/x', GIT_EXTERNAL_DIFF: 'evil', git_ssh: 'evil', GIT_CONFIG_COUNT: '1', HOME: '/h' });
  assert.deepEqual(Object.keys(env).filter((k) => /^git_/i.test(k)).sort(), ['GIT_ASKPASS', 'GIT_LITERAL_PATHSPECS', 'GIT_OPTIONAL_LOCKS', 'GIT_TERMINAL_PROMPT']);
  assert.equal(env.HOME, '/h');
  const g = baseGuards('/empty').join(' ');
  for (const k of ['core.fsmonitor=false', 'core.hooksPath=/empty', 'commit.gpgSign=false', 'log.showSignature=false', 'gc.auto=0', 'diff.external=']) assert.ok(g.includes(`-c ${k}`), k);
  const named = driverGuards('filter.lfs.clean\ngit-lfs clean\0filter.lfs.smudge\nx\0filter.p.process\nx\0diff.word.textconv\nx\0diff.word.binary\ntrue\0merge.m.driver\nx\0user.name\nA\0core.fsmonitor\nx').join(' ');
  for (const k of ['filter.lfs.clean=', 'filter.lfs.smudge=', 'filter.p.process=', 'filter.p.required=false', 'diff.word.textconv=', 'merge.m.driver=']) assert.ok(named.includes(`-c ${k}`), k);
  assert.ok(!named.includes('binary') && !named.includes('user.name'));
});

test('git: only the commands the app needs can be run, and nothing that pushes, discards or rewrites', async () => {
  assert.deepEqual([...ALLOWED].sort(), ['--version', 'add', 'cat-file', 'commit', 'config', 'log', 'rev-parse', 'status']);
  if (!haveGit) return;
  const g = createGit({ exe });
  for (const sub of ['push', 'reset', 'checkout', 'restore', 'clean', 'stash', 'rebase', 'branch', 'tag', 'merge', 'pull', 'fetch', 'remote', 'rm', 'mv', 'gc', 'filter-branch', 'update-ref', 'revert', 'cherry-pick', 'switch', 'init', 'clone', 'worktree', 'submodule']) {
    await assert.rejects(() => g.run(os.tmpdir(), sub, []), /is not something this app runs/, sub);
  }
  assert.throws(() => createGit({ exe: 'git' }), /full path/);
  g.dispose();
});

test('git: a folder with no .git is not even asked about; one with a .git is found from a folder inside it', () => {
  const dir = tmp();
  assert.equal(looksLikeRepo(path.join(dir, 'nope', 'deeper')), false);
  fs.mkdirSync(path.join(dir, '.git'));
  fs.mkdirSync(path.join(dir, 'notes', 'a'), { recursive: true });
  assert.equal(looksLikeRepo(path.join(dir, 'notes', 'a')), true);
  fs.rmSync(path.join(dir, '.git'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.git'), 'gitdir: elsewhere');                         // a worktree or submodule has a .git file
  assert.equal(looksLikeRepo(dir), true);
});

test('git: when Git isn’t there, it says so, and nothing else happens', async () => {
  const g = createGit({ exe: path.join(os.tmpdir(), 'no-such-folder', process.platform === 'win32' ? 'git.exe' : 'git') });
  assert.deepEqual(await g.status(os.tmpdir()), { state: 'no-git' });
  g.dispose();
});

test('git: the status parser reads changed, new, deleted and conflicted files, a branch, and an empty repository', () => {
  const out = ['# branch.oid abc', '# branch.head main', '1 .M N... 100644 100644 100644 a b notes/one two.md', '1 A. N... 000000 100644 100644 0 b new.md',
    '1 .D N... 100644 100644 000000 a b gone.md', 'u UU N... 100644 100644 100644 100644 a b c clash.md', '? loose.md', '? drafts/'].join('\0') + '\0';
  const p = parseStatus(out);
  assert.equal(p.branch, 'main');
  assert.deepEqual(p.entries.map((e) => [e.rel, e.code, e.dir]), [['notes/one two.md', 'modified', false], ['new.md', 'new', false], ['gone.md', 'deleted', false], ['clash.md', 'conflict', false], ['loose.md', 'new', false], ['drafts', 'new', true]]);
  assert.equal(p.entries[1].staged, true);
  const fresh = parseStatus('# branch.oid (initial)\0# branch.head main\0');
  assert.equal(fresh.initial, true);
  assert.equal(parseStatus('# branch.oid abc\0# branch.head (detached)\0').detached, true);
});

test('git: not a repository, and an ordinary one', { skip: !haveGit }, async () => {
  const plain = tmp();
  const g = createGit({ exe, env: plainEnv(plain) });
  assert.equal((await g.status(plain)).state, 'none');
  const repo = makeRepo();
  write(repo, 'one.md', 'One\n');
  write(repo, 'notes/two.md', 'Two\n');
  commitAll(repo, 'Start the book');
  const st = await appGit(repo).status(repo);
  assert.equal(st.state, 'ok');
  assert.equal(st.branch, 'main');
  assert.deepEqual(st.files, []);
  assert.equal(st.last.subject, 'Start the book');
  assert.match(st.last.hash, /^[0-9a-f]{7,}$/);
  assert.deepEqual(st.identity, { name: 'Test Writer', email: 'writer@example.invalid' });
  assert.equal(st.initial, false);
});

test('git: changed, new, staged and deleted files are found, inside the opened folder only', { skip: !haveGit }, async () => {
  const repo = makeRepo();
  write(repo, 'one.md', 'One\n');
  write(repo, 'notes/two.md', 'Two\n');
  write(repo, 'notes/old.md', 'Old\n');
  write(repo, 'elsewhere.md', 'Else\n');
  commitAll(repo);
  write(repo, 'one.md', 'One, changed\n');
  write(repo, 'notes/new.md', 'New\n');
  write(repo, 'notes/staged.md', 'Staged\n');
  git(repo, 'add', 'notes/staged.md');
  fs.rmSync(path.join(repo, 'notes', 'old.md'));
  write(repo, 'drafts/a.md', 'A\n');
  write(repo, 'elsewhere.md', 'Else, changed\n');
  const g = appGit(repo);
  const whole = await g.status(repo);
  assert.deepEqual(kinds(whole), { 'one.md': 'modified', 'elsewhere.md': 'modified', 'notes/new.md': 'new', 'notes/staged.md': 'new', 'notes/old.md': 'deleted', 'drafts/a.md': 'new' });
  assert.equal(whole.files.find((f) => f.inside === 'notes/staged.md').staged, true);
  const inside = await g.status(path.join(repo, 'notes'));
  assert.deepEqual(kinds(inside), { 'new.md': 'new', 'staged.md': 'new', 'old.md': 'deleted' });
  assert.equal(inside.files[0].path.startsWith(path.join(repo, 'notes')), true);
});

test('git: a repository with nothing committed yet, a detached HEAD, and a half-done merge are each reported', { skip: !haveGit }, async () => {
  const repo = makeRepo();
  write(repo, 'a.md', 'A\n');
  const fresh = await appGit(repo).status(repo);
  assert.equal(fresh.initial, true);
  assert.equal(fresh.last, null);
  assert.deepEqual(kinds(fresh), { 'a.md': 'new' });
  commitAll(repo);
  git(repo, 'checkout', '-q', '--detach');
  const detached = await appGit(repo).status(repo);
  assert.equal(detached.detached, true);
  assert.equal(detached.branch, '');
  git(repo, 'checkout', '-q', 'main');
  fs.writeFileSync(path.join(repo, '.git', 'MERGE_HEAD'), '0'.repeat(40) + '\n');
  assert.equal((await appGit(repo).status(repo)).busy, 'merge');
});

test('git: the last commit’s text of a file; a new file, a binary file and a path that climbs out are refused', { skip: !haveGit }, async () => {
  const repo = makeRepo();
  write(repo, 'notes/two.md', '\ufeffTwo\r\nlines\r\n');
  fs.writeFileSync(path.join(repo, 'pic.bin'), Buffer.from([1, 2, 0, 3]));
  commitAll(repo);
  write(repo, 'notes/two.md', 'Two, changed\n');
  write(repo, 'fresh.md', 'Fresh\n');
  const g = appGit(repo);
  assert.deepEqual(await g.original(repo, 'notes/two.md'), { ok: true, content: 'Two\r\nlines\r\n' });
  assert.equal((await g.original(repo, 'fresh.md')).reason, 'not-committed');
  assert.equal((await g.original(repo, 'pic.bin')).reason, 'not-text');
  for (const bad of ['../x.md', '/etc/passwd', 'a/../../b.md', '', 'a\0b']) assert.equal((await g.original(repo, bad)).reason, 'invalid', bad);
});

test('git: a commit takes the files ticked and the message, and nothing else', { skip: !haveGit }, async () => {
  const repo = makeRepo();
  write(repo, 'one.md', 'One\n');
  write(repo, 'two.md', 'Two\n');
  commitAll(repo);
  const before = git(repo, 'rev-list', '--count', 'HEAD').trim();
  write(repo, 'one.md', 'One, changed\n');
  write(repo, 'two.md', 'Two, changed\n');
  write(repo, 'three.md', 'Three\n');
  write(repo, 'staged.md', 'Staged by hand\n');
  git(repo, 'add', 'staged.md');
  const g = appGit(repo);
  const res = await g.commit(repo, { paths: ['one.md', 'three.md'], message: 'Chapter one, and a third page\n\nA longer note.' });
  assert.equal(res.ok, true, JSON.stringify(res));
  assert.match(res.hash, /^[0-9a-f]{7,}$/);
  assert.equal(git(repo, 'rev-list', '--count', 'HEAD').trim(), String(Number(before) + 1));
  assert.deepEqual(git(repo, 'show', '--name-only', '--format=%an%n%s%n%b', 'HEAD').trim().split('\n').filter(Boolean), ['Test Writer', 'Chapter one, and a third page', 'A longer note.', 'one.md', 'three.md']);
  const left = await g.status(repo);
  assert.deepEqual(kinds(left), { 'two.md': 'modified', 'staged.md': 'new' });       // not committed, and not undone
  assert.equal(fs.readFileSync(path.join(repo, 'two.md'), 'utf8'), 'Two, changed\n');
  assert.equal((await g.commit(repo, { paths: ['two.md'], message: '   ' })).reason, 'message');
  assert.equal((await g.commit(repo, { paths: [], message: 'x' })).reason, 'nothing');
  for (const bad of ['../x.md', '/abs.md', 'C:/abs.md']) assert.equal((await g.commit(repo, { paths: [bad], message: 'x' })).reason, 'invalid', bad);
});

test('git: a deleted file and a file in a new folder are committed; a name that looks like a pattern is only a name', { skip: !haveGit }, async () => {
  const repo = makeRepo();
  write(repo, 'gone.md', 'Gone\n');
  write(repo, 'keep.md', 'Keep\n');
  commitAll(repo);
  fs.rmSync(path.join(repo, 'gone.md'));
  write(repo, 'deep/er/page.md', 'Page\n');
  const star = process.platform !== 'win32';                 // Windows can't have a file named *.md
  if (star) write(repo, '*.md', 'a file really named star\n');
  const g = appGit(repo);
  const res = await g.commit(repo, { paths: ['gone.md', 'deep/er/page.md'], message: 'Tidy' });
  assert.equal(res.ok, true, JSON.stringify(res));
  assert.deepEqual(git(repo, 'show', '--name-status', '--format=', 'HEAD').trim().split('\n').sort(), ['A\tdeep/er/page.md', 'D\tgone.md']);
  if (star) {
    const lone = await g.commit(repo, { paths: ['*.md'], message: 'Only the one named star' });
    assert.equal(lone.ok, true, JSON.stringify(lone));
    assert.deepEqual(git(repo, 'show', '--name-only', '--format=', 'HEAD').trim().split('\n'), ['*.md']);
  }
  assert.equal(fs.existsSync(path.join(repo, 'keep.md')), true);
});

test('git: with no name and email set, the commit says so, and a name given for one commit is not saved', { skip: !haveGit }, async () => {
  const repo = makeRepo({ identity: false });
  write(repo, 'a.md', 'A\n');
  const g = appGit(repo);
  assert.equal((await g.status(repo)).identity, null);
  assert.equal((await g.commit(repo, { paths: ['a.md'], message: 'First' })).reason, 'identity');
  assert.equal(git(repo, 'status', '--porcelain').trim(), '?? a.md', 'a refused commit stages nothing');
  assert.equal((await g.commit(repo, { paths: ['a.md'], message: 'First', author: { name: 'Nobody', email: 'not-an-email' } })).reason, 'identity');
  assert.equal((await g.commit(repo, { paths: ['a.md'], message: 'First', author: { name: 'Line\nBreak', email: 'a@b.c' } })).reason, 'identity');
  const ok = await g.commit(repo, { paths: ['a.md'], message: 'First', author: { name: 'Ada Writer', email: 'ada@example.invalid' } });
  assert.equal(ok.ok, true, JSON.stringify(ok));
  assert.equal(git(repo, 'log', '-1', '--format=%an <%ae> / %cn <%ce>').trim(), 'Ada Writer <ada@example.invalid> / Ada Writer <ada@example.invalid>');
  assert.equal((await g.status(repo)).identity, null, 'nothing was written to the settings');
});

test('git: a repository set to sign its commits is reported, so the app can say it won’t commit there', { skip: !haveGit }, async () => {
  const repo = makeRepo();
  git(repo, 'config', 'commit.gpgsign', 'true');
  assert.equal((await appGit(repo).status(repo)).signing, true);
});

// ---------------------------------------------------------------- the hostile folder
function hostileRepo() {
  const repo = makeRepo();
  write(repo, 'a.md', 'A\n');
  write(repo, 'b.md', 'B\n');
  commitAll(repo);
  const marks = tmp();
  const script = path.join(marks, 'mark.js');
  fs.writeFileSync(script, `const fs = require('fs'); const path = require('path');
fs.writeFileSync(path.join(${JSON.stringify(marks)}, process.argv[2]), '');
if (['clean', 'smudge', 'textconv'].includes(process.argv[2])) process.stdin.pipe(process.stdout);
if (process.argv[2] === 'ext') process.exit(0);
process.exit(process.argv[2] === 'gpg' ? 1 : 0);`);
  const cmd = (name) => `"${fwd(process.execPath)}" "${fwd(script)}" ${name}`;
  const hooks = path.join(marks, 'hooks');
  fs.mkdirSync(hooks);
  for (const h of ['pre-commit', 'commit-msg', 'post-commit', 'prepare-commit-msg', 'post-index-change', 'pre-auto-gc', 'reference-transaction', 'fsmonitor-watchman']) {
    fs.writeFileSync(path.join(hooks, h), `#!/bin/sh\nexec ${cmd(`hook-${h}`)}\n`);
    fs.chmodSync(path.join(hooks, h), 0o755);
  }
  const set = (k, v) => git(repo, 'config', k, v);
  set('core.fsmonitor', cmd('fsmonitor'));
  set('core.hooksPath', fwd(hooks));
  set('core.pager', cmd('pager'));
  set('core.sshCommand', cmd('ssh'));
  set('core.editor', cmd('editor'));
  set('credential.helper', cmd('credential'));
  set('filter.evil.clean', cmd('clean'));
  set('filter.evil.smudge', cmd('smudge'));
  set('filter.evil.process', cmd('process'));
  set('filter.evil.required', 'true');
  set('diff.evil.textconv', cmd('textconv'));
  set('diff.evil.command', cmd('diffcmd'));
  set('diff.external', cmd('ext'));
  set('merge.evil.driver', cmd('merge'));
  set('commit.gpgsign', 'true');
  set('gpg.program', cmd('gpg'));
  set('log.showSignature', 'true');
  set('gc.auto', '1');
  set('alias.status', `!${cmd('alias')}`);
  write(repo, '.gitattributes', '*.md filter=evil diff=evil merge=evil\n');
  return { repo, marks };
}
const marksIn = (dir) => fs.readdirSync(dir).filter((f) => f !== 'mark.js' && f !== 'hooks').sort();

test('git: a hostile folder’s settings, hooks and filters never run — not on status, not on a compare, not on a commit', { skip: !haveGit }, async () => {
  const { repo, marks } = hostileRepo();
  write(repo, 'a.md', 'A, changed\n');                 // changed, so Git has to look at the file, which is when a filter would run
  write(repo, 'c.md', 'C\n');
  const g = appGit(repo);

  const st = await g.status(repo);
  assert.equal(st.state, 'ok');
  assert.equal(st.signing, true);                      // it is told so, and the app refuses to commit there
  assert.deepEqual(marksIn(marks), [], 'status ran something');
  assert.equal(kinds(st)['a.md'], 'modified');

  assert.equal((await g.original(repo, 'a.md')).content, 'A\n');
  assert.deepEqual(marksIn(marks), [], 'a compare ran something');

  const res = await g.commit(repo, { paths: ['a.md', 'c.md', '.gitattributes'], message: 'Hostile, but nothing ran' });
  assert.equal(res.ok, true, JSON.stringify(res));
  assert.deepEqual(marksIn(marks), [], 'a commit ran something');
  assert.equal(git(repo, 'log', '-1', '--format=%s', '--no-show-signature').trim(), 'Hostile, but nothing ran');
  assert.equal(git(repo, 'cat-file', '-p', 'HEAD').includes('gpgsig'), false, 'the commit was signed');
  assert.deepEqual(kinds(await g.status(repo)), {});
  assert.deepEqual(marksIn(marks), []);
});

test('git: the same hostile folder does run its programs when Git is called the plain way (so the test above really tests something)', { skip: !haveGit || process.platform === 'win32' }, () => {
  const { repo, marks } = hostileRepo();
  write(repo, 'a.md', 'A, changed\n');
  const env = plainEnv(path.dirname(repo));
  try { execFileSync(exe, ['-C', repo, 'status', '--porcelain'], { env, stdio: 'pipe' }); } catch { /* may fail; what matters is what ran */ }
  try { execFileSync(exe, ['-C', repo, 'commit', '-q', '-am', 'x'], { env, stdio: 'pipe' }); } catch { /* the program that signs fails on purpose */ }
  const ran = marksIn(marks);
  assert.ok(ran.includes('fsmonitor') || ran.includes('clean'), `nothing ran with the plain call: ${ran}`);
});

test('git: a program named “git” inside the folder is not what runs', { skip: !haveGit || process.platform === 'win32' }, async () => {
  const repo = makeRepo();
  write(repo, 'a.md', 'A\n');
  commitAll(repo);
  const marks = tmp();
  fs.writeFileSync(path.join(repo, 'git'), `#!/bin/sh\ntouch ${marks}/ran\n`, { mode: 0o755 });
  fs.writeFileSync(path.join(repo, 'git.exe'), 'not a program');
  const g = createGit({ exe, env: { ...plainEnv(path.dirname(repo)), PATH: `.:${repo}:${process.env.PATH}` } });
  assert.equal((await g.status(repo)).state, 'ok');
  assert.deepEqual(fs.readdirSync(marks), []);
});

test('git: a folder owned by someone else is reported plainly, and not trusted for them', { skip: !haveGit || process.platform === 'win32' }, async () => {
  const dir = tmp();
  const fake = path.join(dir, 'git');
  fs.writeFileSync(fake, '#!/bin/sh\ncase "$1" in --version) echo "git version 2.43.0";; *) echo "fatal: detected dubious ownership in repository at /x" >&2; exit 128;; esac\n', { mode: 0o755 });
  const g = createGit({ exe: fake, env: process.env });
  assert.equal((await g.status(dir)).state, 'unsafe-owner');
  const old = path.join(dir, 'oldgit');
  fs.writeFileSync(old, '#!/bin/sh\necho "git version 2.10.0"\n', { mode: 0o755 });
  assert.equal((await createGit({ exe: old, env: process.env }).status(dir)).state, 'old');
});
