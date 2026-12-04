# Terminals

## On a phone

*Add to Home Screen* (Safari: the share button; Chrome: the menu) opens Termless full screen with its
own icon. While the on-screen keyboard is open the terminal shrinks to the room above it, so the
prompt and the key row stay visible. Chrome and Firefox on Android do this from the viewport setting;
for iOS Safari the page follows `visualViewport`.

## Lifetime

A terminal is a tmux session in the user's container: closing the browser or losing the network does
not stop what runs in it. While somebody is connected it is in use. After `TERMINAL_IDLE_HOURS`
(24) without a connection it is closed; connecting again starts the count anew. A restart of the
server or of Docker ends all terminals. Logins slide the same way (`SESSION_TTL_HOURS`, 24).

## Copy and paste

| Action | How |
| --- | --- |
| Copy | selecting text copies it; also Cmd+C (macOS) or Ctrl+Shift+C |
| Paste | Cmd+V or Ctrl+V, bracketed paste when the program asks for it |
| Programs ("c to copy" in Claude Code, tmux) | OSC 52 fills the clipboard; reading it is refused |

Text that tmux wrapped over several lines may be copied with line breaks.

## Keyboard

Keys pressed inside a terminal go to the program; the page's own shortcuts stay out (command
palette there: Ctrl/Cmd+Shift+K). `tmux` has no prefix key, so Ctrl+B reaches Claude Code.
Shift+Enter inserts a new line; Option works as Alt on macOS.

The browser keeps some combinations for itself (Ctrl/Cmd+W, T, N). Leaving the page with an open
terminal asks first. **⛶ Keys** in the status bar goes full screen and locks the keyboard, which in
Chrome and Edge sends those combinations to the terminal too; hold Esc to leave.

Closing a tab ends that terminal after a confirmation; the neighbouring tab opens, after the last
one the session list.

## Claude Code and opencode

The image carries the releases current when it was built. A container takes over a newer image at
the next session start that finds no terminal running; `$HOME` survives.

**Settings → Tool versions** chooses per user: as in the image, the latest release, or one of the
recent ones. The release is installed into `$HOME/.termless/tools`, checked, and switched to with a
single rename; a failed download changes nothing. The choice is recorded only after it worked.

Users can also update and extend by hand, everything stays in `$HOME`:

```bash
npm install -g @anthropic-ai/claude-code@latest   # into ~/.local, which comes first in PATH
claude plugin marketplace add <owner>/<repository>
claude plugin install <plugin>@<marketplace>
```

Downloads pass the egress proxy, which by default lets every public address through
([isolation.md](isolation.md#egress)).

## Tabs

Arrows, Home and End move between tabs and Enter chooses one. A click on the shown tab (so also a
double click on any tab) or F2 renames it; Enter saves, Escape cancels, an empty name restores the
automatic label. The context menu (right button or the keyboard menu key) renames, duplicates tool
and name, moves, closes one, the others or those to the right, and sets a colour. Tabs can be
dragged. Colour and order are stored with the terminal (`PATCH /api/v1/sessions/:id`, `PUT
/api/v1/sessions/order`, one transaction).

## Agent status and notifications

Claude Code in a terminal reports what it is doing, so a task can be given and left:

| Sign | Meaning |
| --- | --- |
| pulsing dot | working on a prompt |
| `!` | waiting for a permission or an answer; the page title counts these |
| `✓` | finished |

The signs show on the tabs and in the session list. When a terminal that is not in front of you
begins to wait or finishes, the page shows a message and, if allowed in *Settings*, a desktop
notification. The page has to stay open; there are no push notifications to a closed browser.

How it works: `/etc/claude-code/managed-settings.json` in the workspace image adds hooks that call
`termless-status`, which stores the state in a tmux option of the terminal. They run beside the
user's own hooks. The runner reads the options when the dashboard asks (every 5 seconds).

- The directory `/etc/claude-code` must be readable and searchable by the `node` user, or Claude
  Code silently runs without these settings.
- After an interrupted answer (Esc) the sign stays at *working* for about a minute.
- A terminal gets the hooks when its container is created from the new image.
- opencode reports through a plugin that `OPENCODE_CONFIG` adds to the user's configuration
  (`/etc/opencode`); setting that variable yourself switches the signs off.
- Anything in the terminal may call `termless-status working|waiting|done|clear`.

## Phones and tablets

On touch screens a row under the terminal offers Esc, Tab, Shift+Tab (the mode switch of Claude
Code), Ctrl+C, the arrows and Enter.

## Finding your way

The address names what is shown (`#/tasks`, `#/t/<terminal>`): reload returns there, and the
browser's back button goes where you came from, and the browser tab is named after it. Deleting
anything asks first. When the sign-in expires the sign-in page appears and returns to the same
place. The interface starts in the browser's language (English or Russian).

Until a theme is chosen the interface follows the system's. Keyboard users can skip the navigation
with the first *Tab* press; on a phone *Escape* closes the menu.

## Two terminals side by side

The ◫ button of the tab bar shows a neighbouring terminal beside the active one (above and below on
a screen held upright); with only one terminal it opens a new shell there. The list at the top of
the second side picks another terminal, × closes the side and leaves the terminal running.

## Folders and repositories

*New session* asks for a folder: the home directory, one that exists (two levels deep, nothing
hidden), a new one, or a clone of a repository given by `https://` or `git@` address. A cloned or
new folder is also listed under *Workspaces*. Cloning never asks for a password: for a private
repository, clone in a terminal after signing in there. A duplicated tab starts in the same folder.

## Tasks

*Tasks* queues a prompt for Claude Code or opencode in a folder. The tasks of a user run one after
another, whether or not a page is open; each ends with the output of the agent and, when the folder
is a git repository, the changes made while it ran. The index and branches of the repository are
not touched; changes are neither committed nor reverted.

*Continue* on a finished Claude Code task queues a follow-up in the same conversation and folder.

The agent runs headless (`claude -p`, `opencode run`) under your own sign-in or API key, so it
counts against your plan like any other use.

| Permissions (Claude Code) | What it may do |
| --- | --- |
| Edit files only | change files; whatever else would ask is refused, unless your settings allow it |
| Auto mode | also run what Claude Code's safety check lets through; needs a plan that offers it |

opencode follows its own permission settings, which by default allow edits and commands. A task
stops after one hour. It is lost (marked failed) if the container is replaced or the server
restarts while it runs. Output is kept up to 100 000 characters, changes up to 200 000, until the
task is deleted. Changes made in the same folder by a terminal while a task runs show up in its
diff.

## What a terminal comes with

| Purpose | Tools |
| --- | --- |
| Agents | Claude Code, opencode |
| Languages | Node.js 24 with npm, pnpm and yarn (corepack); Python 3.11 with venv, uv and uvx |
| Building | gcc, g++, make, pkg-config, Python headers |
| Git and access | git, git-lfs, gh, ssh and ssh-keygen |
| Looking around | ripgrep (`rg`), `fd`, `bat`, `eza`, `dust`, fzf, tree, htop, lsof, file |
| Data | jq, yq, sqlite3, rsync, zip, unzip, xz |
| Editing | nano, vim (tiny); `git diff` is shown through delta |

### Private repositories

Either sign in with `gh auth login` (shows a code to enter in your browser) and then
`gh auth setup-git`, or make a key with `ssh-keygen -t ed25519` and add `~/.ssh/id_ed25519.pub` to
your account. Both live in `$HOME` and survive new containers.

### More languages

Heavy runtimes are not in the image. They install into `$HOME` and stay there:

```sh
curl -fsSL https://mise.run | sh              # once, about 170 MB
~/.local/bin/mise use -g go@latest            # likewise rust, java, bun, deno, python@3.13
```

Their commands are found by shells and by the agents. Another Python only: `uv python install 3.13`.
System packages need the packages profile (OPERATOR, ADMIN): `sudo apt-get install ...`, and
`~/.termless/setup.sh` to repeat that in a new container. `$HOME` is limited by `DISK_QUOTA_MB`
(default 2048).

### Updating

Versions of the added tools are pinned with checksums in `infra/docker/install-tools.sh`. After a
deployment the session list offers *Update now* while your container is from an older image; it
replaces the container (running programs stop, `$HOME`, saved shell screens and Claude conversations
come back). *Settings* offers the same restart at any time. Without it the new image is taken over
once all your terminals are closed.
