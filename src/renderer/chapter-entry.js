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
  let sending = false;
  let timer = 0;
  const draw = () => { $('chapter-preview').innerHTML = render(editor.getText()).html; };
  const state = () => {
    const changed = editor.getText() !== sent;
    $('chapter-send').disabled = sending || !changed;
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

  const send = async () => {
    const text = editor.getText();
    if (sending || text === sent) return;
    sending = true;
    state();
    $('chapter-status').textContent = 'Sending…';
    const res = await api.send(text);
    sending = false;
    if (res.ok) sent = text;
    const changed = state();
    $('chapter-status').textContent = !res.ok ? `Not sent: ${res.error}` : changed ? 'Not sent yet' : `Sent. Check the changes in ${res.from}.`;
  };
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
  editor.focus();
}

start();
