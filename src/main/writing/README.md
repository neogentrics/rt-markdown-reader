# Writing patterns

Finds habits in writing: repeated words and phrases, sentences that start the same way, very even sentence
lengths, stock phrases and a few overused sentence shapes. It runs on the computer, uses no AI, and **changes
nothing**: it only points, and says why. It knows English only.

**It stands on its own.** The files here use plain JavaScript and each other: no Electron, no page, no packages,
nothing from the rest of the app. They may later move into a shared module for other apps, and
`test/writing.test.mjs` fails if one reaches outside this folder.

```js
const { check } = require('./index.js');
const { findings, words, sentences } = check(markdown, {
  off: ['even-lengths'],                                // rules or sentence shapes switched off
  stock: { remove: ['in conclusion'], add: ['moving forward'] },
});
```

A finding is `{ rule, key, reason, values, spots }`. Each spot is `{ start, end, quote, prefix, suffix }`:
`start` and `end` are positions in the text that was checked, and `quote` (with the words around it) is
what a reader sees, with the Markdown taken out.

| File | What's in it |
|---|---|
| `text.js` | Markdown → sentences and words, each keeping its place. Code, tables, link addresses, pictures, HTML, comments, maths and front matter are left out. |
| `rules.js` | The checks, and the starting limits (`LIMITS`). |
| `match.js` | Finds listed phrases. `*` stands for any one word. |
| `english.js` | Everyday words, the starter list of stock phrases and the sentence shapes. It's public: general habits only. |

## What the checks do

- **Repeated words:** a word that isn't an everyday one, 3 or more times within 200 words. Likely names (capitalised in the middle of a sentence, and never written without a capital) aren't counted.
- **Repeated phrases:** the same 3 to 6 words, twice or more within 1,000 words, with at least one word that isn't an everyday one.
- **Same start:** 3 or more sentences in a row starting with the same word.
- **Even lengths:** 6 or more sentences in a row, each within a fifth of their average length.
- **Stock phrases and sentence shapes:** from the lists in `english.js`. Headings are checked too.

Headings and footnotes aren't counted by the first four. Sentence runs stop at headings, lists, tables and code.

The checks don't judge grammar or spelling, and make no promise about AI detectors.
