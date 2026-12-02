# Errand

**Let Claude Code use your real Chrome — from a side panel on your computer, or from Claude Code running on a remote server.**

[Türkçe](README.tr.md)

![Errand working in a tab](docs/overlay.png)

Errand is a Chrome extension plus a small local bridge. You chat with Claude in the browser's side panel and it sees, reads, clicks and types in your tabs. Under the hood it drives the official `claude` CLI on your own computer, so it runs on whatever Claude Code is logged into there.

What sets it apart is **task handoff from a server**: Claude Code running on a server can give tasks to the browser on your laptop. A persistent SSH tunnel connects the two machines and the server gets a `browser_task` tool. Claude on the server says *"open my GitHub notifications and summarize them"*; a full agent inside your browser does the work and the server gets back the answer, the steps taken and a final screenshot. Anthropic's Chrome integration needs Claude Code and Chrome on the same machine, and the request for remote support was closed as not planned ([anthropics/claude-code#15450](https://github.com/anthropics/claude-code/issues/15450)).

Other open-source projects (for example [reliefeai/browser-relay](https://github.com/reliefeai/browser-relay)) let a remote agent drive your Chrome directly with low-level commands. Errand takes a different approach: the agent runs next to the browser, with its own side panel, visible pointer and per-site permissions, and the server delegates whole tasks in plain language.

> Not affiliated with or endorsed by Anthropic. Claude is a trademark of Anthropic.

## Features

- **Side panel chat** with streaming replies, model picker (Sonnet / Opus / Haiku), stop button, image paste.
- **Real input** through the Chrome DevTools Protocol: clicks, typing, keys, scrolling, drag, screenshots, zoom.
- **Page understanding**: accessibility-style page outline with element refs, natural-language `find`, form filling, page text, console and network logs, JavaScript evaluation.
- **Visible agent**: an animated pointer moves to each click, the tab glows while the agent works, and an on-page **Stop** button ends the task. None of it shows up in the screenshots the model sees.
- **Agent tab group**: tabs the agent works in are collected in an orange "Agent" group.
- **Per-site permissions**: in "Ask" mode Claude asks before acting on a new site (*allow once / always on this site / deny*). When the panel is closed, the request arrives as a Chrome notification.
- **Remote tasks**: Claude Code on a server can send tasks through an SSH tunnel; they run in their own conversation and show up in the panel.
- **English and Turkish** UI (follows the browser language).

<img src="docs/panel.png" alt="Side panel with the steps of a finished task" width="360">

## How it works

```
 Chrome extension ──native messaging──► host/host.js ──spawns──► claude -p (stream-json)
   ▲  side panel, CDP input,                 ▲                        │
   │  page scripts, overlay                  │ Unix socket            │ MCP (stdio)
   └──────────── tool calls / results ───────┴──── host/mcp.js ◄──────┘

 Optional, remote:
 server: Claude Code ─► remote/remote-mcp.js ─► 127.0.0.1:47800 ═SSH -R tunnel═► host.js ─► extension
```

- `host.js` runs Claude Code with **only** the browser tools: built-in tools (Bash, file editing, web fetch) are disabled, your MCP servers and settings are not loaded. The agent can use the browser and nothing else on your machine.
- Each panel conversation is a normal Claude Code session (stored under `~/.claude/projects/`).
- Remote tasks are authenticated with a 256-bit shared secret; the tunnel only listens on `127.0.0.1` on the server.

## Requirements

- macOS, or Linux (experimental, not yet tested), with Chrome (or Chromium, Brave, Edge, Arc) 116+
- Node.js 18+
- [Claude Code](https://code.claude.com) installed and logged in (`claude` works in a terminal)
- For remote tasks: SSH key access to the server, and Claude Code + Node on the server

## Install

```bash
git clone https://github.com/serhatopcu/errand.git
cd errand
./install.sh
```

Then open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and pick the `extension` folder. The extension ID must be `hppflfijmbcajkpdjimalpcmnijhghhh` (fixed by the key in the manifest; the bridge only accepts this ID).

Click the toolbar icon or press **⌘⇧E** / **Ctrl+Shift+E** to open the panel.

Re-run `./install.sh` if you switch Node versions or move the folder.

### Authentication

By default the bridge runs Claude Code with whatever login it has, and removes `ANTHROPIC_API_KEY` from its environment so a stray key doesn't silently switch billing. To use an API key instead, run `./install.sh --use-api-key`.

Errand does not read, copy or proxy any credentials. It starts the official `claude` binary on your machine, the same as you would in a terminal. Make sure your use complies with [Anthropic's terms](https://www.anthropic.com/legal) for the plan you use.

## Remote tasks from a server

```bash
./remote-setup.sh you@your-server        # optional second argument: port (default 47800)
```

This:
1. generates a shared secret in `~/.errand/remote.json`,
2. copies `remote/remote-mcp.js` and the secret to the server and registers it as the `errand` MCP server in the server's Claude Code (user scope),
3. installs a persistent reverse tunnel on your computer (`launchd` on macOS, `systemd --user` on Linux).

Then, in Claude Code on the server:

> Use errand to open my Hacker News front page and list the top 5 stories with their scores.

The server gets two tools:

| Tool | What it does |
|---|---|
| `browser_task` | Runs a task in your browser and returns the agent's answer, the steps it took and (by default) a final screenshot. `new_session: true` starts a fresh conversation. |
| `browser_status` | Checks that the browser is reachable and idle. |

Your computer must be awake with Chrome open; the panel doesn't need to be open.

## Security model — read this

Errand gives an AI agent control of a browser where you are logged in to things. Be deliberate about it.

- **Prompt injection is real.** The agent is told that page content is data, not instructions, and it asks before purchases, deletions, sending messages and similar actions. That reduces risk; it does not remove it. Prefer **Ask** mode and allow sites one by one.
- **Remote access = browser access.** Anyone who can run commands as your user (or root) on the server can read the secret and send tasks to your browser. Only connect servers you control.
- The bridge's data directory (`~/.errand`) is `0700`; the tool socket and the secret live there.
- Chrome shows a "started debugging this browser" bar while the agent is attached to a tab. That's expected (it's how real clicks and screenshots work).
- Browser-internal pages (`chrome://`, the Web Store) are off-limits.

## Uninstall

```bash
./uninstall.sh                 # local bridge + tunnel
./uninstall.sh you@your-server # also remove the server-side setup
```

Then remove the extension in `chrome://extensions`.

## Troubleshooting

| Symptom | Check |
|---|---|
| Panel says the bridge isn't installed | Run `./install.sh`, then **Retry**. Is the extension ID `hppflfijmbcajkpdjimalpcmnijhghhh`? |
| Claude Code exits right away | `~/.errand/host.log`; run `claude` in a terminal once to make sure you're logged in. |
| Server can't reach the browser | Is the computer awake and Chrome open? `~/.errand/tunnel.log`; on the server: `ss -ltn \| grep 47800`. |
| "Another debugger is attached" | Close DevTools on that tab. |

## Limitations

- One browser profile at a time can receive remote tasks.
- Elements inside cross-origin iframes are not in `read_page`; use screenshots and coordinates.
- Linux support (install paths, `systemd --user` tunnel) has not been tested yet; reports welcome.
- Windows is not supported yet.

## License

[AGPL-3.0](LICENSE). If you modify Errand and offer it to others over a network, you must share your changes under the same license.
