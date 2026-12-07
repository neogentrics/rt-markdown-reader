# Editing a document

Documents open read-only, so nothing changes by accident.

1. Click **Edit** in the toolbar, or press `Ctrl+E`.
2. The app asks first. Choose **Just This Time**, or allow it always for that file or folder.
3. Type, then press `Ctrl+S` to save.
4. Click the button again to go back to reading.

The original is backed up before the first save. Change what you've allowed in [Preferences → Editing](#do=preferences:editing).

## Going back

- **Version History** (`Ctrl+Shift+Y`) keeps earlier saves, so you can compare and restore them. It's under **Edit → Compare and History**.
- **Backups** are in the folder you can open from [Preferences → Editing](#do=preferences:editing).

## Writing faster

- Paste a picture and it's saved in an `images` folder next to the document.
- Paste from a spreadsheet and it becomes a table. **Edit → Edit Table…** edits one in a grid.
- Paste from a web page or Word and it becomes Markdown.
- **File → New from Template** starts a meeting note, README, checklist or report.
- **File → This Document → Import Word Document…** brings in a `.docx`.

## Writing patterns

**View → Writing Patterns** points out habits in what you've written: repeated words and phrases, sentences that start the same way or run to very even lengths, stock phrases, a few overused sentence shapes, and the phrases on your never-write list. Each is listed with its reason and marked in the text. It knows English only, runs on your computer, and sends nothing anywhere.

- Click the words on a card to go to them, and use the arrows if there's more than one place.
- **Accept** takes you to the words in the editor, so you can fix them. It asks to edit first. If the phrase on your list has a replacement, that's put in for you. `Ctrl+Z` undoes it, and nothing is saved until you save.
- **Reject** means it's fine here. That mark stays hidden in that spot.
- **Ignore** means it's fine in this folder: it stops being marked here and in the folders inside.
- **Hidden by you**, at the bottom, brings back anything you rejected or ignored. **What to check** switches each check on or off.

For a locked document, or one you haven't saved, your choices are kept only until it's closed or locked. On a narrow window the panel takes the sidebar's place; close it, or ask for the sidebar's lists from the menu, to get the sidebar back. The checks don't judge grammar or spelling, and make no promise about AI detectors.

### Your never-write list

Words and phrases you never want in your writing. Open it with **Your never-write list…** at the bottom of the Writing Patterns panel, or press `Ctrl+K` and type "never".

- **Add** a phrase, and optionally what to say instead. A `*` stands for any one word, so "a * of" finds "a lot of" and "a number of". **Change** or **Remove** any of them.
- There's a list for **Everywhere**, and you can keep one for a folder. A folder's list covers the folders inside it, together with the list for everywhere.
- **Count across the open folder** shows how often each phrase appears in every document of the folder you have open, and in which book or part, so a habit shows across a whole series. Locked documents are left out and never opened.
- **For an AI session** gives you a block to paste at the start of a session, so it avoids your phrases. The built-in stock phrases are added only if you tick that box.
- **Stock phrases** lists the built-in ones that Writing Patterns marks. Untick any you don't mind, or add your own.
- **Keep or share the list** saves a copy, or imports one from another Recon Towers app or a plain text file with one phrase a line. If you move or rename a folder that has a list, choose it in the list and use **Reconnect this folder…** to say where it is now.

The list is one file, kept in the folder your Recon Towers apps share, so the others can use it too. If that file can't be read, nothing is written over it, and the window says why.

## Locking a document

**File → This Document → Protect with Password…** saves an encrypted copy. A forgotten password can't be recovered.

## Dictation

While you're editing, press `Ctrl+Alt+D` or the microphone button, and speak. Your words appear at the cursor at each pause. Press it again to stop.

The first time, the app asks to download the speech model, about 80 MB, one time only. After that it works offline, and what you say never leaves your computer. Choose your microphone in [Preferences → Reading Aloud](#do=preferences:voices).

## Citations

Cite your sources in the text, and the app writes the citations and the reference list.

```
---
bibliography: refs.bib
citation-style: apa
---

Most networks go unwatched [@smith2020, p. 50].
Others disagree [see @lee2018; @ross2021].
@lee2018 [p. 12] argues for a short plan.
```

1. Put a BibTeX (`.bib`) or CSL JSON (`.json`) file next to your document and name it in the front matter, or choose one library for all your documents in *Edit → Insert Citation*.
2. To use Zotero instead, choose **Use Zotero** there. Zotero must be open, with *Allow other applications on this computer to communicate with Zotero* ticked under *Settings → Advanced*. The app keeps a copy, so citations still work when Zotero is closed. Choose **Refresh** after adding sources.
3. While editing, type `[@` to pick from your sources, or use *Edit → Insert Citation*.

The style can be `apa`, `mla`, `chicago`, `ieee` or `harvard`. Set it in the same window, or per document with `citation-style`.

The reference list goes at the end, under a heading of your own if the document ends with one such as *References* or *Bibliography*. To put it somewhere else, add `<!-- bibliography -->` there. Exports include it all.

Titles appear as your library has them, so check their capitals against your style. `.csl` style files aren't supported. A key that isn't in the document's bibliography is shown in red.
