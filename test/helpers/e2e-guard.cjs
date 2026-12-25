// Loaded into every window test by scripts/run-e2e.mjs (node -r). Closing the app at the end of a test must not wait
// forever: if it has not quit after a minute, it is ended, and the test goes on to say whether it passed.
const playwright = require('playwright-core');

const GIVE_UP_MS = 60 * 1000;

// What the hung app was doing, for the log: whether it had already exited, what is left of it, and on a Mac the stack of
// each of its threads (`sample` needs no extra rights for a process of one’s own).
function whyStuck(proc) {
  const run = (cmd, args) => { try { return require('node:child_process').execFileSync(cmd, args, { encoding: 'utf8', timeout: 40000, maxBuffer: 1 << 26 }); } catch (err) { return `${cmd}: ${err.message}`; } };
  console.warn(`main process ${proc.pid}: exit code ${proc.exitCode}, signal ${proc.signalCode}`);
  if (process.platform !== 'darwin') return;
  console.warn(run('ps', ['-axo', 'pid,ppid,stat,etime,command']).split('\n').filter((l) => /Electron/.test(l)).map((l) => l.slice(0, 160)).join('\n'));
  if (proc.exitCode === null) console.warn(run('sample', [String(proc.pid), '3']).split('\n').slice(0, 140).map((l) => l.slice(0, 220)).join('\n'));
}
const real = playwright._electron.launch.bind(playwright._electron);
playwright._electron.launch = async (...args) => {
  const app = await real(...args);
  const close = app.close.bind(app);
  app.close = async () => {
    // Quitting has hung on a Mac build machine (#77) and nowhere else. The app can't be asked anything once it has been
    // told to close, so before that it is left a note to itself: if it is still running later, say what is keeping it.
    let left = '';
    app.process().stderr?.on('data', (chunk) => { const m = /STILL-RUNNING (.*)/.exec(String(chunk)); if (m) left = m[1]; });
    await app.evaluate(({ BrowserWindow }, after) => {
      setTimeout(() => process.stderr.write(`STILL-RUNNING ${JSON.stringify({
        windows: BrowserWindow.getAllWindows().map((w) => ({ title: w.getTitle(), visible: w.isVisible() })),
        busy: process.getActiveResourcesInfo(),
      })}\n`), after).unref();          // unref: the note must not be what keeps it running
    }, GIVE_UP_MS * 0.8).catch(() => {});
    // An uncaught error is written to crash.log and shown in a box, which on a Mac holds the quit until someone clicks it (#77).
    const data = await app.evaluate(({ app: a }) => a.getPath('userData')).catch(() => null);
    // And any box opened from here on is named in the log, with what asked for it, before it opens.
    app.process().stderr?.on('data', (chunk) => { const text = String(chunk); if (text.includes('QUIT-DIALOG')) console.warn(text.slice(0, 3000)); });
    await app.evaluate(({ dialog }) => {
      for (const name of ['showErrorBox', 'showMessageBox', 'showMessageBoxSync']) {
        const real = dialog[name];
        dialog[name] = (...args) => {
          const said = args.filter((a) => a && !a.webContents);
          process.stderr.write(`QUIT-DIALOG ${name} ${JSON.stringify(said).slice(0, 700)}\n${new Error().stack.slice(0, 1500)}\n`);
          return real.apply(dialog, args);
        };
      }
    }).catch(() => {});
    let timer;
    const gaveUp = new Promise((resolve) => { timer = setTimeout(() => resolve('gave up'), GIVE_UP_MS); });
    const result = await Promise.race([close().then(() => 'closed'), gaveUp]);
    clearTimeout(timer);
    try { console.warn('crash.log of this run:\n' + require('node:fs').readFileSync(require('node:path').join(data, 'crash.log'), 'utf8').slice(-3000)); } catch { /* no uncaught error */ }
    if (result === 'gave up') {
      console.warn('The app did not quit within a minute; ending it. Still there:', left || 'nothing was said, so its main process was stuck or gone');
      whyStuck(app.process());
      try { app.process().kill('SIGKILL'); } catch { /* already gone */ }
    }
  };
  return app;
};
