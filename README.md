# Errand

**Give Claude Code your real Chrome: from a side panel on your laptop, or from Claude Code running on your server.**

[Türkçe](README.tr.md)

![Claude adding the cheapest oak chair to the cart, with the Errand side panel showing each step](docs/hero.png)

Errand is a Chrome extension plus a small local bridge. You give Claude a task in the browser's side panel; it reads the page, clicks, types and reports back, with a visible pointer on the page and a Stop button. Under the hood it runs the official `claude` CLI on your own computer, so it uses whatever Claude Code is already logged in to there.

What sets it apart is that it also works **from your server**. Claude Code on a remote machine can hand a task to the browser on your laptop, where you're already logged in to everything, and get the answer back. And from the same panel you can watch and message the Claude Code sessions running on that server.

> Not affiliated with or endorsed by Anthropic. Claude is a trademark of Anthropic.

## What it does

### 1. A browser agent in your side panel

Open the panel (**⌘⇧E** / **Ctrl+Shift+E**), type a task, watch it happen.

- Real input through the Chrome DevTools Protocol: clicks, typing, keys, scrolling, drag, screenshots, zoom.
- Reads pages like a person would: page outline with element refs, natural-language `find`, form filling, page text, console and network logs.
- An animated pointer shows every click and the tab glows while Claude works. None of it shows up in the screenshots Claude sees.
- Tabs it works in are collected in an orange **Agent** tab group; an on-page **Stop** button ends the task.
- **Ask** mode (the default) asks before acting on each new site: allow once, always on this site, or deny.
- **A separate chat for each tab** by default, or one chat for all tabs (Settings → Conversations). A tab the agent opens during a task stays in that task's chat.
- **Chat history**: reopen any past conversation and carry on; Claude remembers it (each chat is a resumable Claude Code session). Stored only on your computer.
- Model picker (Sonnet / Opus / Haiku), image paste, English and Turkish UI.

### 2. Your server hands tasks to your browser

Claude Code on your server gets an `errand` tool. It describes the job in plain language; the agent next to your browser does it and returns the answer, the steps it took and a final screenshot.

![Claude Code on a server calls errand; the chair is added to the cart in Chrome on the laptop](docs/handoff.png)

Useful when the server-side agent needs something only your browser can reach: a site you're logged in to, a dashboard behind SSO, a page that blocks datacenter IPs.

Anthropic's Chrome integration needs Claude Code and Chrome on the same machine; the request for remote support was closed as not planned ([anthropics/claude-code#15450](https://github.com/anthropics/claude-code/issues/15450)).

### 3. Talk to your server sessions from the panel

<img src="docs/server-view.png" alt="The panel's server view showing a Claude Code session on the server" width="380" align="right">

The terminal button at the top of the panel lists the tmux sessions on your server. Pick one to see its screen, refreshed every few seconds, and type into it. A multi-line message arrives in Claude Code as one block and is submitted with Enter. **Esc** interrupts Claude mid-task; **Enter** answers a waiting prompt.

So the loop closes both ways: your server can use your browser, and your browser can talk to your server.

Only you can do this, from the panel. The browser agent has no tool for it and web pages can't reach it.

<br clear="right">

The panel only sees sessions running **inside tmux** on the server. Start Claude Code like this:

```bash
tmux new -s myproject      # a tmux session named "myproject" (the name shown in the panel)
claude                     # start Claude Code inside it
```

Or in one line: `tmux new -s myproject claude`. Detach with `Ctrl+b` then `d`; Claude keeps running even if your SSH connection drops. Come back with `tmux attach -t myproject`.

A session already running outside tmux can't be moved into it. Exit it, then run `tmux new -s myproject` in the same folder and start `claude --continue` inside to pick up the last conversation.

Remote tasks (section 2) don't need tmux: any Claude Code session on the server can use `errand`.

## How it works

![Architecture: Chrome + Errand, the local bridge and claude on your computer; Claude Code, remote-mcp.js and tmux sessions on your server](docs/how-it-works.png)

- The bridge (`host/host.js`) runs Claude Code with **only** the browser tools. Built-in tools (shell, file editing, web fetch) are off, and your own MCP servers and settings are not loaded. The agent can use the browser and nothing else on your machine.
- Each panel conversation is a normal Claude Code session, stored under `~/.claude/projects/`.
- Remote tasks come in through an SSH reverse tunnel that listens on `127.0.0.1` on the server only, authenticated with a 256-bit shared secret.
- The server view reuses the same SSH target, over one shared connection.

## Quick start

### On your computer

```bash
git clone https://github.com/serhatopcu/errand.git
cd errand
./install.sh
```

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and pick the `extension` folder. The ID must be `hppflfijmbcajkpdjimalpcmnijhghhh`; the bridge only talks to this ID.
3. Click the toolbar icon or press **⌘⇧E** / **Ctrl+Shift+E**.

Try:

> Find the cheapest oak chair on this page and add it to the cart.
>
> Summarize this article in five bullet points.
>
> Fill this form with the details from the email in my other tab. Don't submit it.

### Connect your server (optional)

```bash
./remote-setup.sh you@your-server        # optional second argument: port (default 47800)
```

This checks the server first (SSH key login, Claude Code, Node, tmux), then:
1. generates a shared secret in `~/.errand/remote.json`,
2. copies `remote/remote-mcp.js` and the secret to the server and registers it as the `errand` MCP server in the server's Claude Code (user scope),
3. installs a persistent reverse tunnel on your computer (`launchd` on macOS, `systemd --user` on Linux).

Restart any Claude Code session that's already open on the server so it picks up the tool. Then, on the server:

> Use errand to open my GitHub notifications and summarize the unread ones.
>
> I'm logged in to our hosting panel in my browser. Use errand to open the billing page and tell me this month's invoice total.

The server gets two tools:

| Tool | What it does |
|---|---|
| `browser_task` | Runs a task in your browser and returns the agent's answer, the steps it took and (by default) a final screenshot. `new_session: true` starts a fresh conversation. |
| `browser_status` | Checks that the browser is reachable and idle. |

Your computer must be awake with Chrome open; the panel doesn't need to be open. Tasks from the server run in their own conversation: while one runs, the panel shows a bar with **Show** and **Stop**, and afterwards it's in the chat history marked "from the server". If a permission is needed while nobody is looking at that conversation, it arrives as a Chrome notification.

## Requirements

- macOS, or Linux (experimental, not yet tested), with Chrome (or Chromium, Brave, Edge, Arc) 116+
- Node.js 18+
- [Claude Code](https://code.claude.com) installed and logged in (`claude` works in a terminal)
- For the server: SSH key login (no password prompt), Claude Code + Node 18+ on the server, SSH port forwarding allowed there (the default). For the server view: tmux on the server.

### Authentication

By default the bridge runs Claude Code with whatever login it has and removes `ANTHROPIC_API_KEY` from its environment, so a stray key doesn't silently switch billing. To use an API key instead, run `./install.sh --use-api-key`.

Errand does not read, copy or proxy any credentials. It starts the official `claude` binary on your machine, the same as you would in a terminal. Make sure your use complies with [Anthropic's terms](https://www.anthropic.com/legal) for the plan you use.

## Security model: read this

Errand gives an AI agent control of a browser where you are logged in to things. Be deliberate about it.

- **Prompt injection is real.** The agent is told that page content is data, not instructions, and it asks before purchases, deletions, sending messages and similar actions. That reduces risk; it does not remove it. Prefer **Ask** mode and allow sites one by one.
- **Remote access = browser access.** Anyone who can run commands as your user (or root) on the server can read the secret and send tasks to your browser. Only connect servers you control.
- **The server view types into live sessions.** A message you send to a Claude Code session there is acted on with whatever permissions that session has.
- **Chat history stays on your computer.** Past conversations (including page text the agent read) are kept in the extension's local storage, up to 100 conversations. Delete one, or all, from the history view. Claude Code also keeps its own session files under `~/.claude/projects/`.
- The bridge's data directory (`~/.errand`) is `0700`; the tool socket and the secret live there.
- Chrome shows a "started debugging this browser" bar while the agent is attached to a tab. That's expected; it's how real clicks and screenshots work.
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
| Server view says no server is set up | Run `./remote-setup.sh you@your-server` again, then reload the extension. |
| "Another debugger is attached" | Close DevTools on that tab. |

## Limitations

- One browser profile at a time can receive remote tasks.
- Claude works on one conversation at a time; the others wait (the panel says so).
- The server view types into the active pane of a tmux session; sessions outside tmux can't be reached.
- Elements inside cross-origin iframes are not in `read_page`; Claude falls back to screenshots and coordinates.
- Linux support (install paths, `systemd --user` tunnel) has not been tested yet; reports welcome.
- Windows is not supported yet.

## Feedback

Found a bug or have an idea? [Open an issue](https://github.com/serhatopcu/errand/issues). What changed and what's planned: [CHANGELOG.md](CHANGELOG.md), also under **About** in the panel (click the Errand name).

## License

[AGPL-3.0](LICENSE). If you modify Errand and offer it to others over a network, you must share your changes under the same license.

Built by [aientegre](https://aientegre.com).
