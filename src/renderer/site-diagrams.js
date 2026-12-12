// Diagrams for a published website (3.17). A diagram is drawn when the site is made and saved as a fixed picture (SVG), so a
// reader's browser needs no script to see it. The picture is drawn in the look of the site's theme, which is not always the
// theme of the window, and it is cleaned before it is saved, like everything else on the site.

const LIGHT = { text: '#1f2430', line: '#5b6475', fill: '#eef1fb', border: '#5b6fb5', note: '#fff5cc' };
const DARK = { text: '#e6e9ef', line: '#8892a6', fill: '#1f2638', border: '#5b6fb5', note: '#3a3320' };

/** Mermaid's settings for a theme: its tone (light or dark) and the colours on its swatch (desk, page, accent). */
export function diagramLook(swatch = {}, tone = 'light') {
  const dark = tone === 'dark';
  const base = dark ? DARK : LIGHT;
  const page = swatch.page || (dark ? '#171a21' : '#ffffff');
  const accent = swatch.accent || base.border;
  return {
    startOnLoad: false,
    securityLevel: 'strict',
    fontFamily: 'sans-serif',
    // Labels are drawn as plain SVG text, not as HTML inside the picture: HTML in a picture can't be cleaned safely.
    htmlLabels: false,
    flowchart: { htmlLabels: false },
    theme: 'base',
    themeVariables: {
      darkMode: dark, background: page, primaryColor: base.fill, primaryTextColor: base.text, primaryBorderColor: accent,
      secondaryColor: base.fill, tertiaryColor: page, lineColor: base.line, textColor: base.text,
      edgeLabelBackground: page, actorBkg: base.fill, actorBorder: accent, actorTextColor: base.text,
      signalColor: base.line, signalTextColor: base.text, noteBkgColor: base.note, noteTextColor: base.text,
    },
  };
}

const PURIFY_SVG = { USE_PROFILES: { svg: true, svgFilters: true }, FORBID_TAGS: ['script', 'foreignObject', 'a', 'image', 'use'], FORBID_ATTR: ['href', 'xlink:href'] };

/**
 * Draw each diagram source as a clean SVG string.
 * @returns {Promise<Array<{ svg: string } | { error: string }>>} one entry per source, in order. A diagram that can't be drawn
 *   is an error, never a half picture; the page keeps its code and the report says so.
 */
export async function drawDiagrams(mermaid, purify, sources, look, prefix = 'dg') {
  mermaid.initialize(look);
  const out = [];
  let n = 0;
  for (const source of sources) {
    try {
      const { svg } = await mermaid.render(`${prefix}-${++n}`, source);
      const clean = purify.sanitize(svg, PURIFY_SVG);
      if (!/<svg[\s>]/.test(clean)) throw new Error('nothing was drawn');
      out.push({ svg: clean });
    } catch (err) {
      out.push({ error: String(err?.message || err).split('\n')[0] });
    }
  }
  return out;
}
