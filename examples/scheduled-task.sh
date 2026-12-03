#!/usr/bin/env bash
# Example: a browser task your server runs on a schedule, with nobody at the keyboard.
# Claude Code on the server does its own part and hands the browser part to Errand on your computer.
#
# 1. Copy this file to the server, edit PROMPT, make it executable:  chmod +x ~/errand-daily.sh
# 2. Run it once by hand and read the report.
# 3. Schedule it:  crontab -e  ->  0 9 * * 1-5  $HOME/errand-daily.sh
#
# Your computer must be awake with Chrome open, and the site allowed in Errand ("Always on this site"),
# otherwise the task waits for a permission click nobody will make.
set -euo pipefail

# cron starts with a bare PATH; add where `claude` and `node` live on your server
export PATH="$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin:$PATH"

REPORTS="$HOME/errand-reports"
mkdir -p "$REPORTS"
REPORT="$REPORTS/$(date +%Y-%m-%d_%H%M).md"

# Say exactly what may and may not be done. Keep scheduled tasks read-only unless you mean otherwise.
PROMPT='Use the errand tool to open the orders page of my marketplace seller panel in my browser
and list the orders waiting to be shipped: order number, product, quantity, order date.
Read only: do not confirm, cancel, ship or message anything.
If the page asks me to log in again, stop and say so.
Reply with a short summary followed by the list.'

# Only the errand tools: this run can't touch files or run commands on the server.
claude -p --allowedTools mcp__errand "$PROMPT" > "$REPORT" 2>&1 || echo "(claude exited with $?)" >> "$REPORT"

# Optional: send the report somewhere you'll see it (mail, Telegram, a chat webhook...), e.g.
# mail -s "Errand daily report" you@example.com < "$REPORT"
