# Writing patterns

Finds habits in writing: repeated words and phrases, sentences that start the same way, very even sentence
lengths, stock phrases, a few overused sentence shapes, and the phrases on your own never-write list. It runs
on the computer, uses no AI, and **changes no document**: it only points, and says why. It knows English only.

**It stands on its own.** The files here use plain JavaScript and each other: no Electron, no page, no packages,
nothing from the rest of the app. Only `phrase-store.js`, which saves the phrase list, uses Node (`node:fs` and
`node:path`), so `index.js` leaves it out. They may later move into a shared module for other apps, and
`test/writing.test.mjs` fails if one reaches outside this folder.

```js
const { check } = require('./index.js');
const { findings, words, sentences } = check(markdown, {
  off: ['even-lengths'],                                // rules or sentence shapes switched off
  stock: { remove: ['in conclusion'], add: ['moving forward'] },
  banned: [{ phrase: 'suddenly', instead: 'then' }],    // your never-write list, if you have one
});
```

A finding is `{ rule, key, reason, values, spots }`. Each spot is `{ start, end, quote, prefix, suffix }`:
`start` and `end` are positions in the text that was checked, and `quote` (with the words around it) is
what a reader sees, with the Markdown taken out.

| File | What's in it |
|---|---|
| `text.js` | Markdown → sentences and words, each keeping its place. Code, tables, link addresses, pictures, HTML, comments, maths and front matter are left out. |
| `rules.js` | The checks, and the starting limits (`LIMITS`). |
| `phrase-lists.js` | The never-write list: reading the file's text, merging, counting across documents, and the block for an AI session. |
| `phrase-store.js` | The shared file on disk. |
| `ai-pass.js` | The optional AI pass: the request, and reading the answer. It only points and explains, and keeps a point only if its quoted words are really in the text. Sending the request is the app's job. |
| `choices.js` | What a person has said about earlier findings (fine here, fine in this folder), applied to new ones. Storing them is the app’s job. |
| `match.js` | Finds listed phrases. `*` stands for any one word. |
| `english.js` | Everyday words, the starter list of stock phrases and the sentence shapes. It's public: general habits only. |

## What the checks do

- **Repeated words:** a word that isn't an everyday one, 3 or more times within 200 words. Likely names (capitalised in the middle of a sentence, and never written without a capital) aren't counted.
- **Repeated phrases:** the same 3 to 6 words, twice or more within 1,000 words, with at least one word that isn't an everyday one.
- **Same start:** 3 or more sentences in a row starting with the same word.
- **Even lengths:** 6 or more sentences in a row, each within a fifth of their average length.
- **Stock phrases and sentence shapes:** from the lists in `english.js`. Headings are checked too.
- **Your never-write list:** every time one of your phrases appears, headings and footnotes too.

Headings and footnotes aren't counted by the first four. Sentence runs stop at headings, lists, tables and code.

The checks don't judge grammar or spelling, and make no promise about AI detectors.

## The never-write list

One file for all the apps on a computer: `writing/phrases.json` inside the App Link folder (see
`docs/app-link.md` in RT Markdown Reader for where that is on each system).

```json
{
  "format": "recon-towers-writing-phrases",
  "version": 1,
  "everywhere": [{ "phrase": "suddenly", "instead": "then" }],
  "folders": [{ "path": "/home/me/Series", "phrases": [{ "phrase": "a hush of *" }] }]
}
```

- `instead` is optional. `*` stands for any one word. Capitals and the kind of apostrophe don't matter.
- A folder's list also covers the folders inside it. A list nearer the document wins over one further out.
- Paths are as this computer writes them. A moved folder's list can be reconnected.

**An app that writes this file must:**

1. Never write over a file it can't read (damaged, or a `version` above the one it knows). Say so instead.
2. Read the file again just before each change, and keep everything in it that it doesn't understand.
3. Write a temporary file beside it and rename that into place.

There's no lock, so two apps saving in the very same instant could lose one of the two changes.

```js
const { PhraseStore, fileIn } = require('./phrase-store.js');
const store = new PhraseStore(fileIn(sharedFolder));
store.add('/home/me/Series', { phrase: 'a hush of *' });     // null instead of a folder: everywhere
const rules = store.read().rulesFor('/home/me/Series/Book One/ch1.md');
```
