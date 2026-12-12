'use strict';
// Folders for testing a published website (3.17): a hostile one, a huge one, and ways to check what came out.
// Shared by the unit tests (test/site.test.mjs) and the window test (test/e2e/site.e2e.cjs).
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const win = process.platform === 'win32';
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000001e221bc330000000049454e44ae426082', 'hex');

/** Every canary: a string that sits in something that must never reach the site. After a build none of these may be found. */
const CANARIES = {
  locked: 'CANARY-LOCKED-7f3a',
  hiddenFile: 'CANARY-HIDDEN-FILE-2c91',
  hiddenFolder: 'CANARY-HIDDEN-FOLDER-5d08',
  git: 'CANARY-GIT-CONFIG-91ab',
  ignoredFolder: 'CANARY-IGNORED-FOLDER-44e0',
  ignoredFile: 'CANARY-IGNORED-FILE-b3c7',
  publishIgnored: 'CANARY-PUBLISHIGNORE-6f12',
  nodeModules: 'CANARY-NODE-MODULES-0ad5',
  draft: 'CANARY-DRAFT-e871',
  tooBig: 'CANARY-TOO-BIG-DOC-3b3b',
  tooDeep: 'CANARY-TOO-DEEP-a9d4',
  outside: 'CANARY-OUTSIDE-FOLDER-1177',
  outsideLink: 'CANARY-SYMLINK-TARGET-80c2',
  ignoredPicture: 'CANARY-IGNORED-PICTURE-c4c4',
};

const put = (root, rel, data) => {
  const file = path.join(root, ...rel.split('/'));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
  return file;
};

/**
 * The hostile folder. Most of it is made here, at test time, because some of these names can't be kept in a Git checkout on
 * Windows (and a few can't exist on Windows at all: those are made only where they can be).
 * @param {string} root  an empty folder (the test makes it)
 * @param {{ outside?: string }} o  a place outside `root`, for the links that try to reach it
 */
function makeHostile(root, { outside = path.join(path.dirname(root), 'outside') } = {}) {
  fs.mkdirSync(outside, { recursive: true });
  put(outside, 'outside.png', Buffer.concat([PNG, Buffer.from(CANARIES.outside)]));
  put(outside, 'secret.md', `# Secret\n${CANARIES.outside}\n`);

  put(root, 'README.md', `---\ntitle: "</title><script>alert('title')</script>"\ndescription: "</head><script>alert('desc')</script>"\ntags: [safe, "<script>alert(1)</script>"]\n---\n# Home </title><script>alert('h')</script>\n\nWelcome. [[Notes]] [[Notes#Second part]] [[Missing page]] [[locked-note]] [[.secret]] [[draft-page]]\n\n![outside](../outside/outside.png) ![drive](C:\\Windows\\win.ini) ![file](file:///C:/Windows/win.ini) ![up](../../outside.png)\n\n[js](javascript:alert(1)) [data](data:text/html,<script>alert(1)</script>) [vb](vbscript:msgbox(1)) [out](../outside/secret.md) [drive](C:\\Windows\\win.ini)\n\n<script>alert(1)</script>\n<img src=x onerror="alert(1)">\n<iframe src="https://evil.example"></iframe>\n<object data="x.swf"></object><embed src="x.swf">\n<form action="https://evil.example"><input name="x"><button>go</button></form>\n<svg onload="alert(1)"><circle r="3" onclick="alert(2)"></circle></svg>\n<a href="x" onclick="alert(1)">click</a>\n<div style="background:url(https://evil.example/track.gif)">tracked</div>\n<style>@import url(https://evil.example/x.css); body { display: none }</style>\n<video src="movie.mp4" controls></video>\n<img src="https://tracker.example/pixel.gif" alt="remote">\n`);
  put(root, 'Notes.md', `# Notes\n\nFirst.\n\n## Second part\n\nSecond. [[Notes]] [[Notes#Second part]] [self](Notes.md) [home](README.md)\n\n[[README]]\n`);
  put(root, 'notes/Notes.md', '# Other notes\n\n[[README]] [up](../README.md#home) [[Notes]]\n');
  put(root, 'diagrams.md', '# Diagrams\n\n```mermaid\ngraph LR\n A --> B\n```\n\n```mermaid\ngraph LR\n bad diagram here ---\n```\n\n```mermaid\ngraph LR\n A["<script>alert(1)</script> label"] --> B\n```\n');
  put(root, 'maths.md', '# Maths\n\n$$\\frac{a}{b}$$ and $x^2$ and a `code` block\n\n```js\nconst x = 1 < 2 && "</script>";\n```\n');

  // Pictures and where they live.
  put(root, 'images/ok.png', PNG);
  put(root, 'images/x onerror=alert(1).png', PNG);
  put(root, "images/it's \"quoted\" <b>.png".replace(/["<>]/g, win ? '' : '_'), PNG);
  put(root, 'images/evil.svg', '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(2)</script><circle r="4" onclick="alert(3)"/><foreignObject><div>x</div></foreignObject><a href="javascript:alert(4)"><rect width="3" height="3"/></a></svg>');
  put(root, 'images/fetch.svg', '<svg xmlns="http://www.w3.org/2000/svg"><style>@import url(https://evil.example/a.css);</style><rect width="3" height="3"/></svg>');
  put(root, 'images/pic.PNG', PNG);
  put(root, 'pictures.md', '# Pictures\n\n![ok](images/ok.png) ![weird](<images/x onerror=alert(1).png>) ![evil](images/evil.svg) ![fetch](images/fetch.svg) ![caps](images/pic.png) ![ignored](private/hidden-picture.png) ![missing](images/none.png)\n');

  // Names that could cause trouble.
  put(root, 'Spaces in name.md', '# Spaces\n');
  put(root, 'Ünïcode — dash.md', '# Unicode\n');
  put(root, 'emoji 🎉 party.md', '# Party\n');
  put(root, 'مرحبا.md', '# عربي\n\nنص عربي.\n');
  put(root, `${'long'.repeat(60)}.md`, '# Long\n');
  put(root, 'My Page.md', '# My page one\n');
  put(root, 'my-page.md', '# My page two\n');
  put(root, 'a.b.c.md', '# Dots\n');
  put(root, '404.md', '# Four oh four\n');
  put(root, 'all-pages.md', '# All pages\n');
  put(root, 'assets/Doc.md', '# In a folder called assets\n');
  put(root, 'tags/Doc.md', '# In a folder called tags\n');
  put(root, 'My Folder/Sub Folder/Deep.md', '# Deep\n');
  put(root, 'loop-a.md', '# A\n[[loop-b]] [[loop-a]]\n');
  put(root, 'loop-b.md', '# B\n[[loop-a]]\n');
  if (!win) {
    put(root, 'Same.md', '# Same one\n');      // two names that differ only in capitals can't both exist on Windows
    put(root, 'same.md', '# Same two\n');
    put(root, 'CON.md', '# Con\n');
    put(root, 'aux.md', '# Aux\n');
    put(root, 'trailing-dot.', '# no\n');
    put(root, 'NUL.txt.md', '# Nul\n');
    put(root, 'back\\slash.md', '# Backslash\n');
  }

  // Everything that must stay out.
  put(root, 'locked.mdlock', `${CANARIES.locked}\nnot a real lock file`);
  put(root, '.secret.md', `# Hidden\n${CANARIES.hiddenFile}\n`);
  put(root, '.hidden-dir/page.md', `# Hidden folder\n${CANARIES.hiddenFolder}\n`);
  put(root, '.git/config', `[core]\n${CANARIES.git}\n`);
  put(root, '.git/notes.md', `# git\n${CANARIES.git}\n`);
  put(root, 'node_modules/pkg/readme.md', `# pkg\n${CANARIES.nodeModules}\n`);
  put(root, 'build-private/page.md', `# Private build\n${CANARIES.ignoredFolder}\n`);
  put(root, 'ignored-file.md', `# Ignored\n${CANARIES.ignoredFile}\n`);
  put(root, 'private/hidden-picture.png', Buffer.concat([PNG, Buffer.from(CANARIES.ignoredPicture)]));
  put(root, 'private/also.md', `# Also private\n${CANARIES.publishIgnored}\n`);
  put(root, 'private/keep.md', '# Kept by a rule\n');
  put(root, 'draft-page.md', `---\ndraft: true\n---\n# Draft\n${CANARIES.draft}\n`);
  put(root, 'not-published.md', `---\npublish: false\n---\n# Not published\n${CANARIES.draft}\n`);
  put(root, '.gitignore', 'build-private/\nignored-file.md\n*.log\n');
  put(root, '.publishignore', 'private/*\n!private/keep.md\n');
  put(root, 'deep/sub/.gitignore', '*.tmp.md\n!keep.tmp.md\n');
  put(root, 'deep/sub/x.tmp.md', `# tmp\n${CANARIES.ignoredFile}\n`);
  put(root, 'deep/sub/keep.tmp.md', '# kept tmp\n');
  put(root, 'big/huge.md', `# Huge\n${CANARIES.tooBig}\n${'x'.repeat(10 * 1024 * 1024 + 10)}\n`);
  put(root, 'big/huge.png', Buffer.concat([PNG, Buffer.alloc(25 * 1024 * 1024 + 10)]));
  let deep = 'l1';
  for (let i = 2; i <= 11; i++) deep += `/l${i}`;
  put(root, `${deep}/too-deep.md`, `# Too deep\n${CANARIES.tooDeep}\n`);
  put(root, 'l1/ok.md', '# Level one\n');
  try { fs.symlinkSync(outside, path.join(root, 'linked-outside'), 'dir'); } catch { /* a link needs rights on Windows: that case is only tested where it can be made */ }
  try { fs.symlinkSync(path.join(outside, 'outside.png'), path.join(root, 'images', 'link.png'), 'file'); } catch { /* same */ }
  return { outside };
}

/** A folder of `n` small documents in nested folders, with a heading, a link and a code block each, and some pictures. */
function makeHuge(root, n = 5000, pictures = 500) {
  const per = 25;
  for (let i = 0; i < n; i++) {
    const dir = `section-${String(Math.floor(i / per / 10)).padStart(2, '0')}/part-${String(Math.floor(i / per) % 10)}`;
    put(root, `${dir}/doc-${String(i).padStart(5, '0')}.md`, `# Document ${i}\n\nA paragraph with [a link](doc-${String((i + 1) % per + Math.floor(i / per) * per).padStart(5, '0')}.md) and a [[doc-${String(i).padStart(5, '0')}]] note.\n\n\`\`\`js\nconst n = ${i};\n\`\`\`\n${i < pictures ? `\n![p](pic-${i}.png)\n` : ''}`);
    if (i < pictures) put(root, `${dir}/pic-${i}.png`, PNG);
  }
  return n;
}

/** What is in a folder: every file's size and hash, so before and after can be compared. */
function snapshot(root) {
  const out = new Map();
  const walk = (dir, rel) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, e.name);
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isSymbolicLink()) { out.set(r, `link:${fs.readlinkSync(abs)}`); continue; }
      if (e.isDirectory()) { out.set(`${r}/`, 'dir'); walk(abs, r); continue; }
      const st = fs.statSync(abs);
      out.set(r, `${st.size}:${Math.round(st.mtimeMs)}:${crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex')}`);
    }
  };
  walk(root, '');
  return out;
}

/** Every file of a built site, with its text if it is text. */
function readSite(out) {
  const files = new Map();
  const walk = (dir, rel) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, e.name);
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(abs, r); else files.set(r, fs.readFileSync(abs));
    }
  };
  walk(out, '');
  return files;
}

/** Every local address in a page's links and pictures, as a path from the site's top. */
function localRefs(pagePath, html) {
  const refs = [];
  for (const m of html.matchAll(/\b(?:href|src)="([^"]*)"/g)) {
    const v = m[1].replace(/&amp;/g, '&');
    if (!v || v.startsWith('#') || /^[a-z][a-z0-9+.-]*:/i.test(v) || v.startsWith('//')) continue;
    const parts = path.posix.dirname(pagePath).split('/').filter((s) => s && s !== '.');
    for (const seg of v.replace(/[?#].*$/, '').split('/')) {
      if (seg === '..') parts.pop(); else if (seg && seg !== '.') parts.push(decodeURIComponent(seg));
    }
    refs.push(parts.join('/'));
  }
  return refs;
}

module.exports = { CANARIES, PNG, makeHostile, makeHuge, snapshot, readSite, localRefs, put };
