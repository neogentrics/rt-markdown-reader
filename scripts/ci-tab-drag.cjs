// Windows only, run by CI: drags tabs with the operating system's own mouse (reorder, out to a new window, and back),
// which the window tests' pretend mouse can't stand in for. Needs `npm run build:renderer` first.
const root = process.cwd();
const { _electron } = require(root + '/node_modules/playwright-core');
const fs = require('fs'), path = require('path'), os = require('os');
const { execFileSync } = require('child_process');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tabs-'));
const files = Array.from({ length: 6 }, (_, i) => path.join(tmp, `doc-${i + 1}.md`));
files.forEach((f, i) => fs.writeFileSync(f, `# Document ${i + 1}\n\ntext\n`));
const ps = path.join(tmp, 'mouse.ps1');
fs.writeFileSync(ps, `param([int]$x1,[int]$y1,[int]$x2,[int]$y2)
Add-Type 'using System; using System.Runtime.InteropServices; public class M { [DllImport("user32.dll")] public static extern bool SetCursorPos(int x,int y); [DllImport("user32.dll")] public static extern void mouse_event(uint f,int dx,int dy,uint d,UIntPtr e); [DllImport("user32.dll")] public static extern bool SetProcessDPIAware(); }'
[M]::SetProcessDPIAware() | Out-Null
[M]::SetCursorPos($x1,$y1); Start-Sleep -m 300; [M]::mouse_event(2,0,0,0,[UIntPtr]::Zero); Start-Sleep -m 300
for($i=1;$i -le 30;$i++){ [M]::SetCursorPos([int]($x1+($x2-$x1)*$i/30),[int]($y1+($y2-$y1)*$i/30)); [M]::mouse_event(1,0,0,0,[UIntPtr]::Zero); Start-Sleep -m 40 }
Start-Sleep -m 400; [M]::mouse_event(4,0,0,0,[UIntPtr]::Zero); Start-Sleep -m 1500
`);
const drag = (a, b) => execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ps, ...a, ...b].map(String), { stdio: 'inherit' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const names = async (w) => (await w.$$eval('.tab .tab-label', (n) => n.map((x) => x.textContent.slice(4)))).join(' ');
const expect = (what, got, want) => { console.log('ok -', what, '->', got); if (got !== want) throw new Error(`${what}: expected ${want}, got ${got}`); };

(async () => {
  const app = await _electron.launch({
    executablePath: require(root + '/node_modules/electron'), args: [root, files[0]],
    env: { ...process.env, NMR_USER_DATA: path.join(tmp, 'p'), NMR_DISABLE_UPDATES: '1', NMR_NO_TOUR: '1', RECON_SYSTEM_CHECK: 'skip' },
  });
  const win = await app.firstWindow();
  await win.waitForSelector('.tab');
  for (const f of files.slice(1)) { await app.evaluate(({ app }, p) => app.emit('second-instance', {}, [process.execPath, p], 'C:\\'), f); await sleep(300); }
  await sleep(1500);
  const of = async (w) => app.browserWindow(w);
  const place = async (w, b) => { await (await of(w)).evaluate((x, r) => { x.setBounds(r); x.moveTop(); x.focus(); }, b); await sleep(800); };
  await place(win, { x: 0, y: 0, width: 780, height: 450 });
  const at = async (w, i, fx) => {
    const c = await (await of(w)).evaluate((x) => x.getContentBounds());
    await w.$eval('#tabs', (t) => { t.scrollLeft = 0; });
    const b = await (await w.$$('.tab'))[i].boundingBox();
    return [Math.round(c.x + b.x + b.width * fx), Math.round(c.y + b.y + b.height / 2)];
  };

  drag(await at(win, 0, 0.4), await at(win, 2, 0.8));
  expect('reorder', await names(win), '2 3 1 4 5 6');

  const opened = app.waitForEvent('window', { timeout: 20000 });
  drag(await at(win, 0, 0.4), [900, 620]);
  const second = await opened;
  await second.waitForSelector('.tab');
  expect('dragged out', `${await names(win)} | ${await names(second)}`, '3 1 4 5 6 | 2');

  await place(second, { x: 450, y: 260, width: 560, height: 440 });
  const closed = second.waitForEvent('close', { timeout: 20000 });
  drag(await at(second, 0, 0.3), await at(win, 1, 0.2));
  await closed;
  await sleep(500);
  expect('dragged back', await names(win), '3 2 1 4 5 6');
  await app.close();
})().catch((e) => { console.log('FAILED', e.message.slice(0, 400)); process.exit(1); });
