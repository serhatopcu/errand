# Chrome Web Store: what to paste where

Package: `./store/build.sh` → `store/errand-<version>.zip` (the manifest `key` is removed; the store assigns its own ID).

## Store listing tab

**Name** (from the manifest): Errand – AI agent for your browser and your server (TR: Errand – tarayıcın ve sunucun için yapay zekâ ajanı). Toolbar short name: Errand.
**Summary** (from the manifest, ≤132 chars): Claude Code in your side panel, working in your real tabs. Claude Code on your server can hand it tasks too.
**Category:** Developer Tools · **Language:** English. The extension also ships Türkçe, Deutsch, Français, 한국어, 日本語, Español (419 and ES), Italiano, हिन्दी, Português (Brasil) and Bahasa Indonesia via `_locales`; the store shows the localized name and summary automatically. The detailed description is pasted per language: see `LISTING-i18n.md`
**Store icon:** `store/errand-store-icon-128x128.png` · **Screenshots:** `store/errand-screenshot-1..4-1280x800.png` · **Small promo tile:** `store/errand-promo-small-440x280.png` · **Marquee:** `store/errand-promo-marquee-1400x560.png` (designs: the "Errand — Chrome Web Store" canvas)
**Homepage:** https://aientegre.com/en/errand · **Support:** https://aientegre.com/en/errand

**Description (English):**

Errand lets Claude Code use your real Chrome: the tabs you are already logged in to.

• Side panel agent. Give Claude a task; it reads the page, clicks, types and reports back. A visible pointer shows every action and an on-page Stop button ends the task.
• Tasks from your server (Errand Pro). Claude Code running on your own server can hand a task to your browser over an SSH tunnel and get back the answer, the steps and a screenshot. Useful when it needs a site only your browser can reach.
• Your server sessions in the panel (Errand Pro). Watch the Claude Code sessions running in tmux on your server and message them, or ask Claude to do it; every message is shown to you for approval first.
• Files on your computer: save results to a folder, fill forms from documents, upload files to web forms. Only the folders you allow, with your approval.
• A separate chat for each tab, chat history, per-site permissions, 12 languages.

FREE AND PRO: The side panel agent and files are free, with no limits. Tasks from your server and server sessions need a paid Errand Pro license key (Settings → License).

IMPORTANT: Errand needs a small local bridge and Claude Code installed and logged in on your computer. Setup (macOS, Linux): https://aientegre.com/en/errand. Errand runs the official claude command on your computer; it does not read or store any credentials. It sends nothing to us.

Made by aientegre. Not affiliated with or endorsed by Anthropic; Claude is a trademark of Anthropic.

**Other languages:** Türkçe and the 10 other store languages are in `LISTING-i18n.md`.

## Privacy practices tab

**Single purpose:** Lets the user's own Claude Code (running on their computer, optionally directed from their own server) operate the user's browser tabs on request, from a side panel.

**Permission justifications:**
- `sidePanel`: the chat interface lives in Chrome's side panel.
- `nativeMessaging`: talks to the local bridge that runs the user's Claude Code; the extension has no other way to reach it.
- `debugger`: real mouse clicks, typing, key presses, scrolling and screenshots in the tab Claude is working in (Chrome DevTools Protocol Input and Page domains). Attached only while a task runs on that tab; Chrome shows its debugging bar.
- `tabs`: list, open, switch and navigate the tabs Claude works in; know which tab the user is looking at.
- `tabGroups`: collect the tabs Claude works in into an "Agent" group so the user can see them.
- `scripting`: read the page structure and text, fill form fields and draw the on-page pointer and Stop button.
- `storage`: settings, allowed sites and chat history, stored locally.
- `notifications`: ask for a site permission when the side panel is closed (e.g. a task sent from the user's server).
- `contextMenus`: the two right-click items "Add selection to Errand notes" and "Add this page to Errand notes"; the note is stored locally in the extension.
- `alarms`: wake the background once a minute to reconnect to the local bridge if the connection dropped, so tasks from the user's server keep arriving.
- Host permission `<all_urls>`: the user decides which site Claude works on; every new site needs the user's permission in the default mode. Browser-internal pages and the Web Store are blocked.

**Remote code:** No. All code is in the package.

**Data usage:** The extension itself collects and transmits nothing to the developer. When the user gives Claude a task, the content of the page Claude reads (website content) is passed to the user's own Claude Code on their computer, which sends it to Anthropic under the user's own Anthropic account and terms. Tick "Website content" if the form treats this as handling; certify: not sold, not used for unrelated purposes, not used for creditworthiness.

**Privacy policy:** https://aientegre.com/en/errand/privacy

## After the first (draft) upload
1. Package tab → View public key → put it in `extension/manifest.json` as `key` (one line). The local ID then equals the store Item ID.
2. Add the store Item ID to `EXT_IDS` in `install.sh` (keep the old ID for existing installs), re-run `./install.sh`, update README.
3. Submit for review.
