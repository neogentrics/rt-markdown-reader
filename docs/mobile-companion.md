# A phone companion for RT Markdown Reader

**Status: a planning draft, written 2026-12-01 and updated the same day with the owner's answers about his phones. Nothing here is decided and nothing is built.** The owner isn't sure he wants a phone app. What he told us: he carries **both an Android phone and an iPhone**; today **OneDrive and Google Drive** both work for him as the way files get to the phone (Dropbox and iCloud are possible too); other people will copy files by **cable or email**, and those people must not be shut out; and he is happy to add **one cloud service at a time**. This page lays out what one would be, what it would cost, and what "not yet" looks like, so the choice can be made with the facts in hand. It sits beside [app-suite.md](app-suite.md) and the *Phone companion* row in the roadmap's *Later* list, which says only "Read, highlight and listen on a phone, kept in step through the same sync folder". Sizes use the roadmap's scale: **S** ≈ a day, **M** ≈ a few days, **L** ≈ a week or more.

Facts about stores and fees were read from the official pages on 2026-12-01 and are marked **verified**, with the page. Anything marked **to check** is general knowledge that a small test would settle before anyone relies on it.

## 1. What a companion would do

Reader's job on a desktop is to read, edit, listen to and publish. A phone is a poor place to write a book and a good place to read one. The companion should do the part the phone is good at.

| | On the phone | Stays on the computer | Why |
|---|---|---|---|
| Reading | Yes: Markdown, the same themes, fonts and sizes, headings outline, tables, code, callouts, footnotes | Mermaid diagrams, math and charts: **to check** (they run in the page, so they may just work) | The page-rendering code is browser JavaScript (`src/renderer/markdown.js`), so it can probably be reused |
| Where I stopped | Yes: reading positions, bookmarks and Recent, already in the sync format (`p:`, `b:`, `r:`) | | Free with the sync folder |
| Highlights and notes | Yes: read them, add and change them | | Already stored apart from the document, and each one remembers the quote with a little text either side, so it finds its place again |
| Read aloud | Yes, with the phone's own voices | The natural voices (Supertonic model, downloaded once, runs through ONNX Runtime) and audio export | A phone could run them too, but the model's size and speed on a phone are **not measured**. Treat it as a later question |
| Search | Words in a folder, to start | Smart search (meaning-based index), find and replace across a folder | The smart index is built on the computer. A phone would search words only at first |
| Flashcards | Yes: the sync format already carries how each card is going (`c:`), never its words, and the phone can rebuild the cards from the documents | | A good five-minutes-on-the-bus job |
| Editing | No, at first. Maybe a quick note appended to a document, later | The editor, version history, run code, add-ons | Writing into documents from two devices is where sync goes wrong. Highlights and notes are safe because they never touch the file |
| Publishing, Notion, n8n, wikis, WordPress, Discord | No | Yes | They need the computer's keys and are not phone jobs |
| Password-locked documents (`.mdlock`) | Shown as "locked, open on your computer" | Yes | Locked documents are never synced today, and the phone shouldn't be the first place a password is typed |
| AI help | No, at first | Yes | Needs the keys. A phone could reach a model on the home network later |
| App Link | No | Yes | App Link is a pipe or socket on one computer, by rule (`docs/app-link.md`: "never a network address"). It doesn't reach a phone and shouldn't be bent to |

### One suite app, or one per app?

The suite rule is that every app works on its own ([app-suite.md](app-suite.md), decision 1). A phone app must follow it: nobody should need a suite app to use Reader's companion.

| | One app for the whole suite | One companion per app |
|---|---|---|
| For | One thing to install, sign, review and keep updated; one sync engine; one place for the apps' phone parts to meet | Each ships when its desktop app is ready; matches "every app on its own"; a store listing per product |
| Against | Nothing to put in it yet but Reader; Story Tracker's and Author Desk's data is encrypted, private or financial and needs a design of its own; one bug blocks everyone; the owner pays and maintains one store listing for a bundle | The same sync, theme and update code copied several times; several store listings and several reviews to keep up with |
| Fits | After two or more apps want a phone part | Today |

**Suggested shape, not a decision:** build Reader's companion as its own small app, with the sync code, theme and layout kept in a form that can move into `recon-core` and `recon-theme` the way read aloud and themes did. If a second app wants a phone part, the same code becomes the suite app then. That keeps both doors open and costs nothing now.

## 2. How the phone reaches the person's documents

Two things have to reach the phone: the **documents** (the `.md` files) and the **notes, highlights and positions** (the sync data).

### What exists

- **Sync folder (3.1).** A folder the person already syncs (OneDrive, Dropbox, iCloud Drive, Google Drive) holds a `Neo Markdown Reader` directory. Each computer writes only its own file, `devices/<id>.json`; every computer reads all of them and keeps the newest version of each item. A removal is recorded, not just forgotten, so it spreads. The file is a flat map of items, so one rule covers it (`src/main/sync.js`). A phone would be one more device writing its own file, so the cloud service never has two writers on one file. This is the best part of the existing design for a phone.
- **Documents are not in it.** The help page says so: "Your documents themselves aren't copied: keep those in a synced folder too." Documents are named by where they sit inside a cloud folder (`onedrive:Notes/plan.md`), not by full path, because the same file has a different full path on each computer. A phone needs to be told once which folder on the phone is `onedrive`, `dropbox` and so on. Documents kept outside any cloud folder (`abs:…`, `home:…`) can't be matched by themselves, and the phone would ask.
- **Home server (3.9).** Reader already opens a Nextcloud, ownCloud or WebDAV folder, keeps a private copy so it works offline, sends changes up and brings changes down, and never deletes anything on the server from the computer. The same server could carry the documents to a phone.
- **App Link** is same-computer only. Not an option.

### The options

| Option | How it works | Privacy | Battery and effort on the phone | Catches |
|---|---|---|---|---|
| **A. The sync folder you already have** | The phone reads the same cloud folder (through that service's own Android or iOS app) and writes its own device file | The documents go through whichever cloud the person already chose. Nothing new, nothing from us | Light: reads files when the app opens, no background work needed. Effort **M** | On Android, a cloud folder is reached through the system's file picker (the Storage Access Framework), and how well each service's app lets another app read a whole folder tree, and how often it refreshes, is **to check** for OneDrive, Dropbox and Google Drive. iCloud has no Android app, so iCloud folders reach an iPhone only. Files must be kept offline on the phone |
| **B. A link to the desktop app on the home network** | Reader on the computer listens on the home Wi-Fi. The phone pairs once (a QR code with a one-time key), then asks for documents and exchanges sync items | Nothing leaves the house, and no cloud is involved. But Reader would open a network listener for the first time, which is a new security surface: pairing, an encrypted connection, only while the person has it on, and a key per phone | The computer must be on and awake and the phone on the same network (or a VPN into it). The phone only connects while the app is open, so battery is light. Effort **L** on the desktop side, **M** on the phone | New attack surface in an app that today has none open to the network. Phone platforms warn or ask about local-network use (**to check** the exact prompts and rules on Android and iOS). Doesn't work away from home without a VPN |
| **C. Your own server (Nextcloud or any WebDAV)** | The phone speaks WebDAV to the person's server, as Reader's computer app already does. Documents and the `Neo Markdown Reader` sync folder can both live there | Private, on the person's own hardware. The phone stores the server's address and password in the phone's encrypted storage | Light. Works away from home if the server is reachable. Effort **M**, and the WebDAV rules are already written down in Reader's code and tests | Only for people who run a server, which fits the owner's long-run aim but isn't most users. Needs the server reachable from outside the home for use away from it |
| **D. Peer-to-peer file sync (for example Syncthing)** | A separate app moves a folder between computer and phone directly, with no cloud | Private. No account. Syncthing and its Android build are open source (MPL-2.0, **verified** on their repositories) and run as a separate program, so there is no licence question | The person installs and sets up a second app, and it runs in the background. Reader's phone app would only read the folder. Effort **S** for us, but not simple for the person | Another thing to set up. Android's file-access rules for apps outside the store's own folders are **to check** |

**Recommendation, if a companion is ever built:** start with **A**, because it needs nothing new on the computer and uses the sync that is already there. Treat **C** as the second step, because it fits "my own tools on my own systems" and reuses WebDAV. Leave **B** until there's a real reason, because it is the only option that adds a new open door to the desktop app. Mention **D** in the help text for people who want no cloud at all. A and C can share one phone-side file layer: the phone's code asks "give me this file" and doesn't care whether the answer comes from a synced folder or a server.

### Which services first, and how it works with no cloud at all

**The key point: the phone app doesn't need a separate connection to each cloud.** Both phones have a system file picker (Android's file picker, iPhone's Files app) that shows OneDrive, Google Drive, Dropbox, iCloud Drive and the phone's own storage side by side, each through that service's own app. The phone app asks the person to pick a folder, and then reads and writes files in it the same way whichever service is behind it. So "adding a cloud service" is mostly **testing and writing a help page**: does that service's app let another app read a whole folder, keep files on the phone for offline use, and refresh when the computer changes something. It isn't new code per service. (The other way, signing the phone app in to each cloud's own interface, would mean the app holds a login token for the person's cloud account and has to be registered and approved with Microsoft or Google. It's more work, less private and is **not suggested**; the exact rules are **to check** if it's ever considered.)

| Order | Way in | Why here | Needs |
|---|---|---|---|
| **1** | **A plain folder on the phone** (no cloud) | Cheapest and most private: no account, no sign-in, nothing leaves the person's hands. It's also the base that every cloud option stands on, and it keeps cable and email people fully served | **S** on top of the file layer |
| **2** | **OneDrive**, then **Google Drive**, tested in the same spike | They're the two the owner uses today, and Reader on the computer already finds both (`onedrive`, `google-drive`, including Google Drive on any drive letter, 3.7). Which comes first in the help page depends on the test: whichever lets the phone read a whole folder and keep it offline more reliably goes first. If they tie, **OneDrive first**, because Reader has recognised it longest | His Android phone, the OneDrive and Google Drive apps, and a test folder marked "keep on this phone" |
| **3** | **Your own server** (Nextcloud or WebDAV), option C above | The most private of all the networked ways, and it reuses 3.9. Fewer people have one, so it follows the two the owner can test | **M** |
| **4** | **Dropbox** | One more provider behind the same picker; a help page and a test | **S** |
| **5** | **iCloud Drive** | iPhone only. Android has no iCloud app, so it can only come with the iPhone half | After the Apple membership |

**How it works with no cloud (cable and email).**

- **Cable.** The person copies their `.md` files, and pictures beside them, into a folder on the phone, from the computer over the USB cable. The phone app opens that folder. Nothing else is needed to read.
- **Notes and highlights going back to the computer.** The phone app keeps them in its own storage and writes its `devices/<phone>.json` file into the folder it was pointed at. With a cloud, the cloud carries that file to the computer. Without one, the app offers **Share my notes**, which hands the file to the system's share sheet (email it to yourself, or copy it off by cable), and the computer needs a way to take it in. Whether Reader on the computer already accepts a device file dropped into its sync folder by hand, and whether that folder may be an ordinary folder rather than a cloud one, is **to check**. If not, a small **Import notes from phone** on the computer (about **S** to **M**) closes the loop.
- **Email.** One document sent as an attachment opens straight in the phone app ("open with") for reading, with no folder at all. A document that isn't in a folder the phone knows has no stable name to attach notes to (documents are named by their place inside a folder, so a folder-less one can't be matched on the computer), so notes on it would stay on the phone, or the app would offer to save it into the chosen folder first.
- **Matching the two copies.** A copy made by cable is a different folder from the computer's. The person tells the phone app once "this folder is the copy of that one", and the phone files its notes under the same names the computer uses. **To check** how simple that can be made for the person.

This makes the first release useful with nobody's cloud in it, and each service after it a small addition.

**One rule to keep whatever is chosen:** the phone writes only its own `devices/<id>.json` and, if it writes to a document at all, never silently. The sync format is version 1 (`neo-markdown-reader-sync`), with a 20 MB cap per device file and 60,000 items. A test in Reader should read a file written by the phone code, the way `test/core.test.mjs` guards copied code, so a phone bug can never corrupt what the computer reads.

## 3. Ways to build it

Android first, iPhone later. Licences below are for the toolkit itself; **verified** means read from its repository today. All are permissive, so none stops a proprietary app. The Reader licence (`LICENSE`) is proprietary with source visible for reference; nothing here changes that.

| Option | What it is | Licence | Share with the desktop app | Effort for an Android reader | iPhone later |
|---|---|---|---|---|---|
| **1. Native Android** (Kotlin, Jetpack Compose) | The standard way. Best battery, best file-picker and text-to-speech fit | Android's libraries are Apache-2.0 (**to check** each one used) | Almost nothing but the sync format. The page renderer would be rewritten with a Kotlin Markdown library, and callouts, wiki links, front matter, footnotes, math and diagrams would each need work to match. That is the biggest hidden cost | **L** to read and sync, more to match the desktop's look | A second app in Swift, another **L**, built on a Mac with Xcode |
| **2. Capacitor** (a native shell around a web app) | The app is a web page inside the phone's own web view, with plugins for files and speech | MIT (**verified**) | The most. Reader's renderer, highlight code, sync merge rules and shared theme (`recon-theme`) are all JavaScript and CSS, and would run as they are, or nearly. The Node-only parts of `sync.js` (files, paths) need a thin phone version | **M** to **L**, and the spike (below) tells which. Phone file access and speech come from plugins; their licences and upkeep are **to check** | The same project builds for iPhone: **M** more, plus a Mac or a Mac build machine (Reader's own CI already uses a Mac runner) and the Apple membership |
| **3. React Native / Expo** | JavaScript logic with native screens | MIT (**verified**) | The logic yes; the page screens no. Markdown would still need a web view or a native Markdown library, so you get the cost of both | **L** | Same project, **M** more |
| **4. Flutter** | Google's toolkit, written in Dart | BSD-3-Clause (**verified**) | Nothing. Dart, so everything is rewritten | **L** | Same project, **M** more |
| **5. Compose Multiplatform** (Kotlin on both) | Kotlin everywhere, native-looking screens | Apache-2.0 (**verified**) | The sync rules would be rewritten in Kotlin; the renderer too | **L** | Same project, **M** more |
| **6. Tauri 2** (Rust plus the system web view) | The desktop-small cousin of Electron, which can also target phones | Apache-2.0 (**verified**; the project is dual MIT/Apache) | Same as Capacitor | **L**. Newer and less proven on phones than Capacitor | Same project |
| **7. An installable web app** (a PWA) | A web page the person adds to the home screen. No store, no fee | None needed | The most: it is the web renderer, nothing else | **S** to **M** | Works on iPhone with no developer account |

**The PWA's limit:** a web page on a phone can't normally open the person's synced folder, so it would reach documents only through B or C above. Offline storage rules on iPhone, and whether a page opened from the home screen keeps its data, are **to check**.

**Reading of the table.** The renderer is what makes an app feel like Reader, and it's browser code. A web-view shell (**Capacitor**, option 2) keeps one renderer for desktop and phone, runs on both phones, and keeps the phone app small. The price is a less native feel and a little more battery than a pure native app. **Native Android** (option 1) wins on feel and loses on sharing, and it doubles the work again for iPhone. The PWA (option 7) is the cheapest way to try the idea and the only route to an iPhone before the Apple membership, but it can't read a synced folder by itself.

**Proposed first test (a "spike", about a week at most, nothing released):** a Capacitor app that opens a chosen folder on an Android phone, shows one document with Reader's own renderer, reads the `Neo Markdown Reader` sync folder, and writes a `devices/<phone>.json` that the desktop app accepts without complaint. It answers the three questions that decide everything: does the folder reach the phone through the cloud apps, does the renderer look right in a phone web view, and does the desktop take the phone's file.

## 4. Stores, signing and what the owner does himself

Read from the official pages on 2026-12-01.

### Android

| Fact | Detail | Source |
|---|---|---|
| Google Play fee | **US$25, one time**, by card. Prepaid cards aren't accepted | Play Console Help, *Get started with Play Console* |
| Who can sign up | Someone 18 or older with a Google Account. Account type is **personal** or **organization**; identity is verified | same page |
| Testing rule for new personal accounts | A personal account created after 13 November 2023 must run a **closed test with at least 12 testers, opted in for the last 14 days in a row**, before it can apply for production. The owner must also verify an Android device through the Play Console phone app | Play Console Help, *App testing requirements for new personal developer accounts*, and the page above |
| Format | New apps must be published as an **Android App Bundle**, not a bare APK | Android Developers, *Publish your app* |
| Signing | **Play App Signing**: Google keeps the app's real signing key, and the owner keeps an upload key. Losing a key you hold yourself means you can't update an app | Play Console Help, *Use Play App Signing* |
| Installing outside Google Play | Allowed. The app can be offered as a file on your own website or releases page, and the person must allow installs from unknown sources | Android Developers, *Publish your app* |
| **New: developer verification** | From **30 September 2026**, apps installed from participating stores in Brazil, Indonesia, Singapore and Thailand, on certified phones with Android 8 or newer, must come from a verified developer. Android says it is extending this to all countries in **2027** | Android Developers, *Android developer verification* |
| Does it block a directly installed file? | The 30 September 2026 date applies to participating stores. Android's FAQ says to prepare to verify before the 2027 worldwide start, and offers: a **Full Distribution** account with a **US$25** fee and ID, or a **Limited Distribution** account (up to **50 devices**, no ID, no fee), or **"advanced flow"** where a person turns on a one-time setting to install apps from unverified developers. A Play Console account can serve as the one place to manage verification | same site, FAQ |

**What it means for sideloading.** Handing the owner (and a few friends) an APK works today. From 2027, anyone outside the small-developer account would meet an extra step unless the owner is verified, which costs the same US$25 as a Play account and can be done through the Play Console account if he has one. None of this has to be paid for before a spike.

### iPhone

| Fact | Detail | Source |
|---|---|---|
| Cost | **US$99 per membership year** (local currency in some regions) | Apple Developer, *Become a member* |
| To distribute | Registering for free gives tools and documentation. Building more advanced app capabilities and **distributing apps** needs Developer Program membership | Apple Developer Help, *Developer account overview* |
| Seller name | An individual enrolls under his **legal name**, and that name is the seller name on the App Store. A company name needs an **organization** enrollment: a legal entity that can sign contracts (no DBA or trade name), a D-U-N-S number, a working company website and a work email on its domain | Apple Developer, *Become a member* |
| A Mac | Native and Capacitor iPhone apps are built with Apple's Xcode, which runs on a Mac. A cloud Mac (such as the Mac build machine Reader's CI already uses) can do the building. **To check** which steps still need the owner at a screen | general Apple tooling, not read this session |

**What the iPhone half needs, and when.** The owner has an iPhone, so there is something to test on, but even putting a test build on his own iPhone goes through Apple's tools and needs:

- The **Apple Developer Program membership** (US$99 a year; he has said he plans to join when he is paid, maybe January 2027). Nothing in this plan assumes it before then, and nothing here spends it.
- A **Mac build**, either a Mac or a cloud Mac. The phone project would be the same one as Android (option 2 above), with an iPhone build added.
- **TestFlight** to put it on his own and a few testers' phones, then the App Store if he wants it public. Both need the membership.
- The cloud services on an iPhone come through the **Files app**, as on Android: OneDrive and Google Drive each have an iPhone app that shows up there (**to check** how well they let another app read a whole folder), and **iCloud Drive** is built in, so it is the one service that works on iPhone and not on Android.
- Cable on an iPhone is different from Android: files go in through the computer's Apple software rather than as a plain drive (**to check** the exact steps), so email and the cloud folders are the easier iPhone ways in.
- Until the membership exists, the iPhone half is **paper only**. An installable web page could run on the iPhone with no membership, but it can't open a synced folder (see option 7), so it is a demo, not a companion.

### What the owner would have to do himself

None of this can be done for him. It needs his identity, money or approval.

1. **Decide whose name goes on the store.** Himself, or Recon Towers as a registered company. This matters for both stores and is easy to get wrong the first time.
2. **Create the accounts and pay:** Google Play (US$25, once) and, when he's ready, Apple (US$99 a year; he mentioned January 2027). Both ask for ID and two-step sign-in, and both ask him to accept their developer agreements.
3. **If he uses Google Play:** recruit **12 testers for 14 days** (or skip Play and hand out the APK from the releases page), verify a phone, fill in the store listing, a privacy policy and the app's data form.
4. **Keep the signing keys safe:** the Play upload key, and for Apple the certificates his account makes.
5. **Say yes to every release.** As for every Recon Towers app, nothing is released, tagged or sent to a store without his yes.

## 5. A path with small releases, and "do nothing yet"

Each step is its own decision. Stopping after any one of them leaves nothing half-built.

| Step | What | Size | Costs money? | Needs |
|---|---|---|---|---|
| **0. Do nothing yet** | See below | none | No | |
| **1. Write the sync format down** | A short `docs/sync-format.md`: the item names, the device file, how documents are named by cloud folder. Docs only, no code | S | No | |
| **2. The spike** | The test above, for his own Android phone only, never published. It tries three ways in: a plain folder copied over the cable, OneDrive and Google Drive | M | No | His Android phone and a test folder in OneDrive and in Google Drive. **That's enough: no iPhone, no Apple membership, no payment, no store account** |
| **3. Reader on Android, reading** | Open the synced folder, read with themes, remember where you stopped, sideloaded from the releases page | M–L | No | His yes |
| **4. Highlights and notes both ways, flashcards** | The phone writes its own device file | M | No | |
| **5. Read aloud, search in a folder** | Phone voices, plain-word search | M | No | |
| **6. Your own server** | WebDAV, using what 3.9 already learned | M | No | |
| **7. Play Store, or verified sideloading** | Account, listing, testers, verification | M, mostly paperwork | **US$25** | His identity, the name question |
| **8. iPhone** | The same project, TestFlight first | M–L | **US$99 a year** | A Mac build, the Apple membership |
| **9. Home-network link (B above)** | Only if people ask | L | No | A security review of the new listener |

### Doing nothing yet

This is a real answer, and the cheapest.

- **What you lose:** a phone reader for your own writing, and a gap if people ask. Anyone can already open a `.md` file in any phone app; they just won't see their highlights, notes or where they stopped.
- **What you keep:** the owner's time and tokens, which are small, for 3.15 to 3.18 and 4.0, and for the other apps, which each need a phone story of their own.
- **What costs nothing and keeps the door open:** step 1 above; keep the *Phone companion* row in *Later*; and keep new features renderable by browser code so a phone can show them. Nothing else.
- **A natural time to look again:** after 4.0, or when the Apple membership exists, or when a second app wants a phone part.

## 6. Questions for the owner

Plain words. Each has choices and what I'd pick. None needs answering to keep Reader going.

**1. Do you want a phone app at all right now?**
- **a)** Not yet; leave it in *Later* and just write the sync format down (step 0 and 1).
- **b)** A small test for your own Android phone, never released (step 2).
- **c)** Go for a real first version (steps 2 to 4).

*My pick: **a** for building a real app, unless you'd read your own writing on your phone every week. Now that I know you have an Android phone and OneDrive and Google Drive, **b** needs nothing you don't have, costs about a week and no money, and answers the questions that decide the rest, so it is the first thing to say yes to if you say yes to anything. Not deciding yet is fine.*

**2. What phone do you carry, and how do your files get from computer to phone today?** *Answered 2026-12-01:* both an Android phone and an iPhone; files go through cloud folders, and OneDrive and Google Drive both work today (Dropbox and iCloud are possible); other people will use a cable or email, so those stay supported; one cloud service at a time is fine.

*What it changed:* the Android test needs nothing he doesn't already have, the order of services is in section 2, and the iPhone waits for the membership. Still wanted, only if he says go: the phone's make and Android version (the test needs Android 8 or newer, which nearly every current phone is), and which of the two clouds holds his Reader sync folder and his documents.

**3. One phone app for all the Recon Towers apps, or one per app?**
- **a)** Reader's own app first, built so it can grow into the suite app.
- **b)** A suite app from the start.
- **c)** Separate apps, always.

*My pick: **a**. Nothing else needs a phone yet, and the other apps keep private or money data that needs its own design.*

**4. How should the phone reach your documents?**
- **a)** Through the folder you already sync.
- **b)** Through your own server (Nextcloud or WebDAV).
- **c)** Straight to your computer over the home network.

*My pick: **a**, starting with a plain folder on the phone (so cable and email people are served from day one), then OneDrive and Google Drive one at a time, then **b**. **c** adds an open door to the desktop app, so only if people ask.*

**5. Should the phone change documents, or only read and add notes?**
- **a)** Read, highlight and add notes only.
- **b)** Also edit documents later.

*My pick: **a**. Highlights and notes never touch your file, so two devices can't fight over it.*

**6. How do you want Android people to get it?**
- **a)** A file from the releases page, nothing paid (and verified later if Android needs it).
- **b)** Google Play ($25, and 12 testers for 14 days).
- **c)** Both.

*My pick: **a**, then **b** once the app has earned it. Nothing is paid until you say.*

**7. Whose name goes on the store listing: yours, or Recon Towers as a company?**
- Personal name, a registered company, or not sure yet.

*Not a pick: this one is yours. A company needs to be a legal entity with a D-U-N-S number and a website. Decide before paying either store.*

**8. Read aloud on the phone: the phone's own voices, or the natural voices?**
- **a)** The phone's own voices first.
- **b)** Wait until the natural voices can run on a phone.

*My pick: **a**. The natural voices are good, but I haven't measured whether a phone can run them well, and a big download is a bad first experience.*

## What I haven't verified

- Whether OneDrive, Dropbox and Google Drive on Android (and on iPhone) let another app read a whole folder reliably (the biggest risk to option A).
- Whether Reader on the computer takes in a device file placed by hand, and whether its sync folder may be an ordinary folder (needed for the cable and email road).
- Whether Reader's renderer, with math, diagrams and charts, behaves in a phone web view.
- The size and speed of the natural voices on a phone.
- The licences of the specific Capacitor plugins for files and speech.
- What phone platforms require for an app that talks to a computer on the home network.
- How an installed web page on iPhone keeps its data.
- Which Apple build steps need the owner in front of a screen.

The spike answers the first two directly.
