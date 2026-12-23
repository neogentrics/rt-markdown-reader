// Loaded into every window test by scripts/run-e2e.mjs (node -r). Closing the app at the end of a test must not wait
// forever: if it has not quit after a minute, it is ended, and the test goes on to say whether it passed.
const playwright = require('playwright-core');

const GIVE_UP_MS = 60 * 1000;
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
    let timer;
    const gaveUp = new Promise((resolve) => { timer = setTimeout(() => resolve('gave up'), GIVE_UP_MS); });
    const result = await Promise.race([close().then(() => 'closed'), gaveUp]);
    clearTimeout(timer);
    if (result === 'gave up') {
      console.warn('The app did not quit within a minute; ending it. Still there:', left || 'nothing was said, so its main process was stuck or gone');
      try { app.process().kill('SIGKILL'); } catch { /* already gone */ }
    }
  };
  return app;
};
