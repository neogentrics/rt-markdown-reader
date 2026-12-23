// End-to-end test for the shared update notice (src/main/core/update-notice), as Reader uses it: a card at the bottom
// centre that doesn't cover the toolbar or take the keyboard, Restart to update or Open the download page, Later (with a dot
// on Help, in every window, until the app is next started), Escape on the card, and the words in the chosen language.
//
// And the part a person needs most: that it can be read. For every theme and every look it measures, from a picture of
// the window, the card's text, its two buttons, its edge against what is really behind it, and the dot against the button
// it sits on (4.5:1 for text, 3:1 for edges and the dot). The card must also be fully opaque, even over Glass.
const { _electron: electron } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
require('../helpers/clean-temp.cjs'); // removes the temporary folders this test makes when it ends

const root = path.join(__dirname, '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nmr-update-notice-'));
const doc = path.join(tmp, 'story.md');
fs.writeFileSync(doc, '# The lighthouse\n\nThe keeper climbed the stairs every night. The lamp was old, but it still turned.\n\n## Morning\n\nShips passed the rocks safely.\n\n## Evening\n\nNobody thanked the lamp.\n');
const THEMES = JSON.parse(fs.readFileSync(path.join(root, 'src/renderer/shared/theme/themes.json'), 'utf8')).themes.map((t) => t.id);   // every theme in the shared list
const SURFACES = ['solid', 'metallic', 'glass'];

const step = async (name, fn) => { await fn(); console.log('ok -', name); };

(async () => {
  const app = await electron.launch({
    executablePath: require(path.join(root, 'node_modules/electron')),
    args: [root, doc, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: '1', NMR_USER_DATA: path.join(tmp, 'profile'), NMR_DISABLE_UPDATES: '1', NMR_NO_TOUR: '1', NMR_NO_REVEAL: '1' },
  });
  const win = await app.firstWindow();
  await win.waitForFunction(() => window.reader);      // this test uses buttons that a new bar leaves off
  await win.evaluate(() => window.reader.setSettings({ toolbar: { v: 2, hidden: [], labels: false } }));
  const errors = [];
  win.on('pageerror', (e) => errors.push(e.message));
  await win.waitForSelector('.page:not([hidden]) h1');
  await win.setViewportSize({ width: 1180, height: 780 });
  await win.emulateMedia({ reducedMotion: 'reduce' });

  // The updater itself isn't running in a test; say what it would say, and catch what the card asks the app to do.
  await app.evaluate(({ ipcMain, shell }) => {
    global.__asked = { restart: 0, opened: [] };
    ipcMain.removeHandler('update:install');
    ipcMain.handle('update:install', () => { global.__asked.restart++; return true; });
    shell.openExternal = async (url) => { global.__asked.opened.push(url); };
  });
  const say = (status) => app.evaluate(({ BrowserWindow }, s) => BrowserWindow.getAllWindows().forEach((w) => { try { if (!w.isDestroyed() && !w.webContents.isDestroyed()) w.webContents.send('update:status', s); } catch { /* a window that is closing has nobody to tell */ } }), status);
  const asked = () => app.evaluate(() => global.__asked);
  const card = (w = win) => w.locator('.rt-update-notice');
  const shown = (w, on) => w.waitForFunction((v) => { const c = document.querySelector('.rt-update-notice'); return !!c && c.hidden === !v; }, on);
  const rect = (w, sel) => w.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; });
  /** Wait until a box stops moving (a window still settling on a slow computer would otherwise look like a push). */
  const settled = async (w, sel) => {
    let prev = JSON.stringify(await rect(w, sel));
    for (let stable = 0, i = 0; stable < 3 && i < 60; i++) {
      await w.waitForTimeout(150);
      const now = JSON.stringify(await rect(w, sel));
      stable = now === prev ? stable + 1 : 0;
      prev = now;
    }
  };
  const look = (theme, surface) => win.evaluate(async ([t, s]) => { await window.reader.setSettings({ theme: t, surface: s }); }, [theme, surface])
    .then(() => win.waitForFunction(([t, s]) => document.documentElement.dataset.theme === t && document.documentElement.dataset.surface === s, [theme, surface]));

  await step('there is no card at the start, and the old update bar is gone', async () => {
    assert.equal(await card().count(), 1);
    assert.equal(await card().evaluate((e) => e.hidden), true);
    assert.equal(await win.locator('#update-bar').count(), 0);
  });

  await step('ready: a card at the bottom centre with Restart to update and Later, that covers nothing and takes nothing', async () => {
    await win.locator('.page').first().click();                                    // focus is in the page, as it is when reading
    await settled(win, '.page:not([hidden])');
    await settled(win, '.toolbar');
    const before = { focus: await win.evaluate(() => document.activeElement?.tagName + '#' + document.activeElement?.id), page: await rect(win, '.page:not([hidden])'), tool: await rect(win, '.toolbar') };
    await say({ state: 'ready', version: '9.9.9' });
    await shown(win, true);
    assert.equal((await card().locator('.rt-update-text').textContent()).trim(), 'Version 9.9.9 is ready to install.');
    assert.deepEqual(await card().locator('button').allTextContents(), ['Restart to update', 'Later']);
    const c = await rect(win, '.rt-update-notice');
    const size = await win.evaluate(() => ({ w: innerWidth, h: innerHeight }));
    assert.ok(Math.abs((c.left + c.right) / 2 - size.w / 2) <= 2, 'bottom centre');
    assert.ok(size.h - c.bottom >= 8 && size.h - c.bottom <= 40, 'near the bottom edge');
    assert.ok(c.top > before.tool.bottom + 100, 'well below the toolbar');
    assert.deepEqual(await rect(win, '.page:not([hidden])'), before.page, 'nothing is pushed');
    assert.deepEqual(await rect(win, '.toolbar'), before.tool);
    assert.equal(await win.evaluate(() => document.activeElement?.tagName + '#' + document.activeElement?.id), before.focus, 'it never takes the keyboard');
    assert.equal(await card().getAttribute('role'), 'group');
    assert.match(await win.locator('.rt-update-sr[role="status"]').textContent(), /Version 9\.9\.9 is ready to install\./);
    assert.equal(await win.locator('[data-update-dot]').count(), 0, 'no dot while the card shows');
  });

  await step('Restart to update asks the app to restart', async () => {
    await card().locator('.rt-update-primary').click();
    assert.equal((await asked()).restart, 1);
    assert.equal(await card().evaluate((e) => e.hidden), false, 'the app closes; the card has nothing more to do');
  });

  await step('the keyboard: Tab reaches both buttons, Escape on the card is Later, focus goes back, and the dot appears on Help', async () => {
    await win.focus('#btn-prefs');                                                 // where the person was before they went for the card
    // Tab goes on from where the person last was, so start just before the card: on the card's own words, which take no focus.
    await win.locator('.rt-update-text').click();
    await win.keyboard.press('Tab');
    assert.equal(await win.evaluate(() => document.activeElement?.textContent), 'Restart to update');
    await win.keyboard.press('Tab');
    assert.equal(await win.evaluate(() => document.activeElement?.textContent), 'Later');
    await win.keyboard.press('Escape');
    await shown(win, false);
    assert.equal(await win.locator('#btn-help[data-update-dot]').count(), 1);
    assert.match(await win.locator('#btn-help').textContent(), /Update ready/);
    assert.equal(await win.evaluate(() => document.activeElement?.id), 'btn-prefs', 'focus goes back to where it was, not to the top of the page');
  });

  await step('Later lasts: the same version stays away, a newer one comes back, and the dot gives way to the card', async () => {
    await say({ state: 'ready', version: '9.9.9' });
    await say({ state: 'downloading', version: '9.9.9' });
    await say({ state: 'ready', version: '9.9.9' });
    await win.waitForTimeout(200);
    assert.equal(await card().evaluate((e) => e.hidden), true);
    assert.equal(await win.locator('#btn-help[data-update-dot]').count(), 1);
    await say({ state: 'ready', version: '9.9.10' });
    await shown(win, true);
    assert.match(await card().locator('.rt-update-text').textContent(), /9\.9\.10/);
    assert.equal(await win.locator('[data-update-dot]').count(), 0);
  });

  await step('a second window hears Later too, and a window opened afterwards starts with it', async () => {
    await app.evaluate(({ Menu }) => Menu.getApplicationMenu().getMenuItemById('new-window').click());
    const second = await (async () => {
      for (let i = 0; i < 100; i++) {
        const w = app.windows().find((x) => x !== win);
        if (w) return w;
        await new Promise((r) => setTimeout(r, 100));
      }
      throw new Error('the second window never opened');
    })();
    await second.waitForSelector('.toolbar');
    await second.waitForFunction(() => !!document.querySelector('.rt-update-notice'));
    await say({ state: 'ready', version: '9.9.10' });
    await shown(second, true);
    await card().locator('.rt-update-later').click();
    await shown(win, false);
    await shown(second, false);
    assert.equal(await second.locator('#btn-help[data-update-dot]').count(), 1, 'the dot is there too');
    await app.evaluate(({ Menu }) => Menu.getApplicationMenu().getMenuItemById('new-window').click());
    let third = null;
    for (let i = 0; i < 100 && !third; i++) {
      third = app.windows().find((x) => x !== win && x !== second);
      if (!third) await new Promise((r) => setTimeout(r, 100));
    }
    assert.ok(third, 'a third window opened');
    await third.waitForFunction(() => !!document.querySelector('.rt-update-notice'));
    await say({ state: 'ready', version: '9.9.10' });
    await third.waitForTimeout(300);
    assert.equal(await third.locator('.rt-update-notice').evaluate((e) => e.hidden), true, 'the new window asks the app what was put off');
    for (const w of [third, second]) await w.close();
  });

  await step('a copy that can’t update itself: Open the download page and Later', async () => {
    await say({ state: 'available', version: '9.10.0' });
    await shown(win, true);
    assert.equal((await card().locator('.rt-update-text').textContent()).trim(), 'Version 9.10.0 is available.');
    assert.deepEqual(await card().locator('button').allTextContents(), ['Open the download page', 'Later']);
    await card().locator('.rt-update-primary').click();
    await win.waitForTimeout(200);
    const { opened } = await asked();
    assert.equal(opened.length, 1);
    assert.match(opened[0], /^https:\/\/github\.com\/neogentrics\/rt-markdown-reader\/releases/);
  });

  await step('no card while downloading', async () => {
    await say({ state: 'downloading', version: '9.10.1' });
    await shown(win, false);
  });

  await step('the dot goes to Preferences when Help is hidden from the toolbar', async () => {
    await say({ state: 'ready', version: '9.10.2' });
    await shown(win, true);
    await card().locator('.rt-update-later').click();
    await win.waitForSelector('#btn-help[data-update-dot]');
    await win.evaluate(async () => { await window.reader.setSettings({ toolbar: { v: 2, hidden: ['help'] } }); });
    await win.waitForSelector('#btn-prefs[data-update-dot]');
    assert.equal(await win.locator('#btn-help[data-update-dot]').count(), 0);
    await win.evaluate(async () => { await window.reader.setSettings({ toolbar: { v: 2, hidden: [] } }); });
    await win.waitForSelector('#btn-help[data-update-dot]');
  });

  await step('in a narrow window the card still fits, and the words follow the chosen language', async () => {
    await say({ state: 'ready', version: '9.10.3' });
    await shown(win, true);
    await win.setViewportSize({ width: 560, height: 780 });
    await win.waitForTimeout(200);
    const c = await rect(win, '.rt-update-notice');
    assert.ok(c.left >= 0 && c.right <= 560, `fits in 560px (${Math.round(c.left)} to ${Math.round(c.right)})`);
    await win.setViewportSize({ width: 1180, height: 780 });
    await win.evaluate(async () => { await window.reader.setSettings({ language: 'es' }); });
    await win.waitForFunction(() => /está lista para instalarse/.test(document.querySelector('.rt-update-text').textContent));
    assert.deepEqual(await card().locator('button').allTextContents(), ['Reiniciar para actualizar', 'Más tarde']);
    assert.equal(await card().getAttribute('aria-label'), 'Actualización de software');
    await card().locator('.rt-update-later').click();
    assert.match(await win.locator('#btn-help').textContent(), /Actualización lista/);
    await win.evaluate(async () => { await window.reader.setSettings({ language: 'en' }); });
    await win.waitForFunction(() => /Update ready/.test(document.querySelector('#btn-help').textContent));
  });

  // ------------------------------------------------------------------ readable in every theme and look
  /** Measure the card and the dot in the look that's on now. Returns what falls short, as text. */
  async function measure() {
    // What's behind the card and behind the dot: the same window with them hidden, so they don't measure themselves.
    await win.evaluate(() => {
      const style = document.createElement('style');
      style.id = 'm-hide';
      style.textContent = '.rt-update-notice { visibility: hidden !important; } [data-update-dot]::after { visibility: hidden !important; }';
      document.head.append(style);
    });
    await win.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const shot = (await win.screenshot()).toString('base64');
    return win.evaluate(async (shot) => {
      document.getElementById('m-hide')?.remove();
      const bytes = Uint8Array.from(atob(shot), (c) => c.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const g = canvas.getContext('2d', { willReadFrequently: true });
      g.drawImage(bitmap, 0, 0);
      const scale = bitmap.width / innerWidth;
      const rgba = (css) => {
        const c = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
        c.clearRect(0, 0, 1, 1); c.fillStyle = css; c.fillRect(0, 0, 1, 1);
        const d = c.getImageData(0, 0, 1, 1).data;
        return [d[0], d[1], d[2], d[3] / 255];
      };
      const lum = ([r, g2, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g2) + 0.0722 * f(b); };
      const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      const problems = [];
      const check = (what, value, need) => { if (value < need) problems.push(`${what} ${value.toFixed(2)}:1 needs ${need}:1`); };
      const pixels = (x, y, w, h) => {
        const x0 = Math.max(0, Math.floor(x * scale)), y0 = Math.max(0, Math.floor(y * scale));
        return g.getImageData(x0, y0, Math.max(1, Math.ceil(w * scale)), Math.max(1, Math.ceil(h * scale))).data;
      };
      const worstOver = (colour, x, y, w, h) => {                 // the colour against the worst pixel of a rectangle of the picture
        const px = pixels(x, y, w, h);
        let worst = Infinity;
        for (let i = 0; i < px.length; i += 4) worst = Math.min(worst, ratio(colour, [px[i], px[i + 1], px[i + 2]]));
        return worst;
      };
      // The surface behind something: the colour most of a rectangle has. A few pixels of a letter under an edge are not what
      // the edge sits on; the page, the desk or the sidebar are.
      const surfaceOf = (x, y, w, h) => {
        const px = pixels(x, y, w, h);
        const counts = new Map();
        for (let i = 0; i < px.length; i += 4) { const k = `${px[i]},${px[i + 1]},${px[i + 2]}`; counts.set(k, (counts.get(k) || 0) + 1); }
        const [best] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
        return best.split(',').map(Number);
      };

      const card = document.querySelector('.rt-update-notice');
      const cs = getComputedStyle(card);
      const face = rgba(cs.backgroundColor);
      if (face[3] !== 1) problems.push(`the card is see-through (alpha ${face[3]})`);
      if (cs.backdropFilter && cs.backdropFilter !== 'none') problems.push('the card has a backdrop filter');
      if (Number(cs.opacity) !== 1) problems.push(`the card has opacity ${cs.opacity}`);
      check('card text on the card', ratio(rgba(cs.color), face), 4.5);
      const why = card.querySelector('.rt-update-why');
      if (!why.hidden) check('reason on the card', ratio(rgba(getComputedStyle(why).color), face), 4.5);

      const r = card.getBoundingClientRect();
      // The card's edge against what's behind it. It's two lines (the text colour, then a halo in the page colour), because
      // behind it can be the page or a mid-tone desk, and in some themes no one colour is 3:1 on both. Each stretch of the
      // band just outside it (in eight pieces, so a stretch over the page and one over the desk are told apart) has to be
      // 3:1 against at least one of the two lines.
      const edge = rgba(cs.borderTopColor);
      const halo = rgba(cs.boxShadow.match(/rgba?\([^)]*\)/)[0]);
      const band = 6, pieces = 8;
      const stretches = [];
      for (let i = 0; i < pieces; i++) {
        stretches.push([r.left + (r.width * i) / pieces, r.top - band, r.width / pieces, band], [r.left + (r.width * i) / pieces, r.bottom + 1, r.width / pieces, band]);
        stretches.push([r.left - band, r.top + (r.height * i) / pieces, band, r.height / pieces], [r.right + 1, r.top + (r.height * i) / pieces, band, r.height / pieces]);
      }
      for (const [x, y, w, h] of stretches) {
        if (y < 0 || y + h > innerHeight || x < 0 || x + w > innerWidth) continue;
        const behind = surfaceOf(x, y, w, h);
        const best = Math.max(ratio(edge, behind), ratio(halo, behind));
        check(`card edge (${edge.slice(0, 3).join(',')} / halo ${halo.slice(0, 3).join(',')}) over what is behind it (${behind.join(',')}) at ${Math.round(x)},${Math.round(y)}`, best, 3);
      }

      const primary = card.querySelector('.rt-update-primary');
      const ps = getComputedStyle(primary);
      const fill = rgba(ps.backgroundColor);
      if (fill[3] !== 1) problems.push(`the filled button is see-through (alpha ${fill[3]})`);
      check('filled button text', ratio(rgba(ps.color), fill), 4.5);
      check('filled button edge on the card', ratio(fill, face), 3);

      const later = card.querySelector('.rt-update-later');
      const ls = getComputedStyle(later);
      check('Later text', ratio(rgba(ls.color), face), 4.5);
      check('Later edge on the card', ratio(rgba(ls.borderTopColor), face), 3);

      // The dot, on the button that carries it (shown by the caller after Later). It is the colour of the button's icon.
      const host = document.querySelector('[data-update-dot]');
      if (host) {
        const dot = getComputedStyle(host, '::after');
        const colour = rgba(dot.backgroundColor);
        const icon = rgba(getComputedStyle(host).color);
        if (colour.slice(0, 3).join() !== icon.slice(0, 3).join()) problems.push(`the dot isn't the icon's colour (${colour.join(',')} / ${icon.join(',')})`);
        const hr = host.getBoundingClientRect();
        const size = parseFloat(dot.width);
        const x = hr.right - parseFloat(dot.right) - size, y = hr.top + parseFloat(dot.top);
        check('the dot over its button', ratio(colour, surfaceOf(x, y, size, size)), 3);
      } else problems.push('there is no dot');
      return problems;
    }, shot);
  }

  await step('readable in every theme and every look: text 4.5:1, edges and the dot 3:1, and the card fully opaque', async () => {
    await say({ state: 'ready', version: '9.11.0' });
    await shown(win, true);
    const bad = [];
    let looks = 0;
    for (const theme of THEMES) {
      for (const surface of SURFACES) {
        await look(theme, surface);
        await win.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        // The card shows: measure it. Then put it off for the dot, and bring it back for the next look.
        const onCard = (await measure()).filter((p) => !/the dot|no dot/.test(p));
        await card().locator('.rt-update-later').click();
        await win.waitForSelector('[data-update-dot]');
        const onDot = (await measure()).filter((p) => /the dot|no dot/.test(p));
        for (const p of [...onCard, ...onDot]) bad.push(`${theme}/${surface}: ${p}`);
        await say({ state: 'ready', version: `9.11.${++looks}` });
        await shown(win, true);
      }
    }
    assert.equal(looks, THEMES.length * SURFACES.length);
    assert.deepEqual(bad, []);
  });

  assert.deepEqual(errors, [], 'no errors in the page');
  await app.close();
  console.log('update-notice e2e: all passed');
})().catch((e) => { console.error(e); process.exit(1); });
