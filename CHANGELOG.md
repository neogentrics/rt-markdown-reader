# Changelog

All notable changes to RT Markdown Reader (Neo Markdown Reader until 3.4.1) are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [4.0.0] - 2026-12-28

### In short
- **Book projects:** a folder of chapters becomes a book, in order, with front and back matter and word goals.
- **The whole book:** one click makes a print-ready PDF, an e-book or a Word file.
- **Claude:** it can set up the book, put chapters in order and export it.

### Added
- *File → Export → Book Project…*: the open folder's documents as chapters, with front and back matter, a word goal per chapter and per day, and words written today.
- Print PDF at 5 × 8, 5.25 × 8, 5.5 × 8.5, 6 × 9, 7 × 10 or 8.5 × 11 inches: title page, copyright page on its back, contents with page numbers, each document on a new page, mirrored margins with the inside margin following the page count (KDP's table), and a blank last page with an even page count.
- The whole book as an EPUB, one chapter per document with working links between them, and as a Word file at the trim size.
- The book is kept as `book.rtbook` in the folder; earlier versions of it are kept in version history.
- Claude connector: `get_book`, `set_book` and `export_book`.

## [3.28.1] - 2026-12-28

### In short
- **Claude:** when it starts a command, it now hears if a window was already open in the app, and what the app answered.

### Fixed
- A command Claude started while a window such as Preferences was open acted behind that window, and Claude was only told it had started. It is now told which window was open, and any message the app showed in reply (#127).

## [3.28.0] - 2026-12-26

### In short
- **AI assist:** a model on your own computer is not offered for now. If yours used one, AI assist is switched off and says so once.
- **Claude:** asking it for an AI job before AI assist is set up no longer opens the settings window on your screen.

### Fixed
- With AI assist not set up, Claude was told an AI command had started while the AI settings window opened on your screen. It is now told nothing was done and why, and no window opens (#127).

### Removed
- AI assist's *On this computer* service, for the time being. A saved choice of it leaves AI assist off, says so once, and nothing goes to an online service unless you choose one.

### Changed
- Shared theme 0.14.1 (#126).

## [3.27.3] - 2026-12-26

### In short
- **Calmer bars:** each theme now has one colour on its bars and side panel, and Storm (dark) is a plain grey.
- **Easier to see:** the hint in an empty field is readable on every theme, and Metallic's buttons have a clearer edge.

### Changed
- Shared theme 0.14.0: one colour per theme on the bars and side panel (Christmas and Cyber keep their two); Storm (dark) is a plain storm grey; a clearer button edge in the Metallic look.
- Shared code 0.11.2: the What's New window wears the theme's look.

### Fixed
- The hint in an empty field (such as "Filter headings…") was hard to read on coloured bars ([#124](https://github.com/neogentrics/rt-markdown-reader/issues/124)).

## [3.27.2] - 2026-12-25

### In short
- **Numbered lists:** adding an item now moves the numbers that carry on under later headings, so none is used twice.
- **Quitting:** an error box no longer appears, or holds a Mac open, when the app closes while re-reading a folder.

### Fixed
- Closing while an open folder was being re-read raised an error box; on a Mac it kept the app from quitting ([#77](https://github.com/neogentrics/rt-markdown-reader/issues/77)).
- One Enter at the end of a numbered item left the same number twice further down the document ([#91](https://github.com/neogentrics/rt-markdown-reader/issues/91)). Removing an empty item moves those numbers back.

## [3.27.1] - 2026-12-25

### In short
- **Bigger windows:** Preferences, Help, About, Theme, Add-ons and Apps are one size, and grow with the app’s window.

### Changed
- Those windows take their size from the shared Recon Towers theme (recon-theme 0.13.0). Long text in them keeps a readable line length.

## [3.27.0] - 2026-12-25

### In short
- **Support us on Patreon:** a button in About opens our Patreon page in your browser. Nothing in the app depends on it.

### Added
- A **Support us on Patreon** button in Help → About RT Markdown Reader.

## [3.26.0] - 2026-12-24

### In short
- **New colours and looks:** the shared Recon Towers theme, redrawn. Choose a colour set, then light, dark or follow your computer.
- **Claude can do the app's jobs:** create, move and rename, highlight, export, report and start commands. It never deletes.

### Added
- The redrawn looks from the shared theme (recon-theme 0.12.0): new colour sets, a Light, dark or auto choice in the Theme menu and in Preferences, and two High Contrast themes. A theme that was replaced is moved to its successor, and you're told once.
- Connect Claude: open, create, move and rename (links, highlights and versions follow), highlight, bookmark, export, earlier versions, links, tasks and tags, the writing check, and the app's commands. Nothing is deleted or written over.

### Changed
- The look of the bars and buttons changes a good deal with the new theme.

### Fixed
- Renaming a document lost its highlights and notes, its earlier versions and its bookmark.
- The language name on a code block sat under the Run button.
- The app's own links in the Theme menu touched the heading below them.
- Under Neon Glow, a squeezed toolbar name sat on the button's lit rim.

## [3.25.2] - 2026-12-24

### In short
- **Easier to read:** code comments are darker in light themes, and in Customize Theme the name box no longer covers the line above it.

### Fixed
- Comments in code blocks were faint in the light themes, most of all in Sepia.
- The outline of the theme name box in Customize Theme crossed the text above it.

## [3.25.1] - 2026-12-24

### In short
- **Pop-ups use the window.** Preferences, Help, Theme, About, Add-ons and Apps grow with it and are one size.
- **Small fixes:** colour dots react to the pointer, Undo says when there's nothing to undo, and the app's name is no longer repeated inside the window.

### Fixed
- Preferences, Help, Customize Theme, About, Add-ons and Apps stayed one small size in a large window.
- The colour swatches in Customize Theme didn't change under the pointer.
- Undo and Redo with nothing to undo or redo did nothing and said nothing.
- The app's name showed in the toolbar and on the start screen as well as in the title bar.

## [3.25.0] - 2026-12-24

### In short
- **A ribbon, if you like one.** Preferences → Appearance → Layout → Ribbon puts the commands under tabs. Classic stays as it is.
- **One look across your apps.** Linked apps change theme together, and themes you save are offered in all of them.

### Added
- **Ribbon layout** (the shared ribbon of `recon-theme` 0.10.0): File, Home, Insert, Review, Read and View tabs. It can be
  folded to its tabs (`Ctrl+F1`) or hidden. Classic is the default.
- **Linked apps follow each other’s look**: theme, look and colour-safe (`appearance` in `docs/app-link.md`), with a switch
  in Preferences → Appearance to turn it off.
- **Themes of your own**, saved by name in Customize Theme and shared with the other Recon Towers apps.

## [3.24.0] - 2026-12-24

### In short
- **Add-on gallery.** Find add-ons from inside the app: View → Add-ons… → Browse Add-ons….

### Added
- **Add-on gallery** in the Add-ons window. The list is read from this project’s page on GitHub, only when you open it.
  Each download is checked against the list, and you approve what it does before it is installed.

## [3.23.0] - 2026-12-24

### In short
- **Help with the marks.** Type `#`, `==`, `*` or a square bracket while editing and a short list says what each one does.
- **Words finish themselves.** After a few letters, choose the word with Tab. Enter still just makes a new line.

### Added
- **Suggestions while typing in Edit view** ([#75](https://github.com/neogentrics/rt-markdown-reader/issues/75)).
  Typing `#`, `==`, `*` or `[` shows what it makes, in plain words. A word you are typing can be finished from the
  words already in your document, then from an English dictionary. Arrows choose, Tab accepts, Escape closes, and Enter
  always makes a new line. Each kind has its own switch, under **View** and in **Preferences → Editing**.

### Changed
- **The looks reach the whole window** (the shared theme, `recon-theme` 0.8.0): the area around the page, the format
  bar, the slide view and the What’s New window now take the look too. What you type and read stays as it was.

## [3.22.0] - 2026-12-23

### In short
- **What’s new, after an update.** The first time the app opens after updating, it shows what changed.
- **See it again any time.** Help → What’s New.

### Added
- **What’s new window.** After an update it opens once, with a few plain points for each version you hadn’t seen, and
  every change on one press. It doesn’t open on a first run. The notes are written in English.

## [3.21.0] - 2026-12-23

### Changed
- **A shorter toolbar** ([#78](https://github.com/neogentrics/rt-markdown-reader/issues/78)). A new toolbar has Edit,
  Search, Read Aloud, Theme, Preferences and the apps button, with their names shown when there is room. Bookmark, text
  size, Present, Export, Print and Help stay in the menus and in Customize Toolbar. A toolbar you had changed stays as
  you set it.
- **One Search button.** It finds words in the document and jumps to a file or heading by name. Ctrl+F and Ctrl+K work
  as before.
- **Customize Toolbar** can also be opened from the theme button.

## [3.20.1] - 2026-12-23

### Fixed
- **Closing right after Save As:** the new file could lose its editing permission at once, so closing the tab asked for it
  again, and stayed open if you said no.
- **Numbered lists:** pressing Enter twice to make room under a question now puts the later numbers back, and what you
  type there is its own paragraph ([#91](https://github.com/neogentrics/rt-markdown-reader/issues/91)).
- **The start screen’s card now takes the chosen look** (Metallic, Glass, Crystal and the others) instead of staying flat. ([#90](https://github.com/neogentrics/rt-markdown-reader/issues/90))

## [3.20.0] - 2026-12-23

### Changed
- **Closing never loses work.** Closing a tab, a window or the app (and Restart to update, or signing out) now saves every open file that has a place, without asking. A new document that was never saved asks where to save it, and nothing closes until it's saved. “Don't Save” and “Close Without Saving” are gone; only an empty new document closes without asking.
- A save that fails (read-only, gone, or changed by another program) keeps the document open and says why, with **Save As** where that's safe.
- A chapter from RT Story Tracker is **sent back** when its window closes. If it can't be sent, the window stays open. It's still never written to disk.

- **Unsaved changes survive being cut off.** When the system ends the app without asking (signing out of Linux does, as
  does a forced shutdown or a crash), the changes come back at the next start. Not for password-locked documents.

### Security
- Updated the parts with known faults, among them the HTML cleaner (dompurify 3.5.2) and the version reader inside the
  updater (semver 7.8.6).

### Fixed
- **Lists while editing:** Tab now makes a real sub-level in numbered lists (and Shift+Tab steps back), numbers follow,
  and the list buttons keep sub-levels. Enter on an empty item really ends the list. Tab no longer turns a paragraph
  into a code block.

### Added
- **Alignment:** left, center, right and justify buttons while editing. Saved in the file as `<div align="…">` around the
  text (Markdown inside it stays Markdown), and shown when reading, after reopening, in presentations and in exports.
- A dialog you've typed in or changed asks before **Esc**, **Cancel** or closing the window throws it away. So does a highlight note being typed.
- Work that was never saved is kept in the app's data folder while it's open, and comes back after a crash or forced shutdown.

## [3.19.2] - 2026-12-23

### Changed
- **The Linux `.deb` package is now called `rt-markdown-reader`**, the same as the `.rpm` (it was `neo-markdown-reader`). Installing this version over an older `.deb` removes the old package and keeps your settings. Windows, macOS, the AppImage and the `.rpm` are not affected.

## [3.19.1] - 2026-12-22

### Fixed
- **Every tab can be reached.** When tabs don’t fit, the strip now has arrows and a button that lists them all, and the tab you’re on stays in view.
- **A tab can be dragged back into another window**, in both directions. A window that gives away its last tab closes. There is also **Move to Another Window** on a tab’s right-click menu (the way to do it on Linux with Wayland).
- **Reordering by dragging is clearer:** a thick line shows where the tab will land, and holding it at either end scrolls to tabs that are out of sight.
- A tab with unsaved edits still stays where it is until you click Done, so nothing is lost.

## [3.19.0] - 2026-12-22

### Added
- **A Fedora package (.rpm).** Installing it brings Git along for the Git panel.
- **The Git panel works without Git installed.** Changes, comparing and committing are done by the app itself when the computer has no Git; an installed Git is still used when there is one.
- **The installer and portable file say when Windows is too old.** Windows 10 version 22H2 or later, 64-bit, is needed, and Windows Server is not supported. A copy that is already installed keeps working, and is not offered updates there.

### Changed
- **The AppImage no longer needs libfuse2** to be installed first.

### Fixed
- **The window now opens on Fedora 45.** The app no longer asks the system keyring for anything at launch unless there is something saved in it.

## [3.18.0] - 2026-12-22

### Added
- **One picker for colours, look and typeface** in the theme menu (the moon button): the colours, the look and the typeface are chosen on their own, so a look never changes your colours. Crystal has its blue version (with orange buttons) as a tick box under it.
- **Six typefaces that come with the app:** Atkinson Hyperlegible Next, Lexend and OpenDyslexic (marked “Easier to read”), and Inter, Literata and JetBrains Mono. The typefaces you already had stay, and so does what you saved.
- **Add your own font** (woff2, woff, ttf or otf, up to 5 MB each, up to 40). It is kept on your computer in the app’s data folder and never sent anywhere. You are responsible for the licence of any font you add.
- **The look’s texture now sits behind windows and full-window screens**, and gently under the text you read. High Contrast, forced colours, printing and exports stay plain.

### Changed
- **Takes in the shared theme `v0.7.0`** (it was `v0.6.0`). Saved themes, looks and typefaces keep working. Exports keep to the typefaces they had; the new ones are for reading in the app.

## [3.17.4] - 2026-12-15

### Fixed
- **Running the Windows installer while the app is open.** It says the app is open and lets you choose Retry, which closes it (it still asks about unsaved edits), or Cancel. If the old version can't be removed, it offers to install over it, in place of “Failed to uninstall old application files”.
- **Restart to update asks about unsaved edits before the installer starts.** Before, the installer could close the app while that question was still on screen.

## [3.17.3] - 2026-12-15

### Added
- **Five more looks:** Neon Glow, Matte, Retro CRT, Holographic and Carbon, beside Solid, Metallic, Glass and Crystal. Pick one under Appearance, on the moon button or in the View menu. The page you read and the editor stay flat under all of them, and High Contrast keeps its flat look.

### Changed
- **Takes in the shared theme `v0.6.0`** (it was `v0.5.0`): the five looks. The themes' colours, Metallic, Glass and Crystal are the same bytes.

## [3.17.2] - 2026-12-14

### Added
- **Edit a chapter from RT Story Tracker and send it back.** It opens in a window of its own with a preview and **Send Back**, held in memory only: nothing of it is written to disk, so password-protected books are safe. Needs RT Story Tracker 3.16.2 or later, and the two apps linked. ([#79](https://github.com/neogentrics/rt-markdown-reader/issues/79))

## [3.17.1] - 2026-12-14

### Fixed
- **3.17.0 did not start.** It showed an error box and no window, on every system. A part it needs was left out of the installed app. ([#84](https://github.com/neogentrics/rt-markdown-reader/issues/84)) 3.17.0 cannot update itself: download the 3.17.1 installer and run it. Your settings and documents are not touched.

### Added
- **Click a paragraph on the reading side while editing** and the cursor goes to it on the typing side, level with it. ([#74](https://github.com/neogentrics/rt-markdown-reader/issues/74))

## [3.17.0] - 2026-12-14

### Added
- **Publish a folder as a website** (*File → Website from Folder…*, or right-click a folder in the Files panel). It turns a folder of Markdown documents into a small website of plain files: one page per document, a menu to move between them, search, and your theme, ready for any web host. Your folder is never changed; locked documents, and files your `.gitignore` or `.publishignore` name, are left out. Guide: `docs/publish-website.md`.

### Changed
- **Settings is a gear.** The Preferences button shows a gear instead of a sun-like star, so it's no longer mistaken for a brightness or theme button.
- **The Recon Towers apps button has its own icon and colour**, stays at the far right of the toolbar and can't be removed. If you had hidden it, it comes back. High Contrast and forced colours keep their own colours.
- **The Split view button shows only when two documents are open.** `Ctrl+\` and the menu work as before.

## [3.16.2] - 2026-12-13

### Fixed
- **Choosing a heading in the Outline while editing now moves both sides.** Before, only the reading side jumped, and you had to scroll the typing side to find the same place. ([#74](https://github.com/neogentrics/rt-markdown-reader/issues/74))
- **`==highlighted==` words are marked on the typing side too**, not only on the reading side.
- **The typing side and the reading side now line up.** The same paragraph sits at the same height on both, scrolling either side moves the other, and the paragraph your cursor is in is lightly marked on the reading side. Clicking **Edit** opens the typing side where you were reading. **View → Scroll Both Sides Together While Editing** turns the lining-up off.

## [3.16.1] - 2026-12-12

### Fixed
- **A crash dialog, “write EPIPE”, from the update check.** If the program that started the app went away, the update check (and any other message the app writes) could throw that error. A closed output is now ignored, the update library gets a logger that cannot throw, and any other unexpected error is saved to `crash.log` in the app's data folder and shown once in plain words while the app keeps running. ([#69](https://github.com/neogentrics/rt-markdown-reader/issues/69))

## [3.16.0] - 2026-12-09

### Added
- **A fourth look, Crystal:** cut and bright, with hard-edged facets of light on the toolbar, tabs, sidebar and dialogs, and round faceted buttons on the read-aloud bar. With *Colour-safe* on, Crystal is blue with orange buttons. The page and the editor stay flat, as in the other looks.
- **Git built in.** If the folder you open is a Git repository, the **Files** panel marks each changed file (**M**) and new file (**N**), and each folder that holds a change. **Git · main · 3 changes** opens the list, with **Compare** beside a changed file (it opens the file as it was at the last commit beside what it says now) and a **Commit** form: tick the files, write a message, press Commit. Your Markdown files start ticked and other files don't. It runs the Git on your computer, on the folder you opened, and sends nothing anywhere.
- **Safe on a folder you didn't make.** A repository's own settings can run programs. The app never lets them: it switches off the file-system monitor, hooks, filters, text converters, external diffs and signing programs for every call, runs Git without a shell and never from inside the folder, and only ever runs the few commands it needs. It **never pushes, discards or rewrites anything** (no amend, reset, rebase or stash); a commit only adds a commit. It won't commit while a merge is half-done, when you aren't on a branch, or when the folder signs its commits, and says why. Tests open a hostile repository and check that nothing in it runs.
- **When Git isn't there**, the panel says so in one line, with a link to git-scm.com. When your name and email aren't set in Git, the commit form asks for them for that one commit and saves nothing. *Preferences → General* has a tick box to switch it all off.
- **More themes.** The theme picker now has every theme in the shared list (Cyber, Obsidian, Slate, Plum, Ocean, Azure, Evergreen, Evergreen Soft, Crimson, Scarlet, Solar, Aero, Aero Sky, Blue/Orange and two colour-blind friendly themes), in the toolbar's theme menu, *View → Theme* and *Preferences*. The picker is built from the list, so a theme added to the shared set appears without a change here. Your saved theme is unchanged, and the ten themes look as they did.

### Changed
- **Buttons stand apart.** In every theme and look except High Contrast, buttons now have a colour of their own, from across the colour wheel from the theme's. That includes the editor's formatting bar, the buttons that appear over selected text, the Writing patterns buttons and the study-card grades. **Save** and the main buttons keep the theme's accent, and **Done** is ringed while you edit.
- **Takes in the shared theme `v0.5.0`** (it was `v0.2.0`). The ten themes' colours, Metallic and Glass are the same bytes; it adds the themes above, the list they come from (`themes.json`), Crystal and the button colours.
- **Docs:** screenshots that still showed the old name, Neo Markdown Reader, were retaken in RT Markdown Reader, with made-up documents.
- **One update notice, with a Later button.** The card that says a new version is ready (or, for a copy that can't update itself, available) is now the notice shared by every Recon Towers app, from `recon-core`. It floats at the bottom centre, has **Restart to update** (or **Open the download page**) and **Later**, and covers nothing. **Later** hides it until Reader is next started or a newer version is ready, in every window, and leaves a small dot on the Help button (on Preferences if Help is hidden); **Help → Restart to Update** stays. Escape on the card means Later. If Reader can't restart yet (dictating, or making audio) the card says why. It is solid in every theme and look, and its text and edges are measured against the themes in a test.

## [3.15.0] - 2026-12-07

### Added
- **Writing patterns** (*View → Writing Patterns*, also in `Ctrl+K`): a panel that lists each pattern with its reason and marks it on the page and in the editor. **Accept** takes you to the words in the editor, or puts in the replacement you gave a phrase on your own list (undoable, and nothing is saved until you save). **Reject** hides that mark in that spot. **Ignore** stops marking it in that folder and the folders inside. Both can be undone, and each check can be switched off. Nothing about a locked document is stored.
- **The checks** behind it: repeated words and phrases, sentences that start the same way, very even sentence lengths, stock phrases and two overused sentence shapes, each with its reason. They run on your computer with no AI, in English, and change nothing.
- **Your never-write list** (*Writing Patterns → Your never-write list…*, also in `Ctrl+K`): add, change and remove phrases on screen, in a list for everywhere and one for any folder that covers the folders inside it. A `*` stands for any one word, and a phrase can have a replacement that **Accept** puts in. The lists are one file the Recon Towers apps can share. The same window **counts your phrases across the open folder** (locked documents are never opened), **copies a block to paste into an AI session** (the built-in stock phrases only if you tick that), lets you **switch built-in stock phrases off or add your own**, **reconnects a folder you moved or renamed** so its list follows, and **imports and saves copies** of the list (or imports plain text, one phrase a line). A list file that can’t be read is never written over.
- **An optional AI pass** for Writing patterns, off until you turn it on in the panel (*AI pass (optional)*). It uses the AI service you set up in AI Assist, and sends the open document (or your selection) only when you press **Ask the AI to look**, one request each press, and never from a locked document. It points out habits and says why; it never suggests rewrites. Anything it says about words that aren’t in your text is thrown away. Its notes are marks like the others: accept, reject or ignore each, and nothing in your document changes by itself.

### Changed
- **Docs:** the notes on *Writing patterns* say what Reader has built, and the example of a banned phrase is a made-up one.
- **Tests:** every test now deletes the temporary folders it makes, so a test machine no longer fills up; a few timing-dependent end-to-end waits were made patient enough for slow Mac and Windows runners.

## [3.14.0] - 2026-11-30

Your apps at a glance.

### Added
- **Your apps at a glance.** A button at the right end of the toolbar (also *View → Recon Towers Apps…*, and *Preferences → Linked Apps*) lists every Recon Towers app as **Linked**, **Found, not linked**, **Installed, not running** or **Not installed**, with a button to **Open**, **Link** or **Get it**. Its dot is green, amber or grey, or an empty ring when App Link is off, where the list offers to turn it on. Finding an app never links it. A linked app that's open shows a short line about what it's doing. The list looks when it's opened, when you press **Refresh** and when a link changes, never on a timer. It matches the panel in RT Story Tracker.
- **The installed list**, so apps are found while they're closed. Reader says it's installed in `installed/rt-markdown-reader.json` in the App Link folder (the Windows installer writes it and the uninstaller removes it), and reads the others'. It only ever starts an app from the suite's list, when you press **Open**.
- **Newer versions.** When the Recon Towers site publishes its list of latest versions, the panel shows **Update available** with both numbers. It's asked for only when the list is open, at most once a day, with nothing about you in the request. Whether two apps can link depends on their App Link versions, never their own.
- **A toolbar you control.** *View → Customize Toolbar…* (also under *Preferences → Appearance*, or right-click the buttons): hide the buttons on the right, move them up and down, make them small, or show a name beside each icon. Edit and the apps button keep their places but can be hidden, and Save always shows when there's something to save. Anything hidden stays in the menus and in `Ctrl+K`, and the tutorial shows a hidden button while it needs it. The choice travels with your synced preferences.
- **Read Aloud on the toolbar.** It was only in the View menu.
- **App Link:** a linked app can ask Reader's `status`. It learns only the file name of the saved document in front, that Reader is exporting audio, or nothing (for a locked or unsaved document). `hello` now says `minProtocol`.

### Fixed
- Just after the natural voices finished downloading, the voice menu could go back to **System default**, though the new voice was saved.
- In a narrow window the buttons at the right end of the toolbar were cut off. Now the ones that don't fit move into a **More** menu.
- **Blue with Metallic:** the toolbar buttons now sit on a faint dark plate instead of a light tint, so their white words are easier to read on Windows and Mac. This comes from the shared theme, `recon-theme` `v0.2.0`, which Reader now takes in. Nothing else in Reader looks different.

### Changed
- **Read aloud's engine is now shared code.** The five files that download the natural voices and make speech moved, unchanged, into `recon-core`, a module the Recon Towers apps share, so another app can use the same engine. Reader takes them back in at a tag, into `src/main/core/read-aloud/`. `core.lock` records the tag and a hash of every file, and a test fails if a copy is changed here; to change them, change them in `recon-core`, tag it, and run `node scripts/core-sync.mjs <tag>`. Building and testing Reader need no access to that repository. Nothing about reading aloud changes.
- **So are the themes and looks.** The colour themes, Metallic, Glass and the *Customize Theme* colours moved, unchanged, into `recon-theme`, shared by the Recon Towers apps, and Reader takes them back in at a tag, into `src/renderer/shared/theme/`, with `theme.lock` and `node scripts/theme-sync.mjs <tag>`. The same kind of test fails if a copy is changed here. The built app is byte for byte what it was.

## [3.13.1] - 2026-11-27

Richer Metallic and Glass.

### Changed
- **Metallic is deeper.** Toolbar buttons are properly bevelled plates (a dark edge, a bright line along the top, a shaded lower lip and a shadow) instead of pale outlines. Dialogs and pop-ups are brushed in five bands of light and shade running corner to corner. The main buttons are glossier, the current tab's accent stripe runs its whole width, text boxes on light themes are crisp white instead of shaded grey, and the search box is set into the find bar.
- **Glass is a material of its own.** Every toolbar button is now a small pane with a soft edge, a bright top line and a shadow. The bars, dialogs and pop-ups have a white sheen, a stronger frost and deeper shadows, the current tab is a raised pane, the main buttons sit under glass, and the search boxes have a glow in your accent colour. With colours chosen in *Customize Theme*, the panels keep the sheen over your colour.
- Both now follow the finish in Recon Browser, another of our own apps, as far as the text stays readable. On Night, Forest and Dusk, Metallic dialogs use the same five strengths of light and shade. On the themes with light dialogs (Paper, Sepia, Mist, Blue, Red and Yellow), its values would drop text in Preferences as low as 3.36:1 (it needs 4.5:1), so Reader's are gentler there.
- Toolbar buttons on both looks use the full-strength text colour.
- Glass now also steps aside for forced colours and for a computer set for more contrast, as Metallic does.

### Fixed
- With Glass on the Mist theme, the names of the sidebar's tabs were a little too faint (4.13:1; they need 4.5:1).
- With Metallic, the find bar drew a second box inside itself.

### Tests
- The contrast test now measures Glass too: every theme, both sets of *Customize Theme* colours, and that it stays flat when it should.

## [3.13.0] - 2026-11-26

A Metallic finish.

### Added
- **The Metallic look.** A third *Look* beside Solid and Glass, in the theme button, *Preferences → Appearance* and *View → Look*. It gives the toolbar, tabs, sidebar, dialogs, pop-ups, find bar and read-aloud bar a brushed-metal finish: a highlight along the top fading to a darker band, a light line on top edges and a dark one below, a drop shadow, raised buttons, a glossier main button and active tab, and recessed text boxes. It works on top of every theme and with colours chosen in *Customize Theme*, and how strong each layer is follows the lightness of the text on that surface, so light themes get a soft sheen and dark ones a deep one (Sepia, Blue and Red have a dark toolbar under a light page, and are handled the same way). The page and the editor stay flat. So do printing, exports, High Contrast, forced colours and a computer set for more contrast.
- **A contrast test for it.** The accessibility checker (axe) can't judge text over a gradient, and counts it as a pass. `test/e2e/metallic.e2e.cjs` measures instead: it hides the text, takes a picture of the window, and tests each control's real text colour against the darkest and lightest background behind its words, in all ten themes and two sets of Customize Theme colours, with a deliberate-failure case to show it catches a bad finish. The accessibility test now also runs Glass on all ten themes (it was four) and Metallic on all ten.

## [3.12.0] - 2026-11-19

Warmer, livelier natural voices.

### Added
- **Four settings for the natural voices**, in *Preferences → Reading Aloud*. **Natural voice pace** runs from 0.95× to 1.35×, and the Speed in the reading bar still adjusts it. **Quality** is Faster, Balanced or Best (8, 12 or 16 steps for each sentence; Best takes about twice as long as Faster). **Warmth** is a gentle tone filter from 0.90 to 1.20, or off: at 1.00 the low voice is 3.5 dB fuller, the top above 7 kHz is 3.5 dB softer, the quiet and loud words are drawn a little closer, and the loudness is unchanged. **Breathing** gives a breath before the first sentence and a sigh after the last, either once for a reading or around each paragraph, never in a heading. They start at pace 1.15×, Balanced, warmth 1.05 and breathing off, and audio exports use them too.
- **Nine blended voices.** After the ten natural voices, the list has Elise, Hazel, Lena, Ada and Ruth (female) and Felix, Jonah, Silas and Gabriel (male), marked *blended*. Each is two of the ten mixed half and half when it's first used, on your computer, so there's nothing more to download. They work with pace, quality, warmth and breathing like the others, and in audio exports.
- A voice lab for choosing by ear: `scripts/voice-lab.mjs` makes comparison clips with the real model, `scripts/voice-lab-page.mjs` makes a page to listen on, and `scripts/voice-measure.mjs` measures pitch movement and brightness. `mixStyles` in `src/main/voice-tone.js` does the blending.

### Changed
- **A dash is read as a pause.** It used to become a plain hyphen, which the voice reads straight through. A range such as 1990–2000 and a word such as well-known are left as they are.
- **Less dead air.** The voice model leaves about 0.4 s of silence before every sentence and 0.3 s after, so sentences followed each other about 0.7 s apart, and the first sentence of a reading, made in two halves to start sooner, had the same hole in the middle. Now there's about 0.4 s between sentences and a comma's pause in the middle of the first. Audiobooks add 0.1 s instead of 0.35 s on top.
- **Slower computers step down by levels.** It used to drop from 8 steps to 5 once and for good. Now it goes 16, 12, 8, 5 as far as it has to, by the middle of the last five sentences, so one slow moment doesn't decide, and it goes back up if the computer keeps up.
- Natural voices can now be asked for up to 16 steps (it was 12).

### Fixed
- *No results* in Find wasn't translated into Spanish, French or German.

## [3.11.0] - 2026-11-18

Working with RT Story Tracker.

### Added
- **Send to StoryTracker.** *File → This Document → Send to StoryTracker* sends what's on screen to RT Story Tracker 3.7 or later, with or without a link. With a link, and RT Story Tracker open, it goes straight across. With no link, or with RT Story Tracker closed, it starts RT Story Tracker with a temporary copy, the same way as Open With, and removes the copy afterwards.
- **Pictures travel with a document.** Over a link, a saved document now takes the pictures it shows, with *Send to StoryTracker* and with *Send to Linked App*. A document sent to you shows its pictures straight away, and they go in an `images` folder beside it when you save it. Pictures don't go when there's no link, and you're told if any stayed behind.

### Changed
- `docs/app-link.md` adds the optional `attachments` and `kind` fields on `open_document`, the road with no link, and which app starts the other. It's still protocol version 1.
- RT Story Tracker's App Link id is now `rt-story-tracker`, from its 3.7.1. *Send to StoryTracker* accepts a link under the old `storytracker` id as well, for 3.7.0.

### Security
- A password-locked document is never sent by either road, and never written to a temporary file. Only pictures are read from a list another app sends, checked by their first bytes, and never from another computer.

## [3.10.1] - 2026-11-18

### Fixed
- **Find in a document.** *Find* (`Ctrl+F`) no longer freezes while you type. It waits until you press `Enter`, then jumps to the first match and scrolls to it. `Enter` and `Shift+Enter` move between matches, and the current one is marked. It also no longer counts the word in the find box as a match, so a word that isn't in the document now says "No results". On a very large document, a short word that appears thousands of times is about seven times quicker.

## [3.10.0] - 2026-11-05

Send finished writing where people will read it.

### Added
- **Drafts on your blog.** *File → This Document → Send This Document → As a Draft on My Blog…* sends a document to WordPress or Ghost as a draft, with its title, tags, excerpt, featured picture and pictures. You publish it from your blog. Sending again updates the same draft, and a post you've published is never changed from here: you get a new draft instead.
- **Share to Discord.** Post a document or a summary to a channel through its webhook, with its pictures. Long documents are split at paragraphs, and nobody is pinged. The summary starts from the document's opening, and AI assist can write it if you've set that up.
- **Where This Was Sent.** Each document remembers where it went and when, with links back to it. It covers blogs, Discord, your wikis and Notion, and follows the document when you rename it.
- Blogs and Discord channels are in *My Servers*, with their passwords, keys and webhooks encrypted on this computer.

## [3.9.0] - 2026-11-05

Documents and publishing on servers you run yourself.

### Added
- **Folders on your server.** *File → Home Server → Open a Folder on My Server…* opens a folder on Nextcloud, ownCloud or any WebDAV server. The app keeps a private copy of its documents and pictures, so search, links and editing work as they do for any folder, even offline. Changes go both ways by themselves. Nothing on your server is deleted from here, and when both sides change a document, yours is kept as a copy.
- **Publish to your wiki.** Send a document or a whole folder to BookStack, Wiki.js or Outline as pages, with their pictures, and links between your documents become links between the pages. Publishing again updates the same pages and skips what hasn't changed.
- **My Servers.** One place for your servers, with *Test Connection*. Passwords and keys are encrypted on this computer and only go to the server they're for. Your n8n and local AI model appear here too.

### Changed
- *Rename…* moved to *File → This Document*, with the same shortcut.

## [3.8.0] - 2026-11-05

Notion and your Markdown files, working together.

### Added
- **Bring Notion pages in.** *File → Notion → Bring In a Notion Page…* opens a page as Markdown, with its headings, lists, to-dos, tables, code, callouts, toggles and pictures. A database opens as a table. Save it as a file, with Notion's pictures copied beside it, or just read it.
- **Send documents to Notion.** Send a document as a new page under one you choose, or update the page it's linked to. You see what will change first, and only the blocks you changed are sent, so colours, mentions and pictures elsewhere on the page stay as they are, and a block you edit keeps its colour. Notion refuses anything that would delete a subpage or database. Pictures on your computer aren't sent yet, and pictures stored on Notion can't be removed or moved from here.
- **Keep them in step.** A linked document tells you when its Notion page has changed. *Compare* shows the differences, and *Bring In Changes* puts them in the editor for you to save.
- **Connect with your own key.** A Notion internal integration, shared with the pages you choose, kept encrypted on this computer and sent only to Notion.

### Changed
- *Reopen Closed Tab* moved from the File menu to the Tabs menu, with the same shortcut.

## [3.7.0] - 2026-11-04

### Added
- **Automations** (*File → Automations*): any webhook becomes a command, in the menu and in Quick Open. n8n, Make, Zapier,
  Home Assistant or your own script gets the open document, the selected text or every document in the open folder. The
  answer opens as a new document or shows as a change you accept or reject. The app always shows what will be sent, and
  where, before anything goes. Locked documents are never sent.
- **Your n8n workflows by name:** add your n8n address and API key, and pick from your workflows instead of pasting
  webhook addresses.
- **Let workflows open documents** (*Preferences → Automations*): off until you turn it on. A key-protected address that
  your workflows can call to create, open or add to a document. Every change to a file still asks you first.
  `docs/automations.md` has the details.

### Changed
- **Sync** finds Google Drive on any drive letter, and in mirrored folders too.

## [3.6.3] - 2026-11-04

### Fixed
- **Natural voices start much sooner after you skip, start or resume.** A skip now interrupts the sentence being made
  instead of waiting for it, and a long sentence starts with its opening words while the rest is made.

## [3.6.2] - 2026-11-04

### Added
- **Names for the natural voices:** Clara, Maya, Nora, Sofia and Zoe, and Ethan, Leo, Marcus, Owen and Theo. Your saved
  choice stays the same.
- **Skip by paragraph** in the read-aloud bar, next to skip by section.

### Fixed
- **Long documents in presentation mode:** text ran off the bottom of the slide. A section too long for one slide now
  flows onto as many as it needs, at a readable size, and PDF and PowerPoint slides do the same. Lists and tables are cut
  between their items and rows, tables keep their header row, and later slides name the section they continue.
- The mouse wheel now turns the slides.
- Read aloud's skip buttons went to the wrong place. A heading like "I. The Beginning" counted as two sections, and with
  no section left to go to, skipping jumped to the very end of the document.
- Skipping while read aloud is paused now moves the page or slide to where it will read from.
- Skipping several times quickly no longer scrolls past the sentence being read.

## [3.6.1] - 2026-11-04

### Fixed
- The document's title now sits in the middle of the window, not between the toolbar's buttons.
- Buttons at the bottom of dialogs no longer touch. In the welcome message, *Not now* sits between the other two.
- Your accent colour is now exactly the same on every filled button, including *Open* in themes with dark panels, where
  it was washed out. Words on the panels are still lightened or darkened as far as they need to be read.
- *Save* and *Restart to update* no longer use white text on a pale accent colour.

## [3.6.0] - 2026-11-04

### Added
- **App Link** (*Preferences → Linked Apps*): other Recon Towers apps on this computer can link with this one, and
  documents can be sent between them with *File → Send to Linked App*. You approve each app once, there are no
  accounts, and it stays off until you turn it on. The rules for other apps are in `docs/app-link.md`.
- **Customize Theme** can now change the panel and background colours too. Text on your panels changes to stay
  readable, whatever colour you pick. These stay in the app, so exports don't use them, and High Contrast keeps its own.
  With Glass on, panels stay solid over colours you've chosen, so they can still be read.
- **Flashcards** (*View → Study Flashcards*): `Q:` / `A:` lines and definitions in your documents become cards, with
  spaced repetition that brings each one back when it's due. Study one document or the whole open folder, practise
  everything, or take a multiple-choice quiz. Progress stays on your computer and follows you through Sync, and it
  holds no words from your cards. AI assist can draft cards from a chapter (*Draft Flashcards*), for you to check first.
- **Citations** (*Edit → Insert Citation*): write `[@key]`, and the page shows the citation and builds the reference
  list, in APA, MLA, Chicago, IEEE or Harvard. Sources come from a BibTeX or CSL JSON file, or from Zotero on your
  computer. They carry through to PDF, Word, web page, e-book and plain text exports. The syntax is Pandoc's, so
  documents still work there.
- **Smart search** (*Search by meaning* in the Search panel): find documents by what they mean, in any of about a hundred
  languages, not only by their exact words. *Related documents* appear under the outline. It's a one-time download of
  about 135 MB, and after that everything happens on your computer. Locked documents are never read, and the index
  keeps no words from your documents.

### Changed
- **Paper, Sepia, Mist, Night, Forest and Dusk** now have panels that run from one colour to another, with contrasting
  buttons, like Blue, Red and Yellow. High Contrast stays flat.

### Fixed
- Blue and Red: small text on the brightest part of the panels was a little too faint.
- Your accent colour didn't reach the buttons on the toolbar, tabs and sidebar in themes with coloured panels. It does
  now, lightened or darkened only as much as it takes to be read there.
- Text on buttons in your accent colour now stays readable, whatever colour you pick.

## [3.5.0] - 2026-11-04

### Added
- **Export as audio** (*File → Export → Audio*): a document read by the natural voices into an MP3, or an audiobook
  (`.m4b`) with a chapter for each heading. It runs in the background, with its progress in the corner of the window.
- **Dictation** (`Ctrl+Alt+D`, or the microphone button while editing): speak and the editor types, in the language
  of the document. It works offline with the Whisper model, an 80 MB download the first time you use it.
- **Choose your microphone and speakers** in *Preferences → Reading Aloud*. The speaker choice works with the natural
  voices, because the computer plays its own voices itself.
- **Read aloud in presentation mode:** reading carries on in full-screen slides, marks each sentence and turns the
  slides by itself. Press `R` to start it. Move to another slide and the reading comes with you.
- **A pronunciation list** (*Preferences → Reading Aloud*): teach read aloud how to say names and invented words, for
  every document or for one folder and what's inside it. Audio exports use it too.
- **Blue, Red and Yellow themes,** with panels that run from one colour to another and contrasting buttons.
- **A Glass look** for any theme: panels and the page frosted over the theme's own colours.
- **Colour-safe colours** (*Preferences → Appearance*): for colour blindness, in any theme. Compare uses blue and orange
  with underlines and strikethroughs, and charts and highlights use colours that stay different with protanopia,
  deuteranopia and tritanopia.
- **Fifteen fonts,** including Times New Roman, Georgia and Century, for the page and its headings. Word and PowerPoint
  exports use them too.

### Changed
- **The read-aloud bar can be moved:** drag it anywhere in the window, and it stays there. Double-click it to put it back.

### Fixed
- The read-aloud bar was hard to see, because it used the same colour as the page. It now uses the opposite colours
  in every theme.
- Replace in Folder: a search still waiting from your last keystroke could land on top of the preview or wipe the
  "Replaced" message.

## [3.4.1] - 2026-11-03

### Changed
- **Neo Markdown Reader is now RT Markdown Reader,** part of the Recon Towers suite. Updating keeps your settings,
  API keys, highlights, voices and sync folder where they are. Installed copies update in place. On a Mac, install
  the new version and remove the old one; your API keys may need entering again.
- **Recon Towers owns the app,** and its Dev Department publishes it. The About window, license and installer say so.
- **Shorter menus:** settings moved to Preferences, and document actions moved to *File → This Document*. Everything
  that moved keeps its shortcut, and *Find a Command* (`Ctrl+Shift+K`) still finds it. `F1` now opens the Help Center.

### Added
- **Connect Claude:** Claude Desktop and Claude Code can list and read your open documents, search your open folder
  and see your highlights and notes, with no API key. Turn it on in *Edit → AI Assist → Connect Claude…*, where one
  click adds it to either app. Password-locked documents are never shared, and it works only while the app is open
  and the connector is on.
- **Changes from Claude are yours to approve:** a suggestion appears as a marked-up change to accept or reject.
  Accepting asks for edit permission as usual, with a backup and a History copy.
- **AI assist through Claude Code:** choose *Claude Code (your sign-in, no key)* in AI Assist Settings to use your
  Claude plan. It runs with every tool switched off, so it can only write text back.
- ***File → Open Folder in Claude Code*** opens a terminal in the folder, running Claude Code.
- **A hands-on tutorial** with a practice document, offered when the app starts, including after updating from an
  older version. Pick up where you left off, or take it again from *Help → Tutorial*.
- **The Help Center** (`F1`): guides for the whole app, a home page with the tutorial, quick links and common
  questions, search, and buttons that take you straight to the setting a guide describes. The guides are in English
  for now.
- **Preferences** (`Ctrl+,`): every setting in one window, including the voice list, so natural voices are easy to find.

### Fixed
- **Update Links after a rename:** if you took more than a moment to answer the question, links could be left
  unchanged with no warning, because the folder list refreshed while the question was open. Every link is now
  updated, and a document that can't be changed (a read-only file, for example) is reported instead of skipped silently.

### Changed
- **Restart to update** now installs without showing the installer, then reopens the app. An install for everyone
  on the computer still gets one Windows permission prompt.

## [3.3.0] - 2026-11-03

### Added
- **Your AI, your choice:** AI assist works with **ChatGPT** (OpenAI), **Gemini** (Google), **Mistral** and
  **OpenRouter** as well as Claude, each with your own API key, or with a **model on your own computer**
  through Ollama, LM Studio or any server that speaks the OpenAI format: no key, no internet, and nothing
  leaves your computer. Choose the service in *Edit → AI Assist → AI Assist Settings…*.
  - Summaries, explanations, reports, *Ask About This Folder…* and writing help all work with every service.
  - *Refresh list* reads the models your key can use from the service itself, so new models appear without
    an app update; you can also type a model's name. OpenRouter's list shows each model's price.
  - An optional **quicker model for writing help** (proofread, rewrite, shorten, translate), while summaries,
    reports and folder questions use the main model.
  - Before more than about 50,000 tokens go to a paid service, the app asks first and says how big the
    request is, with its price when the service publishes one.
  - Each service keeps its own key, encrypted by your operating system. The Claude key from earlier versions
    carries over.
  - A server on your own network works over plain `http://`; anywhere else needs `https://`.

- **A proper About window** (*Help → About Neo Markdown Reader*): what the app is, its version, links to its
  [website](https://recontowers.com/projects/neo-markdown-reader/), this version's release notes, reporting a
  problem, the source code, the license and the open-source notices, and *Copy Version Details* (app,
  Electron, Chromium, Node and system versions) for bug reports.

### Changed
- The AI panel, the folder question window and writing help name the service that wrote the answer.
- The roadmap adds v3.7 (n8n and webhooks), v3.8 (Notion), v3.9 (home servers: Nextcloud, WebDAV, wikis)
  and v3.10 (WordPress, Ghost and Discord) before 4.0. Feature releases stay 3.x; 4.0 is kept for the
  writing studio.
- The `winget` manifests use the current 1.12 schema, with schema headers, and the package description
  mentions highlights, natural voices and sync. 3.2.0 has been submitted to the Windows Package Manager
  ([microsoft/winget-pkgs#469811](https://github.com/microsoft/winget-pkgs/pull/469811)).
- The roadmap now runs to 4.0: more AI services and private local models (3.3), a Claude connector and
  Claude Code sign-in (3.4), audio export and dictation (3.5), study tools (3.6) and a writing studio (4.0).

## [3.2.0] - 2026-11-03

### Added
- **Natural voices for Read aloud:** ten voices (five female, five male) that sound like a person rather
  than a machine, in English, Spanish, French, German and 27 more languages. Choose *Get natural voices…* in
  the read-aloud bar's voice list: the app says how big they are (about 400 MB) and asks first, then
  downloads them once. After that they work offline, and nothing you read is ever sent anywhere.
  - Each sentence is made on your computer in a separate background process, a sentence or two ahead of
    the one being read, so reading doesn't pause between sentences. A slower computer gets a slightly
    faster setting automatically.
  - The document's language comes from its front matter (`lang:`), or is recognised from its words. A
    language the natural voices don't speak yet is read by your computer's own voice, as before.
  - Your computer's own voices are still in the list, and are still the default. *Remove natural voices…*
    in the same list deletes the download.
  - The voices are Supertonic 3 by Supertone, used under the OpenRAIL-M license. They come from one fixed
    version of Supertone's published model, and every file is checked against its size and SHA-256
    checksum before it's used.

### Changed
- Group headings in drop-down lists are translated too.

## [3.1.0] - 2026-11-03

### Added
- **Sync between computers** (*Edit → Sync Between Computers…*): your highlights, notes, bookmarks, recent
  files, reading positions and settings stay the same on every computer, through a folder you already sync
  with OneDrive, Dropbox, iCloud Drive or Google Drive. No account and no server: your cloud service moves
  the files. Choose the folder once on each computer (the app suggests the cloud folders it finds), and
  each computer's changes reach the others within a minute.
  - Each computer writes only its own file in the sync folder, so the cloud service never makes
    "conflicted copy" files, and every computer keeps the newest version of each highlight, note and
    setting. Removing a highlight or bookmark removes it everywhere.
  - Documents are matched by where they sit inside your cloud folder, so the same file is recognised even
    though its full path differs on each computer. A highlight for a document that hasn't finished
    downloading waits for it.
  - A computer joining a folder that's already in use takes on the settings already there.
  - Never synced: your AI key, editing permissions, version history, the *Allow Running Code Blocks*
    setting, and anything about password-locked documents (their highlights quote the text).

## [3.0.0] - 2026-11-02

### Added
- **The app in your language:** Spanish, French and German, as well as English. It follows your computer's
  language, or choose one in *View → Language*. Menus, buttons, dialogs and messages are translated;
  documents, file names and notes are shown as written.
- **Right-to-left documents:** Arabic, Hebrew, Persian, Urdu and other right-to-left text reads right to
  left. Each block follows its own text, lists, quotes and tables that start in a right-to-left language
  turn as a whole, and `lang: ar` or `dir: rtl` in the front matter turns the whole document. The outline
  and every export keep the direction; e-books read right to left.
- **Add-ons** (*View → Add-ons…*): install `.nmraddon` packages that add code-block types, export formats
  and colour themes. You see what each one adds and approve it first; its code runs in the sealed sandbox
  and what it draws is sanitized. Turn add-ons off or remove them in the same window. A guide for writing
  them is in `docs/addons.md`, with a sample add-on in `samples/addons/neo-extras`.

### Changed
- The header card no longer lists `lang`, `language` or `dir` from the front matter: they set how the
  document is read.
- E-books take their language from the document (`lang:`), or your computer's language.

## [2.4.0] - 2026-11-02

### Added
- **Read aloud** (`Ctrl+Shift+U`): reads the document with your computer's own voices, highlighting each
  sentence. Pause, skip by section, change the speed and the voice; `Esc` stops. Code, equations and
  diagrams are skipped, and only voices on your computer are used.
- **Focus mode** (`F8`): everything but the paragraph you're reading fades back.
- **Folding sections:** fold a section under its heading, or fold them all (`Ctrl+Shift+[`). Going to a
  heading opens its section; exports include everything.
- **Hover previews** of footnotes and of links to other documents (or to a section of one).
- **CSV, TSV, JSON, YAML and Jupyter notebooks** open read-only: CSV as a table you can sort by any column,
  JSON and YAML formatted, notebooks with their saved outputs (nothing is run).
- **Charts from data:** a ```` ```chart ```` block, or a table with `<!-- chart: bar -->` before it, becomes a bar,
  line or pie chart in the theme's colours, included in every export.
- **Export an e-book (EPUB)**, and **slides as PDF or PowerPoint (.pptx)** with editable text.
- **AI writing help** (optional): proofread, rewrite, shorten or translate a selection in the editor. The
  suggestion is shown as a change to accept or reject, and one undo takes it back.

## [2.3.0] - 2026-11-02

### Added
- **Wiki links:** `[[Name]]` links to the document called *Name* anywhere in the open folder;
  `[[Name#Heading]]` goes to a heading and `[[Name|text]]` shows your own text. Links to documents that
  don't exist yet look faded, and clicking one offers to create it.
- **Link suggestions while editing:** type `[[` to pick a document. *Edit → Insert Standard Markdown Links*
  writes `[Name](path.md)` instead.
- **Rename** (`F2`, *File → Rename…*): renames the document and offers to update every `[[link]]` and
  `[link](path)` to it in the folder, backing each changed document up and keeping it in History first.
- **Linked from:** the Outline panel lists the documents that link to the one you're reading.
- **Link map** (`Ctrl+Shift+M`): the folder's documents and the links between them; click one to open it.
- **Tags:** `#tags` and front-matter `tags:` show as chips in the Files panel and filter the files.
- **Tasks** (`Ctrl+Shift+L`): a new sidebar panel with every `- [ ]` item in the folder, overdue first, with
  due dates (`📅 2026-11-20`, `due: 2026-11-20` or `@due(2026-11-20)`). Ticking one off changes the file,
  with permission.
- **Today's note** (`Ctrl+Shift+D`): opens or creates `Daily/YYYY-MM-DD.md` in the folder.
- **Check Links in Folder:** lists links to missing documents, headings, pictures and files.
- **Ask About This Folder** (AI assist, optional): Claude answers a question from the documents you tick,
  with each point linked to the line it came from. Locked documents are never sent.

### Changed
- The sidebar has a sixth panel, **Tasks**.

## [2.2.0] - 2026-11-01

### Added
- **Pictures in the editor:** paste a screenshot or drag a picture into the editor; it's saved in an
  `images` folder next to the document and linked where you dropped it. Existing files are never
  overwritten, and only real PNG, JPEG, GIF, WebP, BMP and AVIF pictures are accepted.
- **Table editor:** *Edit → Edit Table…* (or the table button) edits the table under the cursor as a grid
  (add, move and delete rows and columns, set alignment) or inserts a new one. Tables are written back
  neatly lined up.
- **Paste from spreadsheets, web pages and Word:** cells from Excel or Google Sheets become a Markdown table,
  and formatted text becomes clean Markdown. `Ctrl+Shift+V` pastes plain text.
- **Import Word documents:** *File → Import Word Document…* (or drop a `.docx` on the window) converts it to
  Markdown, with its pictures.
- **Version history:** every save keeps the version it replaces, outside your folder. The **History** panel
  (`Ctrl+Shift+Y`) compares any of them with the current text and restores them. Kept: every version for 30
  days, then one a day, up to 1 GB.
- **Replace in Folder** (`Ctrl+Shift+R`): plain text, whole words or a pattern (regular expression), with a
  preview of every change to untick, a confirmation, backups and History first, and **Undo last replace**.
- **Commands by name:** type `>` in Quick Open (`Ctrl+K`), or *Help → Find a Command…* (`Ctrl+Shift+K`).
- **Your own shortcuts:** *Help → Customize Keyboard Shortcuts…* changes, removes or resets any menu shortcut,
  and explains clashes.

### Changed
- The sidebar has a fifth panel, **History**.

## [2.1.0] - 2026-11-01

### Added
- **File Explorer preview:** select a `.md` file in Explorer with the Preview pane on to see it formatted.
  - It's a small add-on installed with the app for the current user (no admin rights), and it follows
    Windows' light or dark mode.
  - The preview doesn't load images and can't navigate or run anything.
  - An existing Markdown previewer (such as PowerToys') is left in place, and uninstalling removes the add-on.
- **Accessibility:**
  - Every screen, dialog and theme passes automated axe checks, including Windows high-contrast mode.
  - Page tabs work with `←` `→` `Home` `End`, and `Delete` closes one.
  - Sidebar panels are proper tabs, and Quick Open announces the selected match.
  - Focus is always visible, and animations respect Windows' *Animation effects* setting.
- **More install options:**
  - A Linux `.deb` package.
  - A Mac build for Intel Macs (`…-mac-x64.dmg`) next to the Apple-silicon one.
  - `scripts/winget-manifest.mjs` writes the Windows Package Manager manifests for a release.
- **Ready for code signing:** the Release workflow signs the Windows installer as soon as
  `WINDOWS_CSC_LINK` and `WINDOWS_CSC_KEY_PASSWORD` secrets are added, and it reports the signature status.

### Changed
- Better contrast:
  - Secondary text is darker in the light themes.
  - Buttons in the dark themes use dark text on their accent colour.
  - Callout titles are readable in every theme.
  - Mist's accent is slightly deeper.
- The close (×) on a tab is part of the tab rather than a separate button inside it, so screen readers
  announce tabs properly. Close a tab with `Ctrl+W` or `Delete`.

## [2.0.0] - 2026-11-01

### Added
- **Run code blocks.** JavaScript and Python code blocks get a ▶ Run button, and the output appears under
  the block.
  - Every run asks first, with an option not to ask again for that document until you close it.
  - Code runs in a sealed sandbox: a separate hidden window with its own session. Every request outside
    the sandbox is refused, and the code has no access to Node.js or permissions.
  - Runs are stopped after 10 seconds (Python: 30).
  - Python is Pyodide with its standard library, built into the app.
  - *Edit → Allow Running Code Blocks* turns the feature off.
- **Password-locked documents** (`.mdlock`).
  - *File → Protect with Password…* saves an AES-256-GCM encrypted copy with a key made from your
    password (scrypt). It's verified before anything else changes, and you can optionally move the
    original to the Recycle Bin.
  - Locked tabs show an unlock screen; *Lock Now* locks them again.
  - Editing a locked document saves it encrypted. *Save an Unlocked Copy…* writes plain Markdown.
  - Locked documents appear in folders but are never searched, highlighted or sent to AI assist.
- **AI assist (optional)** with Claude and your own Anthropic API key: *Summarize Document*, *Explain
  Selection* and *Turn Notes into a Report* (which opens the draft as a new document).
  - Off by default.
  - Answers stream into a panel.
  - Choose Claude Opus 5.5 (default), Sonnet 5.5 or Haiku 5.5.
  - The key is encrypted by the operating system and never stored in the settings file.
- **Four more colour themes:** Mist, Forest, Dusk and High Contrast.
- `.mdlock` files open with the app (file association).

### Changed
- Code colours, highlights, diagrams and custom accents now follow every dark theme, not only Night.
- *Preview in File Explorer* moved from 2.0 to a later release.

## [1.4.0] - 2026-10-31

### Added
- **PDF designer** (*File → Export → PDF…*, `Ctrl+Shift+E`). Choose:
  - paper (Letter, A4, Legal, A5, or *Auto* by country) and margins;
  - a **cover page** from the front matter (`title`, `subtitle`, `author`, `date`, `tags`, `organization`,
    `version`, `logo`);
  - a **contents page** with real page numbers and clickable entries;
  - a title header and page-number footer;
  - chapters on new pages, and paper or on-screen colours.

  A live sketch previews the first pages. PDFs get bookmarks for every heading and their title, author and
  keywords set. Choices are remembered.
- **Export to Word** (`.docx`): headings, lists, task lists, tables, links (including links to headings),
  images, code and page numbers. Mermaid diagrams and display equations are included as pictures.
- **Export as a web page** (`.html`): a single file with styles, images and maths fonts built in, and no scripts.
- **Export as plain text** (`.txt`).
- **Presentation mode** (*View → Present as Slides*, `Ctrl+Shift+P`): full-screen slides split on `---` (or
  at the main headings), the front matter as a title slide, keyboard and click navigation, and text that
  shrinks to fit.
- **Customize theme** (*View → Customize Theme…*): accent colour, text/heading/code fonts and an optional
  brand stylesheet. They apply on screen and to every export.

### Changed
- The toolbar's PDF button opens the PDF designer. *File → Export* replaces *Export as PDF…*.
- A `logo` front-matter key is no longer listed in the document header (it's used on PDF cover pages).

## [1.3.0] - 2026-10-31

### Added
- **Open Folder** (`Ctrl+Shift+O`): browse every Markdown file in a folder from the sidebar's **Files** panel
  (a tree with a filter box), with *Open Recent Folder* and *Close Folder*. It skips `node_modules`, hidden
  folders and folders without Markdown. The folder is restored with your session and refreshes when
  files change.
- **Find in Folder** (`Ctrl+Shift+F`): search the text of every file in the open folder; results show the
  line, and clicking one opens the file at that line.
- **Quick Open** (`Ctrl+K`): fuzzy-find open tabs, bookmarks, recent files and folder files; type `#` to
  jump to a heading in the current document.
- **Split view** (`Ctrl+\`, *Open to the Side*): two documents side by side, choose or swap the right one,
  with optional **linked scrolling**.
- **Compare**: a line-by-line diff with changed words highlighted. Compare two tabs, the current document
  with any file, or your unsaved edits with the saved version.
- **Highlights & notes**: select text and highlight it (`Ctrl+Shift+H`) or add a note; four colours; a
  **Notes** panel lists them. Stored privately by the app, never in the file, and found again after the
  document changes.
- **Bookmarks** (`Ctrl+D`): starred files appear at the top of the Files panel and in Quick Open.
- The sidebar now has four panels: **Outline · Files · Search · Notes**. View menu items open each one.

### Changed
- `Ctrl+B` shows or hides the whole sidebar (outside the editor, where it still means bold).

## [1.2.0] - 2026-10-31

### Added
- **New documents.** *File → New Document* (`Ctrl+N`) and *New from Template*: meeting notes, README,
  checklist, report with a title page. New documents open in the editor; saving asks where. *New Window*
  moves to `Ctrl+Shift+N`.
- **Editing with permission.** Documents open read-only. **Edit** (`Ctrl+E`) asks first:
  - **Just this time** (the default; ends when the tab closes), **Always for this file**, or
    **Always for this folder**.
  - "Always" choices can be reviewed and removed under *Edit → Editing Permissions…*.
  - Files marked read-only by Windows stay locked.
- **Editor beside the live preview.**
  - Markdown on the left, the formatted page on the right, scrolling together.
  - Formatting toolbar: headings, bold, italic, strikethrough, code, lists, checklists, quotes, links,
    images, tables, code blocks, dividers.
  - Shortcuts (`Ctrl+B`/`I`/`K`), undo/redo, find & replace, and spell check with suggestions on
    right-click.
- **Safe saving.**
  - *Save* (`Ctrl+S`) and *Save As* (`Ctrl+Shift+S`); `.txt` files can be saved as `.md`.
  - The original is backed up before the first save (*Edit → Open Backups Folder*).
  - If another program changed the file while you edited, the app asks before replacing those changes,
    and a banner offers to load their version.
  - The file's original line endings and byte-order mark are preserved.
  - Closing a tab or window with unsaved changes asks first.
- Edit menu: Undo, Redo, Cut, Paste. Right-click in the editor: spelling suggestions and clipboard actions.

## [1.1.0] - 2026-10-31

### Added
- **Tabs.** Every file opens in a tab. Switch with `Ctrl+Tab` / `Ctrl+Shift+Tab` or `Ctrl+1…9`; close
  with `Ctrl+W` or middle-click; reopen with `Ctrl+Shift+T`; drag to reorder. `Ctrl`+click or
  middle-click a link to open it in a new tab.
- **Tab menu & separate windows.** Right-click a tab for Move to New Window, Duplicate, Copy Path,
  Show in Folder, Close Others and Close Tabs to the Right. Drag a tab out of the window to split it
  into a new window.
- Double-clicking a `.md` file while the app is open adds a tab to the open window, or focuses the tab
  if that file is already open.
- **Always-visible menu bar** with a new Tabs menu and more commands (Reopen Closed Tab, Copy File
  Path, Find Next/Previous, Close Window, Check for Updates). *View → Always Show Menu Bar* switches
  back to auto-hide.
- **Session restore.** Reopens your windows and tabs from last time.
- **Reading positions.** Files reopen scrolled to where you stopped reading.
- **Automatic updates.** The installed Windows app and the Linux AppImage download new versions in the
  background and offer *Restart to update*; the portable and macOS builds link to the download page.
- **Image viewer.** Click an image to view it full size; click again to zoom to actual size.
- **Copy as Formatted Text** (`Ctrl+Shift+C`) copies the selection, or the whole document, with
  formatting for Word and email.

### Fixed
- One press of `Alt+←` could go back two documents, because both the menu and the page handled it.
- Images further down a long document now load right away instead of only when scrolled into view.

## [1.0.0] - 2026-10-31

### Added
- First release: a desktop Markdown reader for Windows, with macOS and Linux builds.
- GitHub-flavored Markdown: tables, task lists, strikethrough, autolinks, footnotes, definition
  lists, highlights, sub/superscript, emoji.
- GitHub callouts (`[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!CAUTION]`).
- Safe inline HTML (colors, alignment, `<details>`, images), sanitized with DOMPurify.
- Syntax highlighting for 190+ languages with copy buttons.
- KaTeX math and Mermaid diagrams.
- YAML front matter rendered as a document header card.
- Outline sidebar with scroll tracking and filtering.
- Paper, Sepia and Night themes (or follow the system); Modern/Book typefaces; text size and page
  width controls.
- Live reload on save, find in page, back navigation between linked documents.
- Export to PDF and print.
- `.md` file association, single-instance window handling, recent files, drag and drop.
- Windows NSIS installer and portable `.exe`; CI and tagged-release workflows.
