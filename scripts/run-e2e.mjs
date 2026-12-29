// Runs every window test in turn, each in its own process with a time limit, so a test that hangs
// is stopped and named instead of holding the whole run until the CI job is cancelled.
//   node scripts/run-e2e.mjs            all of them, in this order, stopping at the first failure
//   node scripts/run-e2e.mjs find read  only the files whose names contain these words
// E2E_FILE_MINUTES changes the limit for one file (default 6; the slowest takes about 2).
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ORDER = [
  "app.e2e.cjs",
  "whats-new.e2e.cjs",
  "editing.e2e.cjs",
  "edit-follow.e2e.cjs",
  "suggest.e2e.cjs",
  "looks-parts.e2e.cjs",
  "organize.e2e.cjs",
  "publish.e2e.cjs",
  "site.e2e.cjs",
  "power.e2e.cjs",
  "ai.e2e.cjs",
  "claude.e2e.cjs",
  "book.e2e.cjs",
  "ai-claude.e2e.cjs",
  "link.e2e.cjs",
  "chapter.e2e.cjs",
  "cards.e2e.cjs",
  "citations.e2e.cjs",
  "smart.e2e.cjs",
  "slides.e2e.cjs",
  "automations.e2e.cjs",
  "notion.e2e.cjs",
  "servers.e2e.cjs",
  "send.e2e.cjs",
  "help.e2e.cjs",
  "write.e2e.cjs",
  "notes.e2e.cjs",
  "read.e2e.cjs",
  "yours.e2e.cjs",
  "gallery.e2e.cjs",
  "ribbon.e2e.cjs",
  "appearance.e2e.cjs",
  "sync.e2e.cjs",
  "voices.e2e.cjs",
  "listen.e2e.cjs",
  "find.e2e.cjs",
  "metallic.e2e.cjs",
  "apps.e2e.cjs",
  "toolbar.e2e.cjs",
  "tabs.e2e.cjs",
  "closing.e2e.cjs", "recover.e2e.cjs",
  "forms.e2e.cjs",
  "align.e2e.cjs", "lists.e2e.cjs",
  "phrases.e2e.cjs",
  "writing-ai.e2e.cjs",
  "update-notice.e2e.cjs",
  "git.e2e.cjs",
  "writing.e2e.cjs",
  "a11y.e2e.cjs"
];
// The contrast test reads every part of every look in every theme, the theme menu's picker among them: it takes longer than the rest.
const SLOW = { 'metallic.e2e.cjs': 20 };
const limitFor = (file) => (Number(process.env.E2E_FILE_MINUTES) || SLOW[file] || 6) * 60 * 1000;

const onDisk = readdirSync(join(root, 'test', 'e2e')).filter((f) => f.endsWith('.e2e.cjs'));
const missing = onDisk.filter((f) => !ORDER.includes(f));
if (missing.length) { console.error(`These window tests are not in the list in scripts/run-e2e.mjs, so they would never run: ${missing.join(', ')}`); process.exit(1); }

const words = process.argv.slice(2);
const files = words.length ? ORDER.filter((f) => words.some((w) => f.includes(w))) : ORDER;

function killTree(child) {
  try {
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    else process.kill(-child.pid, 'SIGKILL');
  } catch { /* already gone */ }
}

// Temporary files. Each test file gets its own temporary folder, removed here when the file ends however it
// ends: a test that hangs or crashes is stopped from outside and never runs its own clean-up.
// NMR_KEEP_TMP=1 keeps them. Folders left by a run that was itself killed are removed a day later.
const keep = !!process.env.NMR_KEEP_TMP;
const remove = (dir) => { try { rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch { /* left for a later run */ } };
if (!keep) {
  for (const name of readdirSync(tmpdir())) {
    if (!name.startsWith('nmr-')) continue;
    const dir = join(tmpdir(), name);
    try { if (Date.now() - statSync(dir).mtimeMs > 24 * 3600_000) remove(dir); } catch { /* gone, or not ours to read */ }
  }
}
// The app under test runs in its own process group, so stopping the test's group leaves it running and writing.
// On Linux, find everything that belongs to a test: what it started (its descendants), and anything already
// cut loose from it that still carries its folder in TMPDIR or on its command line.
function strays(child, temp) {
  if (process.platform !== 'linux') return [];
  const procs = [];
  for (const pid of readdirSync('/proc').filter((n) => /^\d+$/.test(n)).map(Number)) {
    if (pid === process.pid) continue;
    try {
      const stat = readFileSync(`/proc/${pid}/stat`, 'utf8');
      procs.push({ pid, parent: Number(stat.slice(stat.lastIndexOf(')') + 2).split(' ')[1]) });
    } catch { /* gone */ }
  }
  const mine = new Set([child.pid]);
  for (let grew = true; grew;) {
    grew = false;
    for (const p of procs) if (!mine.has(p.pid) && mine.has(p.parent)) { mine.add(p.pid); grew = true; }
  }
  for (const { pid } of procs) {
    try {
      if (readFileSync(`/proc/${pid}/environ`, 'utf8').split('\0').includes(`TMPDIR=${temp}`) || readFileSync(`/proc/${pid}/cmdline`, 'utf8').includes(temp)) mine.add(pid);
    } catch { /* gone, or not ours */ }
  }
  return procs.map((p) => p.pid).filter((pid) => mine.has(pid));
}
let current = null;
const tidy = () => {
  if (!current) return;
  const left = strays(current.child, current.temp);     // looked for while the test is still their parent
  killTree(current.child);
  for (const pid of left) { try { process.kill(pid, 'SIGKILL'); } catch { /* already gone */ } }
  if (left.length) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500);   // let them go
  if (!keep) remove(current.temp);
  current = null;
};
process.on('exit', tidy);
for (const [signal, code] of [['SIGINT', 130], ['SIGTERM', 143]]) process.on(signal, () => process.exit(code));

function run(file) {
  return new Promise((resolve) => {
    const started = Date.now();
    const temp = mkdtempSync(join(tmpdir(), 'nmr-run-'));
    const child = spawn(process.execPath, ['-r', './test/helpers/e2e-guard.cjs', join('test', 'e2e', file)], { cwd: root, stdio: 'inherit', detached: process.platform !== 'win32', env: { ...process.env, TMPDIR: temp, TMP: temp, TEMP: temp } });
    current = { child, temp };
    let timedOut = false;
    const limitMs = limitFor(file);
    const timer = setTimeout(() => { timedOut = true; killTree(child); }, limitMs);
    child.on('exit', (code) => {
      clearTimeout(timer);
      tidy();                       // also stops anything the test left running
      resolve({ file, code, timedOut, seconds: Math.round((Date.now() - started) / 1000) });
    });
    child.on('error', () => { clearTimeout(timer); tidy(); resolve({ file, code: 1, timedOut: false, seconds: 0 }); });
  });
}

const times = [];
for (const file of files) {
  const r = await run(file);
  times.push(r);
  if (r.timedOut) {
    console.error(`\nE2E HUNG: ${file} was still running after ${limitMs / 60000} minutes and was stopped. The last line printed above is the last step that finished.`);
    process.exit(1);
  }
  if (r.code !== 0) { console.error(`\nE2E FAILED: ${file} (exit code ${r.code}) after ${r.seconds}s`); process.exit(1); }
}
console.log(`\nAll ${times.length} window tests passed. Slowest: ${[...times].sort((a, b) => b.seconds - a.seconds).slice(0, 3).map((t) => `${t.file} ${t.seconds}s`).join(', ')}`);
