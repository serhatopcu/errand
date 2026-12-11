// Errand. Copyright (c) 2026 Serhat Topcu (aientegre). Open source under the GNU AGPL v3: see LICENSE.
// Asks for the microphone once. The side panel can't show Chrome's permission question, a tab can; the answer
// then holds for the whole extension, the panel's voice button included.
import { t, setLanguage } from './i18n.js';

await setLanguage((await chrome.storage.local.get('settings')).settings?.language || 'auto');
const $ = (id) => document.getElementById(id);
$('title').textContent = t('micTitle');
$('body').textContent = t('micAsk');
$('note').textContent = t('voiceNote');
try {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  for (const track of stream.getTracks()) track.stop(); // only the permission was needed
  $('body').textContent = t('micGranted');
  setTimeout(() => window.close(), 2500);
} catch (e) {
  $('body').textContent = t(e.name === 'NotFoundError' ? 'voiceNoMic' : 'micDenied');
}
