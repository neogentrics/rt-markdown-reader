// Loaded into every window test by scripts/run-e2e.mjs (node -r). Closing the app at the end of a test must not wait
// forever: if it has not quit after a minute, it is ended, and the test goes on to say whether it passed.
const playwright = require('playwright-core');

const GIVE_UP_MS = 60 * 1000;
const real = playwright._electron.launch.bind(playwright._electron);
playwright._electron.launch = async (...args) => {
  const app = await real(...args);
  const close = app.close.bind(app);
  app.close = async () => {
    let timer;
    const gaveUp = new Promise((resolve) => { timer = setTimeout(() => resolve('gave up'), GIVE_UP_MS); });
    const result = await Promise.race([close().then(() => 'closed'), gaveUp]);
    clearTimeout(timer);
    if (result === 'gave up') {
      console.warn('The app did not quit within a minute; ending it.');
      try { app.process().kill('SIGKILL'); } catch { /* already gone */ }
    }
  };
  return app;
};
