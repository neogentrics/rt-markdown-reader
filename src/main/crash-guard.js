'use strict';
// Keeps one closed pipe from taking the app down. If the program that started the app (a launcher, a terminal, an assistant's
// shell) captured its output and went away, the next console.log throws "write EPIPE". Left alone that is an uncaught error in
// the main process: Electron shows a dialog and the app freezes. So: a closed output is ignored, the update library gets a
// logger that never throws, and any other uncaught error is written to a file and shown in plain words, once, without a freeze.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const CLOSED = new Set(['EPIPE', 'ERR_STREAM_DESTROYED', 'ERR_STREAM_WRITE_AFTER_END', 'EBADF']);
const isClosedPipe = (err) => !!err && CLOSED.has(err.code);

/** Ignore a closed output (and only that: any other error on the stream is still an error). */
function ignoreClosedPipe(stream) {
  if (!stream || typeof stream.on !== 'function') return;
  stream.on('error', (err) => { if (!isClosedPipe(err)) throw err; });
}

/** A logger for a library that wants one (electron-updater's `logger`): writes to the console, and never throws. */
function safeLogger(sink = console) {
  const make = (level) => (...args) => { try { sink[level]?.(...args); } catch { /* the output is gone: nothing to tell */ } };
  return { info: make('info'), warn: make('warn'), error: make('error'), debug: make('debug') };
}

const MAX_LOG = 1024 * 1024;

/** Add one entry to the crash log. Never throws. Returns the file it wrote, or null. */
function writeCrashLog(dir, err) {
  try {
    const file = path.join(dir || os.tmpdir(), 'crash.log');
    try { if (fs.statSync(file).size > MAX_LOG) fs.writeFileSync(file, ''); } catch { /* new file */ }
    fs.appendFileSync(file, `${new Date().toISOString()}\n${err && err.stack ? err.stack : String(err)}\n\n`);
    return file;
  } catch { return null; }
}

/**
 * @param {{ dir?: () => string, show?: (title: string, message: string) => void, proc?: NodeJS.Process, now?: () => number }} o
 * @returns {() => void} a function that takes the guard off again (for tests)
 */
function installCrashGuard({ dir = () => os.tmpdir(), show = () => {}, proc = process, now = Date.now } = {}) {
  ignoreClosedPipe(proc.stdout);
  ignoreClosedPipe(proc.stderr);
  let lastShown = 0;
  const onError = (err) => {
    if (isClosedPipe(err)) return;
    let where = null;
    try { where = writeCrashLog(dir(), err); } catch { /* ignore */ }
    if (now() - lastShown < 60 * 1000) return;
    lastShown = now();
    try {
      show('RT Markdown Reader ran into a problem',
        `Something went wrong, but the app is still running.${where ? `\n\nDetails were saved to:\n${where}` : ''}\n\nIf it keeps happening, restart the app and send us that file.`);
    } catch { /* a dialog that can't open must not make it worse */ }
  };
  proc.on('uncaughtException', onError);
  proc.on('unhandledRejection', (reason) => onError(reason instanceof Error ? reason : new Error(String(reason))));
  return () => { proc.off('uncaughtException', onError); };
}

module.exports = { isClosedPipe, ignoreClosedPipe, safeLogger, writeCrashLog, installCrashGuard };
