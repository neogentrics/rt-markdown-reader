'use strict';
// Starts the built app (not the source) and fails unless its window opens with no crash.log. Catches what only the packaged
// copy gets wrong, such as a package or file left out of it (issue #84).
//   node scripts/check-packaged.cjs <path to the packaged executable> [extra arguments]
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron } = require('playwright-core');

const [exe, ...extra] = process.argv.slice(2);
if (!exe || !fs.existsSync(exe)) { console.error(`No packaged app at: ${exe}`); process.exit(2); }

(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'rtmd-packaged-'));
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const crashLog = path.join(data, 'crash.log');
  let app;
  // A startup error box blocks the main process, so everything here is under one deadline.
  const deadline = setTimeout(() => {
    console.error('The packaged app did not open its window in 90 seconds.');
    if (fs.existsSync(crashLog)) console.error(fs.readFileSync(crashLog, 'utf8'));
    app?.process().kill();
    process.exit(1);
  }, 90_000);
  app = await _electron.launch({ executablePath: path.resolve(exe), args: [`--user-data-dir=${data}`, ...extra], env });
  const page = await app.firstWindow();
  await page.waitForSelector('#btn-prefs', { state: 'visible' });
  await page.waitForTimeout(3000);
  if (fs.existsSync(crashLog)) throw new Error(fs.readFileSync(crashLog, 'utf8'));
  await app.close();
  clearTimeout(deadline);
  fs.rmSync(data, { recursive: true, force: true });
  console.log('The packaged app starts.');
  process.exit(0);
})().catch((err) => { console.error(err); process.exit(1); });
