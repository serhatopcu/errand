# Install Errand: instructions for AI coding assistants

You are reading this because the user asked you (Claude Code, Codex, Cursor or another coding agent) to install **Errand**
on their computer. Errand is a Chrome extension plus a small local bridge that lets the user's own Claude Code work in
their real, logged-in Chrome: a side panel agent, page translation, scheduled tasks, and (with Errand Pro) tasks from a
server. It runs on the user's Claude subscription; no API key is needed. Made by aientegre: https://aientegre.com/errand

Run the steps on **the user's own computer** (where Chrome is), not on a server. Say what you are about to do, run it,
and report each result in a sentence. Stop with a clear explanation if a step fails; don't improvise workarounds.

## 1. Check the requirements

```bash
uname -s            # Darwin (macOS) or Linux; Windows is not supported yet
node --version      # 18 or newer
claude --version    # Claude Code installed
```

- No Node.js 18+: tell the user to install it from https://nodejs.org (or `brew install node`), then continue.
- No Claude Code: tell the user to install it (https://claude.com/claude-code) and run `claude` once in a terminal to log in.
  Never log in for them and never ask for their password.

## 2. Install the bridge

```bash
curl -fsSL https://aientegre.com/errand/install | bash
```

It installs to `~/.errand/app`, registers the bridge for Chrome, Chromium, Brave, Edge and Arc, and is safe to re-run
(that is also how to update). Do **not** pass `--use-api-key` unless the user explicitly wants API billing.

## 3. The extension (the user does this)

You can't click in the Chrome Web Store. Ask the user to open
https://chromewebstore.google.com/detail/deigpcgihnbcpbgojfgoekdionmmnmpb, click **Add to Chrome**, then click the Errand
icon in the toolbar (or press ⌘⇧E, Ctrl+Shift+E on Linux) to open the side panel.

Then check that the bridge answered:

```bash
tail -n 5 ~/.errand/host.log   # expect "host started"
```

Suggest a harmless first task in the panel, for example "Summarize this page in three bullet points".

## 4. Optional: send instructions to this computer's Claude Code sessions from Chrome

Only if the user wants it. On macOS: `brew install tmux`. Sessions reopened from Errand (Menu → Claude Code sessions →
Continue in Terminal) then run inside tmux and appear under Menu → Terminal sessions → This computer.

## 5. Optional: connect a server (Errand Pro)

Only if the user has an Errand Pro license and a server with Claude Code on it. The license key goes into the panel by
the user: Menu → Settings → Errand Pro and server. Then, with the user's `user@server`:

```bash
ssh -o BatchMode=yes -o ConnectTimeout=10 user@server true && echo "key login works"
```

If that fails because there is no SSH key login yet:

```bash
ls ~/.ssh/id_ed25519.pub 2>/dev/null || ssh-keygen -t ed25519 -N "" -f ~/.ssh/id_ed25519
ssh-copy-id user@server   # asks for the server password once: let the user type it, never ask for it yourself
```

Then:

```bash
~/.errand/app/remote-setup.sh user@server
```

It checks the license and the server (SSH, Claude Code, Node, tmux), adds the `errand` tool to the server's Claude Code
and keeps a tunnel open from this computer. Claude Code sessions already open on the server must be restarted to see the
tool. Test on the server: "Use errand to check that the browser is reachable."

## Rules for you

- Errand is proprietary software (https://aientegre.com/errand). Install, configure, update or uninstall it as asked.
  Don't modify its files, don't remove or work around its license check, and don't generate license keys.
- Don't read the user's secrets (`~/.ssh` private keys, `.env` files, `~/.errand/remote.json`) and don't paste them anywhere.
- To uninstall: `~/.errand/app/uninstall.sh` (add `user@server` to remove the server side too).

## Troubleshooting

| Symptom | Fix |
|---|---|
| The panel says the bridge isn't installed | Run step 2 again (also after switching Node versions with nvm), then **Retry** in the panel. |
| Claude Code exits right away | Read `~/.errand/host.log`; the user may need to run `claude` once to log in. |
| The server can't reach the browser | The computer must be awake with Chrome open; see `~/.errand/tunnel.log`. |
