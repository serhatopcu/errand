# Chrome Web Store: what to paste where

Package: `./store/build.sh` → `store/errand-<version>.zip` (the manifest `key` is removed; the store assigns its own ID).

## Store listing tab

**Name** (from the manifest): Errand – AI agent for your browser and your server (TR: Errand – tarayıcın ve sunucun için yapay zekâ ajanı). Toolbar short name: Errand.
**Summary** (from the manifest `extDescription`, ≤132 chars; the store reads it from `_locales`).
**Category:** Developer Tools · **Language:** English. The extension also ships Türkçe, Deutsch, Français, 한국어, 日本語, Español (419 and ES), Italiano, हिन्दी, Português (Brasil) and Bahasa Indonesia via `_locales`; the store shows the localized name and summary automatically. The detailed description is pasted per language: see `LISTING-i18n.md`
**Store icon:** `store/errand-store-icon-128x128.png` · **Screenshots:** `store/errand-screenshot-1..5-1280x800.png` (real runs on the demo site in `demo/`: 1 a question about the orders page, 2 setting up an assistant, 3 the assistant after its run with the invoices issued, 4 draft replies to reviews, 5 a German supplier page translated, with an inquiry written in German; the page and the panel are captured at the same moment and put side by side. The store takes five; `errand-screenshot-6-settings-1280x800.png` is a spare: the settings page) · **Small promo tile:** `store/errand-promo-small-440x280.png` · **Marquee:** `store/errand-promo-marquee-1400x560.png` (designs: the "Errand — Chrome Web Store" canvas)
**Homepage:** https://aientegre.com/en/errand · **Support:** https://aientegre.com/en/errand

**Description (English):**

Errand lets Claude Code use your real Chrome: the tabs you are already logged in to. Free and open source; all you need is your Claude subscription.

• Side panel agent. Give Claude a task; it reads the page, clicks, types and reports back. A visible pointer shows every action and an on-page Stop button ends the task.
• Assistants. Describe a job in one sentence ("for each new order, issue an invoice in my accounting program, every morning at 9"). Claude does it once with you, then saves it as an assistant that runs on a schedule, only on the sites you list. Each assistant can use its own model.
• Several jobs at once. Up to three chats and assistants work at the same time, in background tabs, while you keep using your browser.
• Page translation. Whole pages, text inside pictures and PDFs, and what you write in a text field.
• Skills. Show Claude once how you do something on a site and save it as a skill; it follows those steps from then on.
• Notes. Right-click a page or selected text, or tell Claude "note this down".
• Voice. Speak your task instead of typing it.
• Connectors. Use the connectors of your Claude account (Gmail, Google Drive, Calendar, Canva and others) next to the browser. Each one is off until you switch it on.
• Files and terminal. Save results to a folder, fill forms from documents, upload files to web forms, in the folders you allow. If you turn it on, Claude can also run commands on your computer, with your approval.
• Your server. Claude Code running on your own server can hand a task to your browser over an SSH tunnel; watch and message your server's Claude Code sessions from the panel.
• Claude usage. The toolbar icon shows how much of your plan's session limit is used; the panel adds the weekly limit and when each one resets. No session key and no claude.ai cookie: the figures come from Claude Code on your computer.
• Also: chat history, a separate chat for each tab, per-site permissions, 12 languages.

FREE AND OPEN SOURCE: Every feature is free, with no limits. GNU AGPL v3 license: https://github.com/serhatopcu/errand

IMPORTANT: Errand needs a small local bridge and Claude Code installed and logged in on your computer. Setup (macOS, Linux): https://aientegre.com/en/errand. Errand runs the official claude command on your computer; it does not read or store any credentials. It sends nothing to us. The voice button uses Chrome's speech recognition, which sends the sound to Google.

Made by aientegre. Not affiliated with or endorsed by Anthropic; Claude is a trademark of Anthropic.

**Other languages:** Türkçe and the 10 other store languages are in `LISTING-i18n.md`.

## Privacy practices tab

**Single purpose:** Lets the user's own Claude Code (running on their computer, optionally directed from their own server) operate the user's browser tabs on request, from a side panel: one-off tasks, saved assistants that repeat a task, and helpers around that work (page translation, notes, voice input).

**Permission justifications:**
- `sidePanel`: the chat interface lives in Chrome's side panel.
- `nativeMessaging`: talks to the local bridge that runs the user's Claude Code; the extension has no other way to reach it.
- `debugger`: real mouse clicks, typing, key presses, scrolling and screenshots in the tab Claude is working in (Chrome DevTools Protocol Input and Page domains). Attached only while a task runs on that tab; Chrome shows its debugging bar.
- `tabs`: list, open, switch and navigate the tabs Claude works in; know which tab the user is looking at.
- `tabGroups`: collect the tabs Claude works in into an "Agent" group so the user can see them.
- `scripting`: read the page structure and text, fill form fields and draw the on-page pointer and Stop button.
- `storage`: settings, allowed sites and chat history, stored locally.
- `notifications`: ask for a site permission when the side panel is closed (e.g. a task sent from the user's server), and tell the user when an assistant or a background command has finished.
- `contextMenus`: the two right-click items "Add selection to Errand notes" and "Add this page to Errand notes"; the note is stored locally in the extension.
- `alarms`: start the user's assistants at the times they chose, and wake the background once a minute to reconnect to the local bridge if the connection dropped.
- Host permission `<all_urls>`: the user decides which site Claude works on; every new site needs the user's permission in the default mode. Browser-internal pages and the Web Store are blocked.

**Remote code:** No. All code is in the package.

**Data usage:** The extension itself collects and transmits nothing to the developer. When the user gives Claude a task, the content of the page Claude reads (website content) is passed to the user's own Claude Code on their computer, which sends it to Anthropic under the user's own Anthropic account and terms. The voice button (optional) uses Chrome's own speech recognition, which sends the recorded sound to Google's speech service; the extension does not record or keep audio. Notes, settings, chat history and assistants are stored locally in the browser. Connectors and the optional terminal run inside the user's own Claude Code or on the user's computer; nothing goes to the developer. Tick "Website content" if the form treats this as handling; certify: not sold, not used for unrelated purposes, not used for creditworthiness.

**Privacy policy:** https://aientegre.com/en/errand/privacy

## After the first (draft) upload
1. Package tab → View public key → put it in `extension/manifest.json` as `key` (one line). The local ID then equals the store Item ID.
2. Add the store Item ID to `EXT_IDS` in `install.sh` (keep the old ID for existing installs), re-run `./install.sh`, update README.
3. Submit for review.
