# Editing a document

Documents open read-only, so nothing changes by accident.

1. Click **Edit** in the toolbar, or press `Ctrl+E`.
2. The app asks first. Choose **Just This Time**, or allow it always for that file or folder.
3. Type, then press `Ctrl+S` to save.
4. Click the button again to go back to reading.

The original is backed up before the first save. Change what you've allowed in [Preferences → Editing](#do=preferences:editing).

While you edit, the **left side is what you type**, with its Markdown marks, and the **right side is how it will look**. The paragraph you're on sits level on both sides and is lightly marked on the right. Scrolling one side moves the other. To scroll them separately, untick **View → Scroll Both Sides Together While Editing**. Click a paragraph on the right and the cursor goes to it on the left.

## Lists

Start a line with `- ` or `1. `, or use the list buttons. **Enter** makes the next item, **Tab** moves it a level in and
**Shift+Tab** back out, and Enter on an empty item ends the list, putting any later numbers back.

## Alignment

The first four buttons on the editing bar set **left**, **center**, **right** and **justify** for the paragraph, heading, list or table the cursor is in, or for everything you've selected. Click the lit one again to take it off.

Markdown has no alignment of its own, so it's saved as a small HTML wrapper that GitHub and most viewers understand:

```
<div align="center">

Your text, still in Markdown.

</div>
```

## Closing

If the computer ends the app without asking (signing out of Linux does), what you hadn’t saved is brought back the next
time you open it. A file that changed in the meantime gets a “(recovered)” copy instead. Password-locked documents are
never copied, so save those before you sign out.

Closing never loses work, whether you close a tab, a window or the app, restart to update, or shut the computer down.

- A file that already has a place is **saved** as it closes.
- A new document that was never saved **asks where** to save it. Cancel, and nothing closes. Only an empty one closes without asking.
- If saving fails (the file is read-only or gone, or another program changed it), it **stays open** and says why.
- Work that was never saved is also copied into the app's own data folder while it's open, and comes back after a crash.
- A dialog you've typed in asks before **Esc** or **Cancel** throws your typing away.

## Going back

- **Version History** (`Ctrl+Shift+Y`) keeps earlier saves, so you can compare and restore them. It's under **Edit → Compare and History**.
- **Backups** are in the folder you can open from [Preferences → Editing](#do=preferences:editing).

## Writing faster

- Paste a picture and it's saved in an `images` folder next to the document.
- Paste from a spreadsheet and it becomes a table. **Edit → Edit Table…** edits one in a grid.
- Paste from a web page or Word and it becomes Markdown.
- **File → New from Template** starts a meeting note, README, checklist or report.
- **File → This Document → Import Word Document…** brings in a `.docx`.

## Suggestions while you type

- Type `#`, `==`, `*` or `[` and a short list shows what each one makes, such as a heading, a highlight, bold words or a link.
- After a few letters of a word, the list offers words from your document first, then from an English dictionary. After a whole word, only your document’s longer words are offered.
- **Arrows** choose, **Tab** accepts, **Escape** closes the list. **Enter** always makes a new line.
- Each of the two can be switched off under **View**, or in [Preferences → Editing](#do=preferences:editing).

## Writing patterns

**View → Writing Patterns** points out habits in what you've written: repeated words and phrases, sentences that start the same way or run to very even lengths, stock phrases, a few overused sentence shapes, and the phrases on your never-write list. Each is listed with its reason and marked in the text. It knows English only, runs on your computer, and sends nothing anywhere.

- Click the words on a card to go to them, and use the arrows if there's more than one place.
- **Accept** takes you to the words in the editor, so you can fix them. It asks to edit first. If the phrase on your list has a replacement, that's put in for you. `Ctrl+Z` undoes it, and nothing is saved until you save or close.
- **Reject** means it's fine here. That mark stays hidden in that spot.
- **Ignore** means it's fine in this folder: it stops being marked here and in the folders inside.
- **Hidden by you**, at the bottom, brings back anything you rejected or ignored. **What to check** switches each check on or off.

For a locked document, or one you haven't saved, your choices are kept only until it's closed or locked. On a narrow window the panel takes the sidebar's place; close it, or ask for the sidebar's lists from the menu, to get the sidebar back. The checks don't judge grammar or spelling, and make no promise about AI detectors.

### The AI pass (optional)

The checks above run on your computer. If you also want a second opinion, the panel has an **AI pass (optional)** section. It's off until you turn it on, and it needs AI Assist to be set up first (*AI Assist Settings…* in the section takes you there).

- Press **Ask the AI to look** and the open document, or your selection if you've selected something, is sent to your AI service. One press is one request. Nothing is sent at any other time, and a locked document is never sent.
- It points out habits and says why. It never rewrites, so there's no replacement to accept: **Accept** just takes you to the words.
- A model can be wrong or make things up. Any note about words that aren't in your text is left out, and the panel says how many. **Reject** and **Ignore** work as for any other mark, and **Clear AI notes** removes them all.
- Turn the switch off and the notes are forgotten.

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
