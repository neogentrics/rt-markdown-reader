# Third-party notices

RT Markdown Reader is proprietary software (see [LICENSE](LICENSE)), but it is built on the following
open-source components, each used under its own license. Full license texts ship inside the
application (`resources/app.asar/dist/app.js.LEGAL.txt` and the Electron `LICENSES.chromium.html`).

| Component | Version | License | Homepage |
|---|---|---|---|
| electron | 45.2.1 | MIT | https://github.com/electron/electron |
| markdown-it | 15.0.3 | MIT | https://github.com/markdown-it/markdown-it |
| markdown-it-anchor | 10.0.0 | Unlicense | https://github.com/valeriangalliat/markdown-it-anchor |
| markdown-it-footnote | 4.0.0 | MIT | https://github.com/markdown-it/markdown-it-footnote |
| markdown-it-task-lists | 2.1.1 | ISC | https://github.com/revin/markdown-it-task-lists#readme |
| markdown-it-emoji | 3.1.0 | MIT | https://github.com/markdown-it/markdown-it-emoji |
| markdown-it-deflist | 4.0.0 | MIT | https://github.com/markdown-it/markdown-it-deflist |
| markdown-it-mark | 4.0.0 | MIT | https://github.com/markdown-it/markdown-it-mark |
| markdown-it-sub | 2.0.0 | MIT | https://github.com/markdown-it/markdown-it-sub |
| markdown-it-sup | 2.0.0 | MIT | https://github.com/markdown-it/markdown-it-sup |
| markdown-it-github-alerts | 1.0.1 | MIT | https://github.com/antfu/markdown-it-github-alerts#readme |
| markdown-it-front-matter | 0.2.4 | MIT | https://github.com/ParkSB/markdown-it-front-matter |
| markdown-it-texmath | 1.0.0 | MIT | https://github.com/goessner/markdown-it-texmath |
| katex | 0.19.1 | MIT | https://katex.org |
| highlight.js | 11.12.0 | BSD-3-Clause | https://highlightjs.org/ |
| mermaid | 12.2.0 | MIT | https://github.com/mermaid-js/mermaid |
| dompurify | 3.5.2 | (MPL-2.0 OR Apache-2.0) | https://github.com/cure53/DOMPurify |
| js-yaml | 5.5.0 | MIT | https://github.com/nodeca/js-yaml |
| electron-updater | 6.8.11 | MIT | https://github.com/electron-userland/electron-builder |
| CodeMirror 6 (`codemirror`, `@codemirror/*`, `@lezer/*`) | 6.x | MIT | https://codemirror.net |
| diff (jsdiff) | 9.0.0 | BSD-3-Clause | https://github.com/kpdecker/jsdiff |
| pdf-lib (with `@pdf-lib/standard-fonts`, `@pdf-lib/upng`, `pako`) | 1.17.1 | MIT (pako: MIT AND Zlib) | https://pdf-lib.js.org |
| SCOWL word lists (through `wordlist-english`, MIT; the lists keep their own notices, below) | 1.2.1 | Permissive (see below) | http://wordlist.aspell.net/ |
| docx | 9.15.1 | MIT | https://docx.js.org |
| fflate | 0.8.3 | MIT | https://github.com/101arrowz/fflate |
| ignore | 7.0.17 | MIT | https://github.com/kaelzhang/node-ignore |
| tslib | 2.9.1 | 0BSD | https://www.typescriptlang.org/ |
| nanoid | 6.0.2 | MIT | https://github.com/ai/nanoid |
| Pyodide (CPython for WebAssembly, with the Python standard library) | 314.0.7 | MPL-2.0 (Python: PSF License) | https://pyodide.org |
| @anthropic-ai/sdk | 1.3.0 | Apache-2.0 | https://github.com/anthropics/anthropic-sdk-typescript |
| turndown (with `@joplin/turndown-plugin-gfm` and `@mixmark-io/domino`) | 7.2.4 | MIT (domino: BSD-2-Clause) | https://github.com/mixmark-io/turndown |
| mammoth (with `jszip`, `bluebird`, `lop`, `option`, `dingbat-to-unicode`, `underscore`, `xmlbuilder`, `@xmldom/xmldom`, `base64-js`) | 1.13.0 | BSD-2-Clause (jszip: MIT, chosen from MIT OR GPL-3.0-or-later; the others MIT or BSD-2-Clause) | https://github.com/mwilliamson/mammoth.js |
| Markdig (File Explorer preview, with System.Memory, System.Buffers and related .NET packages) | 1.5.1 | BSD-2-Clause (.NET packages: MIT) | https://github.com/xoofx/markdig |
| ONNX Runtime Web (natural voices, with `onnxruntime-common`, `flatbuffers`, `guid-typescript`, `long`, `protobufjs`) | 1.31.1 | MIT (flatbuffers, long: Apache-2.0; protobufjs: BSD-3-Clause; guid-typescript: ISC) | https://onnxruntime.ai |
| Supertonic sample code (text preparation and inference, adapted in `src/main/core/read-aloud/voice-text.js` and `src/main/core/read-aloud/supertonic.js`) | revision `aafc6e3` | MIT, © Supertone Inc. | https://github.com/supertone-inc/supertonic |

Pyodide is shipped unmodified in `resources/app.asar/dist/sandbox/pyodide/`; its source is available
from the Pyodide project under the Mozilla Public License 2.0.

The PDF and Word export libraries, the Word import libraries and the Anthropic SDK are bundled into `resources/app.asar/dist/export-tools.cjs`; their
license texts are in `export-tools.cjs.LEGAL.txt` next to it.

ONNX Runtime Web is bundled into `resources/app.asar/dist/voice-worker.cjs` (license texts in
`voice-worker.cjs.LEGAL.txt`), with its WebAssembly engine in `dist/voice/`.

**The MP3 encoder is covered by the GNU LGPL, version 3.** MP3 export uses [lamejs](https://github.com/zhuker/lamejs),
a JavaScript port of the LAME encoder. It is kept as one unmodified file, `resources/app.asar.unpacked/dist/lame.min.js`
in an installed copy, which you may replace with your own build. Its source and license are at the link above.

**The smart search model is not part of the application.** multilingual-e5-small by Liang Wang et al. (MIT license), in the ONNX
form published as [Xenova/multilingual-e5-small](https://huggingface.co/Xenova/multilingual-e5-small) (revision `761b726`), is downloaded
only if the reader turns on Search by meaning.

**The dictation model is not part of the application.** Whisper by OpenAI (MIT license), in the ONNX form
published by the ONNX Community, is downloaded by the reader when they first use dictation.

**The natural-voice model is not part of the application.** Supertonic 3 by Supertone Inc. is downloaded
by the reader, from Supertone's published repository
([supertone-oss-archive/supertonic-3](https://huggingface.co/supertone-oss-archive/supertonic-3), revision
`aafc6e32416a594460b32413efc49d7fe4ce6d46`), only after they agree, and is used under its own license, the
[BigScience OpenRAIL-M License](https://huggingface.co/supertone-oss-archive/supertonic-3/blob/aafc6e32416a594460b32413efc49d7fe4ce6d46/LICENSE),
including its use restrictions (Attachment A). A copy of that license is downloaded with the model.

Flashcard scheduling is based on Algorithm SM-2, (C) Copyright SuperMemo World, 1991. https://www.supermemo.com

## English word lists

The words suggested while typing come from SCOWL, levels 10 to 40. The collective work is Copyright 2000-2016 by Kevin
Atkinson, and parts are Copyright 1993 by Geoff Kuenning and Copyright 2016 by Benjamin Titze:

> Permission to use, copy, modify, distribute and sell these word lists, the associated scripts, the output created from
> the scripts, and its documentation for any purpose is hereby granted without fee, provided that the above copyright
> notice appears in all copies and that both that copyright notice and this permission notice appear in supporting
> documentation. Kevin Atkinson makes no representations about the suitability of this array for any purpose. It is
> provided "as is" without express or implied warranty.

The parts from the Ispell distribution (Geoff Kuenning) may be redistributed and used, with or without modification,
provided that redistributions keep the copyright notice and disclaimer, modifications are marked, and the author's name
is not used to endorse products derived from them; they are provided "as is", without warranty. The other sources of
these levels (Moby Words, 12Dicts, ENABLE and Brian Kelk's frequency list) are in the public domain. Inflections were
made with WordNet 1.6, Copyright 1997 by Princeton University, used under Princeton's permissive WordNet license.

## Toolbar icons

The Settings, Theme and Recon Towers apps icons come from the set in `neogentrics/recon-theme` (`icons/`). Some shapes in that set
are the same as, or adapted from, Feather and Lucide.

### Feather (MIT)

Copyright (c) 2013-2023 Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

### Lucide (ISC)

Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2022.

Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

## Fonts that come with the app

Six typefaces ship with the shared theme (recon-theme) and are used under the SIL Open Font License 1.1. Each one’s licence file ships with it (`dist/fonts/…`, from `src/renderer/shared/theme/fonts/<name>/LICENSE.txt`). A font a person adds themselves stays on their computer in the app’s data folder, is never uploaded, and is their own responsibility to license.

| Font | License | Copyright | Source |
|---|---|---|---|
| Atkinson Hyperlegible Next | OFL-1.1 | Copyright 2020-2024 The Atkinson Hyperlegible Next Project Authors | https://github.com/googlefonts/atkinson-hyperlegible-next |
| Lexend | OFL-1.1 | Copyright 2019 The Lexend Project Authors | https://github.com/googlefonts/lexend |
| OpenDyslexic | OFL-1.1 | Copyright (c) 2019-07-29, Abbie Gonzalez (https://abbiecod.es), with Reserved Font Name OpenDyslexic. Copyright (c) 12/2012 - 2019 | https://github.com/antijingoist/opendyslexic |
| Inter | OFL-1.1 | Copyright 2016 The Inter Project Authors | https://github.com/rsms/inter |
| Literata | OFL-1.1 | Copyright 2017 The Literata Project Authors | https://github.com/googlefonts/literata |
| JetBrains Mono | OFL-1.1 | Copyright 2020 The JetBrains Mono Project Authors | https://github.com/JetBrains/JetBrainsMono |

## Built-in Git (used only when Git is not installed)

| Package | Version | Licence | Author |
|---|---|---|---|
| isomorphic-git | 1.45.16 | MIT | William Hilton |
| async-lock | 1.5.0 | MIT | Rogier Schouten |
| clean-git-ref | 2.0.1 | Apache-2.0 | Eli White |
| crc-32 | 1.2.2 | Apache-2.0 | SheetJS |
| decompress-response | 6.0.0 | MIT | Sindre Sorhus |
| diff3 | 0.0.3 | MIT | Tyler Wanek |
| ignore | 5.3.2 | MIT | kael |
| mimic-response | 3.1.0 | MIT | Sindre Sorhus |
| minimist | 1.2.8 | MIT | James Halliday |
| minimisted | 2.0.1 | MIT | Yoshiya Hinosawa |
| once | 1.4.0 | ISC | Isaac Z. Schlueter |
| pako | 1.0.11 | MIT and Zlib | pako contributors |
| pify | 4.0.1 | MIT | Sindre Sorhus |
| simple-concat | 1.0.1 | MIT | Feross Aboukhadijeh |
| simple-get | 4.0.1 | MIT | Feross Aboukhadijeh |
| wrappy | 1.0.2 | ISC | Isaac Z. Schlueter |

Each package's licence file is kept with it inside the app where the package has one. The Apache License 2.0 is at
<https://www.apache.org/licenses/LICENSE-2.0>.
