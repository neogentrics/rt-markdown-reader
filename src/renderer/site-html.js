// A document as a page of a published website (3.17). The Markdown engine makes the HTML; this makes it fit for a site:
// links and pictures point to the right places in the site, anything that could run is taken out and counted, diagrams are
// drawn as fixed pictures, and each thing that could not be done is written down for the report. The same code runs in the
// window and in the tests (under jsdom), so what the tests prove is what the app does.
import createDOMPurify from 'dompurify';
import { resolveWiki } from '../main/notes-core.js';
import { relHref, resolveInside, dirOf, stemOf, DOC_EXT, PICTURE_EXT } from '../main/site-core.js';
import { slugify } from './markdown.js';
import { diagramLook, drawDiagrams } from './site-diagrams.js';

const BASE = 'https://rt.invalid/r/';               // documents are rendered as if they sat here, so a link out of the folder is easy to see
const WEB = /^(?:https?:)?\/\//i;
const MAX_TEXT = 20000;                             // of a page's plain text, for search

// What may be on a page. The first clean-up (in the Markdown engine) is for the window; this one is for a public page.
const SITE_PURIFY = {
  USE_PROFILES: { html: true, svg: true, svgFilters: true, mathMl: true },
  ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto|tel):|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i,
  ADD_TAGS: ['semantics', 'annotation'],
  FORBID_TAGS: ['script', 'iframe', 'frame', 'frameset', 'object', 'embed', 'base', 'meta', 'link', 'form', 'button', 'textarea', 'select', 'input', 'style', 'foreignObject', 'use', 'audio', 'video', 'source', 'track', 'picture', 'dialog'],
  FORBID_ATTR: ['autofocus', 'formaction', 'srcset', 'ping', 'poster'],
  ALLOW_DATA_ATTR: true,
};
// A checkbox in a task list is the one input that stays: a page can't change it.
const KEEP_CHECKBOX = { ...SITE_PURIFY, FORBID_TAGS: SITE_PURIFY.FORBID_TAGS.filter((t) => t !== 'input'), ADD_ATTR: ['checked', 'disabled', 'type'] };

const SVG_PURIFY = { USE_PROFILES: { svg: true, svgFilters: true }, FORBID_TAGS: ['script', 'foreignObject', 'a', 'image', 'use', 'iframe', 'object', 'embed'], FORBID_ATTR: ['href', 'xlink:href'] };

const decode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

/**
 * @param {object} o
 * @param {(markdown: string, opts: object) => { html: string, removed?: number, lang?: string, dir?: string }} o.render  the Markdown engine
 * @param {Window} o.window
 * @param {() => Promise<any>} [o.loadMermaid]  gives Mermaid, only when a page has a diagram
 * @returns {{ begin: Function, page: Function, svg: Function, end: Function }}
 */
export function createSiteHost({ render, window, loadMermaid = null }) {
  const purify = createDOMPurify(window);
  const doc = window.document;
  let plan = null;
  let look = null;
  let mermaid = null;
  let pageSeq = 0;

  const index = (list) => {
    const exact = new Map();
    const lower = new Map();
    for (const item of list) {
      exact.set(item.rel, item);
      const k = item.rel.toLowerCase();
      lower.set(k, lower.has(k) ? null : item);          // two names that differ only in capitals: don't guess
    }
    return (rel) => exact.get(rel) || lower.get(rel.toLowerCase()) || null;
  };

  function begin(p) {
    plan = p;
    pageSeq = 0;
    plan.pageAt = index(p.pages);
    plan.pictureAt = index(p.pictures);
    plan.byStem = new Map();
    for (const pg of p.pages) {
      const stem = stemOf(pg.rel.split('/').pop()).toLowerCase();
      if (!plan.byStem.has(stem)) plan.byStem.set(stem, []);
      plan.byStem.get(stem).push({ path: pg.rel, rel: pg.rel });
    }
    look = diagramLook(p.theme?.swatch, p.theme?.tone);
    return true;
  }

  /** The page a [[wiki link]] in `from` means, as a path from this document, or a mark that there is none. */
  function wikiFor(from) {
    return (w) => {
      const last = w.name.replace(/\\/g, '/').split('/').pop().replace(/\.(md|markdown|mdown|mkd|mkdn|mdwn|mdx|txt)$/i, '').toLowerCase();
      const candidates = w.name ? plan.byStem.get(last) || [] : [];
      const target = !w.name ? from : candidates.length ? resolveWiki(w.name, candidates, from) : null;
      if (!target) return { href: '', missing: true };
      return { href: relHref(from, target, w.heading ? slugify(w.heading) : ''), missing: false };
    };
  }

  /** A link in a document, as an address in the site. `null` if it goes nowhere (and why, for the report). */
  function linkTo(from, out, href, refs) {
    const hashAt = href.indexOf('#');
    const hash = hashAt >= 0 ? href.slice(hashAt) : '';
    const pathPart = (hashAt >= 0 ? href.slice(0, hashAt) : href).replace(/\?.*$/, '');
    if (!pathPart) return { href: hash || '#' };
    const rel = resolveInside(from, pathPart);
    if (rel == null) return { why: 'is outside the folder, so it was not followed' };
    if (DOC_EXT.test(rel)) {
      const page = plan.pageAt(rel);
      if (!page) return { why: 'is not in the website' };
      refs.add(page.out);
      return { href: relHref(out, page.out) + hash };
    }
    if (PICTURE_EXT.test(rel)) {
      const pic = plan.pictureAt(rel);
      if (!pic) return { why: 'is not in the website' };
      refs.add(pic.out);
      return { href: relHref(out, pic.out), picture: pic.rel };
    }
    return { why: 'is a file the website does not carry' };
  }

  async function page({ rel, out, text }) {
    const baseDir = dirOf(rel);
    const baseUrl = `${BASE}${baseDir ? `${baseDir.split('/').map(encodeURIComponent).join('/')}/` : ''}`;
    const rendered = render(text, { baseUrl, wiki: wikiFor(rel) });
    let removed = rendered.removed || 0;
    const report = [];
    const refs = new Set();
    const pictures = new Set();
    let external = 0;

    const cleaned = purify.sanitize(rendered.html, KEEP_CHECKBOX);
    removed += purify.removed ? purify.removed.length : 0;
    const box = doc.createElement('template');           // a template's contents are inert: nothing loads and nothing runs
    box.innerHTML = cleaned;
    const root = box.content;

    root.querySelectorAll('.doc-meta').forEach((el) => el.remove());

    // Links.
    for (const a of [...root.querySelectorAll('a')]) {
      const href = (a.getAttribute('href') || '').trim();
      const isWiki = a.classList.contains('wikilink');
      const words = () => a.replaceWith(...a.childNodes);
      if (a.classList.contains('wikilink-missing') || (isWiki && !href)) {
        report.push({ type: 'link', target: `[[${a.getAttribute('data-wiki') || a.textContent}]]`, note: 'goes nowhere' });
        a.classList.remove('wikilink-missing');
        const span = doc.createElement('span');
        span.className = 'wikilink-missing';
        span.append(...a.childNodes);
        a.replaceWith(span);
        continue;
      }
      if (!href) continue;
      if (href.startsWith('#')) { a.setAttribute('href', href); continue; }
      if (WEB.test(href)) { a.setAttribute('href', href.startsWith('//') ? `https:${href}` : href); a.setAttribute('rel', 'noopener noreferrer'); continue; }
      if (/^(mailto|tel):/i.test(href)) continue;
      if (/^[a-z][a-z0-9+.-]*:/i.test(href) || /^[a-z]:[\\/]/i.test(href)) {      // javascript:, data:, file:, a drive: the page can't use these
        removed += 1;
        report.push({ type: 'link', target: href.slice(0, 80), note: 'was not safe to keep, so only its words are kept' });
        words();
        continue;
      }
      const res = linkTo(rel, out, href, refs);
      if (res.href == null) {
        report.push({ type: 'link', target: href.slice(0, 120), note: res.why });
        words();
        continue;
      }
      if (res.picture) pictures.add(res.picture);
      a.setAttribute('href', res.href);
    }

    // Pictures.
    for (const img of [...root.querySelectorAll('img')]) {
      const src = (img.getAttribute('src') || '').trim();
      const alt = img.getAttribute('alt') ?? '';
      const stand = (note) => {
        report.push({ type: 'picture', target: src.replace(/^https:\/\/rt\.invalid\/(?:r\/)?/, '').slice(0, 120), note });
        const span = doc.createElement('span');
        span.className = 'missing-picture';
        span.textContent = alt ? `[${alt}]` : '[picture]';
        img.replaceWith(span);
      };
      for (const at of ['srcset', 'sizes', 'ping']) img.removeAttribute(at);
      if (!src) { stand('has no address'); continue; }
      if (/^data:image\/(png|jpe?g|gif|webp|avif|bmp|svg\+xml)[;,]/i.test(src)) continue;
      if (!src.startsWith(BASE) && !src.startsWith('https://rt.invalid/') && WEB.test(src)) { external += 1; if (src.startsWith('//')) img.setAttribute('src', `https:${src}`); img.setAttribute('loading', 'lazy'); continue; }
      if (!src.startsWith(BASE)) { stand('is outside the folder, so it was not followed'); continue; }
      const rel2 = decode(src.slice(BASE.length).replace(/[?#].*$/, ''));
      const pic = rel2 && !rel2.split('/').includes('..') ? plan.pictureAt(rel2) : null;
      if (!pic) { stand(PICTURE_EXT.test(rel2) ? 'was not found, or is left out of the website' : 'is not a kind of picture a website carries'); continue; }
      pictures.add(pic.rel);
      refs.add(pic.out);
      img.setAttribute('src', relHref(out, pic.out));
      img.setAttribute('loading', 'lazy');
    }

    root.querySelectorAll('[data-line]').forEach((el) => el.removeAttribute('data-line'));     // where each block sat in the Markdown: of use only in the window
    // Anything else that could reach out or hold a script.
    root.querySelectorAll('[style]').forEach((el) => {
      if (/url\s*\(|@import|expression\s*\(|behavior\s*:|-moz-binding/i.test(el.getAttribute('style'))) { el.removeAttribute('style'); removed += 1; }
    });
    root.querySelectorAll('input').forEach((el) => {
      if (el.getAttribute('type') !== 'checkbox') { el.remove(); removed += 1; } else el.setAttribute('disabled', '');
    });

    const math = !!root.querySelector('.katex');
    root.querySelectorAll('.header-anchor').forEach((el) => el.remove());

    const headings = [...root.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((h) => ({ level: Number(h.tagName[1]), id: h.getAttribute('id') || '', text: h.textContent.trim().slice(0, 200) }));
    const first = root.firstElementChild;
    const startsWithHeading = first?.tagName === 'H1';

    // The words, for search. Maths is its own words twice over (the drawing and its source), so only one is counted.
    const plain = doc.createElement('template');
    plain.innerHTML = box.innerHTML;
    plain.content.querySelectorAll('.katex-mathml, pre.mermaid-src, script, style').forEach((el) => el.remove());
    const words = plain.content.textContent.replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);

    // Diagrams: drawn now, in the site's look, and left as fixed pictures.
    let diagrams = 0;
    let diagramsFailed = 0;
    const blocks = [...root.querySelectorAll('pre.mermaid-src')];
    if (blocks.length) {
      if (!mermaid && loadMermaid) { try { mermaid = await loadMermaid(); } catch { mermaid = null; } }
      const drawn = mermaid
        ? await drawDiagrams(mermaid, purify, blocks.map((b) => b.textContent), look, `d${++pageSeq}`)
        : blocks.map(() => ({ error: 'the diagram engine is not available' }));
      blocks.forEach((block, i) => {
        const res = drawn[i];
        if (res.svg) {
          diagrams += 1;
          const fig = doc.createElement('template');
          fig.innerHTML = `<figure class="diagram" role="img">${res.svg}</figure>`;
          fig.content.firstElementChild.setAttribute('aria-label', 'Diagram');      // text on the published page, not on a screen of the app
          block.replaceWith(fig.content);
        } else {
          diagramsFailed += 1;
          report.push({ type: 'diagram', target: '', note: `could not be drawn (${res.error}); its code is shown instead` });
          const pre = doc.createElement('pre');
          const code = doc.createElement('code');
          code.className = 'language-mermaid';
          code.textContent = block.textContent;
          pre.appendChild(code);
          block.replaceWith(pre);
        }
      });
    }

    return {
      html: box.innerHTML.trim(), headings, text: words, report, removed, external, math, diagrams, diagramsFailed,
      pictures: [...pictures], refs: [...refs], lang: rendered.lang || '', dir: rendered.dir || '', startsWithHeading,
    };
  }

  /** A drawing (.svg) made safe to publish, or null. An SVG opened on its own can run scripts, so this is strict. */
  function svg(text) {
    let clean;
    try { clean = purify.sanitize(String(text), SVG_PURIFY); } catch { return null; }
    if (!/<svg[\s>]/i.test(clean)) return null;
    if (/@import|url\(\s*['"]?\s*(?:https?:)?\/\//i.test(clean)) return null;        // a drawing that fetches from the web is left out
    return /<svg[^>]*\sxmlns=/i.test(clean) ? clean : clean.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }

  return { begin, page, svg: async (t) => svg(t), end: async () => { plan = null; } };
}

export { SITE_PURIFY };
