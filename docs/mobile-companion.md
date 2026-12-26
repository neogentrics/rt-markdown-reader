# A phone companion for RT Markdown Reader

**Status: a planning draft, written 2026-12-01 and updated the same day with the owner's answers about his phones. Nothing here is decided and nothing is built.** **The owner's direction (2026-12-01): yes, a mobile Reader app will be made, but there is no start date and no "go" yet.** Timing depends on Reader 3.15 to 3.18, on 4.0, and on when he is paid (the Apple membership, maybe January 2027). He also **wants the home-network link**: with the phone and the computer on the same home network, the phone finds the desktop app and syncs with it directly, no cable and no cloud. It's described in section 2 as **Phone Link**. This page lays out what the app would be, what it would cost, and what has to be settled first, so the plan is ready when he says go. What he told us about his phones: he carries **a recent Samsung Galaxy Ultra on current Android and an iPhone 15**; today **OneDrive and Google Drive** both work for him as the way files get to the phone (Dropbox and iCloud are possible too); other people will copy files by **cable or email**, and those people must not be shut out; and he is happy to add **one cloud service at a time**. This page lays out what one would be, what it would cost, and what "not yet" looks like, so the choice can be made with the facts in hand. It sits beside [app-suite.md](app-suite.md) and the *Phone companion* row in the roadmap's *Later* list, which says only "Read, highlight and listen on a phone, kept in step through the same sync folder". Sizes use the roadmap's scale: **S** ≈ a day, **M** ≈ a few days, **L** ≈ a week or more.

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

**Recommendation:** start with **A**, because it needs nothing new on the computer and uses the sync that is already there. Build **B** right after it (the owner wants it; the rules are below, as **Phone Link**), because it is the way that needs no cloud and no cable, and it is the only option that adds a new open door to the desktop app, so it gets its own rules and a security review before it ships. Treat **C** as a later step, because it fits "my own tools on my own systems" and reuses WebDAV. Mention **D** in the help text for people who want no cloud at all. A and C can share one phone-side file layer: the phone's code asks "give me this file" and doesn't care whether the answer comes from a synced folder or a server.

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

### Phone Link: the home-network link (option B, wanted by the owner)

**Update, 23 December 2026:** the owner asked for this link to be a shared module for all the apps, not part of Reader alone. It is now planned as `recon-sync` (private repository), which works over Wi-Fi first and cable later. Reader would take it in; the rules below still describe what it must do.

**What it is.** When the phone and the computer are on the same home network, the phone finds Reader on the computer and syncs with it directly: no cable, no cloud, nothing leaving the house. **It is a new link, called Phone Link here, and it is separate from App Link.** App Link is between desktop apps on one computer, by rule over a pipe or a socket and never a network address (`docs/app-link.md`), and that rule stays as it is. Phone Link would have its own rules page (`docs/phone-link.md`, written when it's scheduled), its own code and its own tests, so nothing about it can loosen App Link.

**Rules it would follow** (a design for the security review to test, not a finished protocol):

| Part | How it would work |
|---|---|
| **Off until turned on** | A switch in Preferences (*Phone Link*), off by default and off again after a new install. It only listens while Reader is running and the switch is on, and shows plainly that it is on. A timer that turns it off after a set time is an option for the person |
| **Only the home network** | The listener accepts connections only from private home-network addresses (the ranges set aside for home networks) and refuses anything else. It is never opened to the internet: no port forwarding, no automatic router setup, no public address. If Windows marks the current network as *public*, such as a café, it stays off and says why. Windows will ask once to let Reader through its firewall, and the person should allow **private networks only**. How Reader reads whether a network is private or public is **to check** |
| **Finding the computer** | Reader announces itself on the home network with the standard local-discovery method (mDNS and DNS-SD, the way Apple's Bonjour works), under a service name of Reader's own. The announcement holds a device name the person can change, the protocol version, and nothing about documents. The phone looks for it when the person opens the phone app's *Computers* screen, never in the background. If the router blocks discovery between devices, which guest networks and some mesh Wi-Fi do, the phone can scan the QR code or type the computer's address instead, so discovery is a convenience and not a dependency |
| **Pairing once** | In Reader: *Phone Link → Add a phone* shows a QR code and a short one-time code. The phone scans or types it. The code works once, expires in a couple of minutes, is only valid while that screen is open, and is limited to a few wrong tries. The code is used to agree a key without ever sending it, so someone watching the network can't work it out. A well-known, reviewed method for this (a password-authenticated key exchange) is to be chosen over anything invented here; **the review picks it**. Afterwards each paired phone has its own key, kept in the phone's secure storage (Android Keystore, iPhone Keychain) and in the computer's system-encrypted storage, as App Link keys are. *Phone Link → My phones* lists them, and one click removes one |
| **Encrypted** | Every conversation is encrypted (TLS), with a certificate the computer makes for itself. The QR code carries its fingerprint, and the phone then trusts only that, never an outside authority. No plain unencrypted connection is ever offered. Android and iPhone both treat unencrypted traffic as the exception, so this also avoids having to ask for exceptions (**to check**) |
| **What it carries** | The same sync items as the sync folder (highlights, notes, positions, bookmarks, card progress), merged by the same newest-wins rules, and the documents the person has marked **Share with my phone**, read-only, with their pictures. Never password-locked documents, never a path outside a shared folder (the `..` checks in `fromKey` are the pattern), never an AI key or any setting that holds one |
| **Limits** | A size cap per request and per document, a cap on connections and on wrong tries, and a slow-down after failures, so a device on the Wi-Fi can't tie the computer up |
| **Battery** | The phone connects only while the app is open or when the person pulls to refresh, then sleeps. The computer must be awake and Reader running. Nothing polls in the background |
| **Away from home** | Not supported. A person with a private VPN into their home can type its address. We don't build a relay or any server of our own, because that's what "no cloud" rules out |

**What the phones ask for** (read from the platform pages today):

- **iPhone:** the first time the app uses the local network the system asks the person to allow it. The app must say why in its settings file (`NSLocalNetworkUsageDescription`), and must list the discovery service it looks for (`NSBonjourServices`). A person who says no can change their mind later in the phone's settings. (Apple, *TN3179: Understanding local network privacy*.)
- **Android:** from Android 17, an app aimed at API 37 needs a new permission, `ACCESS_LOCAL_NETWORK`, which the app asks for while running, to connect to anything on the local network, and it covers both opening a connection and local discovery. Without it, connections time out. Capacitor 9, the toolkit this plan suggests, aims at API 37 and **has no plugin for asking** for it, so the app would carry a small piece of its own native code for it (Android Developers, *Local network permission*, and Capacitor's *Updating to 9.0*). Discovery on Android and iPhone also each need a small native piece of code (**to check** whether a maintained plugin fits), which sizes as a few days each.
- Both platforms ask once, in the person's own words, and both let them turn it off. The help page should say what the question means before it appears.

**The security review it needs.** This is the only part of the plan that opens a door on the computer, so it ships only after:

1. A written **threat model**: someone on the same Wi-Fi (a guest, a neighbour on a shared network, a hacked gadget), someone watching or replaying traffic, someone guessing the pairing code, someone sending a path like `..\..\`, someone sending huge or malformed requests, and what the discovery announcement gives away.
2. **Tests that attack it**: wrong and repeated pairing codes, replayed and altered messages, path tricks, oversize input, a revoked phone, a locked document, a phone with a stale key. The conversation rules get a test file like `test/app-link.test.mjs`.
3. A **fresh-eyes review** of the design and the code by a reviewer who didn't write it, with the cryptography method chosen from established ones. Whether to pay for an outside human review is the owner's choice, not assumed here, and its cost is **not checked**.
4. The owner's yes, as for every release.

**Where it fits.** After the first version that reads through a folder (steps 3 and 4 below), not before. By then the phone can read, keep notes and sync through a folder, so Phone Link replaces the transport and adds nothing the app doesn't already know. It needs a Reader release number of its own on the desktop side, which the owner sets: it's a new feature, so a new 3.x or 4.x minor version after the ones already planned.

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

### Oldest phones to support

The owner's phones are a recent Samsung Galaxy Ultra on current Android and an iPhone 15. He's fine with the oldest version we suggest, up to the newest. The toolkit decides the floor, so these are the numbers for **Capacitor 9** (the current release, 9.0.0 on 2026-11-30), read from its documentation:

| | Oldest | Needs to build | What going older would cost |
|---|---|---|---|
| **Android** | **Android 8.0** (API 26) | Android Studio. The app aims at Android 17 (API 37), which adds the local-network permission above | Not possible with this Capacitor. An older Capacitor release has older security fixes and a smaller supply of plugins that still work. Not recommended |
| **iPhone** | **iOS 16.0** | A Mac, and **Xcode 27**. Which macOS that needs is **to check** | The same: below 16 means an older toolkit release |

**Suggested floors:** Android 8.0 and iOS 16.0, exactly what the toolkit supports, up to the latest of each. Every version we promise is a version someone has to test, and each older version brings its own quirks, for example how files are reached through the picker and what the local-network question looks like, so we promise no further back than the toolkit itself does. The Android 8 floor also matches Android's own developer-verification rules, which apply to Android 8 and newer.

**Testing a version you don't own.**

| Tool | What it does | What it can't do |
|---|---|---|
| **Android emulator** (in Android Studio, on the Windows computer) | Runs a phone at any Android version from Android 8 up, one per version, free | It isn't real hardware: battery, Samsung's own changes, and how the OneDrive and Google Drive apps behave on a real phone may differ, and images with Google's apps on them are needed to install those apps (**to check**). The emulator also sits on a virtual network of its own, so it is a poor stand-in for finding the computer on the home Wi-Fi: test Phone Link on the real Samsung and the real iPhone |
| **iPhone simulator** | Runs an iPhone at several iOS versions on a screen | **Needs a Mac with Xcode**, so it is out of reach until a Mac or a rented Mac is available. It also differs from a real phone on files, cloud apps and the local-network question (**to check**). Which older iOS versions it can run depends on what Xcode 27 ships (**to check**) |
| **A rented Mac build** (for example the Mac runners Reader's own CI already uses) | Builds and runs automated tests in the simulator without owning a Mac | It can't be held: nothing about the way a real phone feels or the look of a screen. Free allowance for a public repository is **to check** |
| **A cloud of real phones** | Paid services rent real older phones by the minute | Cost is **not checked** and it isn't needed for a first version |

So the two real phones cover the **current** Android and the **current** iOS, the emulator covers older Android, and older iOS waits until a Mac is in the picture. That is a reason to promise only the toolkit's floor and no more.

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

### One Google account for the Play developer account

The owner plans one dedicated Google account for all his apps. Read from Google's pages on 2026-12-01:

| Question | Answer | Source |
|---|---|---|
| **Is a Gmail address needed?** | **No.** "You don't need to have a Gmail address to create a Google Account." Choose *Create account*, *For my personal use*, then *Use your existing email*, enter the current address and confirm it with the code sent there. The Play sign-up asks only for a Google Account, not a Gmail one | Google Account Help, *Create a Google Account*; Play Console Help, *Get started with Play Console* |
| **Fee** | **US$25 once**, by credit or debit card, no prepaid cards. Google may ask for a **government ID and a credit card, both in the legal name**. If those are invalid the fee is not refunded | Play Console Help, *Get started with Play Console* |
| **Age** | 18 or older | same |
| **What a personal account needs** | Developer name (may differ from the legal name, changeable), legal name, legal address, a contact email and phone (for Google) and a developer email address (shown publicly), and trader status where required (the EEA and UK among them). The legal name and address come from the **Google payments profile** linked at sign-up. The contact email and phone must be confirmed by a one-time code and **stay working for as long as the account lives** | Play Console Help, *Required information to create a Play Console developer account* |
| **What an organization account needs** | The above for the organization, plus a **D-U-N-S number** (free from Dun & Bradstreet, can take up to 30 days; no number, no account), the organization's name, address, phone and a **working website**, a contact person, and a developer phone number shown publicly | same |
| **What is shown publicly** | **Personal:** the developer name, and Google shows your **legal name**, your **country** and your developer email address. If you earn money on Google Play, your **full address** is shown too. Some countries need your phone or full address shown. **Organization:** the legal name, the **D-U-N-S number**, the **legal address**, the developer email and the developer phone | same |
| **Testing rule** | The closed test with 12 testers for 14 days applies to **personal** accounts created after 13 November 2023. The page says personal accounts only | Play Console Help, *App testing requirements…* |
| **Phone check** | Personal accounts must also verify access to a real phone with the Play Console phone app, signed in as the account owner. Any non-rooted physical Android 10 or newer phone will do, so the Galaxy qualifies | Play Console Help, *Device verification requirements…* |

**Personal or business-style: the risks.**

| | Personal account | Organization account |
|---|---|---|
| **Good** | No D-U-N-S, no company website needed; faster to open. A developer name such as "Recon Towers" can be used without a company | No 12-tester, 14-day wait (that rule is for personal accounts). The public listing shows the company, not a person |
| **Risky** | Your **legal name and country are public** whatever the developer name says, and your full address too once you earn money. The 12 testers for 14 days has to be met with real people who stay opted in. Google's wording says personal is for students, hobbyists and amateurs, and says organization is for "commercial, industrial, professional" activity, so a business on a personal account may be at odds with that wording. Whether Google enforces it, or lets an account change type later, is **not stated on the pages I read** | Needs a company that is a legal entity, a D-U-N-S number and a working website. The **legal address, phone and D-U-N-S number are public**: if the address is a home address, so is that. Opening can take up to 30 days if the D-U-N-S is new |
| **Same in both** | One account holds every app, so a policy problem or a lockout reaches all of them (general experience; **to check** Google's policy pages on account closure and linked accounts before relying on it). The Google login for the account is the owner key: use two-step sign-in, keep recovery details current, and invite other people rather than sharing the password (the personal-account page says other people can be invited). The dedicated Google account isn't anonymous: the payments profile behind it carries the real legal name and address | |

**Decision for the owner, not assumed here:** whose name goes on it (section 6, question 7). Google's wording for organization accounts describes commercial and professional activity, and Recon Towers is a business; whether that decides it is for the owner, and I haven't found a page that says what happens if the wrong type is chosen.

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
| **5. Phone Link** (the home-network link, wanted by the owner) | The desktop side (switch, listener, pairing, *My phones*), the phone side (finding the computer, pairing, sync), then the security review in section 2. Split in three so each can be stopped: **5a** desktop side, **5b** phone side, **5c** review and tests. Nothing ships before **5c** passes | **L** in all (desktop **M**, phone **M**, review **S–M**) | No | His yes, a Reader release number for the desktop side, and his decision on an outside review |
| **6. Read aloud, search in a folder** | Phone voices, plain-word search | M | No | |
| **7. Your own server** | WebDAV, using what 3.9 already learned | M | No | |
| **8. Play Store, or verified sideloading** | Account, listing, testers, verification | M, mostly paperwork | **US$25** | His identity, the name question, the Google account |
| **9. iPhone** | The same project, TestFlight first | M–L | **US$99 a year** | A Mac build, the Apple membership |

### The owner's rule: closing never loses work

A rule for every Recon Towers app, set by the owner on 2026-12-23: closing a tab, window or the app saves what is open; something never saved asks where to save, and nothing closes until it's saved or the person goes back; there is no "close without saving"; a failed save stops the close and says why, and an outside change is never overwritten silently. This is a rule for what gets built, not new work: it starts nothing by itself. How it fits a phone:

- **A phone can end the app without asking.** Swiping it away, running low on memory, a low battery or an update can stop it at any moment, and there is no close question to put to anyone. So on a phone the rule becomes **save as you go**: every highlight, note, bookmark, position and card result is written as soon as it changes, not when the app closes. A half-typed note is saved as a draft a moment after the person stops typing and again whenever the app goes to the background (Capacitor sends a *pause* event for that, per its 9.0 notes), and offered back at the next start.
- **Little can be lost in the first versions.** The phone writes only its own `devices/<phone>.json` and keeps documents read-only (question 5, my pick **a**), so there is no document to lose. The only never-saved work is a note being typed, and that has an obvious home, the document it belongs to, so no "where to save" question is needed. If phone editing is ever added (question 5, **b**), a new document asks where to save before the person leaves the screen, and a recovery copy covers a kill in between.
- **Every way out the app controls still counts:** the back button and gesture, leaving the note screen, switching documents, and closing a document, each saves first. The OS ways (swipe from the recent apps, force stop, memory kill, shutdown) are covered by saving as you go.
- **A failed save doesn't discard.** If the folder is gone, permission was taken back, a cloud app hasn't finished downloading, the phone's storage is full or a document changed outside, the app keeps the work in its own storage, says why, and tries again. It never overwrites an outside change, which is easy here, because the phone only ever writes its own file.
- **Phone Link and the folder sync** merge newest-wins and can be cut off halfway without harm: the next sync finishes the job.
- **The rule's photo, audio and video clause** doesn't apply: the phone app never writes into the person's media or documents.
- **Shared code:** the rule asks for the shared part to live in `recon-core`. The draft and save-as-you-go logic is JavaScript and could be shared with the desktop; the triggers differ by platform, so the phone needs its own small hooks.
- **To test (when it's built):** each way out with a saved note, a half-typed one and a failing save, on the real Samsung and iPhone. How an emulator or simulator imitates a memory kill is **to check**.

### Doing nothing yet

The owner's direction is yes, with no start date, so "doing nothing yet" now means **not starting before he says go**. It is still a real answer, and the cheapest.

- **What you lose:** a phone reader for your own writing, and a gap if people ask. Anyone can already open a `.md` file in any phone app; they just won't see their highlights, notes or where they stopped.
- **What you keep:** the owner's time and tokens, which are small, for 3.15 to 3.18 and 4.0, and for the other apps, which each need a phone story of their own.
- **What costs nothing and keeps the door open:** step 1 above; keep the *Phone companion* row in *Later*; and keep new features renderable by browser code so a phone can show them. Nothing else.
- **A natural time to look again:** after 3.15 to 3.18 and 4.0, or when the Apple membership exists, or when a second app wants a phone part.

## 6. Questions for the owner

Plain words. Each has choices and what I'd pick. None needs answering to keep Reader going.

**1. Do you want a phone app at all?** *Answered 2026-12-01: yes, a mobile Reader app will be made, with no start date and no "go".* Timing depends on 3.15 to 3.18, on 4.0 and on when he is paid.

*What stays open:* the order of the work once he does say go. My pick for the first step is still **the one-week test on your own Samsung** (step 2): it needs only the phone and OneDrive or Google Drive, costs nothing, and settles the three questions the rest depends on. Until then, nothing starts. The one free step worth doing meanwhile is writing the sync format down (step 1).

**2. What phone do you carry, and how do your files get from computer to phone today?** *Answered 2026-12-01:* both an Android phone and an iPhone; files go through cloud folders, and OneDrive and Google Drive both work today (Dropbox and iCloud are possible); other people will use a cable or email, so those stay supported; one cloud service at a time is fine.

*What it changed:* the Android test needs nothing he doesn't already have, the order of services is in section 2, and the iPhone waits for the membership. Later answer: the phones are a recent Samsung Galaxy Ultra on current Android and an iPhone 15, both well above the floors in section 3. Still wanted, only when he says go: which of the two clouds holds his Reader sync folder and his documents.

**3. One phone app for all the Recon Towers apps, or one per app?**
- **a)** Reader's own app first, built so it can grow into the suite app.
- **b)** A suite app from the start.
- **c)** Separate apps, always.

*My pick: **a**. Nothing else needs a phone yet, and the other apps keep private or money data that needs its own design.*

**4. How should the phone reach your documents?** *Answered 2026-12-01 in part: he wants the home-network link (Phone Link).*
- **a)** Through the folder you already sync.
- **b)** Through your own server (Nextcloud or WebDAV).
- **c)** Straight to your computer over the home network (Phone Link).

*My pick: the order in section 2. A plain folder first (so cable and email people are served from day one), then OneDrive and Google Drive one at a time, then **Phone Link right after that**, then your own server. Phone Link ships only after its security review, because it opens a door on your computer.*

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

*Not a pick: this one is yours. What Google shows publicly is in section 4: a personal account shows your legal name and country (and full address once you earn money) even with "Recon Towers" as the developer name; an organization account shows the company's legal address, phone and D-U-N-S number, needs a D-U-N-S number (free, up to 30 days) and a working website, and skips the 12-tester wait. Decide before paying either store.*

**8. Read aloud on the phone: the phone's own voices, or the natural voices?**
- **a)** The phone's own voices first.
- **b)** Wait until the natural voices can run on a phone.

*My pick: **a**. The natural voices are good, but I haven't measured whether a phone can run them well, and a big download is a bad first experience.*

**9. Phone Link: should it turn itself off?**
- **a)** Off until you turn it on, and stays on until you turn it off.
- **b)** Off until you turn it on, and turns itself off after a time you choose (for example a few hours, or when Reader closes).

*My pick: **b**, with "when Reader closes" as the default. A door that closes itself is safer than one that depends on remembering.*

**10. Oldest phones: Android 8 and iOS 16 (what the toolkit supports), or newer?**
- **a)** The toolkit's floor, up to the latest.
- **b)** A higher floor, such as Android 10 and iOS 17, to test less.

*My pick: **a**. You said you're fine with it, and a higher floor saves little. Older than that isn't possible with this toolkit.*

**11. One dedicated Google account for the developer account, with which sign-in email?**
- **a)** A new Google account on a non-Gmail address you control and will keep for years (Google allows it).
- **b)** A new Gmail address.

*My pick: **a** if the address is a long-lived one on your own domain, because Google needs the contact email to keep working for the life of the account; otherwise **b**. Either way: two-step sign-in, recovery details, and no sharing the password.*

## What I haven't verified

- Whether OneDrive, Dropbox and Google Drive on Android (and on iPhone) let another app read a whole folder reliably (the biggest risk to option A).
- Whether Reader on the computer takes in a device file placed by hand, and whether its sync folder may be an ordinary folder (needed for the cable and email road).
- Whether Reader's renderer, with math, diagrams and charts, behaves in a phone web view.
- The size and speed of the natural voices on a phone.
- The licences of the specific Capacitor plugins for files and speech.
- What phone platforms require for an app that talks to a computer on the home network.
- How an installed web page on iPhone keeps its data.
- Which Apple build steps need the owner in front of a screen.

- Whether Google lets a Play developer account change between personal and organization later, and what its policy pages say about closing an account.
- How Reader on Windows can tell a private home network from a public one, and which pairing method the review should pick.
- Which macOS version Xcode 27 needs, and what older iOS versions its simulator can run.

The spike answers the first two directly.
