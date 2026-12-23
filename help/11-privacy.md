# Privacy and safety

- **Your documents stay on your computer** unless you ask for something that sends them, and the app says so first.
- **Files open read-only.** Editing asks first, and the original is backed up.
- **Highlights and notes** are private, and never written into the file.
- **Flashcard progress** holds dates and a fingerprint of each question, never the words of your cards.
- **Search by meaning** runs on your computer. Its index holds numbers, not your words, and locked documents are never read.
- **Writing patterns** are checked on your computer. What you reject or ignore is remembered in the app's own data, with the word or phrase and a little of the text around it. Nothing about a locked document is kept. Your never-write list is a file on your computer, in the folder your Recon Towers apps share; it is never sent anywhere, and counting it across a folder never opens a locked document. The optional AI pass for Writing patterns is off until you turn it on; it sends the open document (or your selection) to your AI service only when you press its button, and never from a locked document.
- **API keys** are stored encrypted by your operating system.
- **Code blocks** run only when you click Run, after the app asks, in a sealed sandbox. Turn it off in [Preferences → Editing](#do=preferences:editing).
- **Notion** gets your document only when you press Send, after seeing what will change. Linked documents ask Notion whether their page has changed, without sending any of your words. Your key goes to Notion and nowhere else.
- **Other Recon Towers apps** are found by small files on your own computer. The only thing asked of the internet is one list of latest version numbers from the Recon Towers website, only when you open the apps list, at most once a day, with nothing about you in the request. A linked app that asks what you're doing learns only the open file's name.
- **Your servers** only hear from the app when you use them. Passwords and keys are encrypted and go only to the server they're for. If an address starts with `http://`, it isn't encrypted on the way, which is usually fine inside your home network.
- **Password-locked documents** are never sent to AI, shared with Claude, sent to Notion, published or synced. On a server folder they stay locked, because only the locked file is copied.

## Git

The Files panel runs the Git already on your computer (or, if there is none, a Git built into the app), on the folder you opened, to mark changes and make a commit when you ask. Nothing is sent anywhere. The app never pushes, so a commit stays on your computer until you push it yourself. It doesn't run a folder's own Git hooks or settings that name a program.
