// The theme choices in Preferences, built from the shared list of themes (themes.json) so a theme added there shows up with no
// change here. (The theme menu in the toolbar is the shared picker: see picker-ui.js.)
import { THEMES, GROUPS, toneOf, familyOf } from '../main/themes.js';

export { toneOf, familyOf };

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** @param {HTMLSelectElement} select Preferences: the sets of colours. Light, dark or auto is chosen beside it. */
export function buildThemePicker(select) {
  select.innerHTML = GROUPS.map((g) => `<optgroup label="${esc(g.label)}">${g.families.map((f) => `<option value="${esc(f.id)}">${esc(f.label)}</option>`).join('')}</optgroup>`).join('');
  return THEMES.length;
}
