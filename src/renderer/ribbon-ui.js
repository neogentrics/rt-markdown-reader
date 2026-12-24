// Preferences → Appearance → Layout: Ribbon. The shared ribbon (recon-theme's ribbon.js) takes the place of the toolbar's
// buttons; Classic, the default, is the toolbar as it was. What is on it is in ribbon-layout.js. Its words are written in
// English here and translated on the page by i18n-ui.js, like the rest of the app's.
import { mountRibbon } from './shared/theme/ribbon.js';
import { utilityButton } from './shared/theme/shell.js';
import { mountTips } from './shared/theme/tips.js';
import { ribbonItems, forSharedRibbon, usable, activate } from './ribbon-layout.js';

export function createRibbonUi({ api, run, openPreferences, openHelp, mac = false, changed = () => {} }) {
  const $ = (id) => document.getElementById(id);
  const bar = $('toolbar');
  const host = $('ribbon-host');
  const tutorial = $('tour-card');          // the tutorial points at the toolbar's buttons, so Classic shows while it runs
  const items = new Map(ribbonItems().map((item) => [item.id, item]));
  const click = (selector) => document.querySelector(selector)?.click();
  const onRun = (id) => activate(items.get(id), { run, format: (name) => click(`[data-cmd="${name}"]`), press: click });

  let settings = {};
  let mounted = null;
  let tab = 'home';

  /** Grey out what can't be used now. */
  function refresh() {
    if (!mounted) return;
    const state = { hasDoc: document.body.classList.contains('has-doc'), editing: document.body.classList.contains('editing'), speaking: !$('speak-bar').hidden };
    for (const [id, item] of items) {
      const real = item.press ? document.querySelector(item.press) : null;
      const disabled = !usable(item, state) || !!(real && (real.hidden || real.disabled));
      if (mounted.disabled.get(id) === disabled) continue;
      mounted.disabled.set(id, disabled);
      mounted.ribbon.update(id, { disabled });
    }
  }

  function mount() {
    bar.classList.add('has-ribbon');
    host.hidden = false;
    const ribbon = mountRibbon(host, {
      tabs: forSharedRibbon(), state: settings.ribbon, tab, onRun,
      onTab: (id) => { tab = id; },
      onState: (state) => { if (settings.ribbon === state) return; settings.ribbon = state; api.setSettings({ ribbon: state }); },
    });

    // The app's own Theme menu and apps button move to the right of the tabs, and go back exactly where they were.
    const theme = $('btn-theme');
    const apps = $('btn-apps');
    const moved = [theme.closest('.tb-menu-wrap'), apps].map((element) => {
      const back = document.createComment('on the ribbon');
      element.replaceWith(back);
      return { element, back };
    });
    const titles = [theme, apps].map((button) => [button, button.getAttribute('title')]);
    theme.removeAttribute('title');
    theme.dataset.tip = 'Colours, look and typeface.';
    theme.classList.replace('tb-btn', 'rt-util');
    theme.classList.add('rt-small');
    let word = null;
    if (!theme.querySelector('.tb-name')) {
      word = document.createElement('span');
      word.className = 'tb-name';
      word.textContent = 'Theme';
      theme.append(word);
    }
    const preferences = utilityButton('preferences', { small: true, onClick: () => openPreferences(), keys: mac ? '⌘,' : 'Ctrl+,' });
    const help = utilityButton('help', { small: true, onClick: () => openHelp(), keys: 'F1' });
    ribbon.end.append(moved[0].element, preferences, help, apps);

    mounted = { ribbon, moved, titles, word, tips: mountTips({ root: host }), disabled: new Map() };
    mounted.size = new ResizeObserver(() => document.documentElement.style.setProperty('--bar-h', `${bar.offsetHeight}px`));
    mounted.size.observe(bar);
  }

  function unmount() {
    const { ribbon, moved, titles, word, tips, size } = mounted;
    size.disconnect();
    tips.destroy();
    for (const { element, back } of moved) back.replaceWith(element);
    const theme = $('btn-theme');
    theme.classList.replace('rt-util', 'tb-btn');
    theme.classList.remove('rt-small');
    delete theme.dataset.tip;
    word?.remove();
    for (const [button, title] of titles) { delete button.dataset.tip; if (title != null) button.title = title; }
    ribbon.destroy();
    mounted = null;
    host.hidden = true;
    bar.classList.remove('has-ribbon');
    document.documentElement.style.removeProperty('--bar-h');
  }

  function arrange() {
    const want = settings.layout === 'ribbon' && tutorial.hidden;
    if (want === !!mounted) return false;
    if (want) mount(); else unmount();
    return true;
  }

  function apply(next) {
    settings = next;
    arrange();
    if (mounted && mounted.ribbon.state !== settings.ribbon) mounted.ribbon.setState(settings.ribbon);
    refresh();
  }

  const watch = new MutationObserver(refresh);
  watch.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  for (const id of ['speak-bar', 'btn-edit', 'btn-bookmark', 'btn-print']) watch.observe($(id), { attributes: true, attributeFilter: ['hidden', 'disabled'] });
  new MutationObserver(() => { if (arrange()) { refresh(); changed(); } }).observe(tutorial, { attributes: true, attributeFilter: ['hidden'] });

  return { apply };
}
