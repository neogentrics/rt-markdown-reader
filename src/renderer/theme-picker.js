// The theme choices in Preferences, built from the shared list of themes (themes.json) so a theme added there shows up with no
// change here. (The theme menu in the toolbar is the shared picker: see picker-ui.js.)
import { THEMES, GROUPS, labelOf, toneOf } from '../main/themes.js';

export { toneOf };

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** @param {HTMLSelectElement} select Preferences */
export function buildThemePicker(select) {
  select.innerHTML = '<option value="system">Follow System</option>' + GROUPS.map((g) => {
    const options = g.themes.map((t) => `<option value="${esc(t.id)}">${esc(labelOf(t))}</option>`).join('');
    return g.id === 'shared' ? options : `<optgroup label="${esc(g.label)}">${options}</optgroup>`;
  }).join('');
  return THEMES.length;
}
