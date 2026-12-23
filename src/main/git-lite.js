'use strict';
// Git without Git: what ./git.js does (status, a file at the last commit, a commit), done inside the app by
// isomorphic-git (MIT) for a computer with no Git. With Git installed this is never used.
//
// It runs no programs at all, so a repository's hooks, filters and the rest cannot run. What it can't do
// properly it leaves to Git: such a repository is reported as needing Git ('no-git'), never half-handled.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { LIMITS, busyState } = require('./git.js');

const real = (p) => { try { return fs.realpathSync.native(p); } catch { return path.resolve(p); } };
const read = (file) => { try { return fs.readFileSync(file, 'utf8'); } catch { return ''; } };
const isTrue = (v) => v === true || /^(true|yes|on|1)$/i.test(String(v ?? '').trim());

/** The person's own Git settings, lowest first, with plain [include] paths followed (not includeIf). */
function globalConfig(home, env) {
  const xdg = env.XDG_CONFIG_HOME || path.join(home, '.config');
  const load = (file, depth) => {
    const text = read(file);
    if (!text || depth > 4) return text;
    let section = '';
    const out = [];
    for (const line of text.split(/\r?\n/)) {
      const head = /^\s*\[\s*([^\]]+?)\s*\]/.exec(line);
      if (head) section = head[1].toLowerCase();
      out.push(line);
      const inc = section === 'include' && /^\s*path\s*=\s*"?([^"#;]+?)"?\s*$/i.exec(line);
      if (!inc) continue;
      const target = inc[1].startsWith('~/') ? path.join(home, inc[1].slice(2)) : path.resolve(path.dirname(file), inc[1]);
      out.push(load(target, depth + 1), `[${section}]`);
    }
    return out.join('\n');
  };
  return [load(path.join(xdg, 'git', 'config'), 0), load(path.join(home, '.gitconfig'), 0)].join('\n');
}

/** The disk as isomorphic-git sees it: the repository's config is read with the person's settings under it, and
 *  never written. */
function diskFor(gitDir, under) {
  const config = path.resolve(gitDir, 'config');
  const names = ['writeFile', 'mkdir', 'rmdir', 'rm', 'unlink', 'stat', 'lstat', 'readdir', 'readlink', 'symlink', 'chmod', 'rename'];
  const promises = Object.fromEntries(names.map((n) => [n, fs.promises[n].bind(fs.promises)]));
  promises.readFile = async (file, options) => {
    if (path.resolve(String(file)) !== config) return fs.promises.readFile(file, options);
    const text = `${under}\n${await fs.promises.readFile(file, 'utf8')}`;
    return (typeof options === 'string' ? options : options?.encoding) ? text : Buffer.from(text);
  };
  promises.writeFile = async (file, ...rest) => {
    if (path.resolve(String(file)) === config) throw new Error('This app does not write Git settings.');
    return fs.promises.writeFile(file, ...rest);
  };
  return { promises };
}

/** Is there a nested repository between the top folder and this file? Its files are not this repository's. */
function insideOtherRepo(top, rel, seen) {
  const parts = rel.split('/').slice(0, -1);
  for (let i = 1; i <= parts.length; i++) {
    const dir = parts.slice(0, i).join('/');
    if (!seen.has(dir)) seen.set(dir, fs.existsSync(path.join(top, dir, '.git')));
    if (seen.get(dir)) return true;
  }
  return false;
}

function createLiteGit({ env = process.env, platform = process.platform } = {}) {
  const git = require('isomorphic-git');
  const ignore = require('ignore');
  const home = (platform === 'win32' ? env.USERPROFILE || env.HOME : env.HOME || env.USERPROFILE) || os.homedir();

  /** The repository around a folder, or the state that says why not. */
  async function open(root) {
    let dir = real(root);
    for (let i = 0; i < 40 && !fs.existsSync(path.join(dir, '.git')); i++) {
      const up = path.dirname(dir);
      if (up === dir) return { state: 'none' };
      dir = up;
    }
    const top = dir;
    const gitDir = path.join(top, '.git');
    let info;
    try { info = fs.statSync(gitDir); } catch { return { state: 'none' }; }
    // A .git that is a file (a linked worktree, a submodule) keeps its history elsewhere: that is Git's job.
    if (!info.isDirectory() || fs.existsSync(path.join(gitDir, 'commondir'))) return { state: 'no-git' };

    const mine = globalConfig(home, env);
    // Git for Windows turns line-ending conversion on when it is installed, so files made on such a computer
    // have CRLF on disk and LF inside. Without this they would all look changed.
    const under = `${platform === 'win32' ? '[core]\n\tautocrlf = true\n' : ''}${mine}`;
    const disk = diskFor(gitDir, under);
    const get = async (key) => { try { return await git.getConfig({ fs: disk, gitdir: gitDir, path: key }); } catch { return undefined; } };

    if (platform !== 'win32' && typeof process.getuid === 'function' && info.uid !== process.getuid()) {
      const safe = mine.split(/\r?\n/).map((l) => /^\s*directory\s*=\s*(.+?)\s*$/i.exec(l)?.[1]).filter(Boolean);
      if (!safe.includes('*') && !safe.some((s) => real(s) === top)) return { state: 'unsafe-owner' };
    }
    if (isTrue(await get('core.bare'))) return { state: 'none' };
    if (await get('core.worktree') || await get('extensions.objectformat') || await get('extensions.partialclone')) return { state: 'no-git' };

    let head = null;
    try { head = await git.resolveRef({ fs: disk, gitdir: gitDir, ref: 'HEAD' }); } catch { /* nothing committed yet */ }
    const inside = path.relative(top, real(root)).split(path.sep).join('/');
    return { top, gitDir, disk, get, head, inside, under };
  }

  /** What the person's ignore-everywhere file says (core.excludesFile, or git/ignore in their config folder). */
  async function ignoredEverywhere(repo) {
    let file = await repo.get('core.excludesfile');
    if (typeof file === 'string' && file.startsWith('~/')) file = path.join(home, file.slice(2));
    const text = read(file || path.join(env.XDG_CONFIG_HOME || path.join(home, '.config'), 'git', 'ignore'));
    return ignore().add(text);
  }

  async function status(root) {
    try {
      const repo = await open(root);
      if (repo.state) return { state: repo.state };
      const { top, gitDir, disk, head, inside } = repo;
      const branch = await git.currentBranch({ fs: disk, gitdir: gitDir, fullname: false });
      const detached = !branch;
      const everywhere = await ignoredEverywhere(repo);
      const submodules = [...read(path.join(top, '.gitmodules')).matchAll(/^\s*path\s*=\s*(.+?)\s*$/gm)].map((m) => m[1]);
      const seen = new Map();

      // The status table reads past files a merge left in conflict. A commit is what refuses them and names them,
      // so one is asked for as a rehearsal (dryRun): nothing is written.
      let unmerged = [];
      try {
        const nobody = { name: 'check', email: 'check@localhost' };
        await git.commit({ fs: disk, dir: top, gitdir: gitDir, message: 'check', author: nobody, committer: nobody, dryRun: true, noUpdateBranch: true });
      } catch (err) {
        if (err?.code === 'UnmergedPathsError') unmerged = err.data?.filepaths || [];
      }
      const conflicts = new Set(unmerged.filter((rel) => !inside || rel.startsWith(`${inside}/`)));
      const entries = [...conflicts].map((rel) => ({ rel, dir: false, code: 'conflict', staged: false }));
      const rows = await git.statusMatrix({ fs: disk, dir: top, gitdir: gitDir, filepaths: [inside || '.'], refresh: false });
      for (const [rel, inHead, work, stage] of rows) {
        if (conflicts.has(rel)) continue;
        if (submodules.some((s) => rel === s || rel.startsWith(`${s}/`))) continue;
        let code = null;
        let staged = false;
        if (!inHead) {
          if (!stage && (everywhere.ignores(rel) || insideOtherRepo(top, rel, seen))) continue;
          code = work ? 'new' : stage ? 'deleted' : null;
          staged = stage !== 0;
        } else if (!work) { code = 'deleted'; staged = stage === 0; }
        else if (stage === 0) { code = 'deleted'; staged = true; }
        else if (work === 2 || stage !== 1) { code = 'modified'; staged = stage !== 1; }
        if (code) entries.push({ rel, dir: false, code, staged });
      }

      let truncated = false;
      if (entries.length > LIMITS.files) { entries.length = LIMITS.files; truncated = true; }
      const files = entries.map((e) => {
        const sub = inside ? e.rel.slice(inside.length + 1) : e.rel;
        return { ...e, path: path.join(root, ...sub.split('/')), inside: sub, top: e.rel };
      });

      let last = null;
      if (head) {
        const [c] = await git.log({ fs: disk, gitdir: gitDir, depth: 1 });
        if (c) last = { hash: c.oid.slice(0, 7), time: c.commit.committer.timestamp * 1000, subject: c.commit.message.split('\n')[0] };
      }
      const [name, email] = [String((await repo.get('user.name')) || '').trim(), String((await repo.get('user.email')) || '').trim()];
      return {
        state: 'ok', root, toplevel: top, branch: detached ? '' : branch, detached, initial: !head,
        busy: busyState(gitDir) || (conflicts.size ? 'merge' : ''), last, files, truncated,
        identity: name && email ? { name, email } : null, signing: isTrue(await repo.get('commit.gpgsign')), version: 'built-in',
      };
    } catch {
      return { state: 'error', reason: 'failed' };
    }
  }

  const badPath = (p) => !p || p.includes('\0') || p.startsWith('/') || /^[A-Za-z]:/.test(p) || p.split(/[\\/]/).includes('..');

  async function original(root, topRel) {
    if (typeof topRel !== 'string' || /^\\/.test(topRel) || badPath(topRel)) return { ok: false, reason: 'invalid' };
    try {
      const repo = await open(root);
      if (repo.state || !repo.head) return { ok: false, reason: 'not-committed' };
      const { blob } = await git.readBlob({ fs: repo.disk, gitdir: repo.gitDir, oid: repo.head, filepath: topRel.split(path.sep).join('/') });
      const data = Buffer.from(blob);
      if (data.length > LIMITS.blob) return { ok: false, reason: 'too-big' };
      if (data.includes(0)) return { ok: false, reason: 'not-text' };
      return { ok: true, content: data.toString('utf8').replace(/^\uFEFF/, '') };
    } catch {
      return { ok: false, reason: 'not-committed' };
    }
  }

  /** The tree of the last commit with just these files changed, as `git commit --only` does it. */
  async function treeWith(repo, oid, changes) {
    const at = { fs: repo.disk, gitdir: repo.gitDir };
    const byName = new Map((oid ? (await git.readTree({ ...at, oid })).tree : []).map((e) => [e.path, e]));
    const folders = new Map();
    for (const [rel, entry] of changes) {
      const cut = rel.indexOf('/');
      if (cut >= 0) {
        const dir = rel.slice(0, cut);
        if (!folders.has(dir)) folders.set(dir, new Map());
        folders.get(dir).set(rel.slice(cut + 1), entry);
      } else if (entry) {
        const before = byName.get(rel);
        const mode = platform === 'win32' && before?.type === 'blob' ? before.mode : entry.mode;
        byName.set(rel, { path: rel, mode, oid: entry.oid, type: 'blob' });
      } else if (byName.get(rel)?.type === 'blob') byName.delete(rel);
    }
    for (const [dir, inner] of folders) {
      const before = byName.get(dir);
      const child = await treeWith(repo, before?.type === 'tree' ? before.oid : null, inner);
      if (child) byName.set(dir, { path: dir, mode: '040000', oid: child, type: 'tree' });
      else byName.delete(dir);
    }
    return byName.size ? git.writeTree({ ...at, tree: [...byName.values()] }) : null;
  }

  /** A filter (Git LFS among them) rewrites files as they are stored; without Git that can't be done. */
  function usesFilters(top, gitDir, rels) {
    const places = new Set([path.join(gitDir, 'info', 'attributes'), path.join(top, '.gitattributes')]);
    for (const rel of rels) {
      const parts = rel.split('/').slice(0, -1);
      for (let i = 1; i <= parts.length; i++) places.add(path.join(top, ...parts.slice(0, i), '.gitattributes'));
    }
    return [...places].some((file) => /^\s*[^#\s].*\sfilter=/m.test(read(file)));
  }

  async function commit(root, { paths, message, author }) {
    const msg = String(message || '').replace(/\r\n/g, '\n').trim();
    if (!msg || msg.length > LIMITS.message) return { ok: false, reason: 'message' };
    if (!Array.isArray(paths) || !paths.length || paths.length > LIMITS.paths) return { ok: false, reason: 'nothing' };
    const list = paths.map((p) => String(p).split(path.sep).join('/'));
    if (list.some(badPath)) return { ok: false, reason: 'invalid' };
    if (author) {
      const ok = (s, n) => typeof s === 'string' && s.trim() && s.length <= n && !/[\r\n\0<>]/.test(s);
      if (!ok(author.name, 200) || !ok(author.email, 200) || !author.email.includes('@')) return { ok: false, reason: 'identity' };
    }
    try {
      const repo = await open(root);
      if (repo.state) return { ok: false, reason: 'commit-failed' };
      const { top, gitDir, disk, head, inside } = repo;
      const who = author
        ? { name: author.name.trim(), email: author.email.trim() }
        : { name: String((await repo.get('user.name')) || '').trim(), email: String((await repo.get('user.email')) || '').trim() };
      if (!who.name || !who.email) return { ok: false, reason: 'identity' };
      if (fs.existsSync(path.join(gitDir, 'index.lock'))) return { ok: false, reason: 'busy' };
      const rels = list.map((p) => (inside ? `${inside}/${p}` : p));
      if (usesFilters(top, gitDir, rels)) return { ok: false, reason: 'needs-git' };

      const at = { fs: disk, dir: top, gitdir: gitDir };
      const gone = new Set();
      try {
        for (const rel of rels) {
          let there = null;
          try { there = fs.lstatSync(path.join(top, rel)); } catch { /* deleted */ }
          if (there && !there.isDirectory()) await git.add({ ...at, filepath: rel, force: true });
          else { await git.remove({ ...at, filepath: rel }); gone.add(rel); }
        }
      } catch {
        return { ok: false, reason: 'add-failed' };
      }

      const changes = new Map(rels.map((rel) => [rel, null]));
      await git.walk({
        ...at,
        trees: [git.STAGE()],
        map: async (rel, [entry]) => {
          if (entry && changes.has(rel) && !gone.has(rel) && (await entry.type()) === 'blob') changes.set(rel, { oid: await entry.oid(), mode: (await entry.mode()).toString(8) });
          return true;
        },
      });
      const before = head ? (await git.readCommit({ fs: disk, gitdir: gitDir, oid: head })).commit.tree : null;
      const tree = (await treeWith(repo, before, changes)) || (await git.writeTree({ fs: disk, gitdir: gitDir, tree: [] }));
      if (tree === before) return { ok: false, reason: 'commit-failed' };
      const oid = await git.commit({ ...at, message: `${msg}\n`, author: who, committer: who, tree, parent: head ? [head] : [] });
      return { ok: true, hash: oid.slice(0, 7) };
    } catch {
      return { ok: false, reason: 'commit-failed' };
    }
  }

  return { exe: null, status, original, commit, dispose() {} };
}

module.exports = { createLiteGit, globalConfig };
