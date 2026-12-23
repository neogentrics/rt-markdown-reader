// An unsupported Windows gets no updates: nothing is asked for, and a check someone asks for says why.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import Module from 'node:module';

const require = createRequire(import.meta.url);
let asked = 0;
const app = { isPackaged: true, getVersion: () => '1.0.0', on: () => {} };
const net = { fetch: async () => { asked++; return { ok: true, json: async () => ({ tag_name: 'v9.0.0' }) }; } };
const load = Module._load;
Module._load = function (id, ...rest) { return id === 'electron' ? { app, net } : load.call(this, id, ...rest); };
const { Updater } = require('../src/main/updater.js');
Module._load = load;

test('an unsupported computer is told why, and nothing is fetched or installed', async () => {
  const u = new Updater(() => {});
  u.unsupported = () => ({ state: 'unsupported', message: 'why' });
  u.start();
  assert.equal(u.autoUpdater, null);
  assert.deepEqual(await u.check(), { state: 'unsupported', message: 'why' });
  assert.equal(u.installNow(), false);
  assert.equal(asked, 0);
});

test('the check is the shared one: Windows Server and old builds are refused', () => {
  const { checkSystem } = require('../src/main/core/system-check/system-check.js');
  const on = (env) => checkSystem({ platform: 'win32', arch: 'x64', env }).ok;
  assert.equal(on({ RECON_TEST_WINDOWS_TYPE: 'Server', RECON_TEST_WINDOWS_BUILD: '26100' }), false);
  assert.equal(on({ RECON_TEST_WINDOWS_TYPE: 'Client', RECON_TEST_WINDOWS_BUILD: '19044' }), false);
  assert.equal(on({ RECON_TEST_WINDOWS_TYPE: 'Client', RECON_TEST_WINDOWS_BUILD: '19045' }), true);
});
