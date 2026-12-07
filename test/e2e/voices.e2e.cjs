// End-to-end test for v3.2 "Natural voices": getting them (the app asks first, with the size and the
// licence), reading with one sentence by sentence while the next is made ahead, pausing, a language they
// don't speak, and removing them. NMR_FAKE_TTS stands in for the 400 MB model: nothing is downloaded and
// the voice process makes a tone instead of speech. Audio playback is replaced by window.__nmrAudio.
const { _electron: electron } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
require('../helpers/clean-temp.cjs'); // removes the temporary folders this test makes when it ends

const root = path.join(__dirname, '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-voices-'));
const doc = path.join(tmp, 'story.md');
fs.writeFileSync(doc, '# The lighthouse\n\nThe keeper climbed the stairs every night. The lamp was old, but it still turned.\n\n## Morning\n\nShips passed the rocks safely. Nobody thanked the lamp, and it did not mind.\n');
const zh = path.join(tmp, 'zh.md');
fs.writeFileSync(zh, '---\nlang: zh\n---\n# 灯塔\n\n守灯人每晚都爬上楼梯。\n');
const profile = path.join(tmp, 'profile');

const step = async (name, fn) => { await fn(); console.log('ok -', name); };

(async () => {
  const app = await electron.launch({
    executablePath: require(path.join(root, 'node_modules/electron')),
    args: [root, doc, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: '1', NMR_USER_DATA: profile, NMR_DISABLE_UPDATES: '1', NMR_NO_TOUR: '1', NMR_NO_REVEAL: '1', NMR_FAKE_TTS: '1' },
  });
  await app.evaluate(({ dialog }) => {
    global.__boxes = [];
    global.__answers = [];
    dialog.showMessageBox = async (_w, o) => { global.__boxes.push(o); return { response: global.__answers.length ? global.__answers.shift() : (o.cancelId ?? 0) }; };
  });
  const answer = (...r) => app.evaluate((_e, list) => { global.__answers.push(...list); }, r);
  const boxes = () => app.evaluate(() => global.__boxes.splice(0));
  const menu = (id) => app.evaluate(({ Menu }, i) => Menu.getApplicationMenu().getMenuItemById(i).click(), id);
  const win = await app.firstWindow();
  const errors = [];
  win.on('pageerror', (e) => errors.push(e.message));
  await win.waitForSelector('.page:not([hidden]) h1');
  await win.evaluate(() => {
    // The computer's own voice: records what it's asked to say.
    window.__spoken = [];
    window.__nmrSpeech = { speak(u) { window.__spoken.push(u.text); window.__last = u; }, cancel() {}, getVoices: () => [] };
    // Audio playback: records what it's given and "plays" it in 40 ms. Sentence number __hold doesn't end by itself, so a
    // test can press Pause while it's playing, however slow the computer is.
    window.__played = [];
    window.__nmrAudio = {
      play(samples, sampleRate) {
        window.__played.push({ n: samples.length, sampleRate, float: samples instanceof Float32Array });
        let done;
        const ended = new Promise((r) => { done = r; });
        const t = window.__played.length === window.__hold ? null : setTimeout(done, 40);
        return { ended, stop: () => { clearTimeout(t); done(); } };
      },
    };
  });

  await step('the voice list offers natural voices before they are downloaded', async () => {
    await menu('read-aloud');
    await win.waitForSelector('#speak-bar:not([hidden])');
    await win.click('#speak-play');                       // pause the computer's voice
    await win.waitForFunction(() => document.getElementById('speak-status').textContent === 'Paused');
    const opts = await win.$$eval('#speak-voice option', (o) => o.map((x) => x.value));
    assert.ok(opts.includes('natural:get'));
    assert.deepEqual(await win.$$eval('#speak-voice optgroup', (g) => g.map((x) => x.label)), ['Natural voices (offline)', 'This computer’s voices']);
  });

  await step('choosing them asks first; Cancel downloads nothing', async () => {
    await answer(2);
    await win.selectOption('#speak-voice', 'natural:get');
    await win.waitForFunction(() => document.getElementById('speak-voice').value === '');
    const [box] = await boxes();
    assert.equal(box.message, 'Download the natural voices?');
    assert.match(box.detail, /About \d+ MB, downloaded once/);
    assert.match(box.detail, /OpenRAIL-M license/);
    assert.equal(fs.existsSync(path.join(profile, 'voices', 'supertonic-3', 'installed.json')), false);
  });

  await step('Download gets them, and the first natural voice is chosen', async () => {
    await answer(0);
    // The awkward order, every time. The download's last two progress messages (the last "still downloading" one and the
    // "installed" one) and the saved choice are held back, so each can reach the page after the download's answer has, and
    // the menu can be redrawn before the page's saved settings show the choice.
    await win.evaluate(() => {
      window.__heard = { leftover: false, installed: false, settings: false };   // added after the app's own listeners, so it has had it too
      window.reader.onVoiceProgress((s) => { if (s.done === s.total) window.__heard[s.installed ? 'installed' : 'leftover'] = true; });
      window.reader.onSettings((s) => { if (s.readAloud?.voice === 'natural:F1') window.__heard.settings = true; });
    });
    await app.evaluate(({ BrowserWindow }) => {
      const page = BrowserWindow.getAllWindows()[0].webContents;
      const send = page.send.bind(page);
      const held = { leftover: [], installed: [], saved: [] };
      const kind = (channel, s) => {
        if (channel === 'settings:changed') return 'saved';
        if (channel !== 'voice:progress' || s.done < s.total) return null;
        return s.installed ? 'installed' : 'leftover';
      };
      page.send = (channel, ...args) => {
        const k = kind(channel, args[0]);
        if (k) held[k].push([channel, ...args]); else send(channel, ...args);
      };
      global.__held = () => Object.keys(held).filter((k) => held[k].length);
      global.__release = (k) => { for (const message of held[k].splice(0)) send(...message); };
      global.__inOrder = () => { page.send = send; };
    });
    const menus = () => win.evaluate(() => ['speak-voice', 'pref-voice'].map((id) => document.getElementById(id).value));
    const kept = async (after) => assert.deepEqual(await menus(), ['natural:F1', 'natural:F1'], `${after} leaves the new voice chosen, in Preferences too`);
    await win.selectOption('#speak-voice', 'natural:get');
    await win.waitForFunction(() => document.getElementById('speak-voice').value === 'natural:F1', null, { timeout: 15000 });
    let held = [];
    for (let i = 0; i < 150 && held.length < 3; i++) {
      await win.waitForTimeout(100);
      held = await app.evaluate(() => global.__held());
    }
    assert.equal(held.length, 3, `all three are being held (${held})`);
    // 1. The download's last progress messages arrive after its answer, in the order they were sent, as on a busy computer.
    await app.evaluate(() => global.__release('leftover'));
    await win.waitForFunction(() => window.__heard.leftover);
    await kept('a "still downloading" message left over from the download');
    await app.evaluate(() => global.__release('installed'));
    await win.waitForFunction(() => window.__heard.installed);
    await kept('a late progress message');
    // 2. The computer's own voices finish loading and the list is redrawn. A Mac does this some seconds after starting.
    await win.evaluate(() => window.speechSynthesis.dispatchEvent(new Event('voiceschanged')));
    await kept('a redraw before the saved choice is back');
    // 3. The saved choice arrives.
    await app.evaluate(() => { global.__release('saved'); global.__inOrder(); });
    await win.waitForFunction(() => window.__heard.settings);
    await kept('the saved choice');
    assert.deepEqual((await boxes()).map((b) => b.message), ['Download the natural voices?']);
    assert.ok(fs.existsSync(path.join(profile, 'voices', 'supertonic-3', 'installed.json')));
    const names = await win.$$eval('#speak-voice optgroup:first-child option', (o) => o.map((x) => x.textContent));
    assert.equal(names.length, 20, 'ten voices, nine blends of them, and Remove');
    assert.equal(names[0], 'Clara (female)');
    assert.equal(names[5], 'Ethan (male)');
    assert.equal(names[10], 'Elise (female, blended)');
    assert.equal(names[18], 'Gabriel (male, blended)');
    assert.equal(names[19], 'Remove natural voices…');
    assert.equal((await win.evaluate(() => window.reader.voiceStatus())).installed, true);
  });

  await step('reading with a natural voice: sentence by sentence, each made in the voice process, the next made ahead', async () => {
    const before = await win.evaluate(() => window.__spoken.length);
    await win.evaluate(() => { window.__hold = window.__played.length + 3; });      // the reading waits there, for Pause
    await win.click('#speak-play');
    await win.waitForFunction(() => window.__played.length >= 3, null, { timeout: 15000 });
    const played = await win.evaluate(() => window.__played);
    assert.ok(played.every((p) => p.float && p.n > 0 && p.sampleRate === 44100));
    assert.equal(await win.evaluate(() => window.__spoken.length), before, 'the computer’s voice is silent');
    const last = await win.evaluate(() => window.__lastNatural);
    assert.ok(last.index >= 2);
    assert.ok(last.waited < 500, `sentence ${last.index} was made ahead (waited ${Math.round(last.waited)} ms)`);
    assert.equal(await win.evaluate(() => CSS.highlights.has('nmr-speak')), true, 'the sentence is highlighted');
    assert.equal((await win.evaluate(() => window.reader.setSettings({}))).readAloud.voice, 'natural:F1', 'the choice is remembered');
  });

  await step('pause and resume carry on from the same sentence', async () => {
    await win.click('#speak-play');
    await win.waitForFunction(() => document.getElementById('speak-status').textContent === 'Paused');
    const at = await win.evaluate(() => window.__played.length);
    await win.waitForTimeout(200);
    assert.equal(await win.evaluate(() => window.__played.length), at, 'nothing plays while paused');
    await win.click('#speak-play');
    await win.waitForFunction((n) => window.__played.length > n, at, { timeout: 10000 });
    await win.waitForFunction(() => document.getElementById('speak-status').textContent === 'Finished', null, { timeout: 15000 });
    await win.click('#speak-stop');
  });

  await step('Preferences → Reading Aloud: pace, quality, warmth and breathing are saved, and reading follows them (3.12)', async () => {
    const saved = () => JSON.parse(fs.readFileSync(path.join(profile, 'settings.json'), 'utf8')).readAloud;
    const before = await win.evaluate(() => window.reader.init().then((r) => r.settings.readAloud));
    assert.deepEqual([before.pace, before.quality, before.warmth, before.breathing], [1.15, 'balanced', 1.05, 'off'], 'the defaults');
    await menu('preferences');
    await win.waitForSelector('#prefs-dlg[open]');
    await win.click('.prefs-nav [data-pane=voices]');
    assert.equal(await win.$eval('#pref-pace', (e) => e.value), '1.15');
    assert.equal(await win.$eval('#pref-quality', (e) => e.value), 'balanced');
    assert.equal(await win.$eval('#pref-warmth', (e) => e.value), '1.05');
    assert.equal(await win.$eval('#pref-breathing', (e) => e.value), 'off');
    await win.selectOption('#pref-pace', '1.25');
    await win.selectOption('#pref-quality', 'best');
    await win.selectOption('#pref-warmth', '1.1');
    await win.selectOption('#pref-breathing', 'paragraphs');
    await win.waitForFunction(() => window.reader.init().then((r) => r.settings.readAloud.breathing === 'paragraphs'));
    // The file is written a moment after the change, over the old one, so a read can catch it empty or half written.
    let now = {};
    for (let k = 0; k < 40 && now.breathing !== 'paragraphs'; k++) {
      await new Promise((r) => setTimeout(r, 100));
      try { now = saved(); } catch (err) { if (!(err instanceof SyntaxError)) throw err; }       // read it again
    }
    assert.deepEqual([now.pace, now.quality, now.warmth, now.breathing], [1.25, 'best', 1.1, 'paragraphs']);
    assert.equal(now.voice, 'natural:F1', 'changing one setting leaves the others (and the voice) alone');
    await win.click('#prefs-done');
    await win.waitForSelector('#prefs-dlg', { state: 'hidden' });
    // The stand-in voice makes a tone as long as the text it is given (0.06 s a character, over the speed). So the length of
    // each sentence tells how it was asked for: at the pace chosen, with a breath before and a sigh after a paragraph, none in a heading.
    await win.evaluate(() => { window.__played.length = 0; });
    await menu('read-aloud');
    await win.waitForFunction(() => window.__played.length >= 3, null, { timeout: 15000 });
    const secs = (chars) => Math.round((44100 * chars * 0.06) / 1.25);
    const played = (await win.evaluate(() => window.__played)).map((p) => p.n);
    assert.equal(played[0], secs('The lighthouse'.length), 'the heading, plain');
    assert.equal(played[1], secs('<breath> The keeper climbed the stairs every night.'.length), 'the first sentence of the paragraph begins with a breath');
    assert.equal(played[2], secs('The lamp was old, but it still turned. <sigh>'.length), 'and its last ends with a sigh');
    await win.click('#speak-stop');
    // Off again: plain sentences.
    await win.evaluate(() => window.reader.setSettings({ readAloud: { breathing: 'off', pace: 1.05 } }));
    await win.waitForFunction(() => window.reader.init().then((r) => r.settings.readAloud.breathing === 'off'));
    await win.evaluate(() => { window.__played.length = 0; });
    await menu('read-aloud');
    await win.waitForFunction(() => window.__played.length >= 2, null, { timeout: 15000 });
    assert.equal((await win.evaluate(() => window.__played))[1].n, Math.round((44100 * 'The keeper climbed the stairs every night.'.length * 0.06) / 1.05));
    await win.click('#speak-stop');
  });

  await step('a language the natural voices don’t speak is read by the computer’s voice instead', async () => {
    await app.evaluate(({ dialog }, p) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] }); }, zh);
    await menu('open');
    await win.waitForSelector('.page:not([hidden]) h1:has-text("灯塔")');
    await win.evaluate(() => { window.__spoken.length = 0; window.__played.length = 0; });
    await menu('read-aloud');
    await win.waitForSelector('.toast:has-text("don’t read this language")');
    await win.waitForFunction(() => window.__spoken.length > 0);
    assert.equal(await win.evaluate(() => window.__played.length), 0);
    await win.click('#speak-stop');
  });

  await step('Remove asks first, deletes the files, and goes back to the computer’s voice', async () => {
    await menu('read-aloud');
    await win.waitForSelector('#speak-bar:not([hidden])');
    await answer(0);
    await win.selectOption('#speak-voice', 'natural:remove');
    await win.waitForFunction(() => [...document.getElementById('speak-voice').options].some((o) => o.value === 'natural:get'));
    const [box] = await boxes();
    assert.equal(box.message, 'Remove the natural voices?');
    assert.equal(await win.$eval('#speak-voice', (s) => s.value), '');
    assert.equal(fs.existsSync(path.join(profile, 'voices', 'supertonic-3')), false);
    await win.click('#speak-stop');
  });

  assert.deepEqual(errors, []);
  await app.close();
  console.log('voices e2e: all passed');
})().catch((err) => { console.error('voices e2e FAILED:', err); process.exit(1); });
