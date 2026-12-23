// The chapter window (3.17.2): one chapter from another app, edited here and sent back. Nothing is saved from this window.
import { createRenderer } from './markdown.js';
import { toneOf } from './theme-picker.js';

const api = window.chapter;
const $ = (id) => document.getElementById(id);
const render = createRenderer(window);

async function start() {
  const got = await api.init();
  if (!got) return;
  const root = document.documentElement;
  const { look } = got;
  root.dataset.theme = look.theme;
  root.dataset.tone = toneOf(look.theme);
  root.dataset.font = look.font;
  root.dataset.surface = look.surface;
  if (look.crystal && look.surface === 'crystal') root.dataset.crystal = 'sapphire';
  root.dataset.colors = look.colorSafe ? 'safe' : 'normal';
  root.style.setProperty('--font-scale', look.fontScale);

  $('chapter-title').textContent = got.name.replace(/\.(md|markdown|txt)$/i, '');
  $('chapter-note').textContent = `From ${got.from}. Held in memory only: send it back to keep your changes.`;
  document.title = `${got.name} — from ${got.from}`;

  let sent = got.text;
  let sending = null;
  let timer = 0;
  const draw = () => { $('chapter-preview').innerHTML = render(editor.getText()).html; };
  let failed = '';
  const state = () => {
    const changed = editor.getText() !== sent;
    api.reportPending(changed);
    $('chapter-send').disabled = !!sending || !changed;
    return changed;
  };
  const editor = window.__editorKit.create($('chapter-editor'), {
    doc: got.text,
    onChange: (text) => {
      api.changed(text);
      $('chapter-status').textContent = state() ? 'Not sent yet' : '';
      clearTimeout(timer);
      timer = setTimeout(draw, 150);
    },
    onScroll: () => {},
    onCursor: () => {},
  });

  const sendNow = async () => {
    const text = editor.getText();
    if (text === sent) return;
    $('chapter-status').textContent = 'Sending…';
    const res = await api.send(text).catch(() => ({ ok: false, error: 'That didn’t work.' }));
    if (res.ok) sent = text;
    failed = res.ok ? '' : res.error;
    $('chapter-status').textContent = !res.ok ? `Not sent: ${res.error}` : editor.getText() !== sent ? 'Not sent yet' : `Sent. Check the changes in ${res.from}.`;
  };
  const send = () => {
    sending ||= sendNow().finally(() => { sending = null; state(); });
    state();
    return sending;
  };
  // Closing, quitting or shutting down: what's here goes back first.
  api.onCloseRequest(async () => {
    if (editor.getText() === sent) return true;
    await send();
    if (editor.getText() === sent) return true;
    await api.notSent(failed);
    return false;
  });
  $('chapter-send').addEventListener('click', send);
  window.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); send(); } });
  $('chapter-preview-toggle').addEventListener('click', (e) => {
    const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
    e.currentTarget.setAttribute('aria-pressed', String(on));
    document.querySelector('.chapter-panes').classList.toggle('no-preview', !on);
  });
  // A file dropped on the window goes nowhere.
  for (const type of ['dragover', 'drop']) window.addEventListener(type, (e) => { if (e.dataTransfer?.files.length) e.preventDefault(); });

  draw();
  state();                                   // from here on, closing asks this page first
  editor.focus();
}

start();
