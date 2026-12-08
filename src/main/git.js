'use strict';
// Git, built in (3.16): which files in the open folder have changed, what a file said at the last commit, and a
// commit made from the app. This is the only place Git is ever run.
//
// A folder someone opens may be hostile, and a Git repository can carry settings that run programs: a file-system
// monitor, hooks, filters, an external diff, a text converter, a signing program. So:
//   - Git is started without a shell, from an absolute path found here (never "git" looked up in the folder), and
//     never with the folder as its working directory.
//   - Every command begins with settings that switch those things off, and the repository's own filter drivers are
//     named and emptied (see `guards`). Nothing in the repository's config or hooks can run, and nobody has to be asked.
//   - Only the commands in ALLOWED can be run. There is no push, no discard, no reset, no amend, no rebase, no stash:
//     nothing here can lose or rewrite a person's work. A commit only adds a commit.
//   - Environment variables that steer Git (GIT_DIR, GIT_EXTERNAL_DIFF, GIT_SSH ...) are not passed on.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');

const ALLOWED = new Set(['--version', 'rev-parse', 'status', 'cat-file', 'log', 'config', 'add', 'commit']);
const LIMITS = Object.freeze({ files: 5000, paths: 2000, blob: 2 * 1024 * 1024, message: 20000, output: 16 * 1024 * 1024, readMs: 20000, writeMs: 60000, minVersion: [2, 20] });

/** Where Git is, as an absolute path, or null. PATH entries that aren't absolute are skipped: on Windows an empty or
 *  "." entry means "the current folder", and that must never be where Git comes from. */
function findGit({ platform = process.platform, env = process.env, exists = isFile } = {}) {
  const P = platform === 'win32' ? path.win32 : path.posix;          // the named platform's rules, whatever this computer is
  const name = platform === 'win32' ? 'git.exe' : 'git';
  const dirs = String(env.PATH ?? env.Path ?? '').split(platform === 'win32' ? ';' : ':').filter((d) => d && P.isAbsolute(d));
  const extra = platform === 'win32'
    ? [env.ProgramFiles, env['ProgramFiles(x86)'], env.ProgramW6432].filter(Boolean).map((d) => P.join(d, 'Git', 'cmd')).concat(env.LOCALAPPDATA ? [P.join(env.LOCALAPPDATA, 'Programs', 'Git', 'cmd')] : [])
    : platform === 'darwin' ? ['/opt/homebrew/bin', '/usr/local/bin', '/usr/bin'] : ['/usr/bin', '/usr/local/bin', '/bin'];
  for (const dir of [...dirs, ...extra]) {
    const file = P.join(dir, name);
    // On a Mac without developer tools, /usr/bin/git is a stand-in that opens an install window when run.
    if (platform === 'darwin' && file === '/usr/bin/git' && !macToolsInstalled(exists)) continue;
    if (exists(file)) return file;
  }
  return null;
}
const macToolsInstalled = (exists) => exists('/Library/Developer/CommandLineTools/usr/bin/git') || exists('/Applications/Xcode.app/Contents/Developer/usr/bin/git');
function isFile(p) { try { return fs.statSync(p).isFile(); } catch { return false; } }

/** Does this folder, or a folder above it, have a .git? Reads the disk only; nothing is run. */
function looksLikeRepo(root) {
  let dir = path.resolve(root);
  for (let i = 0; i < 40; i++) {
    try { fs.statSync(path.join(dir, '.git')); return true; } catch { /* not here */ }
    const up = path.dirname(dir);
    if (up === dir) return false;
    dir = up;
  }
  return false;
}

/** The environment Git runs in: ours, without anything that steers Git. */
function cleanEnv(base = process.env, extra = {}) {
  const env = {};
  for (const [k, v] of Object.entries(base)) if (!/^GIT_/i.test(k) && v !== undefined) env[k] = v;
  return { ...env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0', GIT_LITERAL_PATHSPECS: '1', GIT_ASKPASS: '', LC_ALL: 'C', ...extra };
}

/** Settings that go first on every command. A setting given this way beats the repository's own. */
function baseGuards(emptyDir) {
  const set = {
    'core.fsmonitor': 'false', 'core.hooksPath': emptyDir, 'core.pager': 'cat', 'core.askPass': '', 'core.sshCommand': '',
    'core.untrackedCache': 'false', 'core.quotePath': 'false', 'credential.helper': '', 'gc.auto': '0', 'gc.autoDetach': 'false',
    'maintenance.auto': 'false', 'commit.gpgSign': 'false', 'tag.gpgSign': 'false', 'log.showSignature': 'false',
    'status.submoduleSummary': 'false', 'diff.submodule': 'log', 'diff.external': '', 'core.editor': 'true', 'color.ui': 'false',
    'advice.detachedHead': 'false', 'user.useConfigOnly': 'true',   // never guess a name or email from the computer
  };
  return Object.entries(set).flatMap(([k, v]) => ['-c', `${k}=${v}`]);
}

/** The repository's own filter drivers and text converters, named by its config: each one is emptied for this run. Reading
 *  the config runs nothing. */
function driverGuards(configList) {
  const out = [];
  const seen = new Set();
  for (const entry of String(configList).split('\0')) {
    const nl = entry.indexOf('\n');
    const key = nl < 0 ? entry : entry.slice(0, nl);
    const m = /^(filter|diff|merge)\.(.+)\.([^.]+)$/i.exec(key);
    if (!m) continue;
    const [, section, name, variable] = m;
    const v = variable.toLowerCase();
    const risky = (section.toLowerCase() === 'filter' && ['clean', 'smudge', 'process'].includes(v))
      || (section.toLowerCase() === 'diff' && ['textconv', 'command'].includes(v))
      || (section.toLowerCase() === 'merge' && v === 'driver');
    if (!risky) continue;
    const id = `${section.toLowerCase()}.${name}.${v}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push('-c', `${section.toLowerCase()}.${name}.${v}=`);
    if (section.toLowerCase() === 'filter') out.push('-c', `filter.${name}.required=false`);
  }
  return out;
}

function createGit({ exe, tmp = os.tmpdir(), env = process.env } = {}) {
  if (!exe || !path.isAbsolute(exe)) throw new Error('Git needs the full path of the program.');
  const emptyDir = fs.mkdtempSync(path.join(tmp, 'nmr-git-hooks-'));
  const childEnv = cleanEnv(env);

  /** Run one Git command. Resolves { code, stdout: Buffer, stderr: string }; never throws for a Git failure. */
  function run(root, sub, args = [], { input, extraEnv, writes = false, guards = [], plain = false } = {}) {
    if (!ALLOWED.has(sub)) return Promise.reject(new Error(`Git “${sub}” is not something this app runs.`));
    const argv = sub === '--version'
      ? ['--version']
      : [...(plain ? [] : baseGuards(emptyDir)), ...guards, '-C', root, '--no-optional-locks', sub, ...args];   // `plain` is for reading settings as they are
    return new Promise((resolve) => {
      const child = execFile(exe, argv, {
        cwd: tmp,                                         // never the folder: a program there must not be found first
        env: extraEnv ? { ...childEnv, ...extraEnv } : childEnv,
        encoding: 'buffer', maxBuffer: LIMITS.output, timeout: writes ? LIMITS.writeMs : LIMITS.readMs,
        windowsHide: true, shell: false,
      }, (err, stdout, stderr) => {
        const text = Buffer.isBuffer(stderr) ? stderr.toString('utf8') : String(stderr || '');
        if (err && (err.killed || /BUFFER|ENOBUFS/.test(String(err.code)))) return resolve({ code: -1, stdout: Buffer.alloc(0), stderr: text, timedOut: !!err.killed });
        if (err && typeof err.code !== 'number') return resolve({ code: -2, stdout: Buffer.alloc(0), stderr: err.message });
        resolve({ code: err ? err.code : 0, stdout: stdout || Buffer.alloc(0), stderr: text });
      });
      if (input !== undefined) child.stdin.end(input); else child.stdin?.end();
    });
  }
  const text = (r) => r.stdout.toString('utf8');

  async function version() {
    const r = await run(tmp, '--version');
    const m = r.code === 0 && /git version (\d+)\.(\d+)/.exec(text(r));
    if (!m) return null;
    return { major: +m[1], minor: +m[2], text: text(r).trim() };
  }
  const oldVersion = (v) => v.major < LIMITS.minVersion[0] || (v.major === LIMITS.minVersion[0] && v.minor < LIMITS.minVersion[1]);

  /** Everything the Files panel needs, from one folder. */
  async function status(root) {
    const v = await version();
    if (!v) return { state: 'no-git' };
    if (oldVersion(v)) return { state: 'old', version: v.text };

    const top = await run(root, 'rev-parse', ['--show-toplevel', '--absolute-git-dir', '--is-bare-repository']);
    if (top.code !== 0) return failure(top);
    const [toplevel, gitDir, bare] = text(top).split(/\r?\n/);
    if (!toplevel || bare === 'true') return { state: 'none' };

    const cfg = await run(root, 'config', ['--list', '-z'], { plain: true });                    // reading settings runs nothing
    const guards = driverGuards(text(cfg));

    const st = await run(root, 'status', ['--porcelain=v2', '-z', '--branch', '--untracked-files=all', '--ignore-submodules=all', '--no-renames', '--', '.'], { guards });
    if (st.code !== 0) return failure(st);
    const parsed = parseStatus(text(st));

    const real = (p) => { try { return fs.realpathSync.native(p); } catch { return path.resolve(p); } };
    const topReal = real(toplevel);
    const rootReal = real(root);
    const files = [];
    for (const e of parsed.entries) {
      const abs = path.join(topReal, e.rel);
      const inside = path.relative(rootReal, abs);
      if (!inside || inside.startsWith('..') || path.isAbsolute(inside)) continue;
      if (files.length >= LIMITS.files) { parsed.truncated = true; break; }
      files.push({ ...e, path: path.join(root, inside), inside: inside.split(path.sep).join('/'), top: e.rel });
    }

    let last = null;
    if (!parsed.initial) {
      const lg = await run(root, 'log', ['-1', '--no-show-signature', '--format=%h%x1f%ct%x1f%s'], { guards });
      if (lg.code === 0) { const [hash, time, subject] = text(lg).trim().split('\x1f'); last = { hash, time: Number(time) * 1000, subject }; }
    }

    const ident = async (key) => { const r = await run(root, 'config', ['--get', key], { guards }); return r.code === 0 ? text(r).trim() : ''; };
    const [name, email] = await Promise.all([ident('user.name'), ident('user.email')]);
    const sign = await run(root, 'config', ['--type=bool', '--get', 'commit.gpgsign'], { plain: true });   // as set, not as we override it
    const signing = text(sign).trim() === 'true';

    return {
      state: 'ok', root, toplevel: topReal, branch: parsed.detached ? '' : parsed.branch, detached: parsed.detached, initial: parsed.initial,
      busy: busyState(gitDir), last, files, truncated: parsed.truncated, identity: name && email ? { name, email } : null, signing, version: v.text,
    };
  }

  function failure(r) {
    const e = r.stderr || '';
    if (r.timedOut) return { state: 'error', reason: 'slow' };
    if (/dubious ownership|safe\.directory/i.test(e)) return { state: 'unsafe-owner' };
    if (/not a git repository/i.test(e)) return { state: 'none' };
    return { state: 'error', reason: 'failed' };
  }

  /** The text of one file at the last commit. */
  async function original(root, topRel) {
    if (typeof topRel !== 'string' || !topRel || topRel.includes('\0') || /^[\\/]/.test(topRel) || /(^|[\\/])\.\.([\\/]|$)/.test(topRel)) return { ok: false, reason: 'invalid' };
    const spec = `HEAD:${topRel.split(path.sep).join('/')}`;
    const size = await run(root, 'cat-file', ['-s', spec]);
    if (size.code !== 0) return { ok: false, reason: 'not-committed' };
    if (Number(text(size).trim()) > LIMITS.blob) return { ok: false, reason: 'too-big' };
    const blob = await run(root, 'cat-file', ['blob', spec]);
    if (blob.code !== 0) return { ok: false, reason: 'not-committed' };
    if (blob.stdout.includes(0)) return { ok: false, reason: 'not-text' };
    return { ok: true, content: text(blob).replace(/^﻿/, '') };
  }

  /** Commit exactly these files (paths relative to the repository) with this message. Adds a commit; changes nothing else. */
  async function commit(root, { paths, message, author }) {
    const guards = driverGuards(text(await run(root, 'config', ['--list', '-z'], { plain: true })));
    const msg = String(message || '').replace(/\r\n/g, '\n').trim();
    if (!msg || msg.length > LIMITS.message) return { ok: false, reason: 'message' };
    if (!Array.isArray(paths) || !paths.length || paths.length > LIMITS.paths) return { ok: false, reason: 'nothing' };
    const list = paths.map((p) => String(p).split(path.sep).join('/'));
    if (list.some((p) => !p || p.includes('\0') || p.startsWith('/') || /^[A-Za-z]:/.test(p) || p.split('/').includes('..'))) return { ok: false, reason: 'invalid' };

    let extraEnv;
    if (author) {
      const ok = (s, n) => typeof s === 'string' && s.trim() && s.length <= n && !/[\r\n\0<>]/.test(s);
      if (!ok(author.name, 200) || !ok(author.email, 200) || !author.email.includes('@')) return { ok: false, reason: 'identity' };
      const name = author.name.trim();
      const email = author.email.trim();
      extraEnv = { GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: email, GIT_COMMITTER_NAME: name, GIT_COMMITTER_EMAIL: email };
    }

    if (!author) {                                         // no name and email set: say so before anything is staged, rather than let Git guess one
      const has = async (key) => { const r = await run(root, 'config', ['--get', key], { guards }); return r.code === 0 && text(r).trim() !== ''; };
      if (!(await has('user.name')) || !(await has('user.email'))) return { ok: false, reason: 'identity' };
    }

    const add = await run(root, 'add', ['--', ...list], { writes: true, guards });
    if (add.code !== 0) return { ok: false, reason: 'add-failed' };
    const done = await run(root, 'commit', ['--only', '--no-verify', '--no-gpg-sign', '--no-status', '--cleanup=whitespace', '-F', '-', '--', ...list], { writes: true, guards, input: msg, extraEnv });
    if (done.code !== 0) {
      if (/unable to auto-detect email|Author identity unknown|empty ident|auto-detection is disabled|no (email|name) was given/i.test(done.stderr)) return { ok: false, reason: 'identity' };
      return { ok: false, reason: 'commit-failed' };
    }
    const head = await run(root, 'rev-parse', ['--short', 'HEAD']);
    return { ok: true, hash: text(head).trim() };
  }

  return { exe, run, version, status, original, commit, dispose() { try { fs.rmSync(emptyDir, { recursive: true, force: true }); } catch { /* nothing */ } } };
}

/** `git status --porcelain=v2 -z --branch`. Each entry is a NUL-ended record. */
function parseStatus(out) {
  const entries = [];
  const info = { branch: '', detached: false, initial: false, truncated: false, entries };
  for (const rec of String(out).split('\0')) {
    if (!rec) continue;
    if (rec.startsWith('# ')) {
      const [, key, ...rest] = rec.split(' ');
      if (key === 'branch.head') { info.branch = rest.join(' '); info.detached = info.branch === '(detached)'; }
      else if (key === 'branch.oid') info.initial = rest[0] === '(initial)';
      continue;
    }
    const kind = rec[0];
    if (kind === '?') { const rel = rec.slice(2); entries.push({ rel: rel.replace(/\/$/, ''), dir: rel.endsWith('/'), code: 'new', staged: false }); continue; }
    if (kind === '1') {
      const f = rec.split(' ');
      const xy = f[1];
      entries.push({ rel: f.slice(8).join(' '), dir: false, code: classify(xy), staged: xy[0] !== '.' });
      continue;
    }
    if (kind === 'u') {
      const f = rec.split(' ');
      entries.push({ rel: f.slice(10).join(' '), dir: false, code: 'conflict', staged: false });
    }
  }
  return info;
}
function classify(xy) {
  if (xy.includes('D')) return 'deleted';
  if (xy[0] === 'A') return 'new';
  return 'modified';
}

/** A merge, rebase, cherry-pick or revert half-done: something this app leaves to the person. */
function busyState(gitDir) {
  const marks = [['MERGE_HEAD', 'merge'], ['rebase-merge', 'rebase'], ['rebase-apply', 'rebase'], ['CHERRY_PICK_HEAD', 'cherry-pick'], ['REVERT_HEAD', 'revert'], ['BISECT_LOG', 'bisect']];
  for (const [file, what] of marks) if (gitDir && fs.existsSync(path.join(gitDir, file))) return what;
  return '';
}

module.exports = { createGit, findGit, looksLikeRepo, cleanEnv, baseGuards, driverGuards, parseStatus, busyState, ALLOWED, LIMITS };
