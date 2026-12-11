// Errand. Copyright (c) 2026 Serhat Topcu (aientegre). Open source under the GNU AGPL v3: see LICENSE.
// Windows check: a real Chromium finds the bridge through the registry, starts it and gets its answer.
// Needs `npm install playwright` and `npx playwright install chromium`; install.ps1 must have run (with HKCU\Software\Chromium present).
import { chromium } from 'playwright';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const EXT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'extension');
const ID = 'hppflfijmbcajkpdjimalpcmnijhghhh';
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'errand-chrome-'));
const ctx = await chromium.launchPersistentContext(profile, { channel: 'chromium', headless: true, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
let ok = false;
try {
  const page = await ctx.newPage();
  await page.goto(`chrome-extension://${ID}/sidepanel.html`);
  const got = await page.evaluate(() => new Promise((resolve) => {
    const port = chrome.runtime.connectNative('dev.errand.host');
    port.onMessage.addListener((m) => { if (m.type === 'ready') resolve(m); });
    port.onDisconnect.addListener(() => resolve({ error: chrome.runtime.lastError?.message || 'disconnected' }));
    port.postMessage({ type: 'hello' });
    setTimeout(() => resolve({ error: 'no answer in 20 s' }), 20000);
  }));
  console.log(JSON.stringify(got));
  ok = got.type === 'ready' && got.platform === 'win32';
  // The panel itself: no "bridge isn't installed" box.
  await page.waitForTimeout(4000);
  const banner = await page.evaluate(() => ({ hidden: document.getElementById('host-banner').hidden, text: document.getElementById('host-banner').textContent.slice(0, 200) }));
  console.log(JSON.stringify(banner));
  ok = ok && banner.hidden;
} finally {
  await ctx.close();
}
console.log(ok ? 'ok   Chromium starts the bridge on Windows' : 'FAIL Chromium did not get the bridge');
process.exit(ok ? 0 : 1);
