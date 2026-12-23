// Git without Git: the built-in fallback, held against real Git on the same repositories.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { createGit, findGit, cleanEnv } = require('../src/main/git.js');
const { createLiteGit } = require('../src/main/git-lite.js');

const exe = findGit();
const skip = !exe;
const tmp = () => fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-lite-test-')));
const plainEnv = (home) => ({ ...cleanEnv(process.env), HOME: home, USERPROFILE: home, XDG_CONFIG_HOME: path.join(home, '.config'), GIT_CONFIG_NOSYSTEM: '1' });
const git = (repo, ...args) => execFileSync(exe, ['-C', repo, ...args], { env: plainEnv(path.dirname(repo)), stdio: 'pipe' }).toString();
const write = (repo, rel, data) => { const f = path.join(repo, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data); };

function makeRepo({ identity = true, global = '' } = {}) {
  const home = tmp();
  const repo = path.join(home, 'book');
  fs.mkdirSync(repo);
  fs.writeFileSync(path.join(home, '.gitconfig'), `${identity ? '[user]\n\tname = Test Writer\n\temail = writer@example.invalid\n' : ''}${global}`);
  git(repo, 'init', '-q', '-b', 'main');
  return repo;
}
const commitAll = (repo) => { git(repo, 'add', '-A'); git(repo, '-c', 'user.name=T', '-c', 'user.email=t@example.invalid', 'commit', '-q', '-m', 'first\n\nbody'); };
const lite = (repo, platform) => createLiteGit({ env: plainEnv(path.dirname(repo)), ...(platform ? { platform } : {}) });
const real = (repo) => createGit({ exe, env: plainEnv(path.dirname(repo)) });
const shape = (st) => st.files.map((f) => `${f.inside}:${f.code}:${f.staged}`).sort();

test('git-lite: the same status as Git, for changed, new, staged, deleted and ignored files', { skip }, async () => {
  const repo = makeRepo({ global: '[core]\n\texcludesFile = ~/everywhere\n' });
  fs.writeFileSync(path.join(path.dirname(repo), 'everywhere'), '*.swp\n');
  for (const f of ['a.md', 'b.md', 'sub/c.md', 'sub/d.md']) write(repo, f, `${f}\n`);
  write(repo, '.gitignore', 'ignored.md\n');
  commitAll(repo);
  write(repo, 'a.md', 'changed\n');
  fs.rmSync(path.join(repo, 'b.md'));
  write(repo, 'sub/c.md', 'staged change\n');
  git(repo, 'add', 'sub/c.md');
  write(repo, 'sub/new.md', 'new\n');
  write(repo, 'ignored.md', 'x\n');
  write(repo, 'note.swp', 'x\n');
  const [mine, theirs] = [await lite(repo).status(repo), await real(repo).status(repo)];
  assert.deepEqual(shape(mine), shape(theirs));
  for (const key of ['state', 'branch', 'detached', 'initial', 'busy', 'signing']) assert.equal(mine[key], theirs[key], key);
  assert.equal(mine.last.subject, theirs.last.subject);
  assert.equal(mine.last.time, theirs.last.time);
  assert.deepEqual(mine.identity, theirs.identity);
  const sub = path.join(repo, 'sub');
  assert.deepEqual(shape(await lite(repo).status(sub)), shape(await real(repo).status(sub)), 'a folder inside the repository');
});

test('git-lite: a commit takes only the ticked files, and Git agrees with what it made', { skip }, async () => {
  const repo = makeRepo();
  for (const f of ['a.md', 'b.md', 'staged.md', 'deep/er/c.md']) write(repo, f, `${f}\n`);
  commitAll(repo);
  write(repo, 'a.md', 'changed\n');
  write(repo, 'staged.md', 'staged, not ticked\n');
  git(repo, 'add', 'staged.md');
  fs.rmSync(path.join(repo, 'deep/er/c.md'));
  write(repo, 'new/dir/n.md', 'new\n');
  write(repo, 'b.md', 'not ticked\n');
  const g = lite(repo);
  const done = await g.commit(repo, { paths: ['a.md', 'deep/er/c.md', 'new/dir/n.md'], message: 'mine' });
  assert.equal(done.ok, true, JSON.stringify(done));
  assert.equal(git(repo, 'log', '-1', '--format=%h %s %an <%ae>').trim(), `${done.hash} mine Test Writer <writer@example.invalid>`);
  assert.deepEqual(git(repo, 'show', '--name-status', '--format=', 'HEAD').trim().split('\n').sort(), ['A\tnew/dir/n.md', 'D\tdeep/er/c.md', 'M\ta.md']);
  assert.deepEqual(git(repo, 'status', '--porcelain').split('\n').filter(Boolean).sort(), [' M b.md', 'M  staged.md']);
  git(repo, 'fsck', '--strict');
});

test('git-lite: a first commit, a name given for one commit, and none set', { skip }, async () => {
  const repo = makeRepo({ identity: false });
  write(repo, 'a.md', 'one\n');
  const g = lite(repo);
  const st = await g.status(repo);
  assert.equal(st.initial, true);
  assert.equal(st.identity, null);
  assert.deepEqual(await g.commit(repo, { paths: ['a.md'], message: 'x' }), { ok: false, reason: 'identity' });
  const done = await g.commit(repo, { paths: ['a.md'], message: 'x', author: { name: 'Once', email: 'once@example.invalid' } });
  assert.equal(done.ok, true, JSON.stringify(done));
  assert.equal(git(repo, 'log', '-1', '--format=%an').trim(), 'Once');
  assert.doesNotMatch(fs.readFileSync(path.join(repo, '.git/config'), 'utf8'), /Once/);
});

test('git-lite: on Windows, CRLF files are not shown as changed, commit as LF, and binary files are left alone', { skip }, async () => {
  const repo = makeRepo();
  write(repo, 'a.md', 'one\ntwo\n');
  commitAll(repo);
  write(repo, 'a.md', 'one\r\ntwo\r\n');
  assert.deepEqual((await lite(repo, 'win32').status(repo)).files, []);
  write(repo, 'a.md', 'one\r\nthree\r\n');
  const binary = Buffer.from([0, 1, 13, 10, 2, 13, 10]);
  write(repo, 'pic.bin', binary);
  const done = await lite(repo, 'win32').commit(repo, { paths: ['a.md', 'pic.bin'], message: 'crlf' });
  assert.equal(done.ok, true, JSON.stringify(done));
  assert.equal(git(repo, 'cat-file', 'blob', 'HEAD:a.md'), 'one\nthree\n');
  assert.deepEqual(execFileSync(exe, ['-C', repo, 'cat-file', 'blob', 'HEAD:pic.bin'], { env: plainEnv(path.dirname(repo)) }), binary);
});

test('git-lite: the last commit’s text, a half-done merge, signing, and a detached HEAD', { skip }, async () => {
  const repo = makeRepo({ global: '[commit]\n\tgpgsign = true\n' });
  git(repo, 'config', 'commit.gpgsign', 'false');
  write(repo, 'a.md', 'first\n');
  commitAll(repo);
  git(repo, 'checkout', '-q', '-b', 'other');
  write(repo, 'a.md', 'theirs\n');
  commitAll(repo);
  git(repo, 'checkout', '-q', 'main');
  write(repo, 'a.md', 'ours\n');
  commitAll(repo);
  const g = lite(repo);
  assert.deepEqual(await g.original(repo, 'a.md'), { ok: true, content: 'ours\n' });
  assert.equal((await g.original(repo, '../x')).ok, false);
  assert.throws(() => git(repo, 'merge', '-q', 'other'));
  const merging = await g.status(repo);
  assert.equal(merging.busy, 'merge');
  assert.deepEqual(shape(merging), ['a.md:conflict:false']);
  git(repo, 'merge', '--abort');
  git(repo, 'config', '--unset', 'commit.gpgsign');
  assert.equal((await g.status(repo)).signing, true, 'the person’s own setting counts');
  git(repo, 'checkout', '-q', '--detach');
  const detached = await g.status(repo);
  assert.equal(detached.detached, true);
  assert.equal(detached.branch, '');
});

test('git-lite: hooks never run; a filter or a linked worktree is left to Git', { skip }, async () => {
  const repo = makeRepo();
  write(repo, 'a.md', 'one\n');
  commitAll(repo);
  const ran = path.join(path.dirname(repo), 'ran');
  for (const hook of ['pre-commit', 'post-commit', 'commit-msg']) write(repo, `.git/hooks/${hook}`, `#!/bin/sh\ntouch "${ran}"\n`);
  for (const hook of ['pre-commit', 'post-commit', 'commit-msg']) fs.chmodSync(path.join(repo, '.git/hooks', hook), 0o755);
  write(repo, 'a.md', 'two\n');
  assert.equal((await lite(repo).commit(repo, { paths: ['a.md'], message: 'x' })).ok, true);
  assert.equal(fs.existsSync(ran), false);
  write(repo, '.gitattributes', '*.md filter=lfs\n');
  write(repo, 'a.md', 'three\n');
  assert.deepEqual(await lite(repo).commit(repo, { paths: ['a.md'], message: 'x' }), { ok: false, reason: 'needs-git' });
  const linked = path.join(path.dirname(repo), 'linked');
  git(repo, 'worktree', 'add', '-q', '-b', 'side', linked);
  assert.equal((await lite(repo).status(linked)).state, 'no-git');
});
