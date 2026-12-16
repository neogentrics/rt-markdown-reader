// Restart to update: the installer starts only after the app has quit, so unsaved edits are asked about first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import Module from 'node:module';

const require = createRequire(import.meta.url);
const calls = [];
const app = {
  quit: () => calls.push('quit'),
  releaseSingleInstanceLock: () => calls.push('release'),
};
const load = Module._load;
Module._load = function (id, ...rest) { return id === 'electron' ? { app, net: {} } : load.call(this, id, ...rest); };
const { Updater } = require('../src/main/updater.js');
Module._load = load;

function ready() {
  calls.length = 0;
  const u = new Updater(() => {});
  u.autoUpdater = { quitAndInstall: (silent, run) => calls.push(`install ${silent} ${run}`) };
  u.status = { state: 'ready', version: '9.9.9' };
  return u;
}
const tick = () => new Promise((r) => setImmediate(r));

test('choosing Restart to update only quits; the installer waits for will-quit', async () => {
  const u = ready();
  assert.equal(u.installNow(), true);
  await tick();
  assert.deepEqual(calls, ['quit']);
  u.installAfterQuit();
  assert.deepEqual(calls, ['quit', 'release', 'install true true']);
});

test('keeping a window open cancels the restart', async () => {
  const u = ready();
  u.installNow();
  await tick();
  u.cancelRestart();
  u.installAfterQuit();
  assert.deepEqual(calls, ['quit']);
});

test('an ordinary quit never calls Restart to update', () => {
  ready().installAfterQuit();
  assert.deepEqual(calls, []);
});
