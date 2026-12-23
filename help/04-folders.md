# Folders, links and tasks

**File → Open Folder…** (`Ctrl+Shift+O`) shows a folder in the **Files** panel, and turns on everything below.

## Finding things

- **Find in Folder** (`Ctrl+Shift+F`) searches every document.
- **Search by meaning**, a tick box in the same panel, finds documents about what you asked even if they use other words, or another language. *Related documents* then appear under the outline.
- **Replace in Folder** (`Ctrl+Shift+R`) previews each change first, and can undo the batch.

## Search by meaning

The first time you tick **Search by meaning**, the app asks to download its model, about 135 MB. After that it works offline, and your documents never leave your computer.

The app then reads the folder in the background, and keeps up as documents change. Results appear while it's reading, and improve as it goes. It works best with folders of at least a few dozen short sections.

Locked documents are never read. What it keeps is a list of numbers for each passage, not your words. To free the space, choose **Remove Smart Search Download** in *Find a Command* (`Ctrl+K`, then `>`).

## Linking documents

- Type `[[` in the editor to link to another document by name.
- **Backlinks** at the bottom of the Outline show what links here.
- **View → Panels → Link Map** draws how your documents connect.
- **Edit → Check Links in Folder…** finds links that go nowhere.
- Renaming a document with `F2` offers to update the links to it.

To insert standard Markdown links instead of `[[wiki links]]`, use [Preferences → Editing](#do=preferences:editing).

## Tags and tasks

- Tags such as `#idea` show as chips in the Files panel.
- The **Tasks** panel lists every `- [ ]` task in the folder, overdue ones first.
- **File → Today’s Note** opens a daily note in the folder.

## Git: what has changed

If the folder you opened is a [Git](https://git-scm.com) repository, the **Files** panel shows what has changed since the last commit. Nothing is set up and nothing is sent anywhere: the app asks the Git on your computer, or uses its own built-in one if there is no Git, and only about the folder you opened.

- A small **M** (changed) or **N** (new file) sits beside each file that differs from the last commit, and a dot beside each folder that has a change inside. A deleted file isn't in the tree, so it is in the list.
- **Git · main · 3 changes** above the files opens that list. **Compare** beside a changed file shows it side by side with the last commit.
- To **commit**, tick the files, write a message and press **Commit**. Your Markdown files start ticked; anything else (a picture, a data file) starts unticked, and you can tick it. Only the ticked files go in, and nothing else is touched.

What the app will not do, on purpose: it never **pushes**, never **discards** or reverts a change, and never rewrites history (no amend, reset, rebase or stash). Do those in Git itself. It also never runs **hooks** or any program named in the folder's own Git settings (a folder you open can be anyone's, and those settings can run programs). If you rely on a hook, such as a check before every commit, commit from your terminal.

It tells you plainly when it can't help:

- **Git isn't installed:** changes, comparing and committing still work, done by the app itself (using your own Git settings file for your name and email). A few repositories still need Git (a linked worktree or a submodule, or, to commit, a filter such as Git LFS): the panel says so, with a link to git-scm.com.
- **Your name and email aren't set in Git:** the commit form asks for them for that one commit. They aren't saved.
- **The folder signs its commits, you're not on a branch, or a merge is half-done:** the app won't commit, and says why. Use Git for those.

To switch it off, untick **Show which files have changed in a folder that uses Git** in *Preferences → General*.
