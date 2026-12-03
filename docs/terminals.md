# Terminals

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

Downloads pass the egress proxy: GitHub, GitLab, npm, PyPI and the vendors' own domains are in
`infra/egress/allowlist.txt`. A plugin that needs another domain needs it added there. SSH does not
work; `git@github.com:` addresses are rewritten to HTTPS.

## Tabs

A click on the shown tab (so also a double click on any tab) or F2 renames it; Enter saves, Escape
cancels, an empty name restores the automatic label. The context menu (right button or the keyboard
menu key) renames, duplicates tool and name, moves, closes one, the others or those to the right,
and sets a colour. Tabs can be dragged. Colour and order are stored with the terminal
(`PATCH /api/v1/sessions/:id`, `PUT /api/v1/sessions/order`, one transaction).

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
- opencode reports nothing yet.
- Anything in the terminal may call `termless-status working|waiting|done|clear`.

## Phones and tablets

On touch screens a row under the terminal offers Esc, Tab, Shift+Tab (the mode switch of Claude
Code), Ctrl+C, the arrows and Enter.
