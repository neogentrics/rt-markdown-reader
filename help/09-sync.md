# Sync between computers

Keep highlights, notes, flashcard progress, bookmarks, recent files and reading positions in step between your computers, with no account.

1. Open [Preferences → Sync](#do=preferences:sync), then **Sync Between Computers…**.
2. Choose a folder you already sync, such as OneDrive, Dropbox or Google Drive. For Google Drive, install Google Drive for desktop.
3. Do the same on your other computers, with the same folder.

Your documents themselves aren't copied: keep those in a synced folder too. Anything about password-locked documents is never synced.

## Linked apps

Other Recon Towers apps on this computer can link with RT Markdown Reader, so you can send documents between them.

1. Open [Preferences → Linked Apps](#do=preferences:link) and turn it on.
2. Start the link from either app, and answer the question that appears. You only do this once for each app.
3. Choose *File → This Document → Send to Linked App* to send what's on screen, including changes you haven't saved.

A document sent to you opens as a new, unsaved document, so nothing is saved until you save it. Pictures sent with it show
straight away, and go in an `images` folder beside the document when you save it. A linked app can't read or change your
documents on its own, and password-locked documents are never sent. Remove a link in the same place.

### Your apps at a glance

The button at the right end of the toolbar (or *View → Recon Towers Apps…*) shows every Recon Towers app, and the same list is
in [Preferences → Linked Apps](#do=preferences:link). Its dot sums it up, and its name says the same in words:

| Dot | Means |
|---|---|
| Green | At least one other app is linked |
| Amber | Other apps were found, but none is linked |
| Grey | No other app was found |
| Empty ring | App Link is off |

Each app is **Linked**, **Found, not linked** (it's open), **Installed, not running** or **Not installed**, with a button to
match: **Open** starts it, **Link** asks it to link (you answer over there), and **Get it** opens its page. Finding an app
never links it. The list looks when you open it, when you press **Refresh** and when a link changes, never on a timer.

A linked app that's open shows a short line about what it's doing. If it asks the same of Reader, it learns only the file name
of the document in front. A locked or unsaved document is never named.

When the list is open, Reader may also ask the Recon Towers website for the latest version numbers, at most once a day. It
sends nothing about you or your computer. If an app has a newer version, you see **Update available**. This never stops two apps
linking: only a change to App Link itself can.

### A chapter from RT Story Tracker

*Open in RT Markdown Reader* on a chapter, with the two apps linked, gives the chapter a window of its own with a preview.
Make your changes and choose **Send Back** (or press `Ctrl+S`). RT Story Tracker shows you each change and you decide which to
keep. The chapter is held in memory only and can't be saved from that window, so a password-protected book leaves no readable
copy behind. Closing the window sends your changes back first; if they can't be sent, it stays open and says why.

### Send to RT Story Tracker

*File → This Document → Send to StoryTracker* sends what's on screen to RT Story Tracker, which asks you where it goes. It
works with or without a link:

- **Linked, with RT Story Tracker open:** the document goes across with the pictures it shows.
- **Not linked, or RT Story Tracker is closed:** it starts RT Story Tracker with a temporary copy of the document, and removes
  the copy soon after. Pictures don't go this way, and you're told if any stayed behind.

This needs RT Story Tracker 3.7 or later. If it isn't where its installer puts it, you're told so.

## Notion

Choose **File → Notion → Bring In a Notion Page…** to open a page as Markdown, or a database as a table. The first time, the app shows how to make a key in Notion and share your pages with it.

**Save as Markdown…** keeps a copy of Notion's pictures beside your document, because links to them stop working after about an hour. With **Keep it linked** on, you can send your changes back.

**File → Notion → Send to Notion…** shows what will change before anything happens. Only the parts you changed are sent, so colours and mentions elsewhere on the page stay as they are. A document that isn't linked yet becomes a new page under the one you choose.

When a linked page changes in Notion, a note appears at the top. **Compare** shows both, and **Bring In Changes** puts Notion's version in the editor for you to save.

Pictures on your computer aren't sent, and password-locked documents never are. Pictures and files stored on Notion can't be removed or moved from here, so do that in Notion.

## Your home server

Add your servers in **File → Home Server → My Servers…**. The app tests each one before keeping it.

**Open a Folder on My Server…** works with Nextcloud, ownCloud and any WebDAV server. The app keeps its own copy of the folder's documents and pictures, so everything works as it does for a folder on your computer, even offline. Your changes go up by themselves, and changes on the server come down within a minute, or when you press Refresh in the Files panel. Nothing on your server is deleted from here. If a document changed in both places, the server's version stays and yours is kept beside it as a copy.

**Publish This Document to My Wiki…** and **Publish This Folder to My Wiki…** send your writing to BookStack, Wiki.js or Outline, with pictures, and links between your documents become links between pages. Publishing again updates the same pages. Nothing on a wiki is deleted from here.
