# Exporting and printing

Open **File → Export**, or add the Export button to the toolbar with [Customize Toolbar](#do=customize-toolbar):

| Format | Good for |
|---|---|
| PDF | Sharing and printing, with choices for paper, cover and contents |
| Word (.docx) | Editing in Word |
| Web page (.html) | One self-contained file |
| Plain text | Pasting anywhere |
| E-book (.epub) | E-readers |
| Slides | PDF or PowerPoint, split at each `---`, with long sections flowing onto more slides |

**Print** is `Ctrl+P`.

## A whole book

**File → Export → Book Project…** treats the open folder as a book. **Make the book** puts its documents in order as chapters, with pages such as *Copyright*, *Dedication* or *About the author* set apart as front and back matter.

- Put chapters in order by dragging them or with the arrows. Leaving one out never removes the file.
- Set a word goal for each chapter and for the day. **Today** counts what was written since the day began, in this folder's chapters.
- **Print PDF** makes a print-ready interior at the size you choose (6 × 9 inches and others): a title page, the copyright page on its back, contents with page numbers, each chapter on a new page, wider margins at the spine on left and right pages, and a blank last page with an even page count.
- **E-book** and **Word** make the same book as an EPUB or a .docx. The Word file has the same margin on both sides of the page.

The book is kept as `book.rtbook` in the folder, so it travels with the chapters. Password-locked documents are never part of a book.

[Open the book](#do=book)

## A folder as a website

**File → Export → Website from Folder…** turns the open folder into a small website: one page for each document, a menu, search, and your theme. It is plain files you can put on any web host. Your folder is never changed. You can also right-click a folder in the Files panel and choose **Publish as a Website…**.

[Make a website from a folder](#do=export-site)

What is left out (locked, hidden and ignored files, drafts), what is cleaned, and how to put it online are in the [guide to publishing a website](https://github.com/neogentrics/rt-markdown-reader/blob/main/docs/publish-website.md).

## Your own look

[Customize the theme](#do=customize-theme) to set your colours and fonts. Exports use them too.

**Copy as Formatted Text** (`Ctrl+Shift+C`) pastes into Word or an email with its formatting.

## Audio

**File → Export → Audio (MP3 or Audiobook)…** has the natural voices read the whole document into a file. An MP3 is one file, and an audiobook (`.m4b`) has a chapter for each main heading.

[Export as audio](#do=export-audio)

It uses your reading speed, pronunciation list, and the natural voice's pace, quality, warmth and breathing from [Preferences → Reading Aloud](#do=preferences:voices). It runs in the background, with its progress in the corner of the window, and you can keep working. A long book can take hours. Audiobooks can't be made on Linux, so it offers MP3 there.
