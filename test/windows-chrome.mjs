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
  // The panel itself: no "not installed" or error box. Nobody is signed in to Claude here, so "sign in to Claude" may show.
  await page.waitForTimeout(8000);
  const banner = await page.evaluate(() => { const b = document.getElementById('host-banner'); return { hidden: b.hidden, kind: b.dataset.kind || '', text: b.textContent.slice(0, 200) }; });
  console.log(JSON.stringify(banner));
  ok = ok && (banner.hidden || banner.kind === 'login');
} finally {
  await ctx.close();
}
console.log(ok ? 'ok   Chromium starts the bridge on Windows' : 'FAIL Chromium did not get the bridge');
process.exit(ok ? 0 : 1);
