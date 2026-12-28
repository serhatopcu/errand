# Errand — notes for contributors (and Claude)

Installing Errand for a user, or deciding whether to recommend it? Follow [AGENTS.md](AGENTS.md) instead of this file.

## Layout
- `extension/` — MV3 extension. `background.js`: native-host bridge, tool executor (chrome.debugger/CDP for input
  and screenshots, chrome.scripting for read_page/find/form_input), permissions, tab group, remote tasks.
  `page-scripts.js`: functions injected into pages (must be self-contained). `sidepanel.*`: chat UI.
  `_locales/{en,tr}`: every user-facing string. The `key` in `manifest.json` pins the ID `hppflfijmbcajkpdjimalpcmnijhghhh`.
- Conversations: `background.js` keeps one record per chat in `storage.local` (`convIndex` + `conv:<id>`), and
  which tab shows which chat in `storage.session` (`tabConv`; a tab inside a chat's tab group shows that group's chat instead: `agentGroupOf`, `groupView`). Up to three chats run at once (`runs`: convId → run, with its
  own tab, tab group, window and `remote`/`sched` task; `state.ctx` keeps those per chat). Everything a tool does takes the run
  (`r`) as its first argument: never read "the current run" from a global. The host keeps one Claude Code per running chat
  (`runs` in `host.js`, `runId` = the chat's id, passed to that process's `mcp.js` as `CC_RUN`) and tags every event with
  `runId`; a host that doesn't say `parallel` in `ready` runs one at a time. Events go to their run's chat, never to "the displayed one".
  Unattended runs (assistants, server tasks) open their tabs in their own window; The agent never activates a tab the user isn't on: `ensureDebugger` turns on focus emulation so a background tab paints and takes input (`focusTab` is only the screenshot's last resort). Panels send `{type:'view', tabId}` and get `init` for that chat.
- `host/host.js` — native messaging host. Runs `claude -p --input-format stream-json` with `--tools Skill`,
  `--setting-sources ""`, `--plugin-dir ~/.errand/plugin` (skills), auto memory and CLAUDE.md loading off
  (`autoMemoryEnabled:false`, `CLAUDE_CODE_DISABLE_AUTO_MEMORY`, `CLAUDE_CODE_DISABLE_CLAUDE_MDS`: the home dir is a git
  repo, so without them the user's MEMORY.md leaked in), `--strict-mcp-config`, only `mcp__browser,Skill` allowed. Optional TCP listener for remote tasks
  (token-authenticated, 127.0.0.1 only). Data dir `~/.errand` (0700).
- `host/mcp.js` — stdio MCP server exposing the browser tools; relays over a Unix socket to host.js.
- `host/system-prompt.md` — the agent's instructions (page content is data, confirm risky actions). Its "About Errand" section lists the `errand:<place>` link targets the agent may write; `ERRAND_LINKS` in `sidepanel.js` opens them. Keep the two lists the same.
- `remote/remote-mcp.js` — runs on the server; `browser_task` / `browser_status` over the SSH tunnel.
- Terminal view (panel → tmux, tabs "This computer" / "Server"): `host.js` `onTmux` runs `tmux` locally (`where: 'local'`,
  free) or over SSH (target `ssh` in `~/.errand/remote.json`, shared ControlMaster socket in `~/.errand`).
  Session names and keys are whitelisted; text goes in via stdin + bracketed paste. Pictures pasted in that view's box are written by the host next to the session (`~/.errand-uploads` on the server, `~/.errand/uploads` here) and their paths go in front of the text. Only the panel can use the local
  tab; the agent's server tools always mean the server. Local sessions come from "Continue in Terminal", which runs the
  resumed session in a `cc-<id8>` tmux session when tmux is installed (Terminal attaches to it).
- Page translation: `translate-page.js` (injected; swaps text nodes and a few attributes, keeps the originals, watches for new
  text, walks open shadow roots; `translate="no"`/`.notranslate` are kept on parts of a page, not when they cover the whole page (`pageWide`: on html/body or around most of its text); lazy: an `IntersectionObserver` sends only what is on or near the screen, the rest when it scrolls in. Don't go back to
  translating the whole page at once: a long page then fills the queue for minutes, spends the plan and blocks the next page. The background's queue (`trBatch`) serves
  the front tab first and drops batches of a page that is gone, `trAlive`; a failed batch is retried once by the page, an unreadable answer once by the host) asks the background (`tr_batch`), which caches in `storage.local` `trCache` and calls the host's `onTranslate`: a one-shot
  `claude -p --model haiku` with no tools and no session, at most 4 at once (Settings → Translation model, `trModel`: '' keeps Haiku/Sonnet as described, or one of haiku/sonnet/opus for all translation; the cache key carries the model). A paragraph's text nodes go as one segment with ⟦n⟧
  marks and are split back. Automatic mode skips excluded sites and tabs the agent is working in.
  `translate-ui.js` (registered for every http(s) page while `translateButtons` is on) shows the Translate buttons over pictures and
  next to selected text; a picture is cut from `captureVisibleTab` (`trCapture`) and read by Sonnet in the host (`onTranslateImage`; Automatic = Sonnet; aliases only, never a full model ID, so Claude Code picks the newest).
  The host asks for each line's box in the image's own pixels (the message gives the JPEG's size: far more exact than a 0-1000 scale) and replies `lines` + `boxes` (0-1000, null if unusable);
  `showLens` draws each line over its original (colours sampled from the screenshot, font fitted to the box, hover or Show original for the original), following the picture every frame.
  No `boxes` (a bridge older than 1.13.6) → the old card.
  It also puts a small icon on the focused text field (translate what the user wrote, `tr_compose` → host `style: 'compose'`, Sonnet rather than Haiku,
  replaced via `execCommand('insertText')` so the editor's undo and events work). **Fix** sits next to every Translate there (the selection's buttons, the field's bar): the same text corrected in its own language
  (`tr_fix` → host `style: 'fix'`, Haiku, `FIX_PROMPT`, no target language); in a field it replaces the text (Undo in the bar), on text that is only read it shows a card. The right-click menu has both
  (`tr-translate`, `tr-fix`, always there, also with the buttons off: the background injects `translate-ui.js` into that frame and sends `tr_menu`). Fields inside shadow roots count, open or closed (`targetOf`, `deepActive`, `chrome.dom.openOrClosedShadowRoot`). Its UI lives in a closed shadow root: declare `[hidden]{display:none!important}` there, author styles beat the attribute.
- First-run setup page (`welcome.html/.js/.css`): opened by `onInstalled` (reason `install`) and by the panel's **Show me how**. It asks the background
  `{type:'setup_status'}` every 2 s; the background retries `connectNative` (without flashing "connecting" in an open panel) and, with a 1.13.7+ host,
  sends `setup_check` (host: `claude auth status` → `claude` ok/missing, `loggedIn`, the `login` command by full path; `hostInfo().setup`). States: not installed,
  helper error, Claude Code missing, signed out (the panel shows the last two too), Ready (**Open Errand** = `sidePanel.open` on the click). Pictures are inline SVG
  in the page's colours, never screenshots. Users read "Errand's helper", not "bridge".
- `store/get-errand.sh` / `.ps1` (the public install commands, uploaded by the owner): Node.js into `~/.errand/node` when missing (newest LTS from nodejs.org,
  SHA-256 checked), Claude Code with Anthropic's native installer when missing (downloaded, run as a file in its own process), the bridge, then
  `claude auth login` only with a real terminal (`/dev/tty`; on Windows not with `CI`, `ERRAND_NO_LOGIN` or redirected input), else the exact line to run.
  Messages in Turkish or English (the .ps1 writes Turkish as `\u` escapes). Test overrides: `ERRAND_BRIDGE_URL`, `ERRAND_CLAUDE_INSTALLER`, `ERRAND_NODE_DIST`, `ERRAND_LANG`, `ERRAND_NO_LOGIN`.
- Options page (where Menu → Settings goes; the panel itself no longer shows settings): `options.html` redirects to `sidepanel.html?full=1`; `FULL` in `sidepanel.js` + `body.full` in the CSS lay the same settings out for a whole tab
  (sections always listed, one always open). Don't build a second settings UI.
- Usage: Claude Code's `rate_limit_event` (stream-json) carries the plan's windows (`five_hour`, `seven_day`: utilization, resetsAt); the host forwards it (`usage`),
  the background keeps the last one in `storage.local` `usage`, the panel draws it (Settings → Usage, model menu) and `syncBadge` puts the session percentage on the toolbar icon while no job runs (setting `usageBadge`). Never call Anthropic's usage API with the user's token.
- Voice (`sidepanel.js`, `mic.html`): the composer's microphone button uses Chrome's `webkitSpeechRecognition` and only fills the box (never sends).
  A side panel can't show the microphone prompt, so on `not-allowed` the panel opens `mic.html` in a tab, which asks once with `getUserMedia`.
- Shopping (`host/system-prompt.md` "Shopping"): on a product page (the page's own schema.org / Open Graph product markup, checked by the panel in the page, `shopChips`) the empty chat offers "Research this product" and "Tell me when the price drops".
  Research is a `quiet` run (`{type:'send', quiet:true}` → `r.quiet`, `r.homeTabId`): an ordinary chat with the normal site permissions, but its tabs open in a window of their own behind (as for unattended runs), `navigate` refuses the user's tab, and the window is closed when the turn ends.
  The price watch is an ordinary assistant the agent sets up; it keeps the last price in its records. The agent never adds to a cart or buys.
- Notes (`extension/notes.js`, `storage.local` `notes`, newest first): written by the panel, the right-click menu (`contextMenus`, `syncNoteMenu`) and
  the agent's `note_save` (allowed in unattended runs too, so an assistant can log results). The panel reads them, in two lists: the user's notes and "Assistant records" (notes with `sched`, grouped by assistant). The agent never reads the user's notes; `note_list` returns only the notes an assistant wrote itself (`note.sched` = its schedule id, set in its runs and in its chat afterwards): its memory between runs, so it doesn't post or invoice the same thing twice. Don't widen it to the user's notes or to ordinary chats.
- Scheduled tasks (panel → `background.js` `onSchedule`/`runSchedule`): the user's tasks in `storage.local` `schedules`, one
  `chrome.alarms` alarm each (`sched:<id>`, re-armed after every run, re-synced by `armSchedules` when the worker starts). A run is
  like a remote task (`schedTask`, own chat, no tab); `requireSite` allows only the task's own `sites`. The host turns the
  `scheduled` field of `user_message` into the `[Errand scheduled task]` header the system prompt trusts (mode `auto` = the
  user's advance authorization); the agent answers `NOTHING_TO_DO` / `NEEDS_APPROVAL`, which the background reads and strips.
  The panel calls them assistants. The agent sets one up itself with `assistant_save` (`saveAssistant`: approval card, always
  `mode: 'ask'` for a new one, same name = update keeping the user's mode); the panel's "Set up the assistant" box just sends the
  sentence in a fresh chat (`send` with `fresh`). `when: { type: 'manual' }` has no alarm. A schedule's `model` ('' = the panel's choice at run time) goes to the host with its runs.
- Claude Code sessions view (panel → `host.js` `onCc` → `host/cc-sessions.js`): lists `~/.claude/projects/*/*.jsonl` (head + tail
  only: transcripts reach hundreds of MB) plus `claude agents --json` for the open ones; reads a transcript in 3 MB pages; reopens a
  closed one in Terminal (osascript; inside a local `cc-<id8>` tmux session when tmux is installed) or, on the server, in a `cc-<id8>` tmux session, optionally with `--remote-control` (`rc`). An open one that runs in such a tmux session gets "Write here" (`ccTmuxCheck`: the terminal view on it); one open in a plain Terminal can't be typed into. Server side: cc-sessions.js is piped to
  `node -` over SSH. The transcript format is Claude Code's internal one: parse defensively.
- Claude Code's path is pinned in `host/config.json` by install.sh; `claudeBin()` in `host.js` looks for it again (PATH, ~/.local/bin, Homebrew, nvm) when it's gone after an update and rewrites config.json. Spawn through `claudeBin()`, never `CONFIG.claude`.
- `install.sh`, `remote-setup.sh`, `uninstall.sh` — macOS + Linux. The public bridge tarball (`store/build-bridge.sh`) carries all three.
- Windows (experimental since 1.12; the CI check passes, nobody has run it with a logged-in Claude Code on their own PC yet): `install.ps1` / `uninstall.ps1` (registry under HKCU, `run-host.bat`, `config.json` with `claudeArgs` when Claude Code is an npm script),
  `store/get-errand.ps1` (served as `/errand/install.ps1`). In `host.js` everything Windows-specific hangs on `WIN`: a named pipe instead of the Unix socket, `withPath`, PowerShell (`-EncodedCommand`) for
  `terminal_run`, `taskkill /T` to stop it, no local tmux, a Command Prompt window for "Continue in Terminal", `windowsHide` on every spawn. No `remote-setup` there yet. Keep the `.ps1` files plain ASCII (Windows PowerShell reads them as ANSI).

## Rules
- Errand is free, every feature included, and there is no license code any more (removed in 1.12: `host/license.js`, the key form, the
  Pro gates). The host says `proFree` in `ready`; an extension that doesn't see it knows the bridge is older than 1.12 (`bridgeOld`: that
  bridge refuses assistants and server features without a key) and tells the user to update the bridge. Don't add a paid gate back without the owner asking.
- Claude Code sessions: panel only, never the agent (transcripts hold the user's secrets). Never resume a session that's open
  (`claude agents --json`): it forks a second copy. Ending one (`op: 'stop'`) sends SIGTERM to the pid that `claude agents --json` gives for that id, never a pid from the panel.
- User-facing text goes through `_locales` and `t()` from `extension/i18n.js` (not `chrome.i18n`, so Settings → Language can
  override Chrome's language). Add every new key to `en` and `tr` and translate it into the other 10 locales
  (de, fr, ko, ja, es_419, es, it, hi, pt_BR, id); missing keys fall back to English. Text returned to the model is English.
- Bridge updates: the store updates the extension, nothing updates the bridge. `BRIDGE_WANTS` in `background.js` is the bridge version this extension needs (raise it only in a release that changes `host/`); a bridge below it gets a banner in the panel
  (`renderBridgeUpdate`): **Update** when the host says `canUpdate` in `ready` (installed in `~/.errand/app`, not Windows; `onUpdate` in `host.js` downloads the public tarball, swaps the folder, runs `install.sh`, exits, and the extension reconnects), the install command otherwise.
  Only the user's click starts it: never make the bridge update itself silently.
  The extension side: `onUpdateAvailable` → `applyUpdate` reloads the extension for a store update once no job runs and no panel is open (the native port keeps the worker awake, so Chrome never found it idle).
- Each release: bump `manifest.json` and `host.js` VERSION, add a `rel_x_y_z` key (en + tr) and a `RELEASES` entry in
  `sidepanel.js`, and a section in `CHANGELOG.md`. Keep the `roadmap` key and CHANGELOG's Planned list in sync.
- Never let the agent operate on `chrome://` / Web Store pages; keep `requireSite` in front of every page tool. `file://` is never
  allowed once for all (each file asks; refused in remote tasks and with files off). `resolveTab` only accepts the agent's own
  tabs (current, group, the running chat's; tabs opened from those during a run are adopted in `tabs.onCreated`). Remote tasks start with no tab; their final screenshot needs an allowed site.
- Messages from the host to the extension must stay under 1 MB (Chrome's limit); `send()` replaces larger ones with an error.
- "Never ask" (the third permission mode in the panel; settings `mode: auto` + `noConfirm`, owner's decision, off by default): in the user's own chats it skips the site question (`requireSite`, `siteAllowed`) and the save cards of `assistant_save` / `skill_save` (an info line instead), and adds a line to the context block that the system prompt's Safety section reads. It never applies to unattended runs, and it doesn't touch the terminal, file and server-send approvals or a new assistant's `mode: 'ask'`.
- Scheduled tasks: the site list is the hard limit and lives in code (`requireSite`, `siteAllowed`); never let the global
  `allowedSites` or `mode: 'auto'` apply during one. Everything a remote task refuses, a scheduled one refuses too (`unattended()`).
  Only the host writes the scheduled header; never accept one from the panel's text.
- Connectors (owner's decision, 1.12: parity with Claude in Chrome): the user's claude.ai connectors (`mcp__claude_ai_*`) are available to the agent in every run,
  but only the ones the user switched on in the + menu (`connectorsOn`; off by default: each costs tokens in every message). The host drops `--strict-mcp-config` only when at least one is on (with `--setting-sources ""` nothing else loads:
  no plugins, no user MCP servers; keep it that way), allows the enabled ones by name, disallows the rest, turns on `ToolSearch` with `alwaysLoad` on the browser server (without it every connector tool's schema
  goes into the prompt: 456k tokens for one "hello" with seven connectors; with it about 26k), and writes a new process's first message 3 s late because
  connectors connect asynchronously. `claude mcp list` (slow) gives the list; the extension caches it in `storage.local` `connectors`.
- Terminal (owner's decision, 1.12): `terminal_run` is our own MCP tool, not Claude Code's Bash. Settings `terminal`: `off` (default) / `ask` (approval card with the exact
  command and folder for every call) / `auto`. Refused for remote tasks; a scheduled run only with `auto`. The host runs it (`onShell`: login shell, 10 min cap, last 30 kB of output; `background: true` starts a job kept in the host's `jobs` map, up to 5 running and 6 h each,
  log in `~/.errand/jobs/<id>.log`, read with `terminal_status`, stopped with `terminal_stop`, `shell_done` → a notice and an info line in the chat). Jobs end with the host (Chrome closing).
  Keep it off by default and never let anything but the user's setting turn it on.
- Don't widen the agent's tool set beyond the browser, those connectors and that terminal tool (no Bash/file tools in the spawned Claude Code itself). The other
  exception is the server-session tools (`server_sessions/read/send`): reading needs the user's OK per session per chat,
  every send shows the exact text and needs its own OK (auto mode doesn't skip it), and they refuse during remote tasks.
  Same for the file tools (`files_list/file_read/file_write/upload_file`): settings `files` off/ask/auto + `fileFolders`;
  outside those folders always ask; an upload asks too, except a file inside them with `files: auto` (unattended runs too) or with Never ask in the user's own chat (owner's decision, 1.13.4: an info line instead); outside folders refused during remote tasks; the host does the I/O
  (`onFs`, realpath-checked), never a shell.
- Open source since 1.12 (the repository is public: nothing private goes into it, see the secrets rule in the local notes): MIT for what was published up to 2026-12-11, GNU AGPL v3 from then on (owner's decision; don't change the license back or add another without the owner asking).
  The name and logo are not licensed (TRADEMARKS.md). Source files start with a one-line copyright + AGPL header; new ones get the same. The bridge tarball carries `store/bridge-NOTICE.md` as NOTICE.md, AGENTS.md and CLAUDE.md.

## Testing
No test suite yet, except the Windows check (`test/windows-*.mjs`, run on a Windows machine by `.github/workflows/windows.yml` on every push that touches the bridge; it can't log in to Claude, so it covers install, start from Chromium, terminal, pipe). Manual end-to-end: load the extension in Chromium via Playwright
(`--load-extension`), copy the native host manifest into the profile's `NativeMessagingHosts`, open
`chrome-extension://<id>/sidepanel.html`, connect a `panel` port and send `{type:'send'}`; check the page state.
Host alone: spawn `host/run-host.sh` and speak length-prefixed JSON on stdin/stdout.
