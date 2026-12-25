# App Link

How Recon Towers apps on the same computer find each other, agree to work together and send each other documents.
RT Markdown Reader follows these rules from 3.6. Any app can join by following them; nothing here depends on the
language it's written in. There are no user accounts.

This is protocol version **1**. A later version only adds to it: an app must ignore fields it doesn't know.

## The short version

1. While it's running with App Link on, an app leaves a small file saying how to reach it.
2. Another app reads that file and connects.
3. The first time, it asks to link. The person answers in the app being asked.
4. If they say yes, both apps keep the same key, and every later request carries it.
5. With the key, either app can send the other a document, with its pictures.

There's a second road with no link at all, for one document a person chooses to hand over. It goes through the system, and
it also starts an app that isn't running. See [With no link](#with-no-link).

## Finding an app

Each app that's running with App Link on writes one file to this folder:

| System | Folder |
|---|---|
| Windows | `%APPDATA%\Recon Towers\app-link\` |
| macOS | `~/Library/Application Support/Recon Towers/app-link/` |
| Linux | `$XDG_CONFIG_HOME/Recon Towers/app-link/`, or `~/.config/Recon Towers/app-link/` |

The file is named after the app's id, such as `rt-markdown-reader.json`:

```json
{
  "protocol": 1,
  "id": "rt-markdown-reader",
  "name": "RT Markdown Reader",
  "version": "3.6.0",
  "endpoint": "\\\\.\\pipe\\rt-app-link-0123456789abcdef"
}
```

- `id` is lowercase letters, numbers and hyphens, at most 64 characters, and it matches the file's name.
- `endpoint` is a named pipe on Windows, always starting `\\.\pipe\`, and the full path of a Unix socket elsewhere.
  Nothing else is allowed: never a network address.
- The file holds no secrets. An app removes its file when it stops.
- A file can be left behind by a crash. If an app can't be reached, it isn't running.

## The installed list

So that an app can be found while it's closed, each one also says it's installed, in `installed/<id>.json` in the same folder (from Reader 3.14 and Story Tracker 3.8):

```json
{ "id": "rt-markdown-reader", "name": "RT Markdown Reader", "version": "3.14.0", "launch": "C:\\Users\\me\\AppData\\Local\\Programs\\neo-markdown-reader\\RT Markdown Reader.exe", "protocol": 1 }
```

- An app writes it each time it starts (an installer may write it too, so a new install is found before it has been opened),
  and the uninstaller removes it. It holds no secrets, so it's written whether or not App Link is on.
- `launch` is the full path of what the person runs: the program, the `.app` on a Mac, the AppImage, or a portable `.exe`.
- An app counts as installed only while `launch` still exists. A file left behind is ignored, and left alone: it belongs to the
  other app.
- `minProtocol` is optional, as in `hello`.

Any program running as this person can write one of these files, so before **starting** anything an app must check that the id
is one of the suite's own, that `launch` is a full path on this computer (never one such as `\\server\share`) to a real
program, and start it with no arguments and no shell, and only because the person just asked.

## Shared themes

A person's own themes are kept once, in `themes/<id>.json` in the same folder, so every app can offer them. The file is
RT Press's:

```json
{ "kind": "recon-towers-theme", "format": 1, "name": "Harbour", "accent": "#1f6f8b", "panel": "#123042", "background": "#f4f7f9", "bodyFont": "Literata", "headingFont": "Inter", "codeFont": "JetBrains Mono" }
```

- `<id>` is lowercase letters, numbers and hyphens, at most 64 characters.
- `kind`, `format` and `name` are needed, with at least one of the colours (`accent`, `panel`, `background`, as `#rrggbb`)
  or fonts (`bodyFont`, `headingFont`, `codeFont`, a font's name). Nothing else is allowed, and a file is at most 4 KB.
- A `panel` colour has to carry words: at least 6.5:1 against white, or 5.3:1 against black, whichever reads better.
- Any program running as this person can write there, so read each file as a stranger's: pass over one that doesn't fit,
  and never delete it. Saving a theme under the same name replaces it, and never writes over another theme's file.

RT Press and RT Audio Studio 1.8 use this folder, and RT Markdown Reader from 3.25.

## Talking to an app

Connect to the endpoint and send one JSON object per line, in UTF-8. Each line gets one line back, with the same `id`:

```json
{ "id": 1, "method": "hello", "params": {} }
{ "id": 1, "result": { "protocol": 1, "app": "rt-markdown-reader", "name": "RT Markdown Reader", "version": "3.6.0", "accepts": ["markdown", "text"] } }
```

A request that fails gets an `error` instead of a `result`:

```json
{ "id": 2, "error": { "code": "not_linked", "message": "That app isn't linked. Link it first." } }
```

A line can be at most 8 MB. Show `message` to the person if you need to; decide what to do from `code`.

| Code | Meaning |
|---|---|
| `bad_request` | Something in the request is missing or isn't valid. |
| `unknown_method` | This app doesn't have that method. |
| `not_linked` | The app or key isn't linked. Ask to link again. |
| `declined` | The person said no. Don't ask again straight away. |
| `timed_out` | Nobody answered. |
| `busy` | The app is already asking the person something. Try later. |
| `no_safe_store` | This computer has no safe place to keep the key. |
| `not_allowed` | The app won't do that, such as opening a password-locked document. |
| `not_found` | The document isn't there. |
| `failed` | Something went wrong in the app. |

## Methods

Every app implements the four below: `hello`, `pair`, `open_document` and `unlink`. `status` and `appearance` are additions: an app that doesn't have one answers `unknown_method`, and the caller carries on without it.

### `hello`

Needs no key. Returns `protocol`, `app`, `name`, `version` and `accepts`, the formats of document the app takes. It may also return `minProtocol`, the oldest protocol it still links with (1 if it isn't given). Only these, never the apps' own version numbers, decide whether two apps can link. From 3.14, Reader sends `protocol`, `minProtocol` and `accepts` with `pair` too.

### `pair`

Asks the person to link. Only ask because they just chose to, never in the background.

```json
{ "id": 3, "method": "pair", "params": { "app": "rt-story-tracker", "name": "RT Story Tracker" } }
```

The answer can take up to two minutes, so wait for it. If they say yes:

```json
{ "id": 3, "result": { "key": "64 hexadecimal characters", "app": "rt-markdown-reader", "name": "RT Markdown Reader" } }
```

The app that was asked makes the key, from a secure random source, 32 bytes long. Both apps then keep it in the
system's encrypted storage, such as Electron's `safeStorage` or the Windows Data Protection API. If there's no such
storage, keep it only until the app closes, or answer `no_safe_store`. Never put a key in a log, a URL or a plain file.

Pairing again replaces the old key.

### `open_document`

Sends a document for the person to work on. Give `text`, or `path` for a file on this computer.

```json
{ "id": 4, "method": "open_document", "params": { "app": "rt-story-tracker", "key": "…", "name": "Chapter 1.md", "text": "# Chapter 1\n" } }
{ "id": 5, "method": "open_document", "params": { "app": "rt-story-tracker", "key": "…", "path": "C:\\Books\\Chapter 1.md" } }
```

Returns `{ "opened": true }`.

- `text` opens as a new document that hasn't been saved. Nothing is written to disk until the person saves it.
- `path` opens that file as if the person had opened it. RT Markdown Reader takes Markdown files only.
- `name` is a suggestion. Clean it before you show it.
- Password-locked documents are never sent or opened this way.

Two more fields are optional. An app that doesn't know them ignores them, so they need no new protocol version.

| Field | What it is |
|---|---|
| `attachments` | The pictures that go with the document, as a list of `{ "name": "map.png", "path": "C:\\Books\\images\\map.png" }`. |
| `kind` | A hint at what the document is: `chapter`, `record`, `page`, `note` or `research`. The person still chooses. |

```json
{ "id": 7, "method": "open_document", "params": { "app": "rt-story-tracker", "key": "…", "name": "Chapter 2.md", "text": "![Map](map.png)\n", "kind": "chapter", "attachments": [{ "name": "map.png", "path": "C:\\Books\\images\\map.png" }] } }
```

`attachments`:

- Pictures only: PNG, JPEG, WebP and GIF. Drop anything else on the list, and still open the document.
- `path` is a full path on this computer, so a list stays small however big the pictures are. Never follow a path to another
  computer, such as `\\server\share\map.png`.
- `name` is the picture's file name. Clean it before you show it, as you would a document's.
- A sender can remove its copies later, so read a picture when you take the document, or say how long you need it.
- The list is for a document sent as `text`. A file sent as `path` has its pictures beside it, and RT Markdown Reader ignores
  a list that comes with one.

What RT Markdown Reader does with them:

- It sends the pictures a saved document shows, found from the document's own folder, and leaves out any that aren't real
  pictures or aren't there. An unsaved document has no folder, so it sends none.
- It reads the ones it's sent at once and holds them with the unsaved document, checking each by its first bytes. Nothing is
  written to disk until the person saves, and at most 50 pictures of 25 MB each, 100 MB in all, are taken.
- A link in the text finds a picture by its file name, whichever folder the link says it's in. A picture the text doesn't
  show is added at the end of the document, so it's seen.
- When the person saves, the pictures go in an `images` folder beside the document, as pasted pictures do, and the links
  follow them.

RT Markdown Reader doesn't use `kind`: it accepts it and ignores it.

### A trip: a chapter that goes back

From 3.17.2, an app can send one chapter to be edited and sent back. An app that can do this lists `trip` in the `features`
that `hello` returns. Check for it before sending: an older app ignores the field and would open the text as an ordinary
document, which the person could save.

`open_document` then also carries `trip`, the sender's own name for what was sent: up to 200 letters, numbers, `.`, `_`,
`:` and `-`. RT Markdown Reader opens it in a window that has an editor, a preview and *Send Back*, with no way to save,
export or print it, so a chapter from a password-protected book is only ever held in memory. A chapter that's already open is
brought forward and left as it is, and the answer is `{ "opened": true, "already": true }`.

*Send Back* calls the sender:

```json
{ "id": 9, "method": "return_document", "params": { "app": "rt-markdown-reader", "key": "…", "trip": "…", "text": "The new chapter.\n" } }
```

The sender answers `{ "received": true }`, or an error whose `message` is shown to the person. It never replaces anything
without showing them what changed.

### `status`

For a linked app only (it needs the key). Says what the app is doing:

```json
{ "id": 8, "method": "status", "params": { "app": "rt-story-tracker", "key": "…" } }
{ "id": 8, "result": { "state": "open", "line": "Open: “Chapter 1.md”" } }
```

`state` is `idle`, `open` or `busy`. `line` is a short line to show the person (at most 80 characters), left out when idle. It
never holds any of a document's text, and anything password-locked answers `idle` with no line, so it can't be told from nothing
open. Show the line as plain text: it's another program's claim.

RT Markdown Reader answers `open` with the **file name** of the saved document in front, `busy` while it's exporting audio, and
`idle` when the document in front is unsaved or password-locked, or none is open.

### `appearance`

Linked apps can follow each other's theme. When a person changes the theme, look or colour-safe setting in one, it tells
the linked apps that are running:

```json
{ "id": 10, "method": "appearance", "params": { "app": "rt-audio-studio", "key": "…", "theme": "forest", "mode": "auto", "surface": "glass", "crystal": false, "colorSafe": true } }
```

| Field | What it is |
|---|---|
| `theme` | A shared theme's id from `recon-theme`, or `system`: the first set of colours, light or dark as the computer is. |
| `mode` | Optional: `light`, `dark` or `auto`, for an app on recon-theme 0.12 or later. `auto` means show the light or dark version of `theme`'s colours as the computer is. |
| `surface` | The look, such as `solid`, `metallic`, `glass` or `crystal`. |
| `crystal` | `true` for Crystal's blue version, with the Crystal look. |
| `colorSafe` | `true` for the colour-safe colours. |

Returns `{ "applied": true }`, or `{ "applied": false }` when nothing was taken.

- For a linked app only (it needs the key).
- The app receiving it changes only the values it knows, and leaves the rest as they are.
- It never passes a change on, so two apps can't send it back and forth.
- Each app that has this offers *Change theme, look and colour-safe together with linked apps* in
  *Preferences → Appearance*, on by default. Off means it neither sends nor follows.

RT Audio Studio 1.8 and RT Markdown Reader 3.25 have it.

### `unlink`

```json
{ "id": 6, "method": "unlink", "params": { "app": "rt-story-tracker", "key": "…" } }
```

The key stops working and returns `{ "unlinked": true }`. Forget the key when you receive this, and send it when the
person removes a link on your side.

## What an app must do

- Keep App Link off until the person turns it on.
- Show the name it was given when asking the person, with control characters removed, and treat it as a claim:
  any program running as this person could give any name.
- Compare keys in constant time.
- Treat everything it receives as untrusted, as it would a file downloaded from the web.
- Never change or save a document because of a request. The person does that.

## With no link

A person can hand one document to another app with no link, and with neither app's App Link turned on. This road doesn't use
the protocol, so it needs no key. It's the same as choosing *Open With*:

1. The app sending it writes the document as a temporary `.md` file, in a folder of its own.
2. It starts the other app with that file's path, or asks the system to.
3. The other app takes the file as if the person had opened it.

It's safe with no key because a person just chose it, and it can only offer a document: an app that's handed a file saves
nothing until the person says so.

The app taking a file:

- Takes a path it's started with, and a path handed to the copy that's already running. On macOS that's the `open-file` event.
- Reads the file straight away, because the sender will remove it.
- Refuses a password-locked document and any file it doesn't handle, as it would over the link.

The app sending a file:

- Sends only because the person just chose to, never in the background.
- Never sends a password-locked document this way, and never writes one to a temporary file.
- Removes the temporary file when it's done. RT Markdown Reader removes it two minutes after handing it over, or when it
  closes if that's sooner, and sweeps up at its next start anything a crash left behind. Sweep only your own folders.
- Starts the other app with no shell in between.

Pictures don't go this way: a path can only name one file, so the app sending says they stayed behind.

### Which app starts the other

**The app the person is in starts the other one.** There's no background service, and an app never starts another by itself.

| | RT Markdown Reader sends | RT Story Tracker sends |
|---|---|---|
| **The command** | *Send to StoryTracker* | *Open in RT Markdown Reader* |
| **Linked, and the other app is running** | `open_document`, with pictures | `open_document` |
| **Not linked, or the other app is closed** | Starts it with a temporary `.md`, without pictures | Starts it with a temporary `.md` |

Each app looks where the other's installers put it. If it isn't there, the app says so rather than opening some other
program. An app installed somewhere else, or an AppImage, can't be found this way, but it works once it's linked and running.

RT Story Tracker takes a path it's started with from version 3.7. Its App Link id is `rt-story-tracker` from 3.7.1. Version
3.7.0 reports `storytracker`, and RT Markdown Reader's *Send to StoryTracker* accepts a link under either id for now. A link made
under the old id doesn't follow the app to 3.7.1, so link the two again after updating.

## Not in version 1

- **Another computer.** Pairing by a one-time code, then a key kept by both apps.
- **Sync.** Keeping a document the same in both apps. It depends on how StoryTracker stores its data.
