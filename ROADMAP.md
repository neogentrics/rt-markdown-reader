---
title: RT Markdown Reader Roadmap
subtitle: From reader to Markdown workspace
author: Recon Towers Dev Department
date: 2026-11-03
tags: [roadmap, planning]
---

# Roadmap

Version 1.0 does one job well: it opens a `.md` file and shows it beautifully. This page lists the
planned upgrades, grouped into releases that can each be tested on their own. Anything that changes
your files or runs code is always **opt-in** and asks for permission first.

> [!TIP]
> This file is written in Markdown, so it looks best opened in RT Markdown Reader itself.

**Legend:** 🙋 requested by the owner · 🛡️ needs a permission step · Size: **S** ≈ a day, **M** ≈ a few days, **L** ≈ a week or more

**Version numbers:** new features and connections are 3.x releases (3.9 is followed by 3.10, 3.11…). The next
major version, 4.0, is kept for a change to what the app is: the writing studio.

| Release | Theme | Status |
|---|---|---|
| [v1.0](#v10--the-reader) | The reader | ✅ Released |
| [v1.1](#v11--everyday-comfort) | Everyday comfort | ✅ Released (1.1.0) |
| [v1.2](#v12--create--edit) | Create & edit | ✅ Released (1.2.0) |
| [v1.3](#v13--compare--organize) | Compare & organize | ✅ Released ([1.3.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v1.3.0)) |
| [v1.4](#v14--publish-beautifully) | Publish beautifully | ✅ Released ([1.4.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v1.4.0)) |
| [v2.0](#v20--power-features) | Power features | ✅ Released ([2.0.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v2.0.0)) |
| [v2.1](#v21--at-home-on-windows) | At home on Windows | ✅ Released ([2.1.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v2.1.0)) |
| [v2.2](#v22--write-faster) | Write faster | ✅ Released ([2.2.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v2.2.0)) |
| [v2.3](#v23--connected-notes) | Connected notes | ✅ Released ([2.3.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v2.3.0)) |
| [v2.4](#v24--read-listen--share) | Read, listen & share | ✅ Released ([2.4.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v2.4.0)) |
| [v3.0](#v30--make-it-yours) | Make it yours | ✅ Released ([3.0.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.0.0)) |
| [v3.1](#v31--across-your-computers) | Across your computers | ✅ Released ([3.1.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.1.0)) |
| [v3.2](#v32--natural-voices) | Natural voices | ✅ Released ([3.2.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.2.0)) |
| [v3.3](#v33--your-ai-your-choice) | Your AI, your choice | ✅ Released ([3.3.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.3.0)) |
| [v3.4](#v34--claude-connected) | Claude, connected, and a first-run tutorial | ✅ Released ([3.4.1](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.4.1)) |
| [v3.5](#v35--listen--speak) | Listen & speak | ✅ Released ([3.5.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.5.0)) |
| [v3.6](#v36--study--research) | Study & research | ✅ Released ([3.6.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.6.0)) |
| [v3.7](#v37--automate-with-n8n) | Automate with n8n | ✅ Released ([3.7.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.7.0)) |
| [v3.8](#v38--notion) | Notion | ✅ Released ([3.8.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.8.0)) |
| [v3.9](#v39--your-home-server) | Your home server | ✅ Released ([3.9.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.9.0)) |
| [v3.10](#v310--publish-anywhere) | Publish anywhere | ✅ Released ([3.10.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.10.0)) |
| [v3.11](#v311--working-with-rt-story-tracker) | Working with RT Story Tracker | ✅ Released ([3.11.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.11.0)) |
| [v3.12](#v312--warmer-livelier-voices) | Warmer, livelier voices | ✅ Released ([3.12.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.12.0)) |
| [v3.13](#v313--metallic-finish) | Metallic finish | ✅ Released ([3.13.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.13.0)) · ✅ [3.13.1](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.13.1) |
| [v3.14](#v314--your-apps-at-a-glance) | Your apps at a glance | ✅ Released 2026-11-30 |
| [v3.15](#v315--writing-patterns) | Writing patterns | ✅ Released 2026-12-07 |
| [v3.16](#v316--git-built-in) | Git built in | ✅ Released 2026-12-09 ([3.16.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.16.0)) |
| [v3.17](#v317--publish-a-folder-as-a-website) | Publish a folder as a website | ✅ Released 2026-12-14 |
| [v3.18](#v318--one-picker-and-your-own-typefaces) | One picker, six typefaces, your own fonts | ✅ Released 2026-12-22 ([3.18.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.18.0)) |
| [v3.19](#v319--fedora-and-supported-systems) | Fedora, Git without Git, supported systems | ✅ Released 2026-12-22 ([3.19.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.19.0)) |
| [v3.20](#v320--closing-never-loses-work-and-alignment) | Closing never loses work, alignment | ✅ Released 2026-12-23 ([3.20.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.20.0)) |
| [v3.21](#v321--a-shorter-toolbar) | A shorter toolbar, with one Search button | ✅ Released 2026-12-23 ([3.21.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.21.0)) |
| [v3.22](#v322--whats-new) | A What’s new window after an update | ✅ Released 2026-12-24 ([3.22.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.22.0)) |
| [v3.23](#v323--suggestions-while-you-type) | Suggestions while you type | ✅ Released 2026-12-24 ([3.23.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.23.0)) |
| [v3.24](#v324--add-on-gallery) | Add-on gallery | ✅ Released 2026-12-24 ([3.24.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.24.0)) |
| [v3.25](#v325--ribbon-and-shared-looks) | A ribbon, and one look with the other apps | ✅ Released 2026-12-24 ([3.25.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.25.0)) |
| [v4.0](#v40--book-projects) | Book projects, where big features stop | Planned |
| [Later](#later--only-if-needed) | Only if needed | Ideas |
| [Ongoing](#ongoing--polish--distribution) | Polish & distribution | Ongoing |

## v1.0 — The reader

- [x] Polished rendering: GitHub-flavored Markdown, callouts, footnotes, tables, task lists
- [x] Syntax-highlighted code, KaTeX math, Mermaid diagrams, front-matter header card
- [x] Outline sidebar, Paper / Sepia / Night themes, typeface, size and width controls
- [x] Live reload, find in page, links between documents with Back
- [x] Export to PDF, print, drag & drop, recent files, `.md` file association
- [x] Windows installer + portable `.exe`, macOS `.dmg`, Linux AppImage

## v1.1 — Everyday comfort

Make it feel like a normal Windows program. **Released in
[1.1.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v1.1.0)** — the installed app now
updates itself from here on.

| Feature | Size | Details |
|---|:-:|---|
| ✅ 🙋 Always-visible menu bar | S | File, Edit, View, Help shown by default; *View → Always Show Menu Bar* toggles auto-hide. Adds Close Tab, Reopen Closed Tab, Next/Previous Tab, Copy as Formatted Text, Check for Updates. |
| ✅ 🙋 Tabs | M | Every file opens in a tab. `Ctrl+Tab` to switch, `Ctrl+W` or middle-click to close, drag to reorder. Double-clicking a `.md` file adds a tab to the open window. |
| ✅ 🙋 Tab right-click menu & separate windows | M | *Move to New Window*, Duplicate, Close Others, Close to the Right, Copy Path, Show in Folder. Drag a tab out of the window to split it off. |
| ✅ Restore last session | S | Reopens your windows and tabs, each scrolled back to where you stopped reading. |
| ✅ Automatic updates | M | The installed app downloads new versions and offers *Restart to update*; the portable version shows a download link. |
| ✅ Image viewer & rich copy | S | Click an image to view it full size with zoom. *Copy as Formatted Text* pastes into Word or email with styling. |

## v1.2 — Create & edit

✅ **Released in [1.2.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v1.2.0).** Decided: the edit-permission prompt defaults to **Just this time**.

| Feature | Size | Details |
|---|:-:|---|
| ✅ 🙋 File › New | S | Blank document or a template (meeting notes, README, checklist, report). Plain `.txt` files open too and can be saved as `.md`. |
| ✅ 🙋🛡️ Edit mode with a permission step | M | Files always open read-only. Clicking *Edit* asks: *Allow RT Markdown Reader to edit this file?* — **Just this time** (the default), **Always for this file**, or **Always for this folder**. Permissions can be reviewed and revoked in *Edit → Editing Permissions…*. Files marked read-only by Windows show a lock and stay locked. |
| ✅ Side-by-side editor + live preview | M | Markdown on the left, the formatted page on the right, scrolling together. Formatting toolbar, spell check, undo/redo. |
| ✅ 🛡️ Safe saving | S | Save / Save As, unsaved-changes prompt, a backup of the original before the first save, and a warning instead of overwriting if another program changed the file. |

## v1.3 — Compare & organize

✅ **Released in [1.3.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v1.3.0).**

| Feature | Size | Details |
|---|:-:|---|
| ✅ 🙋 Split view & compare | M | Two tabs side by side in one window with optional linked scrolling. *Compare* highlights what changed between two versions — two tabs, a file, or your unsaved edits. |
| ✅ Open Folder | M | Browse every `.md` file in a folder from a sidebar tree. |
| ✅ Quick Open & search across files | M | `Ctrl+K` jumps to any file or heading; *Find in Folder* searches every document. |
| ✅ Bookmarks & highlights | M | Private highlights and notes, stored by the app — never written into the file. |

## v1.4 — Publish beautifully

✅ **Released in [1.4.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v1.4.0).**

| Feature | Size | Details |
|---|:-:|---|
| ✅ PDF designer | M | Letter, A4, Legal or A5, three margin sizes, a cover page from the front matter (with an optional logo), a contents page with real page numbers, title header and page-number footer, chapters on new pages, PDF bookmarks and document properties. |
| ✅ More export formats | M | Word (`.docx`) with real headings, lists, tables, links, images and pictures of diagrams and equations; a self-contained web page (`.html`) with no scripts; plain text. |
| ✅ Presentation mode | S | Full-screen slides, using `---` as slide breaks (or the main headings), with the front matter as a title slide. |
| ✅ Custom themes | S | Your own accent colour and fonts, or a brand stylesheet (e.g. a Recon Towers house style). Exports use them too. |

## v2.0 — Power features

✅ **Released in [2.0.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v2.0.0).**

| Feature | Size | Details |
|---|:-:|---|
| ✅ 🙋🛡️ Run code blocks | L | A ▶ Run button on JavaScript and Python code blocks. Code runs in a sealed sandbox (its own hidden window and session; every request outside the sandbox is refused) with **no access** to your files, network or settings, and is stopped after 10 s (Python 30 s). Nothing runs automatically: each run shows the code and asks first. Can be switched off entirely. |
| ✅ 🙋 Password-locked documents | L | *Protect with Password* saves an AES-256-GCM encrypted copy (`.mdlock`, scrypt key) that only this app can open with the password. Lock Now, editing with encrypted saves, and Save an Unlocked Copy. Never searched, highlighted or sent to AI assist. |
| ✅ 🙋 Four more colour themes | S | **Mist** (soft blue-grey), **Forest** (deep green, dark), **Dusk** (plum, dark) and **High Contrast** (for readability and accessibility), alongside Paper, Sepia and Night. They work with your own accent colour and in exports. |
| ✅ AI assist (optional) | M | Summarize, explain a selection, or turn notes into a report with Claude (Opus 5.5 by default). Off by default; uses your own API key, stored encrypted by the operating system, and only sends what you choose. |

> [!WARNING]
> **Running code is the riskiest feature on this list.** A downloaded `.md` file could contain
> harmful code. Shell, PowerShell and batch commands cannot be sandboxed, so they are never run.

> [!NOTE]
> Markdown has no built-in password feature, so locking is done with an app-specific encrypted file.
> **A forgotten password cannot be recovered** — that is what makes the lock real.

## v2.1 — At home on Windows

✅ **Released in [2.1.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v2.1.0).**

| Feature | Size | Details |
|---|:-:|---|
| ✅ Preview in File Explorer | L | Select a `.md` file in Explorer and see it formatted in the Preview pane, without opening the app. A small Windows add-on installed with the app (not the portable version), built and tested on Windows in the automated builds. Moved here from 2.0. |
| ✅ Accessibility pass | S | Screen-reader labels throughout, WCAG AA contrast in all seven themes, Windows high-contrast support, and full keyboard navigation of tabs, the sidebar and Quick Open — checked automatically with axe in the tests. |
| ✅ More install options | S | A Linux `.deb` package, a Mac build for Intel Macs, and a generator for the `winget` manifests (`winget install NeoGentrics.NeoMarkdownReader` once they're accepted). |
| ✅ Ready for code signing | S | The release builds sign the Windows installer automatically as soon as a code-signing certificate is added to the repository's secrets (buying the certificate is the only step left). |

## v2.2 — Write faster

✅ **Released in [2.2.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v2.2.0).** Make writing and editing quicker, and make every change easy to undo.

| Feature | Size | Details |
|---|:-:|---|
| ✅ 🛡️ Paste & drop images | M | Paste a screenshot or drag a picture into the editor: it's saved next to the document (in an `images` folder) and linked for you. Nothing outside the document's folder is touched. |
| ✅ Table editor & paste from spreadsheets | M | Edit a table as a grid (add, move or delete rows and columns, set alignment) and paste cells from Excel, Google Sheets or Word to get a Markdown table. |
| ✅ Bring content in | M | Paste from a web page or Word as clean Markdown (headings, lists, links, bold), and open a Word `.docx` as a new Markdown document, with its images. |
| ✅ 🛡️ Version history | M | Every save keeps the earlier version. A *History* panel lists them by time; compare any version with the current one (using Compare) and restore it with one click. Stored by the app, never in your folder. |
| ✅ 🛡️ Find & replace across a folder | M | Replace text, or a pattern, in many files at once: preview every change, untick the ones you don't want, and undo the whole batch. Only files you've allowed editing are changed, and each is backed up first. |
| ✅ Commands from the keyboard & your own shortcuts | S | Type `>` in Quick Open (`Ctrl+K`) to run any menu command by name, and change any keyboard shortcut in Settings. |

## v2.3 — Connected notes

✅ **Released in [2.3.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v2.3.0).** Turn a folder of documents into a small knowledge base.

| Feature | Size | Details |
|---|:-:|---|
| ✅ Wiki links | M | Type `[[` to link another document by name (or `[[Name#Heading]]`, `[[Name\|your text]]`), with suggestions as you type. Clicking a link to a document that doesn't exist yet offers to create it. Renaming a file (`F2`) offers to update every link to it. A setting writes standard Markdown links instead. |
| ✅ Backlinks & link map | M | *Linked from*, under the outline, shows every document that links to this one, with the line around each link; the link map draws how the folder's documents connect. |
| ✅ Tags | S | Tags from the front matter and `#tags` in the text, shown as chips in the *Files* panel that filter the folder. |
| ✅ 🛡️ Tasks across a folder & daily notes | M | A *Tasks* panel gathers every `- [ ]` checkbox in the folder, with due dates, sorted by date; ticking one off updates its file (with permission). One click creates today's note from a template. |
| ✅ Link checker | S | Finds broken links, missing images and links to headings that no longer exist, across the whole folder. |
| ✅ Ask your folder (AI, optional) | M | Ask a question and get an answer drawn from the documents you choose, with links to the passages it used. Uses your own key; locked documents are never sent. |

## v2.4 — Read, listen & share

✅ **Released in [2.4.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v2.4.0).** More ways to take in a document, and more ways to hand it on.

| Feature | Size | Details |
|---|:-:|---|
| ✅ Read aloud | M | Reads the document with your computer's built-in voices, highlighting each sentence as it goes; pause, change the speed, skip by heading. Works offline. |
| ✅ Comfortable reading | S | Focus mode (dims everything but the paragraph you're reading), sections that fold under their headings, and hover previews of footnotes and of links to other documents. (The reading progress bar is already there.) |
| ✅ More file types | M | Open CSV and TSV files as sortable tables, JSON and YAML formatted, and Jupyter notebooks (`.ipynb`) with their outputs, read-only. |
| ✅ Charts from data | M | A `chart` code block, or a table, becomes a bar, line or pie chart in the theme's colours; PDF and Word exports include it. |
| ✅ eBooks & slide decks | M | Export an EPUB for e-readers, and presentations as PDF or PowerPoint (`.pptx`). |
| ✅ AI writing help (optional) | M | Proofread, rewrite, shorten or translate a selection in the editor; the suggestion appears as a change you accept or reject. |

## v3.0 — Make it yours

✅ **Released in [3.0.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.0.0).** Add-ons you approve, the app in your language, and right-to-left documents (decision 8).

| Feature | Size | Details |
|---|:-:|---|
| ✅ 🛡️ Add-ons | L | Install add-ons for new code-block types, themes and export formats. Each add-on says what it can do, and you approve it before it's installed; its code runs in the sealed sandbox. A guide for writing them is in [docs/addons.md](docs/addons.md). |
| ✅ The app in your language | L | Menus, dialogs and messages translated into Spanish, French and German, and right-to-left documents (Arabic, Hebrew, Persian, Urdu…). |

## v3.1 — Across your computers

✅ **Released in [3.1.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.1.0).** Your reading life, the same on every computer, without an account.

| Feature | Size | Details |
|---|:-:|---|
| ✅ Sync between your computers | M | Highlights, notes, bookmarks, recent files, reading positions and settings kept in step through a folder you already sync (OneDrive, Dropbox, iCloud Drive, Google Drive). No account needed. Version history stays on each computer: it can be up to 1 GB. |

## v3.2 — Natural voices

✅ **Released in [3.2.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.2.0)** (decision 9). Read aloud in a voice that sounds like a person, not a machine.

| Feature | Size | Details |
|---|:-:|---|
| ✅ 🙋 Natural voices, offline | M | Natural-sounding voices that run on your computer, with no internet and nothing sent anywhere. Downloaded once, when you first choose one (the app asks first), so the installer stays small. Your computer's own voices stay available, and still read languages the natural voices don't speak yet. |

## v3.3 — Your AI, your choice

✅ **Released in [3.3.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.3.0)** (decision 10). AI assist works with the service you already pay for, or with none at all.

| Feature | Size | Details |
|---|:-:|---|
| ✅ 🙋 More AI services | M | Choose Claude (Anthropic), ChatGPT (OpenAI), Gemini (Google), Mistral or OpenRouter (hundreds of models with one key), each with your own API key, stored encrypted by the operating system. Every AI feature (summaries, *Ask your folder*, writing help) works with whichever one you pick. |
| ✅ 🙋 Private AI on your computer | M | Use a model running on your own computer through Ollama or LM Studio, or any OpenAI-compatible server. No key, no internet, and nothing leaves your computer. |
| ✅ AI settings per task | S | A quicker model for proofreading, rewriting and translating, and the main one for summaries, reports and folder questions. Before more than about 50,000 tokens go to a paid service, the app asks, with the request's size and its price when the service publishes one (OpenRouter does). |

## v3.4 — Claude, connected

✅ **Released in [3.4.1](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.4.1)** (decision 11), numbered that way because the fixes below went out in the same release. The app also took its Recon Towers name here: RT Markdown Reader. 🙋 Work with Claude through the Claude apps you already sign in to, with no API key needed.

| Feature | Size | Details |
|---|:-:|---|
| ✅ 🙋🛡️ Connect Claude to your documents | L | A built-in connector (an MCP server) lets Claude Desktop and Claude Code list your open documents, read them, search your folder, and see your highlights and notes. Edits Claude suggests go through the same permission prompt as yours and appear as changes you accept or reject. Locked documents are never shared. It stays off until you turn it on; one click adds it to Claude Desktop or Claude Code. |
| ✅ 🙋 Use your Claude Code sign-in | M | If Claude Code is installed and signed in, AI assist can run through it instead of an API key, using your Claude plan. |
| ✅ Open in Claude Code | S | *File → Open Folder in Claude Code* starts a Claude Code session in the document's folder. |
| ✅ 🙋 First-run tutorial | L | A hands-on tour that walks you through the app with a practice document: reading, themes, editing, folders, links, listening, exporting and sync. It starts the first time the app opens. People updating from an older version get it too, because the app checks whether the tutorial has been finished. It can be skipped, resumed, and replayed from *Help*. |
| ✅ 🙋 Help Center | M | `F1` opens the app's own guide: a home page with the tutorial, quick links and common questions, plus searchable guides that take you straight to the setting. The tutorial doesn't try AI live, so a guide shows how to connect each service, with a picture of the settings. |
| ✅ 🙋 Preferences and shorter menus | M | Every setting moves to one Preferences window, including the voice list. Anything moved keeps its shortcut and can still be found by name. |

**Fixes in the same release:**

- [x] 🙋 *Update Links* after a rename silently changed nothing if you took more than a moment to answer. It now updates every link, and tells you if a document couldn't be changed.
- [x] 🙋 *Restart to update* installs without showing the installer. Installs for everyone on the computer still get one Windows permission prompt (decision 14).

## v3.5 — Listen & speak

✅ **Released in [3.5.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.5.0).** More out of the natural voices, a voice of your own for writing, and more ways to make the app look right for you.

| Feature | Size | Details |
|---|:-:|---|
| ✅ Export as audio | M | Turn a document into an MP3, or an audiobook (`.m4b`) with a chapter for each heading, read by the natural voices. Offline. |
| ✅ Pronunciation list | S | Teach the voices how to say names and invented words, with a list for every document and one for any folder. It's used for reading aloud and for audio exports. |
| ✅ Dictation | M | Speak and the editor types, using an offline speech-recognition model (Whisper, about 80 MB) that's downloaded once, when you ask. Nothing is sent anywhere. |
| ✅ 🙋 Choose your microphone | S | Pick the input device for dictation in *Preferences → Reading Aloud*. |
| ✅ 🙋 Choose where read aloud plays | S | Pick the speakers or headset in *Preferences → Reading Aloud*. This works with the natural voices, which the app plays itself. The computer's own voices are played by the system, so they stay on its default device. |
| ✅ 🙋 Read aloud in presentation mode | M | Reading carries on in full-screen slides, shows the sentence being read, and moves to the next slide when the reading gets there. |
| ✅ 🙋 A read-aloud bar you can move | S | Drag the bar anywhere in the window, and it stays where you left it. |
| ✅ 🙋 Blue, red and yellow themes | S | Three new themes with real contrast: panels that run from one colour to another, gold or navy buttons, and a clean page to read on. |
| ✅ 🙋 Glass look | S | Any theme can be frosted: its panels and page turn to glass over its own colours. It's left out of High Contrast, and of printing and exports, and it steps aside if your computer is set for less transparency. |
| ✅ 🙋 Colour-safe colours | S | An option for any theme. Compare, charts and highlights use colours that stay different with protanopia, deuteranopia and tritanopia, and changes get underlines and strikethroughs. |
| ✅ 🙋 More fonts | S | Fifteen to choose from, including Times New Roman, Georgia and Century, for the page and its headings. The nearest match is used on a computer without one. Word and PowerPoint exports use it too. |

**Fixes in the same release:**

- [x] 🙋 The read-aloud bar is hard to see, because it uses the same colour as the page. It gets a contrasting colour in every theme.

## v3.6 — Study & research

✅ **Released in [3.6.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.6.0).** For coursework, research and reference notes, with more colour for the themes that came before 3.5.

| Feature | Size | Details |
|---|:-:|---|
| ✅ Smart search | M | Find documents by what they mean, not only by their exact words, with an index built and kept on your computer. *Related documents* appear under the outline. |
| ✅ Citations & bibliography | M | Insert citations from a BibTeX file or a Zotero library. The bibliography is formatted (APA, MLA, Chicago, IEEE and Harvard) on the page and in PDF and Word exports. |
| ✅ Flashcards & quizzes | M | Turn definitions, or `Q:` / `A:` lines, into flashcards with spaced repetition. AI (optional) can draft questions from a chapter. |
| ✅ 🙋 Colour for the older themes | S | The themes from before 3.5 get what Blue, Red and Yellow have: panels that run from one colour to another, and contrasting buttons. High Contrast stays flat, because plain contrast is the point of it. |
| ✅ 🙋 More colours in Customize Theme | S | Pick the panel and background colours as well as the button colour. Text on the panels changes to stay readable. |
| ✅ 🙋 Link with other Recon Towers apps | M | Apps on the same computer find each other, you approve the link once, and documents can be sent across, with no accounts. The rules are published in `docs/app-link.md`, so StoryTracker can be built to them. Pairing with a copy on another computer, by a one-time code, comes with StoryTracker's sync. |

## v3.7 — Automate with n8n

✅ **Released in [3.7.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.7.0).** 🙋 Your own automations, run on your documents. n8n and similar tools will never know about this app, so the
app learns to talk to them (decision 12).

| Feature | Size | Details |
|---|:-:|---|
| ✅ 🙋🛡️ Run n8n workflows | M | Pick a workflow and send it the open document, the selection, or documents from the open folder. What it answers opens as a new document or appears as a change you accept or reject. With your n8n API key, the list shows your workflows by name; the app always shows what will be sent before it goes. |
| ✅ 🛡️ Your own actions | S | Any webhook (n8n, Make, Zapier, Home Assistant, or your own script) becomes a command in the menu and in `Ctrl+K`, with its own name and what it receives. |
| ✅ 🛡️ Let workflows open documents | M | Off until you turn it on: an address on this computer that your workflows can call to open, create or add to a document, protected by a key only you have. Every change still goes through the edit-permission prompt. |
| ✅ 🙋 Find Google Drive however it's set up | S | Sync already works through Google Drive for desktop. It now finds Drive on any drive letter, and in mirrored folders too. |

## v3.8 — Notion

✅ **Released in [3.8.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.8.0).** 🙋 Notion and your Markdown files, working together (decision 13).

| Feature | Size | Details |
|---|:-:|---|
| ✅ 🙋 Bring Notion pages in | M | Open a Notion page as Markdown, with its headings, lists, to-dos, tables, code, callouts and pictures; a database opens as a table. Save it as a `.md` file, or keep it linked. |
| ✅ 🙋🛡️ Send documents to Notion | M | Send a document to a Notion page you choose: as a new page, or to update the linked one. Shows what will change before anything is replaced, and only what you changed is sent, so colours and mentions elsewhere on the page stay. Pictures on your computer aren't sent yet. |
| ✅ Keep them in step | M | A linked document shows when its Notion page has changed, and *Compare* shows the differences before you bring them in. |

## v3.9 — Your home server

✅ **Released in [3.9.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.9.0).** 🙋 Documents and publishing on servers you run yourself.

| Feature | Size | Details |
|---|:-:|---|
| ✅ 🙋 Nextcloud & WebDAV folders | M | Open a folder on Nextcloud, ownCloud or any WebDAV server like a folder on your computer: browse, search, read, and (with permission) edit and save back. The app keeps a private copy, so it works offline too, changes go both ways, and nothing on the server is deleted from here. |
| ✅ 🙋🛡️ Publish to your wiki | M | Send a document, or a whole folder, to BookStack, Wiki.js or Outline as pages, with pictures, and update them later. |
| ✅ Home server presets | S | One place for your servers' addresses and keys (encrypted like AI keys), shared by n8n, wikis, WebDAV and local AI models, with a *Test connection* button. |

## v3.10 — Publish anywhere

✅ **Released in [3.10.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.10.0).** Send finished writing where people will read it.

| Feature | Size | Details |
|---|:-:|---|
| ✅ 🛡️ WordPress & Ghost drafts | M | Send a document as a draft post, with its title, tags, featured picture and pictures, to WordPress (including a self-hosted site) or Ghost. You publish it from there. |
| ✅ 🛡️ Share to Discord | S | Post a document, or a summary of it, to a Discord channel through its webhook. |
| ✅ Publishing history | S | Each document remembers where it was sent and when, with links back to it. |

## v3.11 — Working with RT Story Tracker

✅ **Released in [3.11.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.11.0).** The rest of what RT Story Tracker 3.7 asked of App Link version 1.

| Feature | Size | Details |
|---|:-:|---|
| ✅ 🙋 Send to StoryTracker | S | In the File menu, with or without a link. With a link it goes across. With no link, or with RT Story Tracker closed, it starts RT Story Tracker with a temporary `.md`, which is removed afterwards. A password-locked document is never sent. |
| ✅ Pictures on App Link | S | Optional `attachments` on `open_document`, both ways: pictures go with a document, show straight away when one arrives, and move beside it when it's saved. |
| ✅ App Link rules | S | `docs/app-link.md` adds `attachments` and `kind`, the road with no link, and which app starts the other. |

## v3.12 — Warmer, livelier voices

✅ **Released in [3.12.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.12.0).** The owner found the natural voices pale and a little sad. Everything here was chosen by ear, from sample clips, before it was built.

| Feature | Size | Details |
|---|:-:|---|
| 🙋 Pace | S | A setting for how quickly a natural voice speaks, from 0.95× to 1.35×, in *Preferences → Reading Aloud*. The Speed in the reading bar still adjusts it. |
| 🙋 Quality | S | Faster, Balanced or Best: 8, 12 or 16 refinement steps. A computer that can't keep up steps down by itself and goes back up if it catches up. |
| 🙋 Warmth | S | A gentle tone filter after the voice is made (more body, a softer top, light smoothing, the same loudness): 0.90 to 1.20, or off. Our own filter, in `src/main/core/read-aloud/voice-tone.js`. |
| 🙋 Breathing | S | The model's own breath and sigh tags: at the start and end of a reading, or around each paragraph. Never in a heading. Off to begin with. |
| Dashes as pauses | S | A dash is read as a pause instead of a plain hyphen. Ranges and hyphenated words are left alone. |
| Less dead air | S | The model's silence before and after every sentence is cut, so sentences follow each other in about 0.4 s instead of 0.7 s, and the first sentence of a reading has no hole in the middle. |
| Voice lab | S | `scripts/voice-lab.mjs` makes comparison clips of any setting with the real model, so the next change can be chosen by ear too. |
| Blended voices | M | Nine more voices after the ten, each made on the computer by mixing two of them half and half (`BLENDS` in `src/main/core/read-aloud/voice-text.js`, `mixStyles` in `src/main/core/read-aloud/voice-tone.js`). Nothing more to download. Marked *blended* in the list. The pairs and names were chosen by Claude, not the owner, who can ask for changes. |

## v3.13 — Metallic finish

🙋 A third look beside Solid and Glass, raised by the owner on 2026-11-19 after seeing it in Recon Browser. ✅ **Released in [3.13.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.13.0).** Planned on 2026-11-19; the owner said to build it the same day. The owner finds the Metallic finish in Recon Browser the best so far, so a follow-up brings Reader's Metallic and Glass closer to it.

Metallic is layered gradients, not blur: a light highlight along the top, a darker band through the middle and a soft light band near the bottom, a one-pixel light line on the top edges and a dark one on the bottom, a drop shadow, and borders mixed toward white. Recon Browser's version (`src/renderer/style.css`, *Aspect Variations*) is written for dark themes, with fixed white and black layers. Reader has light themes too, so this is our own version, with the strength of each layer set by whether the theme is light or dark.

| Feature | Size | Details |
|---|:-:|---|
| ✅ 🙋 The Metallic look | S | A third choice in *Preferences → Appearance → Look*, the *View → Look* menu and the theme button, in the order Solid, Metallic, Glass. It works on top of any theme and is saved as `surface: "metallic"`. A copy of Reader that doesn't know it yet ignores it and keeps its own look. |
| ✅ What gets the finish | M | The toolbar and its buttons (the main button brighter and glossier), the tab strip and the active tab, the sidebar and its panels, dialogs and pop-ups (Preferences, Help Center and the rest), and the read-aloud bar. Text boxes and lists in them are recessed: a dark inset shadow with a light lip. The Apps status icon (v3.14) uses the same finish when it arrives. |
| ✅ What stays flat | S | The page you read and the editor, so text is always on a plain surface. Printing and exports. High Contrast, and any computer using forced colours, which step aside the way Glass does. |
| ✅ How it's written | S | In its own `shared/theme/metallic.css`, under `:root[data-surface="metallic"]`, with no `!important`. The strength of each layer (highlight, band, edge, shadow) is worked out from the lightness of the text on that surface, so Paper gets a soft sheen instead of a dark band, and Sepia, Blue and Red, whose toolbar is dark under a light page, get the right one too. Customize Theme colours work too, because the layers sit over whatever panel colour is chosen. |
| ✅ 🛡️ Contrast test | M | The accessibility test can't check this as it stands. Axe, the checker it uses, gives up on text over a gradient ("needs review") and the test counts that as a pass, so a Metallic theme could pass while its text is unreadable. The new check (`test/e2e/metallic.e2e.cjs`) hides the text, takes a picture of the window, looks at the background behind each control's own words or icon, finds the lightest and darkest background in it, and tests the real text colour against both (4.5:1 for text, 3:1 for icons). It runs for all ten themes in Metallic, plus a Customize Theme example, and confirms High Contrast and forced colours are still flat. The accessibility test now runs Glass and Metallic on all ten themes (Glass was four). A deliberate-failure case proves the check catches a finish that's too bright. |

**3.13.1, richer Metallic and Glass** (🙋 asked for on 2026-11-26 after comparing the two installed apps side by side; ✅ released in [3.13.1](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.13.1)):

| Feature | Size | Details |
|---|:-:|---|
| ✅ 🙋 Metallic closer to Recon Browser | S | Bevelled button plates, five-band diagonal brushing on dialogs and pop-ups, glossier main buttons, a full-width tab stripe, white text boxes on light themes and a search box set into the find bar. |
| ✅ 🙋 Glass closer to Recon Browser | M | A pane for every toolbar button with a soft edge, a white sheen and bright top line on bars and dialogs, a stronger frost, deeper shadows, a raised current tab and an accent glow on search boxes. Now in its own `shared/theme/glass.css`. |
| ✅ 🛡️ Contrast comes first | S | The measured test now covers Glass in every theme as well (it found a shortfall in the released Mist theme). Recon Browser's dialog shading strengths are used on Night, Forest and Dusk. Its values fail the test on the six themes with light dialogs, so Reader's are gentler there. |

## v3.14 — Your apps at a glance

🙋 See the other Recon Towers apps from inside this one, and tidy the toolbar. Raised by the owner on 2026-11-18; the owner said to build it on 2026-11-28. ✅ **Released 2026-11-30.**

| Feature | Size | Details |
|---|:-:|---|
| ✅ 🙋 Apps status | M | A small indicator in the toolbar that says whether other Recon Towers apps are **linked**, **found but not linked**, or **not installed**. Click it to see every app in the suite: installed or not, running or not, linked or not, with buttons to link it or open it. Finding an app never links it: you approve once, as now. If App Link is off, it says so and offers to turn it on. Needs the installed list and Apps panel planned in [docs/app-suite.md](docs/app-suite.md), which RT Story Tracker builds first (its v3.8). New apps appear here by an update, with no change to how the rest works. It also shows when an installed app has a newer version, with a button to update it or download it. Whether two apps can link is decided by their App Link versions, not their app versions, so an ordinary release never breaks a link. |
| ✅ 🙋 A toolbar you control | M | Hide, reorder and shrink the buttons on the right, show a name beside each icon if you want, and add a *Read Aloud* button, which is only in the View menu today. Anything hidden stays in the menus and in `Ctrl+K`. |

## v3.15 — Writing patterns

🙋 Find the habits that make writing sound machine-made, so you can fix them. Raised by the owner on 2026-11-27, for every app that edits text (see `docs/app-suite.md`). **The owner said go on 2026-11-30. All three features below are built and on main; 3.15.0 was released on 2026-12-07.**

| Feature | Size | Details |
|---|:-:|---|
| 🙋 Writing patterns check | M | Finds repeated words and phrases, repeated sentence openings, very even sentence lengths and stock phrases, with the reason for each. It runs on your computer with no AI. Each one is a mark you accept, reject or ignore, and none is applied by itself. |
| 🙋 Your own banned phrases | M | A list kept per folder, counted across a whole folder or series, and shared with the other Recon Towers apps. It can be exported as a "never write these" block for an AI session. |
| AI pass (optional) | S | For what rules can't see, with your own AI service or a local model. Off until you turn it on. |

## Shared spelling (not scheduled)

🙋 A shared spelling module for every app that edits text, raised by the owner on 2026-11-28. **Not started and not scheduled: it waits for the owner's word.** It would live in `recon-core` and each app would take it in as it does read aloud, so every app still works on its own. Today Reader has spell check in its editor, and what the other apps have differs (see `docs/app-features.md`).

| Feature | Size | Details |
|---|:-:|---|
| 🙋 One dictionary of your own | M | The words you add are kept once, on your computer, and every Recon Towers app uses them, so a word is taught once. |
| 🙋 Spell check in every app | M | The same checking wherever you write. |
| 🙋 Several languages in one document | L | Dictionaries for more than one language, with the language worked out word by word, so French, Latin, Italian or German words in a story aren't marked as mistakes. |

Raised by the owner on 2026-11-30: the Writing studio is split into smaller releases, so each can be tested on its own.

## v3.16 — Git built in

✅ **Released in [3.16.0](https://github.com/neogentrics/rt-markdown-reader/releases/tag/v3.16.0) on 2026-12-09.**

| Feature | Size | Details |
|---|:-:|---|
| ✅ Git built in | M | Moved from *Later*. Changed files are marked in the Files panel; compare with the last commit, and commit, from the app. Built: a **M** or **N** mark on each changed or new file and a dot on folders that hold a change, a **Git · branch · n changes** list with **Compare** and a **Commit** form (only the ticked files, your Markdown files start ticked). It never pushes, discards or rewrites anything, and never runs a folder's own hooks or settings that name a program (a folder you open may be hostile; a test opens one). It says what it does when Git isn't installed. |
| ✅ The shared theme `v0.5.0` | S | Taken in with the shared list of themes (`themes.json`); the picker is built from it, so every theme in the shared set is a choice and one added later appears with no change here. It also brings the Crystal look and a colour of their own for buttons. |
| ✅ One update notice | S | The card that says a new version is ready is now the one shared by every Recon Towers app, with a **Later** button. |
| ✅ Screenshots, retaken | S | The docs' screenshots that still said Neo Markdown Reader were retaken in RT Markdown Reader, with made-up documents. |

**Decisions made while building it** (the owner can change any of them): marks are on by default, with a switch in *Preferences → General*; the app never runs hooks or signs, so it won't commit where a folder signs its commits (Git does that); a commit takes only the files you tick, and shows every changed file, not only Markdown; with no name and email in Git it asks for them for that commit and saves nothing; it won't commit on a detached HEAD or mid-merge. Not built, on purpose: push, pull, discard, branches, history, merge, and `git init`.

## v3.17 — Publish a folder as a website

| Feature | Size | Details |
|---|:-:|---|
| Publish a folder as a website | M | Turns a folder of Markdown documents into a small website you can upload: one page per document, a menu to move between them, search, and your theme. It is plain files, ready for GitHub Pages or any web host, with nothing to run on a server. Good for a notes wiki, documentation, or a story's lore pages. |

Also in 3.17: a gear for Settings, the Recon Towers apps button fixed at the far right in its own colour, and the Split view button only when two documents are open.

## v3.18 — One picker and your own typefaces

Takes in the shared theme `v0.7.0`.

| Feature | Size | Details |
|---|:-:|---|
| One picker | M | The moon button’s menu draws colours, look and typeface as three separate choices, from the shared lists. Crystal’s blue version is a tick box. |
| Six typefaces | S | Atkinson Hyperlegible Next, Lexend and OpenDyslexic (easier to read), Inter, Literata and JetBrains Mono, under the SIL Open Font License. The fifteen typefaces already there stay. |
| Add your own font | M | woff2, woff, ttf or otf, up to 5 MB, up to 40. Kept on your computer, checked again before it is kept, never uploaded; the licence is yours. |
| The look behind screens | S | The look’s texture sits behind the window and full-window screens, and gently under the text you read. High Contrast, printing and exports stay plain. |

## v3.19 — Fedora and supported systems

| Feature | Size | Details |
|---|:-:|---|
| Fedora package | M | A native `.rpm`; the AppImage no longer needs libfuse2. The window opens on Fedora 45. |
| Git without Git | M | The Git panel works on a computer with no Git installed; an installed Git is used when there is one. |
| Supported systems | S | Windows 10 version 22H2 or later, 64-bit, no server editions: the installer and portable file say so. An installed copy keeps working. |
| Tab fixes (3.19.1) | S | Every tab can be reached (arrows and a list), reordering shows where the tab will land, and tabs can be dragged between windows. |

## v3.20 — Closing never loses work, and alignment

| Feature | Size | Details |
|---|:-:|---|
| Save on close | M | Every way of closing saves first; a never-saved document asks where; a failed save keeps it open. The shared part is in `recon-core`. |
| Typed dialogs | S | A dialog with something typed asks before Esc or Cancel throws it away. |
| Alignment | M | Left, center, right and justify while editing. Saved in the file, and shown when reading, after reopening and in exports. |

## v3.21 — A shorter toolbar

| Feature | Size | Details |
|---|:-:|---|
| Shorter default toolbar | M | Edit, Search, Read Aloud, Theme, Preferences and the apps button. A toolbar someone had changed stays theirs. |
| One Search button | M | Words in the document, files and headings, from one box. |

## v3.22 — What’s new

| Feature | Size | Details |
|---|:-:|---|
| What’s new window | S | After an update, what changed, once. Also under Help. The window is shared with the other apps through `recon-core`. |

## v3.23 — Suggestions while you type

| Feature | Size | Details |
|---|:-:|---|
| Formatting marks | S | Typing #, ==, * or [ says in plain words what each one makes. |
| Word completion | M | From the document’s own words, then an English dictionary. Tab accepts; Enter always makes a new line. |

## v3.24 — Add-on gallery

| Feature | Size | Details |
|---|:-:|---|
| Add-on gallery | M | Browse add-ons and install them from inside the app, each one still approved by you. |

## v3.25 — Ribbon and shared looks

| Feature | Size | Details |
|---|:-:|---|
| Ribbon layout | M | Preferences offers Classic or Ribbon. The ribbon is the shared one in `recon-theme`. |
| Follow linked apps’ look | S | Linked apps change theme, look and colour-safe together, with a switch to turn it off (`appearance` in [app-link.md](docs/app-link.md)). |
| Shared themes | S | A theme of your own saved in one Recon Towers app is offered in the others. |

## v4.0 — Book projects

🙋 The last big feature. **4.0 is where big features stop for now, not a finish line.** After it the app moves with small releases: a new minor version (4.1, 4.2 and so on) for a feature, and a patch (4.0.1) for a fix. A new big version only if the owner decides something large is needed.

| Feature | Size | Details |
|---|:-:|---|
| 🙋 Book projects | L | A project that puts a folder of chapters in order, with front and back matter and word-count goals per chapter and per day. One click exports the whole book as an EPUB, a print-ready PDF (trim sizes such as 6×9 with mirrored margins) and a Word file. |

## Later — only if needed

💡 Ideas kept for later, if people ask for them.

| Feature | Size | Details |
|---|:-:|---|
| Shared review | L | Comments that other people can see and answer. It needs a sharing service, so it's an open question whether it's worth it. |
| Phone companion | L | Read, highlight and listen on a phone, kept in step through the same sync folder. Not decided: the options, costs and questions for the owner are in [docs/mobile-companion.md](docs/mobile-companion.md). |
| Writing together live | L | Several people editing one document at the same time. Like shared review, it needs a service in the middle. |

## Ongoing — Polish & distribution

| Feature | Size | Details |
|---|:-:|---|
| Code signing (Windows) | S | Removes the *Windows protected your PC* warning. Needs a paid code-signing certificate; 2.1 makes the builds ready to use one. |
| Signed & notarized Mac app | S | Removes macOS's *cannot be opened because the developer cannot be verified* warning. Needs an Apple Developer membership (yearly fee). |
| 🔨 Store listings | S | `winget`: 3.2.0 was submitted on 3 November 2026 ([microsoft/winget-pkgs#469811](https://github.com/microsoft/winget-pkgs/pull/469811)) and is waiting for Microsoft's review; each later release is submitted the same way. Then the Microsoft Store and Flathub for Linux. |
| Keeping dependencies up to date | S | Regular updates and security fixes, starting with the open Dependabot alert. |

## Open decisions

1. **How long should edit permission last?** ✅ *Decided:* ask the first time, offer *Just this time* / *Always for this file* / *Always for this folder*, defaulting to *Just this time*.
2. **Menu bar visible by default?** ✅ *Decided:* yes, with an option to auto-hide (shipped in 1.1.0).
3. **Which languages may *Run* execute?** ✅ *Decided:* JavaScript and Python only (shipped in 2.0.0). Shell stays off.
4. **Password lock: locked copy or replace the original?** ✅ *Decided:* a locked copy by default, with a checkbox to move the original to the Recycle Bin (shipped in 2.0.0).
5. **Where should pasted images go?** ✅ *Decided:* an `images` folder next to the document (shipped in 2.2.0).
6. **Wiki links aren't standard Markdown.** ✅ *Decided:* `[[Name]]` by default (the same as Obsidian), with *Edit → Insert Standard Markdown Links* to write `[Name](path.md)` instead (shipped in 2.3.0).
7. **How much version history to keep?** ✅ *Decided:* every save for 30 days, then one a day, up to 1 GB in total (shipped in 2.2.0).
8. **What should 3.0 focus on?** ✅ *Decided:* add-ons and the app in your language (3.0), then sync (3.1); Git and shared review only if they're needed.
9. **Natural voices: on the computer, or a cloud service?** The voices Microsoft Edge reads with come from an online service only Edge can use. The choices were neural voices that run offline on your computer, Microsoft's Azure voices with your own key, or reaching Edge's service unofficially. ✅ *Decided:* offline voices that run on your computer — free, private, and working without internet (3.2).
10. **Which AI services come first?** ✅ *Decided:* all of them in 3.3: Claude, OpenAI, Gemini, Mistral, OpenRouter, and local models (Ollama, LM Studio, or any OpenAI-compatible server). The model lists come from each service, so new models appear without an app update.
11. **Signing in with a Claude account.** Anthropic doesn't currently offer a "Sign in with Claude" that lets other apps use a Claude plan. ✅ *Decided:* 3.4 goes through the Claude apps instead: the connector lets Claude use the reader, and Claude Code lets the reader use Claude. If Anthropic adds a sign-in for apps, it can replace the Claude Code step.
12. **How should the app talk to n8n?** *Decided:* through workflow webhooks, which every n8n setup has (self-hosted or n8n Cloud); an n8n API key is optional, only to list workflows by name. The app never runs a workflow without showing what it will send.
13. **How should the app sign in to Notion?** *Decided:* with a Notion *internal integration* token that you create in Notion and share with the pages you choose. Notion's full sign-in (OAuth) needs a web server in the middle, which this app doesn't have.
14. **Updating an install for everyone on the computer.** Those files need administrator rights to replace. Running the whole app as administrator would remove the prompt, but a document viewer shouldn't run with those rights, because every file it opens would be handled with full control of the computer. *Proposed:* keep the single Windows prompt for now; the Recon Towers app store can later bring a small background updater that asks once, at install.
