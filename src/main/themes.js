'use strict';
// The themes the app offers: read from the list that comes with the shared theme (recon-theme's themes.json), never written out
// here, so a theme added to the shared set appears without a change to this file. Used by the settings, the Theme menu, the
// theme picker and Preferences, and by exports (which only need to know whether a theme is dark).
const LIST = require('../renderer/shared/theme/themes.json');

const THEMES = LIST.themes;
const byId = new Map(THEMES.map((t) => [t.id, t]));
const byAlias = new Map(THEMES.flatMap((t) => (t.aliases || []).map((a) => [a, t.id])));
const FAMILIES = LIST.families;            // one set of colours, with a light theme and a dark one
const GROUPS = LIST.groups.map((g) => ({
  ...g, themes: THEMES.filter((t) => t.group === g.id), families: FAMILIES.filter((f) => f.group === g.id),
})).filter((g) => g.themes.length);
const DEFAULT_THEME = 'light';

const labelOf = (t) => t.label;

/** A saved theme name as the theme's id (an older or other name for it is moved), or null if there is no such theme. */
function resolve(name) {
  if (typeof name !== 'string') return null;
  if (byId.has(name)) return name;
  return byAlias.get(name) || null;
}
const toneOf = (id) => (byId.get(resolve(id) || id)?.tone === 'dark' ? 'dark' : 'light');

/** The family a theme belongs to, or null (an add-on's theme, or an unknown name). */
const familyOf = (id) => FAMILIES.find((f) => f.id === byId.get(resolve(id) || '')?.family) || null;
/** The theme of the same colours, light or dark. Anything that has no family stays as it is. */
const inTone = (id, tone) => familyOf(id)?.[tone === 'dark' ? 'dark' : 'light'] || id;

/** For a saved theme that a later version of the shared theme took out: its old name and the colours that replace it. */
function replaced(saved) {
  const now = THEMES.find((t) => t.replaces?.includes(saved));
  if (!now) return null;
  return { from: saved.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' '), to: familyOf(now.id).label };
}

/** The colour of the window before the page has painted: the theme's desk. Light or dark for anything else (an add-on's theme). */
const deskOf = (id) => byId.get(resolve(id) || '')?.swatch.desk || (id === 'dark' ? byId.get('dark').swatch.desk : byId.get(DEFAULT_THEME).swatch.desk);

module.exports = { THEMES, FAMILIES, GROUPS, DEFAULT_THEME, labelOf, resolve, toneOf, deskOf, familyOf, inTone, replaced, byId };
