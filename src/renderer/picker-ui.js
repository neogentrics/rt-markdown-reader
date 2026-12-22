// The theme menu's body: the shared picker from recon-theme (colours, look and typeface, each chosen on its own), plus the fonts a
// person adds. What it saves are the settings the app already had (theme, surface, font), plus crystal for Crystal's blue version.
import { mountPicker } from './shared/theme/picker.js';
import { createUserFonts } from './shared/theme/fonts-user.js';
import themes from './shared/theme/themes.json';
import looks from './shared/theme/looks.json';
import shippedFonts from './shared/theme/fonts.json';

// The typefaces the app has always offered that come with the computer rather than with the theme: kept, and shown beside the others.
const OWN = [
  ['times', 'Times New Roman', '"Times New Roman", Times, serif'], ['georgia', 'Georgia', 'Georgia, serif'],
  ['century', 'Century Schoolbook', '"Century Schoolbook", "New Century Schoolbook", serif'], ['garamond', 'Garamond', 'Garamond, serif'],
  ['palatino', 'Palatino Linotype', '"Palatino Linotype", Palatino, serif'], ['cambria', 'Cambria', 'Cambria, serif'],
  ['arial', 'Arial', 'Arial, sans-serif'], ['calibri', 'Calibri', 'Calibri, sans-serif'], ['verdana', 'Verdana', 'Verdana, sans-serif'],
  ['tahoma', 'Tahoma', 'Tahoma, sans-serif'], ['gothic', 'Century Gothic', '"Century Gothic", sans-serif'],
  ['trebuchet', 'Trebuchet MS', '"Trebuchet MS", sans-serif'], ['courier', 'Courier New', '"Courier New", monospace'],
];
const fonts = { ...shippedFonts, defaults: [...shippedFonts.defaults, ...OWN.map(([id, label, stack]) => ({ id, label, stack }))] };

const FIRST_CHOICE = { id: 'system', label: 'Auto' };
const TEXT = { fontsHint: 'The typeface for reading. The first ones are fonts that come with your computer; the ones under “Easier to read” come with the app.' };

/** @param {{ api: any, host: HTMLElement, settings: () => any }} options */
export function createPickerUi({ api, host, settings }) {
  const userFonts = createUserFonts({ storage: api.fonts });
  const choiceOf = (s) => ({ theme: s.theme || 'system', look: s.surface || 'solid', crystal: !!s.crystal, font: s.font || 'sans' });
  const picker = mountPicker(host, {
    themes, looks, fonts, userFonts, auto: FIRST_CHOICE, text: TEXT, choice: choiceOf(settings()),
    onChange: (c) => api.setSettings({ theme: c.theme, surface: c.look, crystal: !!c.crystal, font: c.font }),
  });

  /** Put the saved typeface and Crystal's blue version on the page (the theme and the look are set by the app). */
  function apply(s) {
    const root = document.documentElement;
    const font = typeof s.font === 'string' && s.font ? s.font : 'sans';
    if (font.startsWith('user:')) {
      if (!userFonts.use(font.slice(5))) delete root.dataset.font;
    } else {
      userFonts.use(null);
      if (font === 'theme') delete root.dataset.font; else root.dataset.font = font;
    }
    if (s.surface === 'crystal' && s.crystal) root.dataset.crystal = 'sapphire'; else delete root.dataset.crystal;
    picker.update(choiceOf(s));
  }

  // The fonts a person added are loaded before the first screen is shown to them; then the saved choice is put on the page again.
  userFonts.loadAll().catch(() => {}).then(async () => { apply(settings()); await picker.refreshFonts(); });
  return { apply, userFonts };
}
