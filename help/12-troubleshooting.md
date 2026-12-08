# Troubleshooting

## Windows says it protected your PC

The installer isn't signed yet. Click **More info**, then **Run anyway**.

## I can't find a menu item

Press `Ctrl+Shift+K` and type its name. Settings moved to [Preferences](#do=preferences) in 3.4.1, and their shortcuts still work.

## The voice sounds robotic

That's your computer's own voice. See [Voices and reading aloud](#help=voices).

## Claude can't find my documents

Check the app is open, and that the connector is on in [Connect Claude](#do=connect-claude). After adding it, restart Claude Desktop or start a new Claude Code session.

## Claude Code says it isn't signed in

Run `claude` in a terminal, sign in, and try again.

## A pop-up says "Font Capture"

That message comes from Adobe Acrobat or Reader, not this app. Update Acrobat and Windows, then restart.

## Something else

Copy your version from [About](#do=about) and [report it](https://github.com/neogentrics/rt-markdown-reader/issues/new).

## No Git changes show in the Files panel

- The folder has to be (inside) a Git repository, with a `.git` folder. The app never starts one for you.
- Git has to be installed on this computer ([git-scm.com](https://git-scm.com)), version 2.20 or newer. The panel says if it isn't.
- It's switched off if *Preferences → General → Show which files have changed in a folder that uses Git* is unticked.
- Git refuses a folder that another user owns. The panel says so; if the folder is yours, tell Git it's safe from a terminal.
- A very large folder can take Git too long to answer. Press the Refresh button in the Files panel to try again.
