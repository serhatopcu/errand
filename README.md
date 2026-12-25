# Errand

**Give Claude Code your real Chrome: from a side panel on your laptop, or from Claude Code running on your server.**

[Türkçe](README.tr.md)

![Claude adding the cheapest oak chair to the cart, with the Errand side panel showing each step](docs/hero.png)

> **No API key.** Errand runs on the Claude subscription you already have (Pro, Max, Team), through Claude Code on your own computer. No per-use billing.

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
- **Files on your computer**: save a table or a summary to a file, fill a form from a document, upload a file to a web form. By default only in `~/Documents/Errand` and with your approval every time; in Settings you choose the folders and whether it asks. Outside those folders it always asks; before an upload to a website it asks too, unless the file is in one of those folders and you chose not to be asked there (or "Never ask"). No shell access.
- **Skills**: saved instructions Claude follows when a request matches, e.g. how to check orders in your seller panel and what never to press. Write them in Settings, import your own Claude Code skills, or say *"save this as a skill"* after walking Claude through a task (you approve the text). Skills that need a shell won't run here.
- Model and effort picker in the message box (Fable / Opus / Sonnet / Haiku; Low to Max), image paste, and a UI in 12 languages (English, Türkçe, Deutsch, Français, 한국어, 日本語, Español, Italiano, हिन्दी, Português, Bahasa Indonesia).

### 2. Your server hands tasks to your browser

Claude Code on your server gets an `errand` tool. It describes the job in plain language; the agent next to your browser does it and returns the answer, the steps it took and a final screenshot.

![Claude Code on a server calls errand; the chair is added to the cart in Chrome on the laptop](docs/handoff.png)

Useful when the server-side agent needs something only your browser can reach: a site you're logged in to, a dashboard behind SSO, a page that blocks datacenter IPs.

#### Example: while you're away

You run an online shop. Your server has the system that processes orders; your marketplace seller panel is open in Chrome at home. You're out, phone in hand.

1. From the Claude app you message the Claude Code session on your server (Anthropic's [Remote Control](https://code.claude.com/docs/en/remote-control): run `/rc` in the session once): *"Check today's new orders on the marketplace, compare them with our system and process the missing ones."*
2. Claude on the server does its part: your order system, database, sync.
3. For the part only your browser can do, it calls `errand`. Chrome at home, already logged in to the seller panel, opens the orders page, reads it and sends back the list and a screenshot.
4. The result lands on your phone: *"12 new orders, 11 were in the system, 1 was missing and is now added."*

One conversation, two machines. Things to set up for this:
- **Allow the site in advance** ("Always on this site"). Otherwise the permission request appears on the computer at home and the task waits.
- **Risky steps come back to you.** The browser agent asks before confirming, cancelling, paying or sending messages. That question is the task's answer, so Claude on the server relays it to you.
- **Keep the computer awake** (it can lock the screen, not sleep) with Chrome open.
- **Logins expire.** If the site asks you to log in again or for a code, the agent stops and says so; it never types passwords.
- **Prefer the marketplace API where there is one.** The browser is for what the API doesn't cover: panel messages, campaign pages, reports, screenshots as proof.

Anthropic's Chrome integration needs Claude Code and Chrome on the same machine; the request for remote support was closed as not planned ([anthropics/claude-code#15450](https://github.com/anthropics/claude-code/issues/15450)).

### 3. Talk to your server sessions from the panel

<img src="docs/server-view.png" alt="The panel's server view showing a Claude Code session on the server" width="380" align="right">

**Menu → Terminal sessions** lists the tmux sessions on your server. Pick one to see its screen, refreshed every few seconds, and type into it. A multi-line message arrives in Claude Code as one block and is submitted with Enter. **Esc** interrupts Claude mid-task; **Enter** answers a waiting prompt.

So the loop closes both ways: your server can use your browser, and your browser can talk to your server.

You can also just ask Claude in the chat: *"Tell the aientegre session to check the order sync, then show me its answer."* Claude can list your sessions, read a session's screen and type into it, with you in the loop: it asks before reading a session (once per chat) and shows you the **exact text** of every message before sending it; you press **Send**. Auto mode doesn't skip these, they're off during tasks from the server, and you can turn them off in Settings.

<br clear="right">

The panel only sees sessions running **inside tmux** on the server. Start Claude Code like this:

```bash
tmux new -s myproject      # a tmux session named "myproject" (the name shown in the panel)
claude                     # start Claude Code inside it
```

Or in one line: `tmux new -s myproject claude`. Detach with `Ctrl+b` then `d`; Claude keeps running even if your SSH connection drops. Come back with `tmux attach -t myproject`.

A session already running outside tmux can't be moved into it. Exit it, then run `tmux new -s myproject` in the same folder and start `claude --continue` inside to pick up the last conversation.

Remote tasks (section 2) don't need tmux: any Claude Code session on the server can use `errand`.

### 4. All your Claude Code sessions in one list

**Menu → Claude Code sessions** lists every Claude Code session on your computer, newest first, with its project and whether it's open right now. Search, open one to read the conversation (older messages load as you go back), and reopen a closed one: **Continue in Terminal** opens Terminal in the session's folder with `claude --resume`. A session that's open right now is read-only here, since resuming it would start a second copy beside the one you have open. **End session** closes it (click twice to confirm), as closing its terminal would; the conversation stays and you can continue it afterwards.

With a server connected, the **Server** tab lists the server's sessions too, including ones that have ended. **Continue on the server** reopens one in a new tmux session and switches to the server view, so you can watch and answer it from the panel.

With tmux installed on your computer (`brew install tmux`), **Continue in Terminal** runs the session inside tmux. **Menu → Terminal sessions** then shows it under **This computer**: read its screen and send it instructions from Chrome, as with the server's sessions. Sessions you started yourself in another terminal (VS Code, iTerm) can't be reached this way: use `/rc` in them and continue at claude.ai/code.

**With Remote Control** does the same with Remote Control on (`claude --resume <id> --remote-control`): the session also shows in claude.ai/code and the Claude app, so you can continue it from your phone. (Errand's own chat runs Claude Code non-interactively, so `/rc` typed there is just a message; it works in sessions like these.)

The panel shows these transcripts only to you: Errand's agent never sees them. Your claude.ai chats and claude.ai/code sessions aren't listed (Claude has no public way to read them); the view links to both.

### 5. Assistants

**Menu → Assistants** opens your assistants: jobs Errand repeats for you by itself. The quick way: type the job in a sentence ("for each new order, issue an invoice in my accounting program, every morning at 9") and press **Set up the assistant**. Claude does the job once with you, then shows the assistant it wants to save (instructions, sites, time) for your approval. **Suggest assistants for my business** proposes a few to start with.

**Add by hand** opens the form. Write what to do ("open my store's reviews page and reply to every review without an answer"), choose when (an interval from 10 minutes to a day, or a time on chosen days) and which sites it may use. Each task runs by itself in its own chat while your computer is awake and Chrome is open; a run missed meanwhile happens once afterwards.

- **Ask me first:** the agent prepares the work (for example draft replies) and stops. A notification says it's waiting; answer in the task's chat, and the task doesn't run again until you do.
- **Authorized:** it does what the task describes without asking.

During a scheduled task every site not on its list is refused by the extension itself, whatever your global site settings say. Either way the agent's instructions forbid payments, moving money, password or settings changes, permanent deletion and downloads, and text on pages is data, never instructions; those limits rest on the instructions, the site list on code, so write the task precisely. You get a notification when a run did something, needs you or failed; runs with nothing to do stay quiet. Every run uses your Claude plan.

### 6. Page translation

The translate button (or **Settings → Page translation → Translate pages in other languages automatically**) translates the whole page into your language with Claude Haiku: what you see first, in a few seconds, then the rest, including text the page adds later. Links, bold text and the layout stay. A small bar on the page switches between original and translation, and in automatic mode offers **Never on this site**. Translations are cached, so a page you've seen before is instant. It uses your Claude plan and sends the page's text to your own Claude Code, as a chat would; it never translates in tabs the agent is working in.

Text in pictures and documents is translated on request: hover over an image, a chart or an embedded PDF and a **Translate** button appears in its corner; select text and a small button appears next to it. The translation shows on a card over the picture, with Copy. On a PDF open in Chrome's viewer, the translate button translates what's on the screen.

What you write can be translated too: in a text field, a small icon in its corner opens the language (remembered) and **Translate**; your text becomes what a native speaker would write, and **Undo** brings yours back.

**Fix** sits next to every Translate: it corrects the text in its own language (spelling, special letters, punctuation, grammar, wording that doesn't flow) without changing what you say. In a field it replaces your text, or only the part you selected, and **Undo** brings yours back; on text you are reading it shows the corrected version in a card. Both are also in the right-click menu (Errand → Translate / Fix spelling and wording), for when the small buttons don't show.

### Shopping

On a product page the panel's first suggestions are **Research this product: is there a cheaper one?** and **Tell me when the price drops**. Research runs in the background while you stay on the page: Claude finds exactly that product (model and variant) on a price comparison site and other stores, sums up what the reviews repeat, looks at who the seller is, and gives a short report with a table of prices and links. The pages it reads open in a window of their own behind yours and close when it is done. The price watch is an assistant that checks once a day and tells you when the price falls. Errand never adds to a cart or buys; that step stays yours. Each research uses your plan like any other task, and stores that block automated visits are named in the report instead of guessed.

### 7. Notes

**Menu → Notes** keeps your notes next to your work: write one in the panel (optionally with the link of the page you are on), right-click a page or selected text and choose **Add to Errand notes**, keep one of Claude's answers as a note, or just tell Claude "note this down". An assistant can write its results there too. Search, edit, copy, and download everything as a Markdown file. Notes are stored only in this browser; Claude can add a note but can't read yours. An assistant can read back the notes it wrote itself: that is how it knows the next day what it already posted, invoiced or answered.

### 8. Voice

The microphone button in the message box writes what you say, in the panel's language; you read it and press Enter. It uses Chrome's own speech recognition, which sends the sound to Google's speech service to turn it into text. The first time, a tab asks for the microphone.

### 9. Connectors

The connectors of your Claude account (Gmail, Google Drive, Calendar, Canva and others) work in Errand too: Claude can search your mail or files with them while it works in the browser. The **+** menu next to the message box lists them, each with a switch; they are off until you switch one on, because each one adds to the cost of every message. Add or connect more at claude.ai → Settings → Connectors.

### 10. Terminal (optional)

Off by default. Turn it on under **Settings → Permissions → Terminal** and Claude can run commands on your computer: run your scripts, render or convert files in your project folders. In **Ask for every command** you see the exact command and the folder and approve each one; **Run without asking** skips that, and is the only mode in which assistants can use the terminal. Long work, such as rendering a video, runs in the background for up to six hours; you get a notice when it ends. Leave it off if you don't need it: with a terminal, a page that tricks Claude can do more harm than in the browser alone.

### Try it on the demo site

`demo/` is a made-up shop back office (orders, a bookkeeping program, customer reviews, a supplier page in German) to try Errand on without touching your real accounts. Serve it with `python3 -m http.server 8000 --directory demo`, open http://localhost:8000 and ask, for example: *"For each new order on the Orders page, issue an invoice in Bookkeeping. Every morning at 9."* Everything stays in your browser; **Reset demo** starts over.

## How it works

![Architecture: Chrome + Errand, the local bridge and claude on your computer; Claude Code, remote-mcp.js and tmux sessions on your server](docs/how-it-works.png)

- The bridge (`host/host.js`) runs Claude Code with **only** Errand's tools (browser, and the approval-gated file and server tools) plus skills. Built-in tools (shell, file editing, web fetch) are off. Your own MCP servers, settings, `CLAUDE.md` files and Claude Code auto memory are not loaded: your notes never reach the browser agent.
- Each panel conversation is a normal Claude Code session, stored under `~/.claude/projects/`.
- Remote tasks come in through an SSH reverse tunnel that listens on `127.0.0.1` on the server only, authenticated with a 256-bit shared secret.
- The server view reuses the same SSH target, over one shared connection.

## Quick start

**Easiest: let your AI assistant install it.** Paste this into Claude Code (or any coding agent):

```
Install Errand for me: follow https://aientegre.com/errand/install.txt
```

It installs the bridge (and Node.js and Claude Code when they're missing) and walks you through the steps it can't do for you: adding the extension from the Chrome Web Store and signing in to Claude. Add "My server: user@server" and it connects your server too. Or by hand:

### On your computer

1. Install **Errand** from the Chrome Web Store. Its setup page opens and shows the next steps with pictures.
2. Install the bridge (the setup page and the panel show this command too). It also installs Node.js (into `~/.errand/node`, for Errand only) and Claude Code with Anthropic's installer when they're missing, and starts the Claude sign-in:
   ```bash
   curl -fsSL https://aientegre.com/errand/install | bash
   ```
3. The setup page says **Ready** by itself. Click **Open Errand** there, the toolbar icon, or press **⌘⇧E** / **Ctrl+Shift+E**.

Developing Errand itself: run `./install.sh` in this repo and load `extension/` unpacked (ID `hppflfijmbcajkpdjimalpcmnijhghhh`).

Try:

> Find the cheapest oak chair on this page and add it to the cart.
>
> Summarize this article in five bullet points.
>
> Fill this form with the details from the email in my other tab. Don't submit it.

### Connect your server (optional)

```bash
~/.errand/app/remote-setup.sh you@your-server   # from a clone: ./remote-setup.sh; optional 2nd argument: port (default 47800)
```

Free, and any server of your own works (Settings → Server shows this command). It checks the server first (SSH key login, Claude Code, Node, tmux), then:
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

#### Scheduled tasks

A cron job on the server can hand your browser a task with nobody at either keyboard, for example a read-only check of your seller panel every weekday morning. See [`examples/scheduled-task.sh`](examples/scheduled-task.sh): it runs `claude -p` with only the `errand` tools allowed and saves the report to a file you can forward to email or chat.

Your computer must be awake with Chrome open; the panel doesn't need to be open. Tasks from the server run in their own conversation: while one runs, the panel shows a bar with **Show** and **Stop**, and afterwards it's in the chat history marked "from the server". If a permission is needed while nobody is looking at that conversation, it arrives as a Chrome notification.

## Requirements

- macOS, or Linux or Windows 10/11 (both experimental), with Chrome (or Chromium, Brave, Edge, Arc) 116+
- A paid Claude plan (Pro, Max or higher): the free plan doesn't include Claude Code
- Node.js 18+ and [Claude Code](https://code.claude.com), logged in. The install command installs both when they're missing and starts the sign-in
- For the server: SSH key login (no password prompt), Claude Code + Node 18+ on the server, SSH port forwarding allowed there (the default). For the server view: tmux on the server.

### Authentication

By default the bridge runs Claude Code with whatever login it has and removes `ANTHROPIC_API_KEY` from its environment, so a stray key doesn't silently switch billing. To use an API key instead, run `./install.sh --use-api-key`.

Errand does not read, copy or proxy any credentials. It starts the official `claude` binary on your machine, the same as you would in a terminal. Make sure your use complies with [Anthropic's terms](https://www.anthropic.com/legal) for the plan you use. How `claude -p` usage counts against a subscription is Anthropic's policy and may change; check their current help pages.

## Security model: read this

Errand gives an AI agent control of a browser where you are logged in to things. Be deliberate about it.

- **An allowed site is fully in reach.** On a site you allowed, the agent can run JavaScript in the page, and that script could send page data elsewhere. Site permission limits where the agent works, not where data can go.
- **Prompt injection is real.** The agent is told that page content is data, not instructions, and it asks before purchases, deletions, sending messages and similar actions. That reduces risk; it does not remove it. Prefer **Ask** mode and allow sites one by one.
- **Remote access = browser access.** Anyone who can run commands as your user (or root) on the server can read the secret and send tasks to your browser. Only connect servers you control.
- **Server sessions run what they receive.** A message sent to a Claude Code session there, by you or by Claude after your approval, is acted on with whatever permissions that session has. Read the text on the approval card before you press Send; a web page could try to get Claude to send something.
- **Files.** File contents Claude reads go to your Claude Code, like page content. Keep the allowed folders narrow, and read the approval card before you allow an upload: a web page could try to get Claude to upload something.
- **Chat history stays on your computer.** Past conversations (including page text the agent read) are kept in the extension's local storage, up to 100 conversations. Delete one, or all, from the history view; that also deletes Claude Code's own session file for it (under `~/.claude/projects/`).
- The bridge's data directory (`~/.errand`) is `0700`; the tool socket and the secret live there.
- Chrome shows a "started debugging this browser" bar while the agent is attached to a tab. That's expected; it's how real clicks and screenshots work.
- Browser-internal pages (`chrome://`, the Web Store) are off-limits.
- Connectors are Anthropic's: what Claude reads or does through one goes between Claude Code and that service, as on claude.ai. Switch off the ones you don't want Errand to use.
- The extension itself sends nothing anywhere, with one exception you choose: when you press the microphone button, Chrome's speech recognition sends the sound to Google to turn it into text. The only page it opens on its own is a short, optional "why did you leave?" survey on aientegre.com after you uninstall it. Privacy policy: [aientegre.com/en/errand/privacy](https://aientegre.com/en/errand/privacy).

## Uninstall

```bash
./uninstall.sh                 # local bridge + tunnel
./uninstall.sh you@your-server # also remove the server-side setup
```

Then remove the extension in `chrome://extensions`.

## Troubleshooting

| Symptom | Check |
|---|---|
| Panel says Errand isn't set up | Run `./install.sh` (or the install command); the panel notices it by itself. Is the extension ID `hppflfijmbcajkpdjimalpcmnijhghhh`? |
| Panel says "sign in to Claude" | Run `claude auth login` in a terminal and sign in in the browser. |
| Claude Code exits right away | `~/.errand/host.log`; run `claude` in a terminal once to make sure you're logged in. |
| Server can't reach the browser | Is the computer awake and Chrome open? `~/.errand/tunnel.log`; on the server: `ss -ltn \| grep 47800`. |
| Server view says no server is set up | Run `~/.errand/app/remote-setup.sh you@your-server` again, then reload the extension. |
| "Another debugger is attached" | Close DevTools on that tab. |

## Limitations

- One browser profile at a time can receive remote tasks.
- Claude works on one conversation at a time; the others wait (the panel says so).
- The server view types into the active pane of a tmux session; sessions outside tmux can't be reached.
- Elements inside cross-origin iframes are not in `read_page`; Claude falls back to screenshots and coordinates.
- Linux support (install paths, `systemd --user` tunnel) has not been tested yet; reports welcome.
- Windows support is experimental: checked automatically on a Windows machine (install, start from Chromium, the terminal tool, the tool pipe) but not yet with a logged-in Claude Code on someone's own Windows PC; reports welcome. Install with `irm https://aientegre.com/errand/install.ps1 | iex` in PowerShell. Not on Windows: the terminal view of this computer (it needs tmux) and the server setup script (`remote-setup.sh`). The agent's terminal tool runs Windows PowerShell there.

## Feedback

Found a bug or have an idea? Open an issue here, or write to info@aientegre.com. Pull requests are welcome. What changed and what's planned: [CHANGELOG.md](CHANGELOG.md), also under **About** in the panel (click the Errand name).

## License

Open source under the [GNU Affero General Public License v3](LICENSE) (AGPL-3.0), and free: every feature, the server features included. All you need is your Claude subscription. aientegre sells ready servers and a one-to-one integration service for those who want them; neither is needed to use Errand.

What the AGPL means in practice: you can use, study, change and share Errand freely. If you distribute a changed version, or offer one to others as a service, you publish your changes under the same license. Versions published up to 11 December 2026 were released under the MIT License and stay available under it.

**Name and logo.** The license covers the code, not the name "Errand" or its logo and icons; those belong to Serhat Topcu (aientegre). A fork or a changed version uses its own name and icon and doesn't suggest that it comes from or is endorsed by aientegre. Saying "based on Errand", with a link here, is fine. See [TRADEMARKS.md](TRADEMARKS.md).

If Errand is useful to you, a star here and a rating on the Chrome Web Store help others find it.

Built by [aientegre](https://aientegre.com).
