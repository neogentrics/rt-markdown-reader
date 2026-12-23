// Git in the Files panel (3.16): which files changed since the last commit, a compare with that commit, and a commit.
// Only what the person asked for happens: it never pushes, discards or rewrites anything, and the folder's own Git
// settings and hooks never run (src/main/git.js sees to that). A folder that isn't a Git repository shows nothing here.
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const MARKDOWN = /\.(md|markdown|mdown|mkd|mkdn|mdwn|mdx|txt)$/i;
const MAX_SHOWN = 300;

// The words a mark carries, for its tooltip and for screen readers. The letter alone is only the sighted shortcut.
export const GIT_MARKS = {
  modified: { letter: 'M', word: 'Changed', title: 'Changed since the last commit' },
  new: { letter: 'N', word: 'New file', title: 'New: not in the last commit yet' },
  deleted: { letter: 'D', word: 'Deleted', title: 'Deleted since the last commit' },
  conflict: { letter: '!', word: 'Conflict', title: 'Has a conflict. Sort it out in Git.' },
};

const WHY_NOT = {
  detached: 'You aren’t on a branch (Git calls this a detached HEAD), so the app won’t commit here. Use Git in a terminal.',
  busy: 'A merge, rebase or something like it is half-done in this folder. Finish it in Git first.',
  signing: 'This folder is set to sign its commits, which the app can’t do. Commit from a terminal.',
};

const PROBLEMS = {
  'no-git': 'This folder’s repository needs Git, which isn’t installed on this computer. Install it from git-scm.com to see changes here.',
  'unsafe-owner': 'Git doesn’t trust this folder because another user owns it, so changes aren’t shown. If it’s yours, tell Git it’s safe from a terminal.',
  slow: 'Git took too long to answer, so changes aren’t shown. Refresh to try again.',
  failed: 'Git couldn’t read this folder, so changes aren’t shown.',
};

/**
 * @param {{ api: any, translate: (s: string) => string, toast: (m: string) => void, openPath: (p: string) => Promise<any>,
 *           openCompare: (left: {name:string, content:string}, right: {name:string, content:string}) => Promise<void>,
 *           currentText: (path: string) => Promise<string|null>, setMarks: (status: any) => void }} ctx
 */
export function createGitUi(ctx) {
  const $ = (id) => document.getElementById(id);
  const t = (s) => ctx.translate?.(s) ?? s;
  const els = { box: $('git-box'), toggle: $('git-toggle'), summary: $('git-summary'), body: $('git-body'), note: $('git-note'), list: $('git-list'), form: $('git-form'),
    message: $('git-message'), who: $('git-who'), name: $('git-name'), email: $('git-email'), commit: $('git-commit'), why: $('git-why'), getGit: $('git-get') };
  let status = { state: 'off' };
  let seq = 0;
  let working = false;
  const ticks = new Map();          // path -> true/false, where the person has chosen; otherwise Markdown files start ticked

  const isOn = (f) => (ticks.has(f.path) ? ticks.get(f.path) : MARKDOWN.test(f.path));
  const plural = (n, one, many) => (n === 1 ? t(one) : t(many).replace('{0}', String(n)));

  async function refresh(folder) {
    const mine = ++seq;
    if (!folder) { apply({ state: 'off' }); return; }
    let res;
    try { res = await ctx.api.gitStatus(); } catch { res = { state: 'error', reason: 'failed' }; }
    if (mine !== seq) return;
    apply(res || { state: 'off' });
  }

  function apply(res) {
    status = res;
    ctx.setMarks(res.state === 'ok' ? res : null);
    render();
  }

  function render() {
    const s = status;
    const show = s.state !== 'off' && s.state !== 'none';
    els.box.hidden = !show;
    els.box.dataset.root = s.state === 'ok' ? s.root : '';        // which folder this panel describes (a test waits on it)
    if (!show) { els.list.replaceChildren(); els.note.textContent = ''; return; }
    els.note.textContent = '';
    els.getGit.hidden = true;
    if (s.state !== 'ok') {
      const problem = s.state === 'old' ? t('The Git on this computer is too old ({0}). RT Markdown Reader needs Git 2.20 or newer.').replace('{0}', s.version || '') : t(PROBLEMS[s.state === 'error' ? s.reason : s.state] || PROBLEMS.failed);
      els.summary.textContent = t('Git');
      els.toggle.disabled = false;
      els.toggle.setAttribute('aria-expanded', 'true');
      els.body.hidden = false;
      els.note.textContent = problem;
      els.getGit.hidden = s.state !== 'no-git';
      els.list.replaceChildren();
      els.form.hidden = true;
      return;
    }
    const n = s.files.length;
    const where = s.detached ? t('not on a branch') : s.initial && !s.last ? `${esc2(s.branch)} · ${t('nothing committed yet')}` : esc2(s.branch);
    els.summary.textContent = `${t('Git')} · ${where} · ${n ? plural(n, '1 change', '{0} changes') : t('No changes')}`;
    els.toggle.title = s.last ? `${t('Last commit')}: ${s.last.hash} ${s.last.subject}` : '';
    els.toggle.disabled = false;
    drawList(s);
  }
  const esc2 = (s) => String(s);

  function drawList(s) {
    els.list.replaceChildren();
    const files = s.files.slice(0, MAX_SHOWN);
    for (const p of [...ticks.keys()]) if (!s.files.some((f) => f.path === p)) ticks.delete(p);
    for (const f of files) {
      const mark = GIT_MARKS[f.code] || GIT_MARKS.modified;
      const li = document.createElement('li');
      li.className = 'git-row';
      const id = `git-tick-${Math.abs(hash(f.path))}`;
      const canCommit = f.code !== 'conflict';
      const box = canCommit ? `<input type="checkbox" id="${id}" ${isOn(f) ? 'checked' : ''} aria-label="${esc(t('Include in the commit'))}: ${esc(f.inside)}">` : '<span class="git-tick-gap"></span>';
      const canOpen = f.code !== 'deleted';
      const canCompare = f.code === 'modified' || f.code === 'deleted';
      li.innerHTML = `${box}<span class="git-mark" data-code="${esc(f.code)}" title="${esc(t(mark.title))}"><span aria-hidden="true">${esc(mark.letter)}</span><span class="vh">${esc(t(mark.word))}</span></span>`
        + `<${canOpen ? 'button' : 'span'} class="git-file ${canOpen ? 'link-btn' : ''}" title="${esc(f.path)}"><span class="file-name">${esc(f.inside)}</span></${canOpen ? 'button' : 'span'}>`
        + (canCompare ? `<button class="link-btn git-compare" title="${esc(t('Show what changed since the last commit'))}">${esc(t('Compare'))}</button>` : '');
      const tick = li.querySelector('input');
      if (tick) tick.addEventListener('change', () => { ticks.set(f.path, tick.checked); paintForm(); });
      li.querySelector('.git-file')?.addEventListener('click', () => { if (canOpen) ctx.openPath(f.path); });
      li.querySelector('.git-compare')?.addEventListener('click', () => compare(f));
      els.list.appendChild(li);
    }
    if (s.files.length > MAX_SHOWN || s.truncated) {
      const li = document.createElement('li');
      li.className = 'side-empty';
      li.textContent = t('Showing the first {0} changes.').replace('{0}', String(Math.min(s.files.length, MAX_SHOWN)));
      els.list.appendChild(li);
    }
    els.form.hidden = !s.files.length;
    els.body.hidden = els.toggle.getAttribute('aria-expanded') !== 'true';
    paintForm();
  }

  const hash = (s) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; };
  const picked = () => (status.state === 'ok' ? status.files.filter((f) => f.code !== 'conflict' && isOn(f)) : []);
  const blocker = () => (status.detached ? 'detached' : status.busy ? 'busy' : status.signing ? 'signing' : '');

  function paintForm() {
    if (status.state !== 'ok') return;
    const why = blocker();
    els.why.textContent = why ? t(WHY_NOT[why]) : '';
    els.why.hidden = !why;
    els.who.hidden = !!status.identity;
    const n = picked().length;
    const needsWho = !status.identity && (!els.name.value.trim() || !els.email.value.trim() || !els.email.value.includes('@'));
    els.commit.textContent = n ? plural(n, 'Commit 1 file', 'Commit {0} files') : t('Commit');
    els.commit.disabled = working || !!why || !n || !els.message.value.trim() || needsWho;
    els.message.disabled = !!why;
  }

  async function compare(f) {
    const before = await ctx.api.gitOriginal(f.path);
    if (!before?.ok) { ctx.toast(t(before?.reason === 'not-text' ? 'That file isn’t text, so it can’t be compared.' : before?.reason === 'too-big' ? 'That file is too big to compare.' : 'This file isn’t in the last commit.')); return; }
    const name = f.inside.split('/').pop();
    const now = f.code === 'deleted' ? '' : await ctx.currentText(f.path);
    if (now == null) { ctx.toast(t('That file couldn’t be read.')); return; }
    await ctx.openCompare({ name: t('{0} (last commit)').replace('{0}', name), content: before.content }, { name: t(f.code === 'deleted' ? '{0} (deleted)' : '{0} (now)').replace('{0}', name), content: now });
  }

  async function commit() {
    if (els.commit.disabled || working) return;
    working = true;
    paintForm();
    const files = picked();
    const res = await ctx.api.gitCommit({
      paths: files.map((f) => f.path), message: els.message.value,
      author: status.identity ? undefined : { name: els.name.value, email: els.email.value },
    }).catch(() => ({ ok: false, reason: 'failed' }));
    working = false;
    if (res.ok) {
      els.message.value = '';
      ticks.clear();
      ctx.toast(t('Committed {0}').replace('{0}', res.hash));
    } else {
      ctx.toast(t(FAILED[res.reason] || FAILED.failed));
    }
    await refresh(true);
    paintForm();
  }
  const FAILED = {
    message: 'Write a message that says what changed.', nothing: 'Those files have changed since you looked. Tick the ones you want and try again.',
    identity: 'Git needs your name and email for a commit.', detached: WHY_NOT.detached, busy: WHY_NOT.busy, signing: WHY_NOT.signing,
    'not-ready': 'Git isn’t ready in this folder.', off: 'Git is switched off.',
    'needs-git': 'This folder uses a Git filter (Git LFS is one), so committing needs Git installed. Install it from git-scm.com.',
    failed: 'The commit didn’t go through, and nothing was changed. Try it in a terminal to see why.',
  };

  els.toggle.addEventListener('click', () => {
    const open = els.toggle.getAttribute('aria-expanded') !== 'true';
    els.toggle.setAttribute('aria-expanded', String(open));
    els.body.hidden = !open;
  });
  els.message.addEventListener('input', paintForm);
  els.name.addEventListener('input', paintForm);
  els.email.addEventListener('input', paintForm);
  els.commit.addEventListener('click', commit);
  els.message.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); commit(); } });
  els.getGit.addEventListener('click', () => ctx.api.openExternal('https://git-scm.com/downloads'));

  return { refresh, redraw: render, status: () => status };
}
