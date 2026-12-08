// The theme picker, built from the shared list of themes (themes.json) so a theme added there shows up with no change here:
// the buttons in the toolbar's theme menu under the ten the app always had, and the choices in Preferences.
import { THEMES, GROUPS, labelOf, toneOf } from '../main/themes.js';

export { toneOf };

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** @param {HTMLElement} menu the theme menu  @param {HTMLElement} more where the themes beyond the ten go  @param {HTMLSelectElement} select Preferences */
export function buildThemePicker(menu, more, select) {
  // A small three-colour swatch beside the name, drawn from the list; the name is always there too.
  const chip = (t) => `<button data-value="${esc(t.id)}" title="${esc(t.label)}"><span class="theme-sw" aria-hidden="true" style="--sw-desk:${esc(t.swatch.desk)};--sw-page:${esc(t.swatch.page)};--sw-accent:${esc(t.swatch.accent)}"></span><span class="theme-name">${esc(t.label)}</span></button>`;
  more.innerHTML = GROUPS.filter((g) => g.id !== 'shared')
    .map((g) => `<div class="pop-label">${esc(g.label)}</div><div class="seg seg-themes${g.themes.some((t) => t.label.length > 14) ? ' one' : ''}" data-key="theme">${g.themes.map(chip).join('')}</div>`).join('');

  select.innerHTML = '<option value="system">Follow System</option>' + GROUPS.map((g) => {
    const options = g.themes.map((t) => `<option value="${esc(t.id)}">${esc(labelOf(t))}</option>`).join('');
    return g.id === 'shared' ? options : `<optgroup label="${esc(g.label)}">${options}</optgroup>`;
  }).join('');
  return THEMES.length;
}
