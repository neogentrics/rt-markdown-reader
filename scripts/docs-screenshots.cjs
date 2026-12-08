// Retakes the screenshots in docs/screenshots/ that show a document (not a dialog) in the app as it is now. Made-up documents only: the
// app's own sample (samples/showcase.md) and two short ones written here. Nothing is sent anywhere.
//
//   env -u ELECTRON_RUN_AS_NODE xvfb-run -a node scripts/docs-screenshots.cjs [out-folder]     (default: docs/screenshots)
//
// Natural voices can't be downloaded in a test, so the read-aloud shot stands in for them (a voice list and a reading that never
// ends); the bar and the highlighted sentence are the app's own.
const { _electron: electron } = require('playwright-core');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.join(__dirname, '..');
const out = path.resolve(process.argv[2] || path.join(root, 'docs', 'screenshots'));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-shots-'));
const docs = path.join(tmp, 'docs');
fs.mkdirSync(docs);
fs.copyFileSync(path.join(root, 'samples', 'showcase.md'), path.join(docs, 'showcase.md'));
const cloud = path.join(tmp, 'OneDrive');
fs.mkdirSync(cloud);
fs.writeFileSync(path.join(docs, 'Trip plan.md'), `---
title: Trip plan
subtitle: A long weekend by the sea
tags: [travel, plan]
---

# Trip plan

Three days, one small car and no fixed timetable.

## Getting there

Leave early on Friday. The coast road is slower than the motorway but much prettier.

## Where to stay

A guesthouse above the harbour, with a room that faces the water.

## Things to see

- The lighthouse (open on Saturday only)
- The fish market, before nine
- The cliff path to the next village

> [!TIP]
> Book the guesthouse early: there are only six rooms.
`);
fs.writeFileSync(path.join(docs, 'Meeting notes.md'), `# Meeting notes

## Agenda

1. The new timetable
2. Who brings what
3. Anything else

## Decisions

- [x] Start at ten
- [ ] Share the notes afterwards
`);

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const app = await electron.launch({
    executablePath: require(path.join(root, 'node_modules/electron')),
    args: [root, path.join(docs, 'showcase.md'), ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: '1', NMR_USER_DATA: path.join(tmp, 'profile'), NMR_DISABLE_UPDATES: '1', NMR_NO_TOUR: '1', NMR_NO_REVEAL: '1', NMR_NO_GIT: '1', NMR_FAKE_TTS: '1', NMR_SYNC_ROOTS: JSON.stringify([{ id: 'onedrive', path: cloud }]) },
  });
  const win = await app.firstWindow();
  await win.waitForSelector('.page:not([hidden]) h1');
  const size = async (w, h) => { await app.evaluate(({ BrowserWindow }, [x, y]) => BrowserWindow.getAllWindows()[0].setContentSize(x, y), [w, h]); await win.setViewportSize({ width: w, height: h }); await wait(300); };
  const set = async (patch) => { await win.evaluate((p) => window.reader.setSettings(p), patch); await wait(500); };
  const shot = async (name) => { await wait(900); await win.screenshot({ path: path.join(out, name) }); console.log('took', name); };
  const scrollTo = async (heading, above = 24) => {
    await win.evaluate(([text, up]) => {
      const h = [...document.querySelectorAll('.page:not([hidden]) h1, .page:not([hidden]) h2')].find((e) => e.textContent.trim().startsWith(text));
      let box = h; while (box && box.scrollHeight <= box.clientHeight + 1) box = box.parentElement;
      const scroller = document.querySelector('.stage, main, .content') || document.scrollingElement;
      h.scrollIntoView({ block: 'start' });
      (box || scroller).scrollBy(0, -up);
    }, [heading, above]);
    await wait(500);
  };
  // Editing asks first ("Just this time"); answer it.
  await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 0 }); });
  await win.emulateMedia({ reducedMotion: 'reduce' });
  await size(1440, 873);

  // Paper: the top of the sample, then tables and code.
  await set({ theme: 'light', surface: 'solid' });
  await shot('paper-overview.png');
  await scrollTo('Tables', 40);
  await shot('paper-tables-code.png');

  // Night: math and diagrams.
  await set({ theme: 'dark' });
  await scrollTo('Math', 40);
  await win.waitForSelector('.page:not([hidden]) svg', { timeout: 15000 }).catch(() => {});
  await wait(1500);
  await shot('night-math-diagrams.png');

  // Sepia: lists.
  await set({ theme: 'sepia' });
  await scrollTo('Lists', 240);
  await shot('sepia-lists.png');

  // The editor beside its live preview, in Night.
  await set({ theme: 'dark' });
  await win.evaluate(() => document.querySelector('.page:not([hidden])').scrollIntoView());
  await win.click('#btn-edit');
  await win.waitForSelector('.cm-content');
  await win.keyboard.press('Control+Home');
  await shot('editor.png');
  await win.click('#btn-edit');                          // Done
  await win.waitForFunction(() => !document.querySelector('.cm-content'), null, { timeout: 5000 }).catch(() => {});

  // Read aloud with a natural voice. The voice itself is a stand-in tone (NMR_FAKE_TTS) and the audio never ends, so the bar
  // and the highlighted sentence stay up for the picture.
  await win.evaluate(() => {
    window.__nmrSpeech = { speak() {}, cancel() {}, getVoices: () => [] };
    window.__nmrAudio = { play: () => ({ ended: new Promise(() => {}), stop() {} }) };
  });
  await set({ theme: 'light', readAloud: { voice: 'natural:F3' } });
  await win.evaluate(() => document.querySelector('.page:not([hidden])').scrollIntoView());
  await app.evaluate(({ Menu }) => Menu.getApplicationMenu().getMenuItemById('read-aloud').click());
  await win.waitForSelector('#speak-bar:not([hidden])');
  await wait(800);
  await win.selectOption('#speak-voice', 'natural:get');            // "Download the natural voices?" is answered Yes above; the download is the stand-in
  await win.waitForFunction(() => [...document.querySelectorAll('#speak-voice option')].some((o) => o.value === 'natural:F3'), null, { timeout: 20000 });
  await win.selectOption('#speak-voice', 'natural:F3');
  await wait(500);
  for (let i = 0; i < 10; i++) { await win.click('#speak-next'); await wait(250); }
  await shot('natural-voices.png');
  await win.click('#speak-stop');

  // Windows high-contrast mode, as the page sees it, with the keyboard focus showing.
  await set({ theme: 'light' });
  await scrollTo('Callouts', 40);
  await win.emulateMedia({ forcedColors: 'active', colorScheme: 'dark' });
  await win.click('.page:not([hidden])');
  for (let i = 0; i < 3; i++) await win.keyboard.press('Shift+Tab');
  await shot('high-contrast.png');
  await win.emulateMedia({ forcedColors: 'none', colorScheme: 'light' });

  // Paper, Forest, Dusk and High Contrast themes together.
  await size(1164, 776);
  const tiles = [];
  await win.locator('.tab').first().click();
  await wait(500);
  for (const theme of ['light', 'forest', 'dusk', 'contrast']) {
    await set({ theme });
    await scrollTo('Callouts', 40).catch(() => {});
    await wait(700);
    tiles.push((await win.screenshot()).toString('base64'));
  }
  const sheet = await win.evaluate(async (tiles) => {
    const c = document.createElement('canvas'); c.width = 1164; c.height = 776; const g = c.getContext('2d');
    for (const [i, b64] of tiles.entries()) {
      const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
      g.drawImage(img, (i % 2) * 582, Math.floor(i / 2) * 388, 582, 388);
    }
    return c.toDataURL('image/png');
  }, tiles);
  fs.writeFileSync(path.join(out, 'themes.png'), Buffer.from(sheet.split(',')[1], 'base64'));
  console.log('took themes.png');

  // Sync between computers, before anything is turned on. (Once it is on, the dialog shows the folder the app keeps there, which still
  // carries the app's old name on disk, so this is the picture that tells the truth about the app's name.)
  await set({ theme: 'light' });
  await size(1440, 873);
  await scrollTo('Welcome', 200);
  await app.evaluate(({ Menu }) => Menu.getApplicationMenu().getMenuItemById('sync').click());
  await win.waitForSelector('#sync-dlg[open]');
  await win.waitForSelector('#sync-suggest button');
  await win.fill('#sync-name', 'Office Desktop');                 // not this computer's real name
  await shot('sync.png');
  await win.keyboard.press('Escape');

  // Tabs: three documents.
  for (const f of ['Trip plan.md', 'Meeting notes.md']) {
    await app.evaluate(({ app: a }, file) => a.emit('second-instance', {}, ['RTMarkdownReader.exe', file], process.cwd()), path.join(docs, f));
    await wait(800);
  }
  await shot('tabs.png');

  await app.close();
  fs.rmSync(tmp, { recursive: true, force: true });
})().catch((e) => { console.error(e); fs.rmSync(tmp, { recursive: true, force: true }); process.exit(1); });
