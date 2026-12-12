// A closed output pipe must not crash the app (issue 69: "write EPIPE" from the update check, then a frozen app).
// These run a real child process whose output the parent closes, which is exactly what happened.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const guard = require('../src/main/crash-guard.js');
const GUARD = path.resolve('src/main/crash-guard.js');

/**
 * Starts a program, waits until it says it is ready, closes the ends of its output, then lets it write.
 * Resolves with how the program ended.
 */
function runWithClosedOutput(body, { dir }) {
  const script = `
    const guard = require(${JSON.stringify(GUARD)});
    ${body}
    process.stdout.write('ready\\n');
    process.stdin.once('data', () => setTimeout(() => { process.stderr.write('x'); process.exit(0); }, 400));
  `;
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['-e', script], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, CRASH_DIR: dir } });
    child.stdout.once('data', () => {
      child.stdout.destroy();       // the launcher goes away: the program's output now goes nowhere
      child.stderr.destroy();
      child.stdin.write('go\n');
    });
    child.on('exit', (code, signal) => resolve({ code, signal }));
  });
}

const UPDATE_CHECK = `
  // What electron-updater does in doCheckForUpdates: it logs through its logger, which writes to the app's output.
  const toOutput = (m) => process.stdout.write(m + '\\n');
  const autoUpdater = { logger: { info: toOutput, warn: toOutput, error: toOutput, debug: toOutput }, async checkForUpdates() { this.logger.info('Checking for update'); this.logger.warn('x'); } };
`;

test('without the guard, a closed output crashes the program (this is the bug)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-guard-'));
  const res = await runWithClosedOutput(`${UPDATE_CHECK} setTimeout(() => autoUpdater.checkForUpdates(), 100);`, { dir });
  assert.notEqual(res.code, 0, 'it died of EPIPE, which is why the test means something');
});

test('with the guard, the update check runs on a closed output and nothing is thrown', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-guard-'));
  const res = await runWithClosedOutput(`
    ${UPDATE_CHECK}
    guard.installCrashGuard({ dir: () => process.env.CRASH_DIR });
    autoUpdater.logger = guard.safeLogger({ info: toOutput, warn: toOutput, error: toOutput, debug: toOutput });
    setTimeout(() => autoUpdater.checkForUpdates(), 100);
    setTimeout(() => { console.info('more'); console.log('and more'); }, 150);
  `, { dir });
  assert.equal(res.code, 0);
  assert.ok(!fs.existsSync(path.join(dir, 'crash.log')), 'a closed pipe is not a crash, so nothing is logged');
});

test('even without the safe logger, the closed-pipe guard alone keeps the app up', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-guard-'));
  const res = await runWithClosedOutput(`
    ${UPDATE_CHECK}
    guard.installCrashGuard({ dir: () => process.env.CRASH_DIR });
    setTimeout(() => autoUpdater.checkForUpdates(), 100);
  `, { dir });
  assert.equal(res.code, 0);
});

test('any other uncaught error is logged to a file and shown once in plain words, and the app keeps running', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-guard-'));
  const shown = [];
  let t = 100000;
  const fake = { stdout: null, stderr: null, handlers: {}, on(e, f) { this.handlers[e] = f; }, off() {} };
  guard.installCrashGuard({ dir: () => dir, show: (title, message) => shown.push({ title, message }), proc: fake, now: () => t });
  fake.handlers.uncaughtException(new Error('first problem'));
  fake.handlers.uncaughtException(new Error('second problem'));
  assert.equal(shown.length, 1, 'one message, not a flood');
  assert.match(shown[0].message, /still running/);
  assert.match(shown[0].message, /crash\.log/);
  t += 61000;
  fake.handlers.uncaughtException(new Error('third problem'));
  assert.equal(shown.length, 2);
  fake.handlers.uncaughtException(Object.assign(new Error('write EPIPE'), { code: 'EPIPE' }));
  assert.equal(shown.length, 2, 'a closed pipe never shows anything');
  const log = fs.readFileSync(path.join(dir, 'crash.log'), 'utf8');
  assert.match(log, /first problem/);
  assert.match(log, /second problem/);
  assert.match(log, /third problem/);
  assert.doesNotMatch(log, /EPIPE/);
  fake.handlers.unhandledRejection('plain string');
  assert.match(fs.readFileSync(path.join(dir, 'crash.log'), 'utf8'), /plain string/);
});

test('a dialog that cannot open, or a log that cannot be written, does not make things worse', () => {
  const fake = { stdout: null, stderr: null, handlers: {}, on(e, f) { this.handlers[e] = f; }, off() {} };
  guard.installCrashGuard({ dir: () => path.join(os.tmpdir(), 'nmr-no-such-folder', 'deeper'), show: () => { throw new Error('no window'); }, proc: fake });
  assert.doesNotThrow(() => fake.handlers.uncaughtException(new Error('boom')));
  assert.equal(guard.writeCrashLog(path.join(os.tmpdir(), 'nmr-no-such-folder', 'deeper'), new Error('x')), null);
});

test('only closed-pipe errors are ignored on a stream; others still surface', () => {
  const handlers = [];
  const stream = { on: (e, f) => handlers.push(f) };
  guard.ignoreClosedPipe(stream);
  assert.doesNotThrow(() => handlers[0](Object.assign(new Error('write EPIPE'), { code: 'EPIPE' })));
  assert.throws(() => handlers[0](Object.assign(new Error('disk'), { code: 'ENOSPC' })), /disk/);
  const noisy = guard.safeLogger({ info() { throw Object.assign(new Error('write EPIPE'), { code: 'EPIPE' }); } });
  assert.doesNotThrow(() => noisy.info('hello'));
  assert.doesNotThrow(() => noisy.debug('absent on the sink'));
});
