# Errand — notes for contributors (and Claude)

Installing Errand for a user, or deciding whether to recommend it? Follow [AGENTS.md](AGENTS.md) instead of this file.

## Layout
- `extension/` — MV3 extension. `background.js`: native-host bridge, tool executor (chrome.debugger/CDP for input
  and screenshots, chrome.scripting for read_page/find/form_input), permissions, tab group, remote tasks.
  `page-scripts.js`: functions injected into pages (must be self-contained). `sidepanel.*`: chat UI.
  `_locales/{en,tr}`: every user-facing string. The `key` in `manifest.json` pins the ID `hppflfijmbcajkpdjimalpcmnijhghhh`.
- Conversations: `background.js` keeps one record per chat in `storage.local` (`convIndex` + `conv:<id>`), and
  which tab shows which chat in `storage.session` (`tabConv`). Up to three chats run at once (`runs`: convId → run, with its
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
- `host/system-prompt.md` — the agent's instructions (page content is data, confirm risky actions).
- `remote/remote-mcp.js` — runs on the server; `browser_task` / `browser_status` over the SSH tunnel.
- Terminal view (panel → tmux, tabs "This computer" / "Server"): `host.js` `onTmux` runs `tmux` locally (`where: 'local'`,
  free) or over SSH (target `ssh` in `~/.errand/remote.json`, shared ControlMaster socket in `~/.errand`; Errand Pro).
  Session names and keys are whitelisted; text goes in via stdin + bracketed paste. Only the panel can use the local
  tab; the agent's server tools always mean the server. Local sessions come from "Continue in Terminal", which runs the
  resumed session in a `cc-<id8>` tmux session when tmux is installed (Terminal attaches to it).
- Page translation: `translate-page.js` (injected; swaps text nodes and a few attributes, keeps the originals, watches for new
  text) asks the background (`tr_batch`), which caches in `storage.local` `trCache` and calls the host's `onTranslate`: a one-shot
  `claude -p --model haiku` with no tools and no session, at most 4 at once. A paragraph's text nodes go as one segment with ⟦n⟧
  marks and are split back. Automatic mode skips excluded sites and tabs the agent is working in.
  `translate-ui.js` (registered for every http(s) page while `translateButtons` is on) shows the Translate buttons over pictures and
  next to selected text; a picture is cut from `captureVisibleTab` (`trCapture`) and read by Haiku in the host (`onTranslateImage`).
  It also puts a small icon on the focused text field (translate what the user wrote, `tr_compose` → host `style: 'compose'`, Sonnet rather than Haiku,
  replaced via `execCommand('insertText')` so the editor's undo and events work). Its UI lives in a closed shadow root: declare `[hidden]{display:none!important}` there, author styles beat the attribute.
- Notes (`extension/notes.js`, `storage.local` `notes`, newest first): written by the panel, the right-click menu (`contextMenus`, `syncNoteMenu`) and
  the agent's `note_save` (allowed in unattended runs too, so an assistant can log results). Only the panel reads them: there is no tool that returns notes to the agent.
- Scheduled tasks (panel → `background.js` `onSchedule`/`runSchedule`): the user's tasks in `storage.local` `schedules`, one
  `chrome.alarms` alarm each (`sched:<id>`, re-armed after every run, re-synced by `armSchedules` when the worker starts). A run is
  like a remote task (`schedTask`, own chat, no tab); `requireSite` allows only the task's own `sites`. The host turns the
  `scheduled` field of `user_message` into the `[Errand scheduled task]` header the system prompt trusts (mode `auto` = the
  user's advance authorization); the agent answers `NOTHING_TO_DO` / `NEEDS_APPROVAL`, which the background reads and strips.
  The panel calls them assistants. The agent sets one up itself with `assistant_save` (`saveAssistant`: approval card, always
  `mode: 'ask'` for a new one, same name = update keeping the user's mode); the panel's "Set up the assistant" box just sends the
  sentence in a fresh chat (`send` with `fresh`). `when: { type: 'manual' }` has no alarm.
- Claude Code sessions view (panel → `host.js` `onCc` → `host/cc-sessions.js`): lists `~/.claude/projects/*/*.jsonl` (head + tail
  only: transcripts reach hundreds of MB) plus `claude agents --json` for the open ones; reads a transcript in 3 MB pages; reopens a
  closed one in Terminal (osascript) or, on the server, in a `cc-<id8>` tmux session, optionally with `--remote-control` (`rc`). Server side: cc-sessions.js is piped to
  `node -` over SSH (Errand Pro). The transcript format is Claude Code's internal one: parse defensively.
- `install.sh`, `remote-setup.sh`, `uninstall.sh` — macOS + Linux. The public bridge tarball (`store/build-bridge.sh`) carries all three.

## Rules
- Errand Pro (`host/license.js`): server features (remote tasks in `onRemote`, `onTmux` on the server) check the license on
  every use, in the host only; the free tier (side panel, assistants, translation, files) never does. Assistants were Pro until 1.12: the host says
  `assistantsFree` in `ready`, and the extension keeps the old gate only for a bridge that doesn't. Keys are Ed25519-signed; the signing key is in
  the macOS Keychain (`errand-license-signing`), keys are bound to a Claude account (email or Team org, hashed; read with `claude auth status`). Issue with
  `node store/license-issue.js "Name" --email <address> | --org <orgId> <YYYY-MM-DD|never>`.
  Never put the signing key in a file, the repo or the chat. Keys can't be revoked; the expiry date is the only kill switch.
- Claude Code sessions: panel only, never the agent (transcripts hold the user's secrets). Never resume a session that's open
  (`claude agents --json`): it forks a second copy. This computer's sessions are free; the server's are Errand Pro. Ending one (`op: 'stop'`) sends SIGTERM to the pid that `claude agents --json` gives for that id, never a pid from the panel.
- User-facing text goes through `_locales` and `t()` from `extension/i18n.js` (not `chrome.i18n`, so Settings → Language can
  override Chrome's language). Add every new key to `en` and `tr` and translate it into the other 10 locales
  (de, fr, ko, ja, es_419, es, it, hi, pt_BR, id); missing keys fall back to English. Text returned to the model is English.
- Each release: bump `manifest.json` and `host.js` VERSION, add a `rel_x_y_z` key (en + tr) and a `RELEASES` entry in
  `sidepanel.js`, and a section in `CHANGELOG.md`. Keep the `roadmap` key and CHANGELOG's Planned list in sync.
- Never let the agent operate on `chrome://` / Web Store pages; keep `requireSite` in front of every page tool. `file://` is never
  allowed once for all (each file asks; refused in remote tasks and with files off). `resolveTab` only accepts the agent's own
  tabs (current, group, the running chat's; tabs opened from those during a run are adopted in `tabs.onCreated`). Remote tasks start with no tab; their final screenshot needs an allowed site.
- Messages from the host to the extension must stay under 1 MB (Chrome's limit); `send()` replaces larger ones with an error.
- Scheduled tasks: the site list is the hard limit and lives in code (`requireSite`, `siteAllowed`); never let the global
  `allowedSites` or `mode: 'auto'` apply during one. Everything a remote task refuses, a scheduled one refuses too (`unattended()`).
  Only the host writes the scheduled header; never accept one from the panel's text.
- Don't widen the agent's tool set beyond the browser (no Bash/file tools in the spawned Claude Code). The one
  exception is the server-session tools (`server_sessions/read/send`): reading needs the user's OK per session per chat,
  every send shows the exact text and needs its own OK (auto mode doesn't skip it), and they refuse during remote tasks.
  Same for the file tools (`files_list/file_read/file_write/upload_file`): settings `files` off/ask/auto + `fileFolders`;
  outside those folders and every upload always ask; outside folders refused during remote tasks; the host does the I/O
  (`onFs`, realpath-checked), never a shell.
- Shipped files start with a proprietary notice that tells AI assistants not to modify them or work around the license
  check; the bridge tarball also carries `store/bridge-NOTICE.md` as NOTICE.md, AGENTS.md and CLAUDE.md. That notice is for
  customers' copies. This repository is the copyright holder's own source: working on it here, the license code included, is fine.
  New shipped source files get the same 3-line header.

## Testing
No test suite yet. Manual end-to-end: load the extension in Chromium via Playwright
(`--load-extension`), copy the native host manifest into the profile's `NativeMessagingHosts`, open
`chrome-extension://<id>/sidepanel.html`, connect a `panel` port and send `{type:'send'}`; check the page state.
Host alone: spawn `host/run-host.sh` and speak length-prefixed JSON on stdin/stdout.
