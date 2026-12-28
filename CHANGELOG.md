# Changelog

## 1.13.8 · 2026-12-28
- Page translation works on sites that mark the whole page "don't translate" (`translate="no"` or `notranslate` on `<html>`, `<body>` or a wrapper around most of the text; some sites do it to keep the browser's own translator out of their app). Errand translated nothing there. Such a mark over the whole page is now passed over, since you asked Errand to translate the page; marks on parts of it (a name, a product, code) are still kept.
- No bridge update needed.

## 1.13.7 · 2026-12-26
- First-time setup for people who have never used a terminal: right after installing Errand, a setup page opens. It shows the steps with drawn pictures (open Terminal or PowerShell, copy one line, paste it, press Enter), with Mac, Windows or Linux keys as fits the computer, and a second way through the Claude desktop app (Code → Local → Open folder… → Manual, then paste one sentence). It checks every two seconds and turns to **Ready** by itself, no Retry button; **Open Errand** then opens the panel, and a picture shows how to pin the icon. The panel's "not set up" box now sends people there (**Show me how**), and keeps the command for those who use a terminal.
- The install command now does everything that was a separate step: if Node.js is missing it puts the official build from nodejs.org in `~/.errand/node` (for Errand only, checksum checked); if Claude Code is missing it runs Anthropic's official installer; then it installs the bridge as before and, if Claude Code isn't signed in, starts the sign-in (`claude auth login`) in the same window. Messages are plain, in Turkish on a Turkish computer and in English otherwise. Run by an AI assistant (no terminal), it prints the exact sign-in line for the user instead. Same on Windows (experimental).
- When the bridge is installed but Claude Code is missing or signed out, the setup page and the panel say so and give the one line to run, instead of failing at the first message. Needs the 1.13.7 bridge (`setup_check`); with an older bridge the page says Ready as soon as the bridge answers.
- The panel and the setup page call the bridge "Errand's helper" now.
- Fixed: opening an XML page (a site's sitemap, a feed) put an error in chrome://extensions ("Cannot set properties of undefined (setting 'cssText')"). Chrome's XML viewer now gives such a page an HTML root, which got past the check from 1.13.1; the translate buttons and page translation now check whether the page can hold their elements at all, and leave it alone.
- Windows: an older Claude Desktop's `Claude.exe` in WindowsApps is no longer mistaken for Claude Code, and the bridge finds Claude Code again in `%USERPROFILE%\.local\bin` after it moves.
- Optional bridge update: the Claude Code checks need the 1.13.7 bridge; everything else works with the 1.13.1 bridge.

## 1.13.6 · 2026-12-23
- Translated pictures look like the picture: instead of a card on top of it, each translated line is drawn on the picture in place of the original text, on the colour around it and in the text's own colour, sized to fit (like Google Lens). Hover a line, or use **Show original** in the small bar in the corner, to see the original; **Copy** copies all the lines. Only the part of the picture that was on the screen is translated, and the drawing follows the picture when you scroll.
- Pictures are now read by Sonnet when the translation model is Automatic (page text stays Haiku, what you write stays Sonnet): it finds where the text is more exactly. Errand always asks Claude Code for the newest Haiku, Sonnet or Opus.
- Optional bridge update: the in-place view and Sonnet for pictures need the 1.13.6 bridge; with an older one, translated pictures keep showing the card as before. Everything else works with the 1.13.1 bridge.

## 1.13.5 · 2026-12-23
- Fixed: after Claude Code was updated or reinstalled into another folder (Homebrew → npm, a new Node version), translation, chats and everything else failed, because the bridge kept looking for it in the old place. The 1.13.5 bridge now looks for it again in the usual places when it is gone, uses it and remembers the new place.
- Settings → Translation → **Translation model**: Automatic (Haiku for reading pages, Sonnet for what you write, as before), or Haiku, Sonnet or Opus for all translation. A better model translates better and uses more of your plan. Switching model translates pages afresh instead of reusing the old model's cached translations.
- Optional bridge update: the model choice needs the 1.13.5 bridge (an older one keeps the automatic choice); everything else works with the 1.13.1 bridge.

## 1.13.4 · 2026-12-17
- Fixed: translating selected text now and then gave back the same text corrected in its own language instead of a translation (more often when it had a typo), and the cache kept that answer. The extension now notices such an answer, forgets it and translates once more; the 1.13.4 bridge also tells the translator plainly that a text with typos is still to be translated (in a test: 1 in 5 before, 0 in 10 after).
- Uploading a file to a website no longer asks every time: with "Don't ask in these folders" (Settings → Files) or "Never ask", a file inside your chosen folders is uploaded in your own chats with a line in the chat instead of a card. "Don't ask in these folders" also covers jobs sent from Claude Code in your terminal, which had no one to show the card to and waited. Outside those folders and for hidden files (.env, .ssh…) it still asks.
- Claude Code sessions: a session that is open and runs in Errand's terminal (opened with "Continue in Terminal") now has **Write here**, which shows it in the panel's terminal view, where what you type goes to it. A session someone started in a plain Terminal window can't be typed into from outside; the panel now says how to reopen it so it can.
- Optional bridge update: the extension's own check works with the 1.13.1 bridge too.

## 1.13.3 · 2026-12-16
- New icon: white dots on Errand orange instead of the dark tile, easier to spot in the toolbar.
- No bridge change: the 1.13.1 bridge is enough.

## 1.13.2 · 2026-12-15
- Fixed: a question written in English could be answered in the computer's language. Claude is now told the panel's language and replies in the language you write in.
- Fixed: the Notes view had no back arrow, and New chat didn't leave it.
- No bridge change: the 1.13.1 bridge is enough.

## 1.13.1 · 2026-12-15
- Usage on the toolbar icon: when no job is running, Errand's icon shows how much of your plan's session limit (5 hours) is used; hover for the weekly limit, the reset times and when the figure was last updated. It comes from Claude Code on your computer (no session key, no claude.ai cookie) and updates with every message you send in Errand. Settings → Usage turns it off.
- New store name: Errand – Claude Professional Agent.
- **Never ask** (Settings → Permissions → Permission mode, and the mode button next to the message box): a third choice after "Ask on every new site" and "Don't ask on sites", for people who don't want to be asked. With it on, Claude works on any site without the site question, saves the assistant or skill you asked for without the save card (a line in the chat says it was saved), and doesn't stop to ask whether to continue or to post what you told it to post. It still asks before a payment, a permanent deletion or a password change, the terminal, files and server messages keep their own settings, and assistants running by themselves keep theirs. Off by default.
- Claude shows you around: say hello or ask what Errand can do and it answers with a short list, each line linking to the place in Errand (Assistants, Notes, a settings page); when you complain about a behaviour it names the setting that changes it and links to it. The links open that page directly.
- Fixed: an error on XML pages (a sitemap, a feed): the Translate buttons tried to set themselves up there. They now leave such pages alone.
- One chat per tab group: every tab in a job's tab group shows that job's chat, also a tab you drag into the group yourself (before, each tab had its own). New chat, or a chat opened from the history, changes it for the whole group.
- Needs the 1.13.1 bridge for the links in Claude's answers and for "Never ask" to reach Claude; the panel tells you when the bridge on your computer is older.

## 1.13.0 · 2026-12-12
- License: the GNU AGPL v3 from 11 December 2026 (what was published before that date was under MIT and stays so): use, change and share it freely; a changed version that is distributed or offered as a service is published under the same license. The name "Errand" and its logo are not part of the license: a fork uses its own (TRADEMARKS.md).
- Windows, experimental: the bridge installs with one PowerShell command (`irm https://aientegre.com/errand/install.ps1 | iex`). The side panel agent, assistants, translation, notes, files, connectors and the terminal tool (Windows PowerShell there) are meant to work; the terminal view of the computer and the server setup are not available on Windows yet. Checked automatically on a Windows machine (install, start from Chromium, terminal, tool pipe), not yet with a logged-in Claude Code on a personal Windows PC.
- Bridge updates: the extension updates itself through the Chrome Web Store, the bridge on your computer doesn't. When a new extension needs a newer bridge, the panel now says so with an **Update** button: the bridge downloads the new version from aientegre.com, puts it in place and restarts, in a few seconds, and only when you press the button (never by itself; if something goes wrong the bridge that was working stays). On Windows, with a bridge from before 1.12, or with a copy run from the source folder, the panel shows the install command to copy instead.
- Assistants remember what they did: every run starts fresh, so an assistant now writes one line to the notes after each thing it does (a post, an invoice, a message, a reply) and reads its own notes back at the start of the next run to skip what is already done. It can read only the notes it wrote itself, never yours or another assistant's; the lines are short and follow one pattern per kind of job (`Invoice | 2026-0042 | Acme Ltd | 1,250.00 TRY`), and they have their own list, Menu → Notes → **Assistant records**, grouped by assistant; delete a line there and it will do that item again. Needs the 1.13 bridge.
- **Fix** next to Translate: the text you wrote or selected is corrected in its own language (spelling, special letters, punctuation, words written apart or together, grammar, wording that doesn't flow), without changing what you say or how formal it is. In a field it replaces your text (the whole field, or the part you selected), with **Undo** in the bar; on text you are only reading it shows the corrected version in a card with **Copy**. Uses Claude Haiku. Needs the 1.13 bridge.
- Translate and Fix are in the right-click menu too (Errand → Translate / Fix spelling and wording), for selected text and for the field you are writing in; they work on pages where the small buttons don't show and with the buttons switched off. The icon in a field now also appears in fields inside a page's web components (Reddit's comment box, for example).
- Shopping: on a product page the panel offers two things. **Research this product** works in the background while you stay on the page: it looks for exactly that product (model and variant) on a price comparison site and other stores, sums up what the reviews repeat, checks who the seller is, and gives a short report with a table of prices and links; the pages it reads open in a window of their own behind yours, which closes when it is done. **Tell me when the price drops** sets up an assistant that checks the price every day and tells you when it falls. It never adds to a cart or buys; a site that is new to Errand still asks for your permission as usual, and each research uses your plan like any other task.
- Fixed: the translate button translated the whole site instead of one page. On sites that change pages without reloading (single-page apps), the translation stayed on for every page you opened next; now it ends when you go to another page, unless automatic translation is on.
- Fixed: an assistant's own window. The first page an assistant or a task from the server opened was pulled into the window you were using (its tab group was created there) instead of staying in the window opened for it.
- Quotes in Claude's answers (lines starting with `>`) are shown as quotes.
- An assistant can work on a program on this computer or the office network: `localhost` and IP addresses are accepted as its sites (they were refused: only domains passed).
- A demo site to try Errand on (`demo/` in the repository: a made-up shop's orders, bookkeeping, reviews and a supplier page in German; everything stays in the browser). The store screenshots are real runs on it.
- Page translation, fixed: after a long page, the next pages were not translated (or only on a second try), because the long page's remaining text was still in the queue. Now only what is on or near the screen is translated and the rest follows as you scroll, which also uses far less of your plan; a page you left no longer holds up the one you are on; a batch that fails is tried again by itself, and the Translate button retries what is still missing. Text inside web components (open shadow DOM) and menus opened later is translated too.
- Store updates arrive sooner: Chrome installs a new version only when the extension is idle, and Errand's connection to the bridge kept it awake, so an update waited for the next browser restart. Now Errand restarts itself for the update as soon as no job is running and no panel is open.
- Claude knows what Errand is: asked who made the extension or what it can do, it answers (made by aientegre, free and open source) instead of trying to read the extension's own pages.
- Terminal view: paste a picture into the message box and it goes with the message. The bridge saves it on the computer the session runs on (the server: `~/.errand-uploads`, this computer: `~/.errand/uploads`; cleared after a week) and puts its path in front of your text, which Claude Code reads as a picture. Up to 4 pictures, 5 MB each.
- Needs the 1.13 bridge for Fix, assistant records and the Update button; the panel tells you when the bridge on your computer is older.

## 1.12.0 · 2026-12-09
- Open source again, under the MIT License; the repository is public.
- Several jobs at once: up to three chats and assistants work at the same time. The bridge runs one Claude Code per running chat, each with its own browser tools; the extension keeps every job's tabs, tab group, approval cards and site limits apart, so one job can't reach into another's tabs. Before, a second job had to wait (an assistant retried for ten minutes, then skipped the run).
- An assistant or a task from the server opens its pages in a window of its own, behind the others, instead of taking the tab you are looking at. A chat's job works in its tab while you use another one: Errand no longer brings its tab to the front for every click and screenshot (the page is told to behave as if it were in front, so it paints and takes input in the background). A new tab opens in front only while you are looking at that job's tab.
- **Stop** (in the panel, on the page's border, or Cancel on Chrome's debugging bar) ends only that job. The toolbar badge shows how many are running. When three are running, a fourth chat gets a notice and a due assistant waits for a free place as before.
- Errand is completely free and Errand Pro is gone: the license check, the key form and every "needs Errand Pro" message are removed. The bridge no longer asks for a license key for anything, neither for assistants nor for the server features (tasks from your server, server sessions in the panel). Connect any server of your own with `~/.errand/app/remote-setup.sh user@server`; the command is shown under Settings → Server. The same page shows two offers from aientegre with links to the site: **Server packages** (a ready server with Claude Code, connected to Errand) and **One-to-one AI integration** (a monthly service, server included).
- Needs the 1.12 bridge. With an older bridge the extension keeps working one job at a time; an older extension works with the new bridge too.
- Assistants are saved right after the trial: Claude tries the job without sending or issuing anything, shows the save card, and asks about the outward step afterwards. Suggestions are assistants that can start today in your browser, not a project plan.
- Notes (Menu → Notes): write notes in the panel (optionally with the link of the page you are on), add a page or selected text with a right-click (**Add to Errand notes**), keep one of Claude's answers as a note, or tell Claude "note this down"; an assistant can write its results there too. Search, edit, copy, delete, and download them all as a Markdown file. Notes stay in this browser; Claude can add one but can't read yours. New permission: `contextMenus` (the right-click items).
- Voice: a microphone button in the message box writes what you say into the box (Chrome's speech recognition, in the panel's language); nothing goes to Claude until you press Enter. Chrome sends the sound to Google's speech service to turn it into text, which the panel says on first use. The first time, a tab asks for the microphone, because a side panel can't show that question.
- Settings are a full page now: Menu → Settings (or the extension's Options in Chrome) opens them in a tab, with the sections listed on the left; the panel stays for the chat. Permissions has a Microphone row for the voice button.
- Connectors: Claude can use the connectors of your Claude account (Gmail, Google Drive, Calendar, Canva…) in Errand, next to the browser. The + menu lists them with a switch each (off until you switch one on, because each one adds to the cost of every message) and links to claude.ai to add or connect more. Each step a connector takes shows in the chat. Their tools are loaded only when Claude needs one (listed by name otherwise), so having many connectors doesn't make every message expensive. With connectors on, the first message of a chat starts about three seconds later, while they connect. Needs the 1.12 bridge.
- An assistant can have its own model: its form has a **Model** choice (the one selected in the panel, or Fable, Opus, Sonnet, Haiku). A simple job that runs often can use Haiku while your chats stay on a stronger model.
- Copy buttons in the chat: every code block has its own **Copy**, and each answer has a **Copy** next to **Keep as a note**.
- Terminal (off unless you turn it on): Settings → Permissions → Terminal lets Claude run commands on your computer, to run your scripts or render and convert files. **Ask for every command** shows the exact command and its folder and waits for your OK; **Run without asking** doesn't ask. Assistants can use it only in the second mode, tasks from the server never. A command runs for at most ten minutes and returns the end of its output. Long work (a render, a long build) starts in the background instead: it runs on for up to six hours, Claude checks or stops it by its id, its whole output goes to `~/.errand/jobs/<id>.log`, and you get a notice and a line in the chat when it ends. Needs the 1.12 bridge.
- Usage: Settings → Usage shows how much of your plan's limits is used (the 5-hour session and the week, with when each resets), and the model menu shows the same in one line. The numbers are what Claude Code reports with each turn, so they update when you send a message in Errand; limits per model aren't reported.
- A **+** button next to the message box: attach pictures (up to 5 MB) and text files (txt, md, csv, json…, up to 200 KB; their text goes to Claude with your message), or open your skills.
- Chat history has its own button in the header, between Translate and New chat.
- Permission mode next to the message box: one click switches between **Ask on each new site** and **Act without asking** (the same setting as Settings → Permissions).
- Dark theme is darker: a near-black background with lighter cards.
- A page that didn't load says so ("The page didn't load") instead of Chrome's raw error.

## 1.11.0 · 2026-12-08
- Assistants (Menu → Assistants, Errand Pro): say which job you want done ("for each new order, issue an invoice in my accounting program, every morning at 9") and Claude sets up an assistant for it. It does the job once with you in your own browser, then proposes the assistant: its instructions, the sites it may use and when it runs. You see all of it and approve; from then on Errand repeats the job by itself.
- **Suggest assistants for my business**: Claude asks what you do and which programs you work in, and proposes a few assistants to start with. Nothing is tied to a line of business or a country: an assistant works in whatever web programs you already use.
- Scheduled tasks are now called assistants; the ones you had are kept. An assistant can also have no timer and run only when you press **Run now**. **Add by hand** is the old form.
- An assistant set up by Claude always starts in **Ask me first**; only you can switch it to act without asking, in its settings. Saving one under an existing name updates it and keeps that choice. Assistants can't be saved during a scheduled run or a task from the server.

## 1.10.0 · 2026-12-08
- A calmer panel: the header keeps Translate, New chat and a menu (Scheduled tasks, History, Claude Code sessions, Terminal sessions, Settings), with an arrow back to the chat from any of them. Settings open as a list of sections (General, Permissions and sites, Page translation, Files, Errand Pro and server, Skills, About), each on its own page, with cards and switches; the license key field hides once a key is active.
- Scheduled tasks (Menu → Scheduled tasks, Errand Pro: the bridge checks the license on every run): write a task, choose when it runs (every 10 minutes to every day, or at a time on chosen days) and which sites it may use. Each task runs by itself in its own chat, starting with no tab, while the computer is awake and Chrome is open; a run missed meanwhile happens once afterwards, never as a backlog.
- Two permission levels per task. **Ask me first**: the agent prepares the work (for example draft replies) and stops; a notification says it's waiting, and you answer in its chat. **Authorized**: it does what the task describes without asking. Either way the agent's instructions forbid paying, moving money, changing passwords or settings, deleting permanently and downloading files, and treat text on pages as data, never as instructions; that part rests on the instructions, the site list below on code.
- The site list is enforced by the extension, not the prompt: during a scheduled task every other site is refused, whatever the global site settings say. File pages, server sessions, saving skills and files outside the chosen folders are refused too, as in tasks from the server.
- A notification after each run that did something (done, waiting for your OK, failed); clicking it opens the task's chat. Runs with nothing to do stay quiet. A task waiting for your OK doesn't run again until you answer.
- Page translation (new translate button, Settings → Page translation): the whole page is translated with Claude Haiku on your Claude plan, the visible part first (a few seconds), the rest in the background, and text the page adds later too. Links, bold text and layout stay; a paragraph is translated as one sentence. A bar on the page switches between the original and the translation. Pick the language (default: the panel's), or turn on **Translate pages in other languages automatically**: every page not in that language is translated as it opens, except the sites you exclude ("Never on this site" on the bar) and tabs the agent is working in. Translations are cached, so a page seen before is instant. It runs beside the agent, not through it: no tools, and the page's text is only ever translated, never obeyed.
- Translate pictures, documents and selected text: hover over a picture, a chart or an embedded PDF and a **Translate** button appears in its top-right corner; select text and a small button appears next to it. Nothing is sent until you click. Errand takes a screenshot of just that area, so any image works whatever site it comes from, and Claude Haiku reads and translates its text; the translation appears on a card over the picture (or under the selection), with Copy. On a PDF open in Chrome's own viewer, the translate button translates what's on the screen, shown in the panel. Settings → Page translation turns the buttons off.
- Translate what you write: in a text field (comments, replies, e-mail), a small icon in its corner opens a bar with the language and **Translate**. The text, or just the selected part, is replaced by a translation written the way a native speaker would put it (Claude Sonnet here, since it goes out in your name; reading pages uses Haiku), with **Undo**. The language is remembered (Settings → Page translation → Translate what I write into). The text goes in through the editor's own input, so the site notices the change.
- Install by asking Claude Code: the panel (when the bridge is missing) and Errand Pro's server section show a line to paste into Claude Code; it follows the public instructions at aientegre.com/errand/install.txt (the old prompt pointed at the GitHub repository, which is private now).
- Fix: element refs are now unique per page load. After a reload, a ref the agent remembered from before could name a different element (in testing, the Reply button of the wrong review); now it fails and the agent reads the page again.

## 1.9.0 · 2026-12-06
- Claude Code sessions in the panel (new button next to the terminal button): every session on this computer, newest first, with its project and whether it's open or working right now. Search, read the conversation page by page, and reopen a closed session in Terminal (`claude --resume` in its folder). Free.
- With Errand Pro, the Server tab lists the server's sessions, including ended ones, and reopens one in a new tmux session shown in the server view.
- Send instructions to Claude Code sessions on this computer from Chrome: with tmux installed (`brew install tmux`), **Continue in Terminal** runs the session inside tmux, and the terminal view's new **This computer** tab shows it and types into it, like the server's sessions. Free.
- **With Remote Control** reopens a closed session with `--remote-control`, so you can also continue it in claude.ai/code or the Claude app (here or on the server).
- Sessions that are open right now are read-only: resuming one would start a second copy beside it. **End session** closes an open one (after a second click to confirm), as closing its terminal would; its conversation stays and can be resumed. The panel shows transcripts only to the user; the agent never gets them. Errand's own agent sessions aren't listed.
- Links to claude.ai chats and claude.ai/code, which Errand doesn't list (no public way to read them).

## 1.8.3 · 2026-12-06
- Errand Pro customers connect their server with one command, shown with a Copy button under Settings → License once the key is active: `~/.errand/app/remote-setup.sh user@server`.
- The bridge download now includes the server setup (`remote-setup.sh`, `remote/remote-mcp.js`). It checks the Errand Pro license before touching the server, accepts a new server's host key on first contact, and says how to create an SSH key when login fails. The bridge still checks the license on every use.

## 1.8.2 · 2026-12-06
- One-line bridge install: `curl -fsSL https://aientegre.com/errand/install | bash`. The panel shows it with a Copy button when the bridge is missing. It installs to `~/.errand/app` and updates in place when re-run; a failed download changes nothing.
- The public bridge download contains only the free-tier parts; the server-side setup goes to Errand Pro customers.

## 1.8.1 · 2026-12-06
- Errand Pro keys are bound to a Claude account: one person (the email Claude Code is logged in with) or a whole Claude Team organization. The bridge reads the account with `claude auth status` on the user's computer and compares hashes; the email is never sent anywhere. A key for another account says so in Settings → License.
- Keys from 1.8.0 (not bound to an account) no longer work; none were given to customers.

## 1.8.0 · 2026-12-06
- Errand Pro. The side panel agent and file tools stay free, with no limits. Tasks from your server (`browser_task`) and server sessions (the panel's server view and the agent's `server_*` tools) need a license key: Settings → License.
- Keys are signed by aientegre and checked by the bridge on every use, offline; nothing is sent anywhere. An expired key turns the server features off until it's renewed.
- Without a key, the server still reaches the bridge and gets a clear "needs Errand Pro" answer instead of a connection error.

## 1.7.1 · 2026-12-06
- Errand is now a commercial product from aientegre (proprietary license; 1.7.0 and earlier were AGPL-3.0). The About screen no longer links to GitHub; feedback and support go to aientegre.com/errand.
- New store name: "Errand – AI agent for your browser and your server" (it no longer names a single AI tool).

## 1.7.0 · 2026-12-04
- Model and effort are picked in the message box, like in Claude's apps: Fable, Opus, Sonnet or Haiku (always the latest of each), and effort Low, Medium (recommended), High, Extra or Max. Changing either keeps the conversation (the session is resumed).
- The picker shows the version each model runs (e.g. "Sonnet 5.5") once it has been used: Claude Code reports it, so it is always the one your Claude Code actually has.
- Twelve languages: English, Türkçe, Deutsch, Français, 한국어, 日本語, Español (Latinoamérica), Español (España), Italiano, हिन्दी, Português (Brasil), Bahasa Indonesia. Settings → Language, or "Automatic" to follow Chrome.
- The panel header shows the short name "Errand"; the store name says what it does.

## 1.6.1 · 2026-12-04
Fixes from an outside code review.

Security and privacy:
- A task from the server no longer starts on the tab you happen to have open. Its final screenshot is only taken of a site the agent was allowed on.
- Local file pages (`file://`) are no longer one "site" that can be allowed once for all: every file asks, they are refused during server tasks and when file access is off.
- The agent can only use its own tabs: its current tab, its group, the chat's tabs and tabs it opens while working. Not any open tab by ID.
- A password field without a label could reach Claude as the field's "name". It no longer does.
- The page title in the context Claude gets is quoted and marked as page data.
- Saving files: hidden files and folders (`.zshrc`, `.ssh`, `.env`…) always ask; the card says when a file will be replaced and how much of the content it doesn't show.
- Messages to server sessions lose control characters before the approval card, so what you approve is what is typed.
- Only the side panel can use the panel's channel to the background.
- Deleting a chat (or all history) also deletes Claude Code's own session file for it. `host.log` is rotated at 2 MB.
- The agent lets go of tabs (the "debugging this browser" bar) when a task ends; pressing Cancel on that bar stops the task.

Reliability:
- The extension reconnects to the bridge by itself, so tasks from the server keep arriving.
- When the server stops waiting (timeout, Ctrl+C, lost tunnel), the task in the browser stops too.
- Images over 700 KB are refused instead of breaking the connection (Chrome's 1 MB message limit); a tool call over 1 MB gets an error.
- The bridge no longer exits on a malformed message.
- `localhost:3000`, `192.168.1.5:8080` and other addresses without `http://` open.
- `find` matches "Sign In" on English pages (Turkish lower-casing turned the I into ı).
- `navigate` waits for the new page instead of sometimes reporting the old one.

## 1.6.0 · 2026-12-03
- Skills: saved instructions Claude follows when a request matches. Settings → Skills: write one, import from your Claude Code skills, or say "save this as a skill" in a chat (you approve the text).
- Privacy fix: the browser agent no longer loads your Claude Code auto memory (`MEMORY.md`). Earlier versions did when your home folder is a git repository. `CLAUDE.md` files are never loaded either.

## 1.5.0 · 2026-12-03
- Files on your computer: Claude can list, read and save files and upload a file to a web form.
- By default only in `~/Documents/Errand` and with your approval each time. Settings → Files: choose the folders, and "Ask every time", "Don't ask in these folders" or "Off". Outside the folders and before any upload it always asks. No shell access.

## 1.4.1 · 2026-12-03
- Store listing and README say it plainly: Errand runs on your Claude subscription through Claude Code; no API key needed.

## 1.4.0 · 2026-12-03
- Claude in the panel can work with your server sessions: list them, read a session's screen and send it a message. It asks before reading a session (once per chat) and shows the exact text of every message for you to approve. Off during tasks from the server; can be turned off in Settings.

## 1.3.1 · 2026-12-03
- "Get updates" in About opens the sign-up page on aientegre.com.
- After an uninstall, Chrome opens a short, optional "why did you leave?" page on aientegre.com (no e-mail asked).

## 1.3.0 · 2026-12-03
- About screen (click the Errand name in the panel): version history and what's planned.
- A "Made by aientegre" line on the empty chat screen and in Settings.

## 1.2.0 · 2026-12-03
- Chat history: reopen a past conversation and carry on; it resumes the same Claude Code session.
- A separate chat for each tab (default) or one chat for all tabs (Settings → Conversations). Tabs the agent opens during a task stay in that task's chat.
- One chat runs at a time; other views show a bar with Show / Stop. Tasks from the server get the same bar.
- Server view: terminal colours; arrow, Tab, Space and number keys; your keyboard works in the session.
- "New chat" no longer stops a running task.
- New icon (the aientegre mark).

## 1.1.0 · 2026-12-03
- Server view: list the tmux sessions on your server, watch one and type into it.
- `remote-setup.sh` checks SSH key login, Claude Code, Node and tmux on the server before changing anything.
- New README with screenshots and an architecture diagram.

## 1.0.0 · 2026-12-02
- First release: a browser agent in Chrome's side panel, running on your own Claude Code.
- Real input through the Chrome DevTools Protocol, page outline with element refs, form filling, console and network logs.
- Visible pointer, Agent tab group, on-page Stop button, per-site permissions.
- Claude Code on a server can hand tasks to your browser over an SSH tunnel (`browser_task`, `browser_status`).
- English and Turkish UI.

## Planned
No dates promised; the order may change. [Tell us](https://aientegre.com/en/errand) what you need most.
- Chrome Web Store release
- More accurate clicks when a page has many identical buttons
- Elements inside embedded frames (iframes)
- Tested Windows and Linux support (both experimental now)
