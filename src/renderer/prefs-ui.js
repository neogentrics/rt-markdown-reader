// Preferences (3.4): every setting in one window, so the menus can stay short. Simple choices are made
// here; larger ones open their own window. Buttons run the same commands the menus used to, so anything
// moved here can still be found with Find a Command and keeps its shortcut.

import { familyOf } from './theme-picker.js';
import { FAMILIES } from '../main/themes.js';
import { cleanReading } from '../main/core/read-aloud/voice-tone.js';

const $ = (id) => document.getElementById(id);

export function createPrefsUi({ api, settings, toast, refreshVoices, openHelp, showApps }) {
  const dlg = $('prefs-dlg');
  const tabs = [...dlg.querySelectorAll('.prefs-nav button')];
  const panes = [...dlg.querySelectorAll('.prefs-pane')];
  let info = null;

  function show(pane) {
    const name = panes.some((p) => p.dataset.pane === pane) ? pane : 'general';
    for (const t of tabs) { const on = t.dataset.pane === name; t.classList.toggle('on', on); t.setAttribute('aria-selected', String(on)); }
    for (const p of panes) p.hidden = p.dataset.pane !== name;
    // The Apps panel looks when it's opened, so only when its pane is on show (and after the window is).
    if (name === 'link') queueMicrotask(() => showApps());
  }

  function paint() {
    const s = settings();
    $('pref-language').value = ['en', 'es', 'fr', 'de'].includes(s.language) ? s.language : 'system';
    $('pref-restore').checked = !!s.restoreSession;
    $('pref-git').checked = s.gitMarks !== false;
    $('pref-menubar').checked = !!s.showMenuBar;
    $('pref-menubar-row').hidden = info.mac;
    $('pref-theme').value = familyOf(s.theme)?.id || '';          // an add-on's theme is none of them
    $('pref-mode').value = s.mode || '';
    $('pref-mode').disabled = !familyOf(s.theme);
    $('pref-font').value = s.font;
    $('pref-surface').value = s.surface;
    $('pref-layout').value = s.layout;
    $('pref-colorsafe').checked = !!s.colorSafe;
    $('pref-sharelook').checked = s.shareLook !== false;
    $('pref-sharelook-row').hidden = !s.appLink;             // it does nothing while App Link is off
    $('pref-width').value = s.pageWidth;
    $('pref-rate').value = String(s.readAloud?.rate ?? 1);
    const reading = cleanReading(s.readAloud);
    $('pref-pace').value = String(reading.pace);
    $('pref-quality').value = reading.quality;
    $('pref-warmth').value = String(reading.warmth);
    $('pref-breathing').value = reading.breathing;
    $('pref-suggest-marks').checked = s.suggestMarks !== false;
    $('pref-suggest-words').checked = s.suggestWords !== false;
    $('pref-wiki').checked = s.wikiLinks === 'markdown';
    $('pref-run').checked = s.runCode !== 'off';
  }

  async function paintInbound(given) {
    const s = given || await api.inboundStatus();
    $('pref-inbound').checked = s.enabled;
    $('pref-inbound-on').hidden = !s.enabled;
    $('pref-inbound-network').checked = s.network;
    $('pref-inbound-url').value = s.port ? `http://${s.network ? s.addresses[0] || '127.0.0.1' : '127.0.0.1'}:${s.port}/v1/documents` : '';
    $('pref-inbound-key').value = s.key;
    $('pref-inbound-msg').textContent = s.error || (s.enabled && !s.safe ? 'This computer has no safe place to keep keys, so this one lasts until the app closes.' : '');
  }
  $('pref-inbound').onchange = async () => paintInbound(await api.inboundSet({ enabled: $('pref-inbound').checked }));
  $('pref-inbound-network').onchange = async () => paintInbound(await api.inboundSet({ network: $('pref-inbound-network').checked }));
  $('pref-inbound-new').onclick = async () => paintInbound(await api.inboundNewKey());
  $('pref-inbound-copy').onclick = async () => { await api.copyText($('pref-inbound-key').value); toast('Copied'); };
  $('pref-auto-open').onclick = () => { dlg.close(); api.runCommand('automations'); };
  $('pref-notion-open').onclick = () => { dlg.close(); api.runCommand('notion-setup'); };
  $('pref-servers-open').onclick = () => { dlg.close(); api.runCommand('server-list'); };

  async function paintStatus() {
    const ai = await api.aiStatus();
    $('pref-ai-status').textContent = ai.enabled ? `AI assist is on, using ${ai.name}.` : 'AI assist is off.';
    const claude = await api.connectorStatus();
    $('pref-claude-status').textContent = claude.enabled ? 'Connector on. Claude can reach your documents while this app is open.' : 'Connector off. Claude can’t reach your documents.';
  }

  async function open(pane = 'general') {
    info ??= await api.prefsInfo();
    if (!$('pref-language').options.length) {
      $('pref-language').append(new Option('System Default', 'system'), ...info.languages.map((l) => new Option(l.name, l.code)));
    }
    refreshVoices();
    paint();
    paintStatus();
    show(pane);
    if (!dlg.open) dlg.showModal();
  }

  /** Run a menu command from a button. Its window opens on top of this one. */
  const run = async (id) => { if (!(await api.runCommand(id))) toast('That isn’t available right now'); };

  for (const t of tabs) t.onclick = () => show(t.dataset.pane);
  for (const b of dlg.querySelectorAll('[data-run]')) b.onclick = () => run(b.dataset.run);
  for (const [id, key] of [['pref-language', 'language'], ['pref-mode', 'mode'], ['pref-font', 'font'], ['pref-surface', 'surface'], ['pref-layout', 'layout'], ['pref-width', 'pageWidth']]) {
    $(id).addEventListener('change', () => api.setSettings({ [key]: $(id).value }));
  }
  $('pref-theme').addEventListener('change', () => {
    const family = FAMILIES.find((f) => f.id === $('pref-theme').value);
    const mode = settings().mode || 'light';
    api.setSettings({ theme: family[mode === 'dark' ? 'dark' : 'light'], mode });
  });
  $('pref-colorsafe').addEventListener('change', () => api.setSettings({ colorSafe: $('pref-colorsafe').checked }));
  $('pref-sharelook').addEventListener('change', () => api.setSettings({ shareLook: $('pref-sharelook').checked }));
  $('pref-restore').addEventListener('change', () => api.setSettings({ restoreSession: $('pref-restore').checked }));
  $('pref-git').addEventListener('change', () => api.setSettings({ gitMarks: $('pref-git').checked }));
  $('pref-menubar').addEventListener('change', () => api.setSettings({ showMenuBar: $('pref-menubar').checked }));
  $('pref-suggest-marks').addEventListener('change', () => api.setSettings({ suggestMarks: $('pref-suggest-marks').checked }));
  $('pref-suggest-words').addEventListener('change', () => api.setSettings({ suggestWords: $('pref-suggest-words').checked }));
  $('pref-wiki').addEventListener('change', () => run('wiki-style'));
  $('pref-run').addEventListener('change', () => run('allow-run'));
  $('pref-smaller').onclick = () => api.setSettings({ fontScale: settings().fontScale - 0.1 });
  $('pref-larger').onclick = () => api.setSettings({ fontScale: settings().fontScale + 0.1 });
  $('pref-reset').onclick = () => api.setSettings({ fontScale: 1 });
  $('prefs-help').onclick = () => { dlg.close(); openHelp(); };
  for (const id of ['prefs-close', 'prefs-done']) $(id).onclick = () => dlg.close();
  dlg.addEventListener('focusin', () => { if (info) paintStatus(); });

  return { open };
}
