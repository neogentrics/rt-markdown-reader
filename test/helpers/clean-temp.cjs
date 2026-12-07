// Every test makes its own temporary folders with fs.mkdtemp*, and until now most never removed them
// (a failed run left them all). Loading this file records each folder a test process creates and
// deletes them when that process ends, passing or failing, or when it is stopped with Ctrl+C.
// Set NMR_KEEP_TMP=1 to keep them, for looking at what a failing test left behind.
//
// Unit tests load it with `node --require` (see "test" in package.json); each end-to-end file
// requires it at the top.
'use strict';
const fs = require('node:fs');

if (!fs.mkdtempSync.__nmrRecords) {
  const made = new Set();
  const real = fs.mkdtempSync;
  const record = (dir) => { if (typeof dir === 'string') made.add(dir); return dir; };
  const wrapped = function mkdtempSync(...args) { return record(real.apply(this, args)); };
  wrapped.__nmrRecords = true;
  fs.mkdtempSync = wrapped;

  const realAsync = fs.promises.mkdtemp;
  fs.promises.mkdtemp = async function mkdtemp(...args) { return record(await realAsync.apply(this, args)); };

  process.on('exit', () => {
    if (process.env.NMR_KEEP_TMP) return;
    for (const dir of made) {
      // The app may still be letting go of a file for a moment, so try a few times and then move on.
      try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch { /* left behind, nothing to do */ }
    }
  });
  // Ctrl+C and a stop request end the process without running 'exit' handlers unless asked to.
  for (const [signal, code] of [['SIGINT', 130], ['SIGTERM', 143]]) process.on(signal, () => process.exit(code));
}
