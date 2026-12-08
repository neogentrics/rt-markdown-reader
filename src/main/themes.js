'use strict';
// The themes the app offers: read from the list that comes with the shared theme (recon-theme's themes.json), never written out
// here, so a theme added to the shared set appears without a change to this file. Used by the settings, the Theme menu, the
// theme picker and Preferences, and by exports (which only need to know whether a theme is dark).
const LIST = require('../renderer/shared/theme/themes.json');

const THEMES = LIST.themes;
const byId = new Map(THEMES.map((t) => [t.id, t]));
const byAlias = new Map(THEMES.flatMap((t) => (t.aliases || []).map((a) => [a, t.id])));
const GROUPS = LIST.groups.map((g) => ({ ...g, themes: THEMES.filter((t) => t.group === g.id) })).filter((g) => g.themes.length);
const DEFAULT_THEME = 'light';

// The ten the app always had keep the names they have always had in its menus.
const OLD_LABELS = { light: 'Paper (light)', dark: 'Night (dark)', forest: 'Forest (dark)', dusk: 'Dusk (dark)' };
const labelOf = (t) => OLD_LABELS[t.id] || t.label;

/** A saved theme name as the theme's id (an older or other name for it is moved), or null if there is no such theme. */
function resolve(name) {
  if (typeof name !== 'string') return null;
  if (byId.has(name)) return name;
  return byAlias.get(name) || null;
}
const toneOf = (id) => (byId.get(resolve(id) || id)?.tone === 'dark' ? 'dark' : 'light');

/** The colour of the window before the page has painted: the theme's desk. Light or dark for anything else (an add-on's theme). */
const deskOf = (id) => byId.get(resolve(id) || '')?.swatch.desk || (id === 'dark' ? byId.get('dark').swatch.desk : byId.get(DEFAULT_THEME).swatch.desk);

module.exports = { THEMES, GROUPS, DEFAULT_THEME, labelOf, resolve, toneOf, deskOf, byId };
