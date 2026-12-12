# Publish a folder as a website

*New in 3.17.* Turn a folder of Markdown documents into a small website you can put on any web host. You get one page for each document, a menu to move between them, search, and the look you pick. It is plain files: nothing runs on a server, and nothing needs to be installed on the host.

Good for a notes wiki, documentation, or a story's lore pages.

## Make one

1. Open the folder in the app (**File → Open Folder…**).
2. Choose **File → Export → Website from Folder…**. Or right-click the folder in the Files panel and choose **Publish as a Website…**.
3. Check the name, pick a look, and choose where to save the site. The place must be new or empty. It can't be inside the folder you are publishing.
4. Press **Make the Website**.

Your folder is never changed. The site is made somewhere else, and if you press **Stop** the half-made site is removed.

When it's ready you can open it in your browser, show its folder, make a `.zip` of it, and save a report of anything that needs a look.

To update a site, make it again in a new folder and replace the old one. It never writes over an old site.

## What goes in

- Every Markdown document (`.md`, `.markdown`, `.mdx`) becomes a page. The page's name comes from the title in its front matter, or its first heading, or its file name.
- Pictures a page uses are copied in. Other pictures are left out.
- Links between documents, `[[wiki links]]` and links to headings all work in the site. A link that goes nowhere is shown as plain text and listed in the report.
- Diagrams, maths and coloured code are made ahead of time, so the pages need nothing to draw them.
- The menu follows your folders, in the order of the file names. A number at the start of a name (`01-start.md`) sets the order and is not shown.
- Tags in front matter get their own pages.
- Every page has a search box. It searches the whole site from the files themselves and sends nothing anywhere.

A site with more than 200 pages shows a shorter menu and lists the rest on its **All pages** page.

## What stays out

These are left out, and the result screen counts them. **Show the list** names each one.

- Documents locked with a password.
- Hidden files and folders, including ones Windows marks as hidden, and `.git`, `node_modules` and similar folders.
- Anything your ignore files list. The app reads `.gitignore` and `.publishignore`, in the folder and in folders inside it, the way Git does. A rule in a deeper folder wins.
- Documents with `draft: true` or `publish: false` in their front matter.
- Shortcuts (symbolic links) to somewhere else.
- A document over 10 MB, a picture over 25 MB, folders more than 10 levels down, and anything past 5,000 documents.

If an ignore file can't be read, the folder it belongs to is left out rather than guessed at.

## Safe by design

A site is made of other people's words, so each page is cleaned: scripts, forms, frames and anything that runs are taken out and counted. Drawings (`.svg`) are cleaned the same way, and one that can't be made safe is left out. The only script on a page is the site's own search. Each page also carries a rule that stops the browser from running anything else.

Pictures that come from other websites are kept, and counted in the report, because a reader's browser will then ask those sites for them.

## The footer

Each page ends with "Made with RT Markdown Reader". You can turn it off in the dialog. The choice is remembered for that folder.

## How to put it online

1. Open the folder the app made. Everything in it is your website.
2. Upload the whole folder to a web host, such as GitHub Pages, Netlify, or your own server. For GitHub Pages, put the files in a repository and turn on Pages for it.
3. Open the address the host gives you and start with the front page.

You can also open `index.html` from the folder on your own computer. Everything, search included, works from the disk.

If a site is over 500 MB the app warns you, because many hosts won't take that much.

## Limits

| | |
|---|---|
| Documents | 5,000 |
| One document | 10 MB |
| One picture | 25 MB |
| Folders deep | 10 |
| Pictures | 10,000 |
