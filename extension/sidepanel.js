// Errand. Copyright (c) 2026 Serhat Topcu (aientegre). Open source under the GNU AGPL v3: see LICENSE.
// Side panel: chat view. All state lives in the background; the panel only renders.
const $ = (id) => document.getElementById(id);
import { t, setLanguage, language, locale, LANGUAGES } from './i18n.js';
import { getNotes, addNote, updateNote, deleteNote, NOTE_MAX } from './notes.js';

const langPref = (await chrome.storage.local.get('settings')).settings?.language || 'auto';
await setLanguage(langPref);

for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
for (const el of document.querySelectorAll('[data-i18n-title]')) { el.title = t(el.dataset.i18nTitle); el.setAttribute('aria-label', el.title); }
for (const el of document.querySelectorAll('[data-i18n-placeholder]')) el.placeholder = t(el.dataset.i18nPlaceholder);
document.documentElement.lang = locale();
const log = $('log');
// Opened as the options page (a whole tab): only the settings, with their sections always listed on the left.
const FULL = new URLSearchParams(location.search).has('full');
document.body.classList.toggle('full', FULL);
const input = $('input');
// Claude Code aliases: each always means the latest model of that family.
const MODELS = [['fable', 'Fable', 'modelFableDesc'], ['opus', 'Opus', 'modelOpusDesc'], ['sonnet', 'Sonnet', 'modelSonnetDesc'], ['haiku', 'Haiku', 'modelHaikuDesc']];
const EFFORTS = [['low', 'effortLow'], ['medium', 'effortMedium'], ['high', 'effortHigh'], ['xhigh', 'effortXhigh'], ['max', 'effortMax']];

let port;
let events = [];
let convId = null; // the conversation this panel shows
let runs = []; // [{ convId, remote }]: the conversations Claude is working on (several can run at once)
let busy = false; // Claude is working on *this* conversation
let history = [];
let myWindowId = null;
let viewTabId = null;
let settings = { model: 'sonnet', effort: 'medium', mode: 'ask', allowedSites: [], chatScope: 'tab' };
let hostState = { status: 'connecting', error: '' };
let usage = null; // { windows: { five_hour: { used, resetsAt }, … }, at }: the plan's limits as last reported
let attachments = []; // pictures { mediaType, data, url } and text files { name, text }
const nodes = []; // events[i] -> DOM node

// ---------------------------------------------------------------- connection
async function connect() {
  port = chrome.runtime.connect({ name: 'panel' });
  port.onMessage.addListener(onMessage);
  port.onDisconnect.addListener(() => setTimeout(connect, 500)); // reconnect if the service worker restarted
  await sendView();
}
function post(msg) { port.postMessage(msg); }
// Tell the background which tab this panel is showing; it answers with that tab's conversation.
async function sendView() {
  if (myWindowId == null) myWindowId = (await chrome.windows.getCurrent()).id;
  const [tab] = await chrome.tabs.query({ active: true, windowId: myWindowId });
  viewTabId = tab?.id ?? null;
  post({ type: 'view', tabId: viewTabId });
  shopChips();
}
chrome.tabs.onActivated.addListener((info) => { if (info.windowId === myWindowId) sendView(); });

function onMessage(m) {
  switch (m.op) {
    case 'init':
      convId = m.convId; events = m.events; runs = m.runs || []; settings = m.settings; hostState = m.host; history = m.history;
      renderAll(); renderSettings(); renderHost(); renderLicense(); renderBusy(); renderHistory();
      break;
    case 'push': case 'update':
      if (m.convId !== convId) break;
      events[m.idx] = m.ev; renderEvent(m.idx); scrollDown();
      break;
    case 'runs':
      runs = m.runs || []; renderBusy(); renderHistory();
      break;
    case 'history':
      history = m.history; renderHistory();
      break;
    case 'notice':
      $('activity-text').textContent = '';
      showNotice(m.text);
      break;
    case 'activity':
      $('activity-text').textContent = m.text;
      break;
    case 'bridge_update':
      onBridgeUpdate(m);
      break;
    case 'host':
      hostState = m.host; renderHost(); renderLicense(); if (settings) setValues(); if (taskEditing === null) renderTasks();
      break;
    case 'settings':
      if ((m.settings.language || 'auto') !== langPref) location.reload(); // re-render in the new language
      settings = m.settings; renderSettings();
      break;
    case 'tmux': case 'skills': case 'cc':
      tmuxPending.get(m.id)?.(m);
      tmuxPending.delete(m.id);
      break;
    case 'tr_screen':
      trSheet(m);
      break;
    case 'schedules':
      schedules = m.schedules || []; if (taskEditing === null) renderTasks();
      break;
    case 'schedule_result':
      taskWaits.get(m.id)?.(m); taskWaits.delete(m.id);
      break;
    case 'skills_changed':
      if (!$('settings').hidden) loadSkills();
      break;
  }
}

// ---------------------------------------------------------------- rendering
function renderAll() {
  nodes.length = 0;
  log.querySelectorAll(':scope > :not(#empty)').forEach((n) => n.remove());
  events.forEach((_, i) => renderEvent(i));
  $('empty').hidden = events.length > 0;
  scrollDown(true);
}

function renderEvent(i) {
  const ev = events[i];
  $('empty').hidden = true;
  let el = nodes[i];
  if (!el) {
    el = document.createElement('div');
    nodes[i] = el;
    log.appendChild(el);
  }
  switch (ev.kind) {
    case 'user':
      el.className = 'msg-user';
      el.textContent = ev.text;
      if (ev.remote) {
        const tag = document.createElement('span');
        tag.className = 'att';
        tag.textContent = t('fromServer');
        el.prepend(tag);
      }
      if (ev.files?.length) {
        const s = document.createElement('span');
        s.className = 'att';
        s.textContent = ev.files.join(', ');
        el.appendChild(s);
      }
      if (ev.images) {
        const s = document.createElement('span');
        s.className = 'att';
        s.textContent = t('imagesAttached', ev.images);
        el.appendChild(s);
      }
      break;
    case 'assistant':
      el.className = 'msg-assistant';
      el.innerHTML = markdown(ev.text);
      // every code block gets its own Copy button
      for (const pre of el.querySelectorAll('pre')) {
        const code = pre.textContent;
        const c = document.createElement('button');
        c.className = 'pre-copy';
        c.textContent = t('copy');
        c.addEventListener('click', async () => { try { await navigator.clipboard.writeText(code); c.textContent = t('copied'); setTimeout(() => { c.textContent = t('copy'); }, 1500); } catch {} });
        const wrap = document.createElement('div');
        wrap.className = 'pre-wrap';
        pre.replaceWith(wrap);
        wrap.append(pre, c);
      }
      if (ev.text.trim()) {
        // copy the whole answer
        const cp = document.createElement('button');
        cp.className = 'msg-note';
        cp.textContent = t('copy');
        cp.addEventListener('click', async () => { try { await navigator.clipboard.writeText(ev.text); cp.textContent = t('copied'); setTimeout(() => { cp.textContent = t('copy'); }, 1500); } catch {} });
        // keep this answer as a note
        const b = document.createElement('button');
        b.className = 'msg-note';
        b.textContent = t('noteKeep');
        b.addEventListener('click', async () => {
          try { await addNote({ text: ev.text, from: 'chat' }); b.textContent = t('noteAdded'); b.disabled = true; } catch (e) { showNotice(t(e.message === 'full' ? 'noteFull' : 'noteFailed')); }
        });
        const acts = document.createElement('div');
        acts.className = 'msg-acts';
        acts.append(cp, b);
        el.appendChild(acts);
      }
      break;
    case 'tool': {
      el.className = `tool ${ev.status}`;
      el.innerHTML = '<span class="ic"></span><span class="body"></span>';
      const body = el.querySelector('.body');
      body.textContent = ev.label;
      if (ev.detail) {
        const d = document.createElement('span');
        d.className = 'detail';
        d.textContent = ev.detail;
        body.appendChild(d);
      }
      break;
    }
    case 'perm': {
      el.className = `perm ${ev.status === 'pending' ? '' : 'resolved'}`;
      const status = ev.status === 'pending' ? '' : ev.status === 'allowed' ? t('permAllowedSuffix') : t('permDeniedSuffix');
      el.innerHTML = '<strong></strong><div class="what"></div><pre class="perm-body" hidden></pre><div class="btns"></div>';
      const LABELS = { once: 'permOnce', always: 'permAlways', deny: 'permDeny', ...(ev.labels || {}) };
      (ev.buttons || ['once', 'always', 'deny']).forEach((d, i) => {
        const b = document.createElement('button');
        b.dataset.d = d;
        b.textContent = t(LABELS[d]);
        if (i === 0) b.className = 'primary';
        el.querySelector('.btns').appendChild(b);
      });
      el.querySelector('strong').textContent = (ev.title || t('permTitle', ev.domain)) + status;
      el.querySelector('.what').textContent = ev.label;
      if (ev.body) { const pre = el.querySelector('.perm-body'); pre.hidden = false; pre.textContent = ev.body; }
      el.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => post({ type: 'perm', id: ev.id, decision: b.dataset.d })));
      break;
    }
    case 'error':
      el.className = 'error';
      el.textContent = ev.text;
      break;
    case 'info':
      el.className = 'info';
      el.textContent = ev.text;
      break;
  }
}

function renderBusy() {
  busy = !!convId && runs.some((r) => r.convId === convId);
  $('send').hidden = busy;
  $('stop').hidden = !busy;
  $('activity').hidden = !busy;
  if (busy) $('activity-text').textContent = t('activityWorking');
  // Claude is busy with another conversation (another tab, or a task from the server)
  // Shown only when that stops this chat from starting: as many as the bridge allows are already running.
  const other = !busy && runs.length >= (hostState?.parallel || 1) ? runs[0] : null;
  $('elsewhere').hidden = !other;
  if (other) $('elsewhere-text').textContent = runs.length > 1 ? t('elsewhereMany', String(runs.length)) : t(other.remote ? 'elsewhereRemote' : 'elsewhereLocal');
}
let noticeTimer = null;
// info: something to know, not something that went wrong (stays a little longer)
function showNotice(text, info = false) {
  const n = $('notice');
  n.textContent = text;
  n.classList.toggle('info', info);
  n.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { n.hidden = true; }, info ? 9000 : 5000);
}

// Windows (experimental) installs with PowerShell.
const IS_WIN = /win/i.test(navigator.userAgentData?.platform || navigator.platform || '');
const INSTALL_CMD = IS_WIN ? 'irm https://aientegre.com/errand/install.ps1 | iex' : 'curl -fsSL https://aientegre.com/errand/install | bash';
// The bridge on this computer is older than this extension needs: one click when it can update itself, the install
// command otherwise (Windows, a bridge from before 1.12, a copy run from a checkout).
let bridgeLater = false; // "Later": hidden until the panel is opened again
let bridgeBusy = false;
function renderBridgeUpdate(b) {
  b.hidden = false;
  const auto = !!hostState.canUpdate;
  b.innerHTML = '<strong></strong><br><span class="body"></span>'
    + (auto ? '' : '<div class="install-cmd"><code></code><button class="copy"></button></div>')
    + '<div class="bridge-actions">' + (auto ? '<button id="bridge-update"></button>' : '') + '<button id="bridge-later" class="plain"></button></div>';
  b.querySelector('strong').textContent = t('bridgeUpdateTitle');
  b.querySelector('.body').textContent = t(auto ? 'bridgeUpdateBody' : 'bridgeUpdateCmd');
  if (auto) {
    const go = b.querySelector('#bridge-update');
    go.textContent = t(bridgeBusy ? 'bridgeUpdating' : 'bridgeUpdateBtn');
    go.disabled = bridgeBusy;
    go.addEventListener('click', () => { bridgeBusy = true; renderHost(); post({ type: 'bridge_update' }); });
  } else {
    b.querySelector('code').textContent = INSTALL_CMD;
    const copy = b.querySelector('.copy');
    copy.textContent = t('copy');
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(INSTALL_CMD); copy.textContent = t('copied'); } catch {}
    });
  }
  b.querySelector('#bridge-later').textContent = t('bridgeUpdateLater');
  b.querySelector('#bridge-later').addEventListener('click', () => { bridgeLater = true; renderHost(); });
}
function onBridgeUpdate(m) {
  bridgeBusy = false;
  renderHost();
  if (m.ok) showNotice(t('bridgeUpdated', m.version || ''), true);
  else showNotice(m.code === 'busy' ? t('bridgeUpdateBusy') : m.code === 'none' ? t('bridgeUpdateNone') : t('bridgeUpdateFailed', m.error || ''));
}
// The setup page (welcome.html) shows each step with pictures and turns to Ready on its own; the panel sends people there.
const openSetup = () => chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html') });
let hostShown = '';
function renderHost() {
  const b = $('host-banner');
  const setup = hostState.setup; // from a 1.13.7+ helper: is Claude Code there and signed in?
  const kind = hostState.status === 'ready'
    ? (hostState.behind && !bridgeLater ? 'update' : setup?.claude === 'missing' ? 'noclaude' : setup?.loggedIn === false ? 'login' : '')
    : hostState.status === 'connecting' || hostState.status === 'disconnected' ? '' : hostState.status === 'not_installed' ? 'not_installed' : 'error';
  b.dataset.kind = kind;
  if (kind === 'update') { hostShown = ''; renderBridgeUpdate(b); return; }
  if (!kind) { hostShown = ''; b.hidden = true; return; }
  const key = `${kind}|${hostState.error || ''}`;
  if (key === hostShown && !b.hidden) return; // the setup page retries every 2 s: keep "Copied" and the open details as they are
  hostShown = key;
  b.hidden = false;
  if (kind === 'not_installed') {
    // People who use a terminal can still paste the command right here.
    b.innerHTML = '<strong></strong><br><span class="body"></span><br><button id="setup-open"></button>'
      + '<details class="tech"><summary></summary><div class="install-cmd"><code></code><button class="copy"></button></div></details>';
    b.querySelector('strong').textContent = t('hostNotInstalledTitle');
    b.querySelector('.body').textContent = t('setupBannerBody');
    b.querySelector('summary').textContent = t('setupForTech');
    b.querySelector('code').textContent = INSTALL_CMD;
    const copy = b.querySelector('.copy');
    copy.textContent = t('copy');
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(INSTALL_CMD); copy.textContent = t('copied'); } catch {}
    });
  } else if (kind === 'noclaude' || kind === 'login') {
    b.innerHTML = '<strong></strong><br><span class="body"></span><br><button id="setup-open"></button>';
    b.querySelector('strong').textContent = t(kind === 'login' ? 'wStLoginTitle' : 'wStNoClaudeTitle');
    b.querySelector('.body').textContent = t('setupAlmostBody');
  } else {
    b.innerHTML = '<strong></strong><br><span class="err"></span><br><button id="setup-open"></button> <button id="retry" class="plain"></button>';
    b.querySelector('strong').textContent = t('hostErrorTitle');
    b.querySelector('.err').textContent = hostState.error || '';
    b.querySelector('#retry').textContent = t('retry');
    b.querySelector('#retry').addEventListener('click', () => post({ type: 'retry_host' }));
  }
  b.querySelector('#setup-open').textContent = t('setupShowMe');
  b.querySelector('#setup-open').addEventListener('click', openSetup);
}

// Settings → Server: everything is free; a bridge from before 1.12 still asks for a key and has to be updated.
function renderLicense() {
  $('server-free').textContent = t(hostState?.bridgeOld ? 'bridgeOld' : 'licenseAllFree');
  // Two offers on the site: ready-made server packages, and a monthly one-to-one integration service (server included).
  const site = (hash) => `${language() === 'tr' ? 'https://aientegre.com/errand' : 'https://aientegre.com/en/errand'}?utm_source=errand&utm_medium=extension&utm_campaign=${hash}#${hash}`;
  $('srvpack-apply').href = site(language() === 'tr' ? 'sunucu' : 'server');
  $('svc-apply').href = site(language() === 'tr' ? 'hizmet' : 'service');
}
const SERVER_CMD = '~/.errand/app/remote-setup.sh user@server';
$('server-cmd').textContent = SERVER_CMD;
$('server-ai').textContent = t('serverPrompt');
$('server-ai-copy').addEventListener('click', async (e) => {
  try { await navigator.clipboard.writeText(t('serverPrompt')); e.target.textContent = t('copied'); } catch {}
});
$('server-cmd-copy').addEventListener('click', async (e) => {
  try { await navigator.clipboard.writeText(SERVER_CMD); e.target.textContent = t('copied'); } catch {}
});

// Page translation settings: the target language, automatic mode and the sites never translated.
const TR_LANGS = ['tr', 'en', 'de', 'fr', 'es', 'it', 'pt', 'nl', 'pl', 'ru', 'uk', 'ar', 'fa', 'he', 'hi', 'id', 'ja', 'ko', 'zh-CN', 'zh-TW', 'vi', 'th', 'el', 'sv', 'ro', 'az'];
function renderTranslate() {
  const sel = $('set-tr-to');
  if (!sel.options.length) {
    const names = new Intl.DisplayNames([locale()], { type: 'language' });
    sel.appendChild(new Option(t('trToAuto'), ''));
    for (const c of TR_LANGS) sel.appendChild(new Option(names.of(c), c));
  }
  sel.value = settings.translateTo || '';
  const cs = $('set-compose-to');
  if (!cs.options.length) {
    const names = new Intl.DisplayNames([locale()], { type: 'language' });
    for (const c of ['en', ...TR_LANGS.filter((x) => x !== 'en')]) cs.appendChild(new Option(names.of(c), c));
  }
  cs.value = settings.composeTo || 'en';
  $('set-tr-model').value = settings.trModel || '';
  $('set-tr-auto').checked = !!settings.translateAuto;
  $('set-tr-buttons').checked = settings.translateButtons !== false;
  $('set-usage-badge').checked = settings.usageBadge !== false;
  const ul = $('tr-skip-list');
  ul.innerHTML = '';
  for (const d of settings.translateSkip || []) {
    const li = document.createElement('li');
    li.innerHTML = '<span></span><button type="button"></button>';
    li.querySelector('span').textContent = d;
    li.querySelector('button').textContent = t('remove');
    li.querySelector('button').addEventListener('click', () => post({ type: 'settings', patch: { translateSkip: settings.translateSkip.filter((x) => x !== d) } }));
    ul.appendChild(li);
  }
}
$('set-tr-to').addEventListener('change', (e) => post({ type: 'settings', patch: { translateTo: e.target.value } }));
$('set-tr-auto').addEventListener('change', (e) => post({ type: 'settings', patch: { translateAuto: e.target.checked } }));
$('set-tr-model').addEventListener('change', (e) => post({ type: 'settings', patch: { trModel: e.target.value } }));
$('set-compose-to').addEventListener('change', (e) => post({ type: 'settings', patch: { composeTo: e.target.value } }));
$('set-tr-buttons').addEventListener('change', (e) => post({ type: 'settings', patch: { translateButtons: e.target.checked } }));
$('set-usage-badge').addEventListener('change', (e) => post({ type: 'settings', patch: { usageBadge: e.target.checked } }));
// A page the translation script can't enter (a PDF in Chrome's viewer): the translation of what's on the screen.
function trSheet(m) {
  $('tr-sheet').hidden = false;
  const body = $('tr-sheet-body');
  body.textContent = '';
  const add = (text, cls) => { const p = document.createElement('p'); p.textContent = text; if (cls) p.className = cls; body.appendChild(p); };
  if (m.state === 'busy') add(t('trTranslating'), 'hint');
  else if (m.state === 'failed') add(t('trFailed'), 'hint');
  else if (!m.lines.length) add(t('trNoText'), 'hint');
  else m.lines.forEach((l) => add(l));
  $('tr-sheet-copy').hidden = m.state !== 'done' || !m.lines.length;
  $('tr-sheet').dataset.text = (m.lines || []).join('\n');
}
$('tr-sheet-close').addEventListener('click', () => { $('tr-sheet').hidden = true; });
$('tr-sheet-copy').addEventListener('click', async (e) => {
  try { await navigator.clipboard.writeText($('tr-sheet').dataset.text || ''); e.target.textContent = t('copied'); } catch {}
});
$('tr-skip-add').addEventListener('submit', (e) => {
  e.preventDefault();
  const d = $('tr-skip-input').value.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '');
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(d)) return;
  $('tr-skip-input').value = '';
  if (!(settings.translateSkip || []).includes(d)) post({ type: 'settings', patch: { translateSkip: [...(settings.translateSkip || []), d] } });
});
$('btn-translate').addEventListener('click', () => post({ type: 'translate' }));

function renderSettings() {
  $('set-mode').value = permMode();
  $('set-scope').value = settings.chatScope || 'tab';
  $('set-lang').value = settings.language || 'auto';
  $('set-server').checked = settings.serverAccess !== false;
  $('set-files').value = settings.files || 'ask';
  $('set-terminal').value = settings.terminal || 'off';
  $('term-warn').hidden = (settings.terminal || 'off') !== 'auto';
  const fl = $('folder-list');
  fl.innerHTML = '';
  for (const f of settings.fileFolders || []) {
    const li = document.createElement('li');
    li.innerHTML = '<span></span><button type="button"></button>';
    li.querySelector('span').textContent = f;
    li.querySelector('button').textContent = t('remove');
    li.querySelector('button').addEventListener('click', () =>
      post({ type: 'settings', patch: { fileFolders: settings.fileFolders.filter((x) => x !== f) } }));
    fl.appendChild(li);
  }
  renderModelPick();
  renderTranslate();
  setValues();
  $('mode-hint').textContent = t(MODE_HINTS[permMode()]);
  renderModePick();
  const ul = $('site-list');
  ul.innerHTML = '';
  if (!settings.allowedSites.length) {
    ul.innerHTML = '<li class="none"></li>';
    ul.firstChild.textContent = t('noneYet');
    return;
  }
  for (const site of settings.allowedSites) {
    const li = document.createElement('li');
    li.innerHTML = '<span></span><button></button>';
    li.querySelector('button').textContent = t('remove');
    li.querySelector('span').textContent = site;
    li.querySelector('button').addEventListener('click', () =>
      post({ type: 'settings', patch: { allowedSites: settings.allowedSites.filter((s) => s !== site) } }));
    ul.appendChild(li);
  }
}

let stick = true;
log.addEventListener('scroll', () => { stick = log.scrollHeight - log.scrollTop - log.clientHeight < 40; });
function scrollDown(force) { if (force || stick) log.scrollTop = log.scrollHeight; }

// ---------------------------------------------------------------- small, safe markdown
function esc(s) { return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
function inline(s) {
  return esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\(errand:([a-z]+)\)/g, '<a href="#" class="errand-link" data-errand="$2">$1</a>') // a place in Errand itself (ERRAND_LINKS)
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
}
function markdown(src) {
  const lines = src.split('\n');
  let html = '';
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.startsWith('```')) {
      const buf = [];
      i++;
      while (i < lines.length && !lines[i].startsWith('```')) buf.push(lines[i++]);
      i++;
      html += `<pre><code>${esc(buf.join('\n'))}</code></pre>`;
      continue;
    }
    if (/^\s*\|.*\|\s*$/.test(line) && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1] || '')) {
      const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => inline(c.trim()));
      html += `<table><thead><tr>${cells(line).map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>`;
      i += 2;
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) html += `<tr>${cells(lines[i++]).map((c) => `<td>${c}</td>`).join('')}</tr>`;
      html += '</tbody></table>';
      continue;
    }
    const h = line.match(/^(#{1,3})\s+(.*)/);
    if (h) { html += `<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`; i++; continue; }
    if (/^\s*[-*]\s+/.test(line) || /^\s*\d+[.)]\s+/.test(line)) {
      const ordered = /^\s*\d+[.)]\s+/.test(line);
      const re = ordered ? /^\s*\d+[.)]\s+/ : /^\s*[-*]\s+/;
      html += ordered ? '<ol>' : '<ul>';
      while (i < lines.length && re.test(lines[i])) html += `<li>${inline(lines[i++].replace(re, ''))}</li>`;
      html += ordered ? '</ol>' : '</ul>';
      continue;
    }
    if (/^>\s?/.test(line)) { // a quote: its lines without the marks, as their own little document
      const buf = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, ''));
      html += `<blockquote>${markdown(buf.join('\n'))}</blockquote>`;
      continue;
    }
    if (!line.trim()) { i++; continue; }
    const para = [];
    while (i < lines.length && lines[i].trim() && !/^(```|>|#{1,3}\s|\s*[-*]\s|\s*\d+[.)]\s)/.test(lines[i])) para.push(lines[i++]);
    html += `<p>${para.map(inline).join('<br>')}</p>`;
  }
  return html;
}

// ---------------------------------------------------------------- sending
async function send(text) {
  text = text.trim();
  if ((!text && !attachments.length) || busy) return;
  if (runs.length >= (hostState?.parallel || 1)) { showNotice(runs.length > 1 ? t('errBusyMax', String(runs.length)) : t(runs[0].remote ? 'errRemoteRunning' : 'errBusyElsewhere')); return; }
  post({
    type: 'send',
    text: text || (attachments.some((a) => a.data) ? 'Look at the attached image.' : 'Look at the attached file.'),
    images: attachments.filter((a) => a.data).map(({ mediaType, data }) => ({ mediaType, data })),
    files: attachments.filter((a) => a.name).map(({ name, text: body }) => ({ name, text: body })),
  });
  voiceStop();
  input.value = '';
  attachments = [];
  renderAttachments();
  autosize();
}

$('composer').addEventListener('submit', (e) => { e.preventDefault(); send(input.value); });
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(input.value); }
});
function autosize() { input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight, 200)}px`; }
input.addEventListener('input', autosize);
$('stop').addEventListener('click', () => post({ type: 'stop' }));

// ---------------------------------------------------------------- voice: speak instead of typing
// Chrome's own speech recognition writes into the box; nothing is sent until the user presses Enter.
// Chrome sends the sound to its speech service (Google) to turn it into text: the first use says so.
const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
const SPEECH_LANG = { en: 'en-US', tr: 'tr-TR', de: 'de-DE', fr: 'fr-FR', ko: 'ko-KR', ja: 'ja-JP', es_419: 'es-MX', es: 'es-ES', it: 'it-IT', hi: 'hi-IN', pt_BR: 'pt-BR', id: 'id-ID' };
let voice = null; // the running recognition
function voiceStop() { if (voice) voice.stop(); }
function voiceState(on) {
  const b = $('voice');
  b.classList.toggle('on', on);
  b.setAttribute('aria-pressed', String(on));
  b.title = t(on ? 'voiceStop' : 'voiceStart');
  b.setAttribute('aria-label', b.title);
}
async function voiceStart() {
  if (!(await chrome.storage.local.get('voiceTold')).voiceTold) { showNotice(t('voiceNote'), true); chrome.storage.local.set({ voiceTold: true }); }
  const rec = new SpeechRec();
  rec.lang = SPEECH_LANG[language()] || navigator.language;
  rec.continuous = true;
  rec.interimResults = true;
  const before = input.value && !/\s$/.test(input.value) ? `${input.value} ` : input.value; // what was in the box stays
  rec.onresult = (e) => {
    let said = '';
    for (const r of e.results) said += r[0].transcript;
    input.value = before + said.replace(/^\s+/, '');
    autosize();
  };
  rec.onerror = (e) => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
      // A side panel can't show Chrome's microphone question: a tab of ours asks once.
      chrome.tabs.create({ url: chrome.runtime.getURL('mic.html') });
    } else if (e.error !== 'no-speech' && e.error !== 'aborted') showNotice(t(e.error === 'audio-capture' ? 'voiceNoMic' : 'voiceFailed'));
  };
  rec.onend = () => { if (voice === rec) voice = null; voiceState(false); input.focus(); };
  voice = rec;
  voiceState(true);
  try { rec.start(); } catch { voice = null; voiceState(false); }
}
if (SpeechRec) {
  $('voice').hidden = false;
  $('voice').addEventListener('click', () => (voice ? voiceStop() : voiceStart()));
}
$('btn-new').addEventListener('click', () => { closeViews(); if (convId) post({ type: 'new_chat' }); input.focus(); });
$('elsewhere-show').addEventListener('click', () => { const o = runs.find((r) => r.convId !== convId); if (o) post({ type: 'open', convId: o.convId }); });
$('elsewhere-stop').addEventListener('click', () => { const o = runs.find((r) => r.convId !== convId); if (o) post({ type: 'stop', convId: o.convId }); });
document.querySelectorAll('.chip:not(.shop)').forEach((c) => c.addEventListener('click', () => send(c.textContent)));
// On a product page the first two suggestions are about shopping. The check runs in the page and stays there: the page's own
// product markup (schema.org, Open Graph), nothing is sent anywhere.
async function shopChips() {
  let product = false;
  try {
    const [res] = viewTabId == null ? [] : await chrome.scripting.executeScript({ target: { tabId: viewTabId }, func: () => {
      if (document.querySelector('meta[property="og:type"][content*="product" i], [itemtype*="schema.org/Product" i]')) return true;
      return [...document.querySelectorAll('script[type="application/ld+json"]')].some((s) => /"@type"\s*:\s*(\[[^\]]*)?"Product"/.test(s.textContent));
    } });
    product = res?.result === true;
  } catch {} // a page extensions can't look at
  for (const id of ['chip-research', 'chip-watch']) $(id).hidden = !product;
}
chrome.tabs.onUpdated.addListener((id, ch) => { if (id === viewTabId && ch.status === 'complete') shopChips(); });
// Research works behind: the user stays on the product page, the pages it reads open in a window of their own.
$('chip-research').addEventListener('click', () => { if (!busy) post({ type: 'send', quiet: true, text: t('chipResearchMsg') }); });
$('chip-watch').addEventListener('click', () => send(t('chipWatchMsg')));

// image paste
input.addEventListener('paste', (e) => {
  for (const item of e.clipboardData.items) {
    if (!item.type.startsWith('image/')) continue;
    e.preventDefault();
    const file = item.getAsFile();
    if (file.size > 5 * 1024 * 1024) continue;
    const reader = new FileReader();
    reader.onload = () => {
      const url = reader.result;
      attachments.push({ mediaType: file.type, data: url.split(',')[1], url });
      renderAttachments();
    };
    reader.readAsDataURL(file);
  }
});
// The + button: pictures (as when pasted) and text files (their text goes to Claude with the message).
function closePlusMenu() { $('plus-menu').hidden = true; $('plus-btn').setAttribute('aria-expanded', 'false'); }
$('plus-btn').addEventListener('click', (e) => {
  e.stopPropagation();
  closeModelMenu(); closeModeMenu();
  const open = $('plus-menu').hidden;
  $('plus-menu').hidden = !open;
  $('plus-btn').setAttribute('aria-expanded', String(open));
  if (open) renderConnectors();
});
// Connectors of the user's Claude account (Gmail, Drive, Canva…): off until switched on here.
function connReq(req) { return new Promise((resolve) => { const id = tmuxNext++; tmuxPending.set(id, resolve); post({ type: 'connectors', id, ...req }); }); }
let connSeen = false;
async function renderConnectors() {
  const box = $('conn-list');
  if (!connSeen) { box.innerHTML = '<p class="hint"></p>'; box.firstChild.textContent = t('connLoading'); }
  const res = await connReq({ refresh: false });
  connSeen = true;
  $('conn-box').hidden = !!res.old; // a bridge from before 1.12 can't use them
  const on = new Set(res.on || []);
  box.innerHTML = '';
  if (!(res.list || []).length) { box.innerHTML = '<p class="hint"></p>'; box.firstChild.textContent = t('connNone'); return; }
  for (const c of res.list) {
    const row = document.createElement('label');
    row.className = `conn-row${c.ok ? '' : ' off-auth'}`;
    row.innerHTML = '<span></span>';
    row.firstChild.textContent = c.name;
    if (c.ok) {
      const sw = document.createElement('input');
      sw.type = 'checkbox';
      sw.checked = on.has(c.name);
      sw.addEventListener('change', () => {
        if (sw.checked) on.add(c.name); else on.delete(c.name);
        post({ type: 'settings', patch: { connectorsOn: [...on] } });
      });
      row.appendChild(sw);
    } else { const s = document.createElement('small'); s.textContent = t('connNeedsAuth'); row.appendChild(s); }
    box.appendChild(row);
  }
}

document.addEventListener('click', (e) => { if (!$('plus-menu').hidden && !e.target.closest('.plus-pick')) closePlusMenu(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('plus-menu').hidden) { closePlusMenu(); $('plus-btn').focus(); } });
$('plus-files').addEventListener('click', () => { closePlusMenu(); $('file-pick').click(); });
$('plus-skills').addEventListener('click', () => { closePlusMenu(); openSettings('skills'); });
const TEXT_FILE = /\.(txt|md|csv|tsv|json|log|xml|html?|ya?ml)$/i;
$('file-pick').addEventListener('change', async (e) => {
  for (const file of e.target.files) {
    if (file.type.startsWith('image/')) {
      if (file.size > 5 * 1024 * 1024) { showNotice(t('fileTooBig', file.name)); continue; }
      const url = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(file); });
      attachments.push({ mediaType: file.type, data: url.split(',')[1], url });
    } else if (file.type.startsWith('text/') || TEXT_FILE.test(file.name) || file.type === 'application/json') {
      if (file.size > 200 * 1024) { showNotice(t('fileTooBig', file.name)); continue; }
      attachments.push({ name: file.name, text: await file.text() });
    } else showNotice(t('fileUnsupported', file.name));
  }
  e.target.value = '';
  renderAttachments();
  input.focus();
});
function renderAttachments() {
  const box = $('attachments');
  box.hidden = !attachments.length;
  box.innerHTML = '';
  attachments.forEach((a, i) => {
    const d = document.createElement('div');
    d.className = 'thumb';
    if (a.name) { d.className = 'file'; d.innerHTML = '<span></span><button type="button">×</button>'; d.querySelector('span').textContent = a.name; }
    else { d.innerHTML = '<img alt=""><button type="button">×</button>'; d.querySelector('img').src = a.url; }
    d.querySelector('button').setAttribute('aria-label', t('remove'));
    d.querySelector('button').addEventListener('click', () => { attachments.splice(i, 1); renderAttachments(); });
    box.appendChild(d);
  });
}

// settings: a list of sections, each opening its own page
function settingsView(on) {
  document.body.classList.toggle('settings-on', on);
  $('settings').hidden = !on;
  $('btn-settings').classList.toggle('on', on);
  if (on) {
    if (!$('about').hidden) aboutView(false);
    if (!$('history').hidden) historyView(false);
    if (!$('server').hidden) serverView(false);
    if (!$('cc').hidden) ccView(false);
    if (!$('tasks').hidden) tasksView(false); if (!$('notes').hidden) notesView(false);
    setPage(null);
    loadSkills();
  }
}
function setPage(name) {
  if (FULL && !name) name = 'general'; // a whole tab always shows a section next to the list
  $('set-home').hidden = !!name && !FULL;
  document.querySelectorAll('.set-row[data-page]').forEach((b) => b.classList.toggle('on', FULL && b.dataset.page === name));
  document.querySelectorAll('.set-page').forEach((p) => { p.hidden = p.dataset.page !== name; });
  if (name === 'permissions') micRow();
  if (name === 'usage') renderUsage();
  $('settings').scrollTop = 0;
}
function setValues() {
  const opt = (id) => $(id).selectedOptions[0]?.textContent || '';
  $('set-val-general').textContent = opt('set-lang');
  $('set-val-permissions').textContent = opt('set-mode');
  $('set-val-translate').textContent = settings.translateAuto ? t('trValAuto') : t('trValManual');
  $('set-val-files').textContent = opt('set-files');
  $('set-val-skills').textContent = '';
}
// Settings live in a tab of their own (the options page); the panel stays for the chat.
async function openSettings(page = '') {
  const url = chrome.runtime.getURL('sidepanel.html?full=1');
  const [tab] = await chrome.tabs.query({ url }); // the one already open, if any
  if (page) page = `#${page}`;
  if (tab) { await chrome.tabs.update(tab.id, page ? { active: true, url: url + page } : { active: true }); chrome.windows.update(tab.windowId, { focused: true }).catch(() => {}); } else chrome.tabs.create({ url: url + page });
}
$('btn-settings').addEventListener('click', () => { menuOpen(false); openSettings(); });
// Links Claude puts in an answer to a place in Errand: [Permissions](errand:permissions). The names are listed in the system prompt.
const ERRAND_LINKS = {
  settings: () => openSettings(), general: () => openSettings('general'), usage: () => openSettings('usage'), permissions: () => openSettings('permissions'),
  translate: () => openSettings('translate'), files: () => openSettings('files'), server: () => openSettings('pro'), skills: () => openSettings('skills'),
  about: () => aboutView(true), assistants: () => tasksView(true), notes: () => notesView(true), history: () => historyView(true),
  terminal: () => serverView(true), sessions: () => ccView(true),
};
log.addEventListener('click', (e) => {
  const a = e.target.closest?.('a.errand-link');
  if (!a) return;
  e.preventDefault();
  ERRAND_LINKS[a.dataset.errand]?.();
});
document.querySelectorAll('.set-row[data-page]').forEach((b) => b.addEventListener('click', () => setPage(b.dataset.page)));
document.querySelectorAll('.set-back').forEach((b) => b.addEventListener('click', () => setPage(null)));
$('set-about').addEventListener('click', () => aboutView(true));
// Microphone for the voice button: a side panel can't show Chrome's question, mic.html (a tab) asks.
async function micRow() {
  if (!SpeechRec) return;
  let state = 'prompt';
  try { state = (await navigator.permissions.query({ name: 'microphone' })).state; } catch {}
  $('mic-card').hidden = false;
  $('mic-allow').textContent = t(state === 'granted' ? 'micAllowed' : 'micAllow');
  $('mic-allow').disabled = state === 'granted';
}
$('mic-allow').addEventListener('click', () => chrome.tabs.create({ url: chrome.runtime.getURL('mic.html') }));
window.addEventListener('focus', () => { if (!$('settings').hidden) micRow(); });

// The menu holds the views; one of them open shows a back arrow to the chat.
function menuOpen(on) {
  $('main-menu').hidden = !on;
  $('btn-menu').setAttribute('aria-expanded', String(on));
  $('btn-menu').classList.toggle('on', on);
}
$('btn-menu').addEventListener('click', (e) => { e.stopPropagation(); menuOpen($('main-menu').hidden); });
$('main-menu').addEventListener('click', () => menuOpen(false));
document.addEventListener('click', (e) => { if (!$('main-menu').hidden && !$('main-menu').contains(e.target)) menuOpen(false); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('main-menu').hidden) { menuOpen(false); $('btn-menu').focus(); } });
function closeViews() {
  historyView(false); tasksView(false); notesView(false); ccView(false); serverView(false); aboutView(false); settingsView(false);
  if (FULL) settingsView(true);
}
// Inside a settings page the arrow goes back to the list of sections, elsewhere back to the chat.
$('btn-back').addEventListener('click', () => (!$('settings').hidden && $('set-home').hidden ? setPage(null) : closeViews()));
new MutationObserver(() => {
  $('btn-back').hidden = !/\b(history|tasks|notes|cc|server|about|settings)-on\b/.test(document.body.className);
}).observe(document.body, { attributes: true, attributeFilter: ['class'] });

// ---------------------------------------------------------------- skills (settings)
function skillsReq(req) {
  return new Promise((resolve) => { const id = tmuxNext++; tmuxPending.set(id, resolve); post({ type: 'skills', id, ...req }); });
}
async function loadSkills() {
  const [mine, theirs] = await Promise.all([skillsReq({ op: 'list' }), skillsReq({ op: 'list_claude' })]);
  const ul = $('skill-list');
  ul.innerHTML = '';
  if (!mine.ok) { ul.innerHTML = '<li class="none"></li>'; ul.firstChild.textContent = mine.error || ''; return; }
  if (!mine.skills.length) { ul.innerHTML = '<li class="none"></li>'; ul.firstChild.textContent = t('noneYet'); }
  for (const s of mine.skills) {
    const li = document.createElement('li');
    li.innerHTML = '<div><b></b><span class="d"></span></div><button type="button"></button>';
    li.querySelector('b').textContent = s.name;
    li.querySelector('.d').textContent = s.description;
    const del = li.querySelector('button');
    del.textContent = t('remove');
    del.addEventListener('click', async () => { const r = await skillsReq({ op: 'delete', name: s.dir }); if (!r.ok) showNotice(r.error); });
    ul.appendChild(li);
  }
  const sel = $('skill-import');
  sel.length = 1;
  const have = new Set((mine.skills || []).map((s) => s.dir));
  for (const s of theirs.ok ? theirs.skills : []) {
    if (have.has(s.dir)) continue;
    const o = document.createElement('option');
    o.value = s.dir;
    o.textContent = s.name;
    o.title = s.description;
    sel.appendChild(o);
  }
  sel.hidden = sel.length < 2;
}
$('skill-import').addEventListener('change', async (e) => {
  const name = e.target.value;
  e.target.value = '';
  if (!name) return;
  const r = await skillsReq({ op: 'import', name });
  if (!r.ok) showNotice(r.error);
});
$('skill-new').addEventListener('click', () => { $('skill-form').hidden = false; $('skill-name').focus(); });
$('skill-cancel').addEventListener('click', () => { $('skill-form').hidden = true; });
$('skill-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = $('skill-name').value.trim().toLowerCase().replace(/\s+/g, '-');
  const r = await skillsReq({ op: 'save', name, description: $('skill-desc').value, body: $('skill-body').value });
  if (!r.ok) { showNotice(r.error); return; }
  $('skill-form').reset();
  $('skill-form').hidden = true;
});

// ---------------------------------------------------------------- model and effort, in the composer
function renderModelPick() {
  const named = (id, name) => [name, settings.modelVersions?.[id]].filter(Boolean).join(' '); // e.g. "Fable 5.1", once seen
  $('model-name').textContent = named(settings.model, MODELS.find(([id]) => id === settings.model)?.[1] || settings.model);
  $('effort-name').textContent = t(EFFORTS.find(([id]) => id === (settings.effort || 'medium'))?.[1] || 'effortMedium');
  const menu = $('model-menu');
  menu.innerHTML = '';
  const item = (label, desc, checked, onPick, badge) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'menuitemradio');
    b.setAttribute('aria-checked', String(checked));
    b.innerHTML = '<span><span class="name"></span></span><span class="check">✓</span>';
    b.querySelector('.name').textContent = label;
    if (badge) { const s = document.createElement('span'); s.className = `badge ${badge.cls || ''}`; s.textContent = badge.text; b.firstChild.appendChild(s); }
    if (desc) { const d = document.createElement('span'); d.className = 'desc'; d.textContent = desc; b.appendChild(d); }
    b.addEventListener('click', () => { onPick(); closeModelMenu(); });
    menu.appendChild(b);
  };
  for (const [id, name, desc] of MODELS) item(named(id, name), t(desc), settings.model === id, () => post({ type: 'settings', patch: { model: id } }));
  menu.appendChild(document.createElement('hr'));
  const sec = document.createElement('div');
  sec.className = 'sec';
  sec.textContent = t('effort');
  menu.appendChild(sec);
  for (const [id, key] of EFFORTS) {
    const badge = id === 'medium' ? { text: t('effortRecommended') } : id === 'max' ? { text: t('effortMaxWarn'), cls: 'warn' } : null;
    item(t(key), '', (settings.effort || 'medium') === id, () => post({ type: 'settings', patch: { effort: id } }), badge);
  }
  const line = usageLine();
  if (line) { const u = document.createElement('div'); u.className = 'usage-line'; u.textContent = line; menu.appendChild(u); }
}
// ---------------------------------------------------------------- plan usage
// Claude Code reports how much of the plan's limits is used with every turn; the background keeps the last report.
chrome.storage.local.get('usage').then((r) => { usage = r.usage || null; renderUsage(); renderModelPick(); });
chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.usage) { usage = ch.usage.newValue || null; renderUsage(); renderModelPick(); } });
const USAGE_NAMES = { five_hour: 'usageSession', seven_day: 'usageWeek' };
const usageName = (k) => (USAGE_NAMES[k] ? t(USAGE_NAMES[k]) : k.replace(/^seven_day_/, `${t('usageWeek')} · `).replace(/_/g, ' '));
const pct = (w) => `${Math.round(w.used * 100)}%`;
function usageWhen(sec) {
  const d = new Date(sec * 1000);
  const sameDay = d.toDateString() === new Date().toDateString();
  return d.toLocaleString(locale(), sameDay ? { hour: '2-digit', minute: '2-digit' } : { weekday: 'long', hour: '2-digit', minute: '2-digit' });
}
function renderUsage() {
  const live = usage ? Object.entries(usage.windows).filter(([, w]) => !w.resetsAt || w.resetsAt * 1000 > Date.now()) : [];
  $('set-val-usage').textContent = live.map(([, w]) => pct(w)).slice(0, 2).join(' · ');
  const box = $('usage-list');
  box.innerHTML = '';
  for (const [k, w] of live) {
    const row = document.createElement('div');
    row.className = 'usage-row';
    row.innerHTML = '<span class="u-name"></span><span class="u-pct"></span><div class="u-bar"><i></i></div><span class="u-reset"></span>';
    row.querySelector('.u-name').textContent = usageName(k);
    row.querySelector('.u-pct').textContent = pct(w);
    row.querySelector('i').style.width = pct(w);
    row.querySelector('i').classList.toggle('high', w.used >= 0.9);
    row.querySelector('.u-reset').textContent = w.resetsAt ? t('usageResets', usageWhen(w.resetsAt)) : '';
    box.appendChild(row);
  }
  $('usage-note').textContent = live.length ? t('usageNote', new Date(usage.at).toLocaleString(locale(), { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })) : t('usageNone');
}
// Permission mode next to the message box: the same setting as Settings → Permissions, one click away.
// One choice for the user, two settings underneath: mode (site questions) and noConfirm (no questions at all).
const MODE_PATCH = { ask: { mode: 'ask', noConfirm: false }, auto: { mode: 'auto', noConfirm: false }, free: { mode: 'auto', noConfirm: true } };
const MODE_NAMES = { ask: 'modeAsk', auto: 'modeAuto', free: 'noConfirm' };
const MODE_HINTS = { ask: 'modeAskHint', auto: 'modeAutoHint', free: 'noConfirmHint' };
function permMode() { return settings.noConfirm ? 'free' : settings.mode === 'auto' ? 'auto' : 'ask'; }
function renderModePick() {
  const auto = permMode() !== 'ask';
  $('mode-btn').classList.toggle('auto', auto);
  $('mode-btn').title = `${t('permMode')}: ${t(MODE_NAMES[permMode()])}`;
  $('mode-btn').setAttribute('aria-label', $('mode-btn').title);
  const menu = $('mode-menu');
  menu.innerHTML = '<div class="sec"></div>';
  menu.querySelector('.sec').textContent = t('permMode');
  for (const mode of ['ask', 'auto', 'free']) {
    const [name, hint] = [MODE_NAMES[mode], MODE_HINTS[mode]];
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'menuitemradio');
    b.setAttribute('aria-checked', String(permMode() === mode));
    b.innerHTML = '<span class="name"></span><span class="check">✓</span><span class="desc"></span>';
    b.querySelector('.name').textContent = t(name);
    b.querySelector('.desc').textContent = t(hint);
    b.addEventListener('click', () => { post({ type: 'settings', patch: MODE_PATCH[mode] }); closeModeMenu(); });
    menu.appendChild(b);
  }
}
function closeModeMenu() { $('mode-menu').hidden = true; $('mode-btn').setAttribute('aria-expanded', 'false'); }
$('mode-btn').addEventListener('click', (e) => {
  e.stopPropagation();
  closeModelMenu();
  const open = $('mode-menu').hidden;
  $('mode-menu').hidden = !open;
  $('mode-btn').setAttribute('aria-expanded', String(open));
});
document.addEventListener('click', (e) => { if (!$('mode-menu').hidden && !e.target.closest('.mode-pick')) closeModeMenu(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('mode-menu').hidden) { closeModeMenu(); $('mode-btn').focus(); } });
function usageLine() {
  const live = usage ? Object.entries(usage.windows).filter(([, w]) => !w.resetsAt || w.resetsAt * 1000 > Date.now()) : [];
  return live.map(([k, w]) => `${usageName(k)} ${pct(w)}`).join(' · ');
}
function closeModelMenu() { $('model-menu').hidden = true; $('model-btn').setAttribute('aria-expanded', 'false'); }
$('model-btn').addEventListener('click', (e) => {
  e.stopPropagation();
  closeModeMenu();
  const open = $('model-menu').hidden;
  $('model-menu').hidden = !open;
  $('model-btn').setAttribute('aria-expanded', String(open));
  if (open) $('model-menu').querySelector('[aria-checked="true"]')?.focus();
});
document.addEventListener('click', (e) => { if (!$('model-menu').hidden && !e.target.closest('.model-pick')) closeModelMenu(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('model-menu').hidden) { closeModelMenu(); $('model-btn').focus(); } });
$('set-mode').addEventListener('change', (e) => post({ type: 'settings', patch: MODE_PATCH[e.target.value] }));
{
  const sel = $('set-lang');
  sel.append(new Option(t('languageAuto'), 'auto'), ...LANGUAGES.map(([code, name]) => new Option(name, code)));
  sel.addEventListener('change', (e) => post({ type: 'settings', patch: { language: e.target.value } }));
}
$('set-scope').addEventListener('change', (e) => post({ type: 'settings', patch: { chatScope: e.target.value } }));
$('set-server').addEventListener('change', (e) => post({ type: 'settings', patch: { serverAccess: e.target.checked } }));
$('set-files').addEventListener('change', (e) => post({ type: 'settings', patch: { files: e.target.value } }));
$('set-terminal').addEventListener('change', (e) => post({ type: 'settings', patch: { terminal: e.target.value } }));
$('folder-add').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = $('folder-input').value.trim().replace(/\/+$/, '');
  if (!v || !(v.startsWith('/') || v.startsWith('~'))) { showNotice(t('folderInvalid')); return; }
  const list = settings.fileFolders || [];
  if (!list.includes(v)) post({ type: 'settings', patch: { fileFolders: [...list, v] } });
  $('folder-input').value = '';
});

// ---------------------------------------------------------------- history
function historyView(on) {
  document.body.classList.toggle('history-on', on);
  $('history').hidden = !on;
  $('btn-history').classList.toggle('on', on);
  if (on) { if (!$('server').hidden) serverView(false); if (!$('about').hidden) aboutView(false); if (!$('cc').hidden) ccView(false); if (!$('tasks').hidden) tasksView(false); if (!$('notes').hidden) notesView(false); settingsView(false); renderHistory(); }
}
function when(ts) {
  const d = new Date(ts);
  const today = new Date();
  const lang = locale();
  if (d.toDateString() === today.toDateString()) return d.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString(lang, { day: 'numeric', month: 'short' });
}
let clearArmed = false;
function renderHistory() {
  if ($('history').hidden) return;
  const ul = $('history-list');
  ul.innerHTML = '';
  $('history-empty').hidden = history.length > 0;
  $('history-clear').hidden = !history.length;
  for (const c of history) {
    const li = document.createElement('li');
    li.className = c.id === convId ? 'current' : '';
    li.innerHTML = '<button class="h-open"><span class="h-title"></span><span class="h-meta"></span></button><button class="h-del">×</button>';
    li.querySelector('.h-title').textContent = c.title || t('untitled');
    const meta = [when(c.updatedAt)];
    if (c.remote) meta.push(t('historyRemote'));
    if (runs.some((r) => r.convId === c.id)) meta.push(t('historyRunning'));
    li.querySelector('.h-meta').textContent = meta.join(' · ');
    li.querySelector('.h-open').addEventListener('click', () => { post({ type: 'open', convId: c.id }); historyView(false); });
    const del = li.querySelector('.h-del');
    del.setAttribute('aria-label', t('historyDelete'));
    del.title = t('historyDelete');
    del.disabled = runs.some((r) => r.convId === c.id);
    del.addEventListener('click', () => post({ type: 'delete', convId: c.id }));
    ul.appendChild(li);
  }
  $('history-clear').textContent = t(clearArmed ? 'historyClearConfirm' : 'historyClear');
}
$('btn-history').addEventListener('click', () => historyView($('history').hidden));

// ---------------------------------------------------------------- notes (kept in this browser; see notes.js)
let notes = [];
// Two lists: the user's notes, and what the assistants wrote down (a note with `sched`, the assistant's id: its record of
// what it did, which only that assistant reads back). Notes an assistant wrote before they carried the id count by `by`.
let notesTab = 'mine';
let noteScheds = []; // the assistants, for their current names
let notesFor = null; // records tab: only this assistant's lines (opened from its card or form)
const recordsOf = (s) => notes.filter((n) => (n.sched ? n.sched === s.id : n.from === 'agent' && n.by === s.name));
// From an assistant's card or form: Notes → Assistant records, only its own lines.
function showRecords(s) { notesTab = 'records'; notesFor = s.id; $('notes-search').value = ''; notesView(true); }
const isRecord = (n) => !!n.sched || (n.from === 'agent' && !!n.by);
const recordOwner = (n) => noteScheds.find((x) => x.id === n.sched)?.name || n.by || 'Claude';
let noteEditing = null; // id of the note being edited
let noteArmed = null; // id of the note whose Delete was clicked once
function notesView(on) {
  document.body.classList.toggle('notes-on', on);
  $('notes').hidden = !on;
  $('btn-notes').classList.toggle('on', on);
  if (on) {
    if (!$('history').hidden) historyView(false);
    if (!$('server').hidden) serverView(false);
    if (!$('about').hidden) aboutView(false);
    if (!$('cc').hidden) ccView(false);
    if (!$('tasks').hidden) tasksView(false);
    settingsView(false);
    noteEditing = noteArmed = null;
    loadNotes();
    if (notesTab === 'mine') $('note-text').focus();
  }
}
async function loadNotes() { notes = await getNotes(); noteScheds = (await chrome.storage.local.get('schedules')).schedules || []; renderNotes(); }
function noteError(e) { showNotice(t(e.message === 'full' ? 'noteFull' : 'noteFailed')); }
function renderNotes() {
  if ($('notes').hidden) return;
  const q = $('notes-search').value.trim().toLocaleLowerCase(locale());
  const rec = notesTab === 'records';
  const owner = rec && notesFor ? noteScheds.find((x) => x.id === notesFor) : null;
  if (!owner) notesFor = null;
  const mine = owner ? recordsOf(owner) : notes.filter((n) => isRecord(n) === rec);
  $('notes-for').hidden = !owner;
  if (owner) $('notes-for-name').textContent = owner.name;
  let shown = q ? mine.filter((n) => `${n.text}\n${n.title || ''}\n${n.url || ''}\n${rec ? recordOwner(n) : ''}`.toLocaleLowerCase(locale()).includes(q)) : mine;
  if (rec) { // one group per assistant, in the order of each one's newest line
    const order = [...new Set(shown.map(recordOwner))];
    shown = order.flatMap((o) => shown.filter((n) => recordOwner(n) === o));
  }
  for (const b of document.querySelectorAll('[data-notes]')) b.classList.toggle('on', b.dataset.notes === notesTab);
  $('note-form').hidden = rec;
  $('notes-note').textContent = t(rec ? 'notesRecordsNote' : 'notesNote');
  $('notes-search').hidden = mine.length < 4 && !q;
  $('notes-export').hidden = !mine.length;
  $('notes-empty').hidden = shown.length > 0;
  $('notes-empty').textContent = t(q ? 'notesNoMatch' : rec ? 'notesRecordsEmpty' : 'notesEmpty');
  const ul = $('notes-list');
  ul.innerHTML = '';
  let group = null;
  for (const n of shown) {
    if (rec && recordOwner(n) !== group) {
      group = recordOwner(n);
      const h = document.createElement('li');
      h.className = 'n-group';
      h.textContent = `${group} · ${shown.filter((x) => recordOwner(x) === group).length}`;
      ul.appendChild(h);
    }
    const li = document.createElement('li');
    if (rec) li.className = 'rec';
    if (n.id === noteEditing) {
      li.innerHTML = '<textarea rows="5"></textarea><div class="task-buttons"><button class="cc-resume n-save"></button><button class="link-btn n-cancel"></button></div>';
      const ta = li.querySelector('textarea');
      ta.maxLength = NOTE_MAX;
      ta.value = n.text;
      const save = async () => { try { await updateNote(n.id, ta.value); noteEditing = null; await loadNotes(); } catch (e) { noteError(e); } };
      li.querySelector('.n-save').textContent = t('taskSave');
      li.querySelector('.n-save').addEventListener('click', save);
      li.querySelector('.n-cancel').textContent = t('taskCancel');
      li.querySelector('.n-cancel').addEventListener('click', () => { noteEditing = null; renderNotes(); });
      ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); save(); } });
      ul.appendChild(li);
      ta.focus();
      continue;
    }
    li.innerHTML = '<div class="n-text"></div><a class="n-src" target="_blank" rel="noopener" hidden></a><div class="n-meta"><span class="n-when"></span><span class="n-acts"><button class="n-copy"></button><button class="n-edit"></button><button class="n-del"></button></span></div>';
    const text = li.querySelector('.n-text');
    text.textContent = n.text;
    if (n.text.length > 600 || n.text.split('\n').length > 9) {
      text.classList.add('clip');
      text.title = t('noteMore');
      text.addEventListener('click', () => text.classList.toggle('clip'));
    }
    if (n.url) {
      const a = li.querySelector('.n-src');
      a.hidden = false;
      a.href = n.url;
      a.textContent = n.title || n.url;
    }
    const meta = [when(n.updatedAt)];
    if (n.from === 'agent' && !rec) meta.push('Claude');
    li.querySelector('.n-when').textContent = meta.join(' · ');
    const copy = li.querySelector('.n-copy');
    copy.textContent = t('copy');
    copy.addEventListener('click', async () => { try { await navigator.clipboard.writeText(n.text); copy.textContent = t('copied'); } catch {} });
    li.querySelector('.n-edit').textContent = t('taskEdit');
    li.querySelector('.n-edit').addEventListener('click', () => { noteEditing = n.id; noteArmed = null; renderNotes(); });
    const del = li.querySelector('.n-del');
    del.textContent = t(noteArmed === n.id ? 'taskDeleteConfirm' : 'taskDelete');
    del.addEventListener('click', async () => {
      if (noteArmed !== n.id) { noteArmed = n.id; renderNotes(); return; }
      noteArmed = null;
      await deleteNote(n.id);
      loadNotes();
    });
    ul.appendChild(li);
  }
}
async function noteSubmit() {
  const text = $('note-text').value;
  if (!text.trim()) return;
  let page = {};
  if ($('note-page').checked) {
    const tab = viewTabId != null ? await chrome.tabs.get(viewTabId).catch(() => null) : (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0];
    if (tab) page = { url: tab.url, title: tab.title };
  }
  try {
    await addNote({ text, ...page });
    $('note-text').value = '';
    $('note-page').checked = false;
    await loadNotes();
  } catch (e) { noteError(e); }
}
$('note-form').addEventListener('submit', (e) => { e.preventDefault(); noteSubmit(); });
$('note-text').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); noteSubmit(); } });
$('notes-search').addEventListener('input', renderNotes);
for (const b of document.querySelectorAll('[data-notes]')) b.addEventListener('click', () => { notesTab = b.dataset.notes; notesFor = null; noteEditing = noteArmed = null; renderNotes(); });
$('notes-for-all').addEventListener('click', () => { notesFor = null; renderNotes(); });
$('notes-export').addEventListener('click', () => {
  const rec = notesTab === 'records';
  const owner = rec && notesFor ? noteScheds.find((x) => x.id === notesFor) : null;
  const md = (owner ? recordsOf(owner) : notes.filter((n) => isRecord(n) === rec)).map((n) => `## ${new Date(n.createdAt).toLocaleString(locale())}${rec ? ` · ${recordOwner(n)}` : ''}\n\n${n.text}${n.url ? `\n\n${n.title ? `${n.title}\n` : ''}${n.url}` : ''}`).join('\n\n---\n\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([`# ${t('notesTitle')}\n\n${md}\n`], { type: 'text/markdown' }));
  a.download = `errand-notes-${new Date().toISOString().slice(0, 10)}.md`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
// a note added elsewhere (right-click on a page, Claude, another window) shows up at once
chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.notes && noteEditing == null) loadNotes(); });
$('btn-notes').addEventListener('click', () => notesView($('notes').hidden));

// ---------------------------------------------------------------- about: who made it, what's new, what's next
const RELEASES = [['1.13.8', '2026-12-28'], ['1.13.7', '2026-12-26'], ['1.13.6', '2026-12-23'], ['1.13.5', '2026-12-23'], ['1.13.4', '2026-12-17'], ['1.13.3', '2026-12-16'], ['1.13.2', '2026-12-15'], ['1.13.1', '2026-12-15'], ['1.13.0', '2026-12-12'], ['1.12.0', '2026-12-09'], ['1.11.0', '2026-12-08'], ['1.10.0', '2026-12-08'], ['1.9.0', '2026-12-06'], ['1.8.3', '2026-12-06'], ['1.8.2', '2026-12-06'], ['1.8.1', '2026-12-06'], ['1.8.0', '2026-12-06'], ['1.7.1', '2026-12-06'], ['1.7.0', '2026-12-04'], ['1.6.1', '2026-12-04'], ['1.6.0', '2026-12-03'], ['1.5.0', '2026-12-03'], ['1.4.1', '2026-12-03'], ['1.4.0', '2026-12-03'], ['1.3.1', '2026-12-03'], ['1.3.0', '2026-12-03'], ['1.2.0', '2026-12-03'], ['1.1.0', '2026-12-03'], ['1.0.0', '2026-12-02']]; // newest first; notes in _locales (rel_x_y_z)
const LINKS = {
  aientegre: 'https://aientegre.com/?utm_source=errand&utm_medium=extension',
  updates: language() === 'tr' ? 'https://aientegre.com/errand#guncellemeler' : 'https://aientegre.com/en/errand#updates',
  feedback: language() === 'tr' ? 'https://aientegre.com/errand' : 'https://aientegre.com/en/errand',
};
function lines(key) { return t(key).split('\n').map((l) => l.trim()).filter(Boolean); }
function fillAbout() {
  $('about-version').textContent = t('aboutVersion', chrome.runtime.getManifest().version);
  $('link-aientegre').href = LINKS.aientegre;
  $('link-feedback').href = LINKS.feedback;
  $('link-updates').hidden = !LINKS.updates;
  if (LINKS.updates) $('link-updates').href = LINKS.updates;
  const lang = locale();
  const box = $('changelog');
  box.innerHTML = '';
  for (const [ver, date] of RELEASES) {
    const d = document.createElement('div');
    d.className = 'release';
    d.innerHTML = '<b></b><ul></ul>';
    d.querySelector('b').textContent = ver + ' ';
    const when = document.createElement('span');
    when.textContent = new Date(date + 'T12:00:00').toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric' });
    d.querySelector('b').appendChild(when);
    for (const l of lines(`rel_${ver.replaceAll('.', '_')}`)) {
      const li = document.createElement('li'); li.textContent = l; d.querySelector('ul').appendChild(li);
    }
    box.appendChild(d);
  }
  const ul = $('roadmap');
  ul.innerHTML = '';
  for (const l of lines('roadmap')) { const li = document.createElement('li'); li.textContent = l; ul.appendChild(li); }
}
function aboutView(on) {
  document.body.classList.toggle('about-on', on);
  $('about').hidden = !on;
  $('btn-about').classList.toggle('on', on);
  if (on) {
    if (!$('history').hidden) historyView(false);
    if (!$('server').hidden) serverView(false);
    if (!$('cc').hidden) ccView(false);
    if (!$('tasks').hidden) tasksView(false); if (!$('notes').hidden) notesView(false);
    settingsView(false);
    fillAbout();
  }
}
$('btn-about').addEventListener('click', () => aboutView($('about').hidden));
document.querySelectorAll('.made-by').forEach((b) => b.addEventListener('click', () => aboutView(true)));
$('history-clear').addEventListener('click', () => {
  if (!clearArmed) { clearArmed = true; renderHistory(); setTimeout(() => { clearArmed = false; renderHistory(); }, 4000); return; }
  clearArmed = false;
  post({ type: 'clear_history' });
});

// ---------------------------------------------------------------- server view (tmux sessions over SSH)
const tmuxPending = new Map();
let tmuxNext = 1;
function tmux(req) {
  return new Promise((resolve) => {
    const id = tmuxNext++;
    tmuxPending.set(id, resolve);
    post({ type: 'tmux', id, where: srvWhere, ...req });
  });
}
const srvInput = $('srv-input');
let srvSession = '';
let srvTimer = null;
let srvReading = false;
const SRV_LAST = 'errand.srvSession';
// Which computer's tmux the view shows: this one or the server.
let srvWhere = 'local';
const SRV_WHERE = 'errand.srvWhere';
try { if (localStorage.getItem(SRV_WHERE) === 'server') srvWhere = 'server'; } catch {}
const srvLastKey = () => (srvWhere === 'local' ? `${SRV_LAST}.local` : SRV_LAST);
function srvSetWhere(where) {
  srvWhere = where === 'server' ? 'server' : 'local';
  try { localStorage.setItem(SRV_WHERE, srvWhere); } catch {}
  document.querySelectorAll('.srv-tab').forEach((b) => b.classList.toggle('on', b.dataset.where === srvWhere));
  $('srv-session').title = t(srvWhere === 'local' ? 'srvLocalSession' : 'srvSession');
}

function srvNote(text, isError) {
  const n = $('srv-note');
  n.hidden = !text;
  n.textContent = text || '';
  n.classList.toggle('err', !!isError);
}
function srvError(r) {
  if (r.code === 'license') return t('bridgeOld');
  if (r.code === 'no_tmux' && srvWhere === 'local') return t(IS_WIN ? 'srvNoTmuxWin' : 'srvNoTmuxLocal');
  return r.code === 'no_server' ? t('srvNoServer') : t('srvError', r.error || '');
}

async function srvList() {
  srvSetWhere(srvWhere);
  const where = srvWhere;
  const r = await tmux({ op: 'list' });
  if (where !== srvWhere) return;
  if (!r.ok) { $('srv-session').innerHTML = ''; srvSession = ''; $('srv-screen').textContent = ''; srvNote(srvError(r), true); return; }
  const sel = $('srv-session');
  sel.innerHTML = '';
  for (const s of r.sessions) {
    const o = document.createElement('option');
    o.value = s.name;
    o.textContent = s.command ? `${s.name} · ${s.command}` : s.name;
    sel.appendChild(o);
  }
  if (!r.sessions.length) { srvNote(t(where === 'local' ? 'srvNoSessionsLocal' : 'srvNoSessions')); srvSession = ''; $('srv-screen').textContent = ''; return; }
  let last = '';
  try { last = localStorage.getItem(srvLastKey()) || ''; } catch {}
  const pick = [srvSession, last].find((n) => r.sessions.some((s) => s.name === n)) || r.sessions[0].name;
  sel.value = pick;
  srvPick(pick);
}

function srvPick(name) {
  srvSession = name;
  try { localStorage.setItem(srvLastKey(), name); } catch {}
  srvInput.placeholder = t('srvPlaceholder', name);
  srvInput.title = t('srvDigitHint');
  srvNote('');
  $('srv-screen').textContent = '';
  delete $('srv-screen').dataset.raw;
  srvRead(true);
}

let srvAgain = false;
// ---- terminal colours: SGR escape codes from `tmux capture-pane -e` -> styled spans (never innerHTML)
const ANSI16 = ['#3b3b39', '#e06c75', '#98c379', '#e5c07b', '#61afef', '#c678dd', '#56b6c2', '#d8d6d0',
  '#6f6d68', '#ff7b86', '#b5e890', '#ffd68a', '#82c4ff', '#dda0f0', '#7fd8e0', '#ffffff'];
function color256(n) {
  if (n < 16) return ANSI16[n];
  if (n >= 232) { const v = 8 + (n - 232) * 10; return `rgb(${v},${v},${v})`; }
  n -= 16;
  const c = (v) => (v ? 55 + v * 40 : 0);
  return `rgb(${c(Math.floor(n / 36))},${c(Math.floor(n / 6) % 6)},${c(n % 6)})`;
}
function applySgr(st, params) {
  const p = params.length ? params : [0];
  for (let i = 0; i < p.length; i++) {
    const n = p[i];
    if (n === 0) { st.fg = st.bg = null; st.bold = st.dim = st.italic = st.under = st.inverse = false; }
    else if (n === 1) st.bold = true;
    else if (n === 2) st.dim = true;
    else if (n === 3) st.italic = true;
    else if (n === 4) st.under = true;
    else if (n === 7) st.inverse = true;
    else if (n === 22) st.bold = st.dim = false;
    else if (n === 23) st.italic = false;
    else if (n === 24) st.under = false;
    else if (n === 27) st.inverse = false;
    else if (n >= 30 && n <= 37) st.fg = ANSI16[n - 30];
    else if (n >= 90 && n <= 97) st.fg = ANSI16[n - 82];
    else if (n === 39) st.fg = null;
    else if (n >= 40 && n <= 47) st.bg = ANSI16[n - 40];
    else if (n >= 100 && n <= 107) st.bg = ANSI16[n - 92];
    else if (n === 49) st.bg = null;
    else if (n === 38 || n === 48) {
      let col = null;
      if (p[i + 1] === 5) { col = color256(p[i + 2] || 0); i += 2; }
      else if (p[i + 1] === 2) { col = `rgb(${p[i + 2] || 0},${p[i + 3] || 0},${p[i + 4] || 0})`; i += 4; }
      if (n === 38) st.fg = col; else st.bg = col;
    }
  }
}
function renderAnsi(el, raw) {
  const frag = document.createDocumentFragment();
  const st = { fg: null, bg: null, bold: false, dim: false, italic: false, under: false, inverse: false };
  for (const line of raw.split('\n')) {
    const parts = line.split(/\x1b\[([0-9;]*)m/); // text, params, text, params, ...
    const visible = parts.filter((_, i) => i % 2 === 0).join('');
    if ((visible.match(/[─━═]/g) || []).length > 20 && /^[─━═\s]+$/.test(visible)) { // full-width separator: one thin rule
      const hr = document.createElement('span'); hr.className = 'rule'; frag.appendChild(hr);
      parts.forEach((x, i) => { if (i % 2) applySgr(st, x.split(';').filter(Boolean).map(Number)); });
      continue;
    }
    parts.forEach((x, i) => {
      if (i % 2) { applySgr(st, x.split(';').filter(Boolean).map(Number)); return; }
      if (!x) return;
      const s = document.createElement('span');
      s.textContent = x;
      const fg = st.inverse ? (st.bg || '#1e1e1c') : st.fg;
      const bg = st.inverse ? (st.fg || '#e8e6e1') : st.bg;
      if (fg) s.style.color = fg;
      if (bg) s.style.background = bg;
      if (st.bold) s.style.fontWeight = '700';
      if (st.dim) s.style.opacity = '.6';
      if (st.italic) s.style.fontStyle = 'italic';
      if (st.under) s.style.textDecoration = 'underline';
      frag.appendChild(s);
    });
    frag.appendChild(document.createTextNode('\n'));
  }
  el.replaceChildren(frag);
}

async function srvRead(force) {
  if (!srvSession) return;
  if (srvReading) { srvAgain = true; return; } // read again once the current one is back
  srvReading = true;
  const name = srvSession;
  const r = await tmux({ op: 'read', session: name });
  srvReading = false;
  if (srvAgain || name !== srvSession) { srvAgain = false; return srvRead(true); }
  if (!r.ok) { srvNote(srvError(r), true); return; }
  const screen = $('srv-screen');
  const atBottom = screen.scrollHeight - screen.scrollTop - screen.clientHeight < 40;
  if (screen.dataset.raw !== r.text) { screen.dataset.raw = r.text; renderAnsi(screen, r.text); }
  if (force || atBottom) screen.scrollTop = screen.scrollHeight;
}

function srvPoll(on) {
  clearInterval(srvTimer);
  srvTimer = on ? setInterval(() => { if (!document.hidden) srvRead(); }, 2500) : null;
}

function serverView(on) {
  document.body.classList.toggle('server-on', on);
  $('server').hidden = !on;
  $('btn-server').classList.toggle('on', on);
  srvPoll(on);
  if (on) { if (!$('history').hidden) historyView(false); if (!$('about').hidden) aboutView(false); if (!$('cc').hidden) ccView(false); if (!$('tasks').hidden) tasksView(false); if (!$('notes').hidden) notesView(false); settingsView(false); srvList(); srvInput.focus(); } else input.focus();
}

async function srvKey(key) {
  if (!srvSession) return;
  const r = await tmux({ op: 'key', session: srvSession, key });
  if (!r.ok) srvNote(srvError(r), true);
  setTimeout(() => srvRead(true), 400);
}

// Pictures pasted into the message box: the bridge saves them next to the session and puts their paths in the message.
let srvImages = [];
function renderSrvImages() {
  const box = $('srv-attachments');
  box.hidden = !srvImages.length;
  box.innerHTML = '';
  srvImages.forEach((a, i) => {
    const d = document.createElement('div');
    d.className = 'thumb';
    d.innerHTML = '<img alt=""><button type="button">×</button>';
    d.querySelector('img').src = a.url;
    d.querySelector('button').setAttribute('aria-label', t('remove'));
    d.querySelector('button').addEventListener('click', () => { srvImages.splice(i, 1); renderSrvImages(); });
    box.appendChild(d);
  });
}
srvInput.addEventListener('paste', (e) => {
  for (const item of e.clipboardData.items) {
    if (!/^image\/(png|jpeg|webp|gif)$/.test(item.type)) continue;
    e.preventDefault();
    const file = item.getAsFile();
    if (file.size > 5 * 1024 * 1024 || srvImages.length >= 4) { srvNote(t('srvImageLimit'), true); continue; }
    const reader = new FileReader();
    reader.onload = () => { srvImages.push({ mediaType: file.type, data: reader.result.split(',')[1], url: reader.result }); renderSrvImages(); };
    reader.readAsDataURL(file);
  }
});
async function srvSend() {
  const text = srvInput.value;
  if ((!text.trim() && !srvImages.length) || !srvSession) return;
  // A lone digit answers a menu ("1. …", "2. …"): press the key instead of pasting text + Enter.
  if (!srvImages.length && /^\s*[1-9]\s*$/.test(text)) { srvInput.value = ''; return srvKey(text.trim()); }
  $('srv-send').disabled = true;
  const r = await tmux({ op: 'send', session: srvSession, text, images: srvImages.map((a) => ({ mediaType: a.mediaType, data: a.data })) });
  $('srv-send').disabled = false;
  if (!r.ok) { srvNote(srvError(r), true); return; }
  srvInput.value = '';
  srvImages = []; renderSrvImages();
  srvNote(t('srvSent', srvSession));
  setTimeout(() => srvRead(true), 800);
}

$('btn-server').addEventListener('click', () => serverView($('server').hidden));
$('srv-session').addEventListener('change', (e) => srvPick(e.target.value));
$('srv-refresh').addEventListener('click', () => srvList());
document.querySelectorAll('.srv-tab').forEach((b) => b.addEventListener('click', () => {
  if (srvWhere === b.dataset.where) return;
  srvSetWhere(b.dataset.where);
  srvSession = '';
  srvList();
}));
$('srv-composer').addEventListener('submit', (e) => { e.preventDefault(); srvSend(); });
// Keyboard: with the message box empty, or with the screen focused, navigation keys go to the session.
const NAV_KEYS = { ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Escape: 'Escape', Tab: 'Tab' };
function navKey(e) {
  if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return null;
  if (e.key === 'Tab' && e.shiftKey) return 'BTab';
  return NAV_KEYS[e.key] || null;
}
srvInput.addEventListener('keydown', (e) => {
  const key = !srvInput.value && navKey(e);
  if (key) { e.preventDefault(); srvKey(key); return; }
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    if (srvInput.value.trim()) srvSend(); else srvKey('Enter');
  }
});
$('srv-screen').addEventListener('keydown', (e) => {
  let key = navKey(e);
  if (!key && !e.metaKey && !e.ctrlKey && !e.altKey) {
    if (e.key === 'Enter') key = 'Enter';
    else if (e.key === ' ') key = 'Space';
    else if (/^[1-9]$/.test(e.key)) key = e.key;
    else if (e.key.length === 1) { srvInput.focus(); return; } // typing text goes to the message box
  }
  if (key) { e.preventDefault(); srvKey(key); }
});
document.querySelectorAll('.srv-key').forEach((b) => b.addEventListener('click', () => srvKey(b.dataset.key)));

// ---------------------------------------------------------------- Claude Code sessions (this computer's and the server's)
// Panel only: the host reads the transcripts; the agent never sees them (they hold the user's secrets).
function ccReq(req) {
  return new Promise((resolve) => {
    const id = tmuxNext++;
    tmuxPending.set(id, resolve);
    post({ type: 'cc', id, ...req });
  });
}
let ccWhere = 'local';
let ccSessions = [];
let ccOpen = null; // the session shown in the detail view
let ccBefore = 0;
const CC_WHERE = 'errand.ccWhere';
try { if (localStorage.getItem(CC_WHERE) === 'server') ccWhere = 'server'; } catch {}

function ccError(r) {
  if (r.code === 'license') return t('bridgeOld');
  if (r.code === 'no_server') return t('srvNoServer');
  return t('srvError', r.error || '');
}
function ccNote(id, text, isError) {
  const n = $(id);
  n.hidden = !text;
  n.textContent = text || '';
  n.classList.toggle('err', !!isError);
}
function ago(ms) {
  const sec = (ms - Date.now()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' });
  for (const [unit, n] of [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]]) {
    if (Math.abs(sec) >= n) return rtf.format(Math.round(sec / n), unit);
  }
  return rtf.format(0, 'minute');
}
const project = (cwd) => (cwd || '').split('/').filter(Boolean).pop() || cwd || '?';

function ccTabs() {
  document.querySelectorAll('.cc-tab').forEach((b) => b.classList.toggle('on', b.dataset.where === ccWhere));
}
async function ccList() {
  ccTabs();
  ccNote('cc-note', t('ccLoading'));
  $('cc-list').innerHTML = '';
  const where = ccWhere;
  const r = await ccReq({ op: 'list', where });
  if (where !== ccWhere) return;
  if (!r.ok) { ccSessions = []; ccNote('cc-note', ccError(r), true); return; }
  ccSessions = r.sessions || [];
  ccNote('cc-note', ccSessions.length ? '' : t('ccEmpty'));
  ccRender();
}
function ccRender() {
  const q = $('cc-search').value.trim().toLocaleLowerCase(locale());
  const ul = $('cc-list');
  ul.innerHTML = '';
  for (const s of ccSessions) {
    if (q && !`${s.title} ${s.cwd}`.toLocaleLowerCase(locale()).includes(q)) continue;
    const li = document.createElement('li');
    li.innerHTML = '<button type="button"><span class="h-title"></span><span class="h-meta"></span></button>';
    li.querySelector('.h-title').textContent = s.title || t('ccUntitled');
    const meta = li.querySelector('.h-meta');
    if (s.active) {
      const b = document.createElement('span');
      b.className = 'cc-badge';
      b.textContent = t(s.active.status === 'busy' ? 'ccBusy' : 'ccOpenNow');
      meta.appendChild(b);
    }
    meta.appendChild(document.createTextNode(`${project(s.cwd)} · ${ago(s.updated)}`));
    meta.title = s.cwd;
    li.querySelector('button').addEventListener('click', () => ccShow(s));
    ul.appendChild(li);
  }
}

async function ccShow(s) {
  ccOpen = s;
  ccBefore = 0;
  $('cc-browse').hidden = true;
  $('cc-detail').hidden = false;
  $('cc-title').textContent = s.title || t('ccUntitled');
  $('cc-meta').textContent = `${s.cwd} · ${ago(s.updated)}`;
  $('cc-meta').title = s.cwd;
  $('cc-msg-list').innerHTML = '';
  $('cc-more').hidden = true;
  const where = ccWhere;
  const resume = $('cc-resume');
  resume.textContent = t(where === 'server' ? 'ccResumeServer' : 'ccResumeLocal');
  resume.disabled = !!s.active;
  $('cc-resume-rc').disabled = !!s.active;
  $('cc-resume-rc').title = t('ccResumeRcHint');
  ccStopButton(s);
  ccNote('cc-detail-note', ccActiveText(s));
  if (s.active) ccTmuxCheck(s, where);
  $('cc-cmd').textContent = `cd '${s.cwd.replace(/'/g, "'\\''")}' && claude --resume ${s.id}`;
  $('cc-cmd-copy').textContent = t('copy');
  await ccPage(true);
}
async function ccPage(first) {
  const s = ccOpen;
  if (!s) return;
  $('cc-more').disabled = true;
  if (first) ccNote('cc-detail-note', t('ccLoading'));
  const r = await ccReq({ op: 'read', where: ccWhere, sessionId: s.id, before: first ? undefined : ccBefore });
  $('cc-more').disabled = false;
  if (ccOpen !== s) return;
  if (!r.ok) { ccNote('cc-detail-note', ccError(r), true); return; }
  if (first) ccNote('cc-detail-note', ccActiveText(s));
  ccBefore = r.more || 0;
  $('cc-more').hidden = !ccBefore;
  const box = $('cc-msgs');
  const list = $('cc-msg-list');
  const oldHeight = box.scrollHeight;
  const frag = document.createDocumentFragment();
  for (const m of r.messages) {
    const d = document.createElement('div');
    d.className = `cc-msg ${m.role}`;
    d.textContent = m.text;
    if (m.at) d.title = new Date(m.at).toLocaleString(locale());
    frag.appendChild(d);
  }
  if (!r.messages.length && first && !ccBefore) { const p = document.createElement('p'); p.className = 'hint'; p.textContent = t('ccNoMessages'); frag.appendChild(p); }
  list.prepend(frag);
  if (first) box.scrollTop = box.scrollHeight;
  else box.scrollTop = box.scrollHeight - oldHeight; // keep the reader where they were
}
const ccActiveText = (s) => (!s.active ? '' : t(s.tmux ? 'ccInTmuxNote' : 'ccActiveNote'));
// An open session that runs in a tmux session of Errand's ("Continue in Terminal" starts it in `cc-<id8>`): the panel
// can type into it, so the first button opens it in the terminal view instead of being greyed out.
async function ccTmuxCheck(s, where) {
  const name = `cc-${s.id.slice(0, 8)}`;
  const r = await tmux({ op: 'list', where });
  if (ccOpen !== s || !r.ok || !r.sessions?.some((x) => x.name === name)) return;
  s.tmux = name;
  const b = $('cc-resume');
  b.disabled = false;
  b.textContent = t('ccWriteHere');
  ccNote('cc-detail-note', ccActiveText(s));
}
// rc: with Remote Control, so it also shows in claude.ai/code and the Claude app.
async function ccResume(rc) {
  const s = ccOpen;
  if (!s) return;
  if (!rc && s.active && s.tmux) { srvSetWhere(ccWhere); srvSession = s.tmux; serverView(true); return; }
  const buttons = [$('cc-resume'), $('cc-resume-rc')];
  buttons.forEach((b) => { b.disabled = true; });
  const r = await ccReq({ op: 'resume', where: ccWhere, sessionId: s.id, rc });
  buttons.forEach((b) => { b.disabled = false; });
  if (r.ok && r.tmux) { srvSetWhere(r.where || ccWhere); srvSession = r.tmux; serverView(true); return; } // the terminal view shows the new tmux session
  if (r.ok) { ccNote('cc-detail-note', t(rc ? 'ccResumedRc' : 'ccResumedLocal')); return; }
  if (r.code === 'active') { buttons.forEach((b) => { b.disabled = true; }); ccNote('cc-detail-note', t('ccActiveNote')); return; }
  if (r.code === 'no_terminal') { ccNote('cc-detail-note', t('ccNoTerminal')); return; }
  ccNote('cc-detail-note', ccError(r), true);
}
// Ending an open session takes two clicks: the first one says what will happen.
let ccStopArmed = false;
function ccStopButton(s) {
  const b = $('cc-stop');
  ccStopArmed = false;
  b.hidden = !s.active;
  b.disabled = false;
  b.classList.remove('confirm');
  b.textContent = t('ccStop');
}
async function ccStop() {
  const s = ccOpen;
  if (!s?.active) return;
  const b = $('cc-stop');
  if (!ccStopArmed) {
    ccStopArmed = true;
    b.classList.add('confirm');
    b.textContent = t('ccStopConfirm');
    ccNote('cc-detail-note', t(s.active.status === 'busy' ? 'ccStopAskBusy' : 'ccStopAsk'));
    return;
  }
  b.disabled = true;
  const r = await ccReq({ op: 'stop', where: ccWhere, sessionId: s.id });
  if (ccOpen !== s) return;
  if (!r.ok) { ccStopButton(s); ccNote('cc-detail-note', r.code === 'still_running' ? t('ccStopFailed') : ccError(r), true); return; }
  delete s.active;
  delete s.tmux;
  ccStopButton(s);
  $('cc-resume').textContent = t(ccWhere === 'server' ? 'ccResumeServer' : 'ccResumeLocal');
  $('cc-resume').disabled = false;
  $('cc-resume-rc').disabled = false;
  ccNote('cc-detail-note', t('ccStopped'));
  ccRender();
}
function ccBack() {
  ccOpen = null;
  $('cc-detail').hidden = true;
  $('cc-browse').hidden = false;
}
function ccView(on) {
  document.body.classList.toggle('cc-on', on);
  $('cc').hidden = !on;
  $('btn-cc').classList.toggle('on', on);
  if (on) {
    if (!$('history').hidden) historyView(false);
    if (!$('server').hidden) serverView(false);
    if (!$('about').hidden) aboutView(false);
    if (!$('tasks').hidden) tasksView(false); if (!$('notes').hidden) notesView(false);
    settingsView(false);
    ccBack();
    ccList();
  }
}
$('btn-cc').addEventListener('click', () => ccView($('cc').hidden));
document.querySelectorAll('.cc-tab').forEach((b) => b.addEventListener('click', () => {
  if (ccWhere === b.dataset.where) return;
  ccWhere = b.dataset.where;
  try { localStorage.setItem(CC_WHERE, ccWhere); } catch {}
  ccList();
}));
$('cc-refresh').addEventListener('click', () => ccList());
$('cc-search').addEventListener('input', ccRender);
$('cc-back').addEventListener('click', ccBack);
$('cc-more').addEventListener('click', () => ccPage(false));
$('cc-resume').addEventListener('click', () => ccResume(false));
$('cc-resume-rc').addEventListener('click', () => ccResume(true));
$('cc-stop').addEventListener('click', ccStop);
$('cc-cmd-copy').addEventListener('click', async (e) => {
  try { await navigator.clipboard.writeText($('cc-cmd').textContent); e.target.textContent = t('copied'); } catch {}
});

// ---------------------------------------------------------------- scheduled tasks
// The background keeps the schedules (storage.local) and runs them; this view lists and edits them.
let schedules = [];
let taskEditing = null; // id of the task in the form, '' for a new one
let taskDeleteArmed = null;
const TASK_MINUTES = [10, 15, 30, 60, 120, 180, 360, 720, 1440];
function duration(min) {
  const [n, unit] = min % 60 ? [min, 'minute'] : [min / 60, 'hour'];
  return new Intl.NumberFormat(locale(), { style: 'unit', unit, unitDisplay: 'long' }).format(n);
}
const dayName = (d) => new Intl.DateTimeFormat(locale(), { weekday: 'short' }).format(new Date(2024, 0, 7 + d)); // 2024-01-07 is a Sunday
function taskWhenText(s) {
  if (s.when.type === 'manual') return t('taskManual');
  if (s.when.type === 'every') return t('taskEveryN', duration(s.when.minutes));
  const days = s.when.days?.length && s.when.days.length < 7 ? s.when.days.map(dayName).join(', ') : t('taskEveryDay');
  return t('taskDailyAt', s.when.time, days);
}
function renderTasks() {
  // A bridge from before 1.12 refuses assistants: the list stays (to pause or delete) but nothing new is set up until it is updated.
  const old = hostState?.status === 'ready' && !!hostState?.bridgeOld;
  $('tasks-pro').hidden = !old;
  $('task-new').hidden = old;
  $('as-form').hidden = old;
  const ul = $('tasks-list');
  ul.innerHTML = '';
  $('tasks-empty').hidden = schedules.length > 0;
  for (const s of schedules) {
    const li = document.createElement('li');
    li.classList.toggle('off', !s.enabled);
    li.innerHTML = '<div class="task-top"><strong></strong><span class="task-badge"></span></div><div class="h-meta task-when"></div>'
      + '<div class="task-last" hidden></div><div class="task-actions"></div>';
    li.querySelector('strong').textContent = s.name;
    const badge = li.querySelector('.task-badge');
    badge.textContent = t(s.mode === 'auto' ? 'taskBadgeAuto' : 'taskBadgeAsk');
    badge.classList.toggle('auto', s.mode === 'auto');
    const next = s.enabled && s.nextAt ? ` · ${t('taskNext', ago(s.nextAt))}` : s.enabled ? '' : ` · ${t('taskPaused')}`;
    li.querySelector('.task-when').textContent = `${taskWhenText(s)} · ${s.sites.join(', ')}${next}`;
    if (s.last) {
      const last = li.querySelector('.task-last');
      last.hidden = false;
      last.classList.add(s.last.status);
      last.textContent = `${t(`taskStatus_${s.last.status === 'license' ? 'error' : s.last.status}`)} · ${ago(s.last.at)}${s.last.summary ? ` · ${s.last.summary}` : ''}`;
      last.title = s.last.summary || '';
    }
    const actions = li.querySelector('.task-actions');
    const add = (label, fn, cls) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      if (cls) b.className = cls;
      b.addEventListener('click', fn);
      actions.appendChild(b);
      return b;
    };
    add(t('taskRun'), () => { post({ type: 'schedule', op: 'run', scheduleId: s.id }); tasksView(false); });
    if (s.convId) add(t('taskOpen'), () => { post({ type: 'schedule', op: 'open', scheduleId: s.id }); tasksView(false); });
    add(t(s.enabled ? 'taskPause' : 'taskResume'), () => post({ type: 'schedule', op: 'toggle', scheduleId: s.id }));
    const recs = recordsOf(s).length;
    if (recs) add(t('taskRecords', String(recs)), () => showRecords(s));
    add(t('taskEdit'), () => taskForm(s));
    add(t(taskDeleteArmed === s.id ? 'taskDeleteConfirm' : 'taskDelete'), () => {
      if (taskDeleteArmed !== s.id) { taskDeleteArmed = s.id; renderTasks(); return; }
      taskDeleteArmed = null;
      post({ type: 'schedule', op: 'delete', scheduleId: s.id });
    }, 'danger');
    ul.appendChild(li);
  }
}
function taskForm(s) {
  taskEditing = s ? s.id : '';
  $('tasks-browse').hidden = true;
  $('task-form').hidden = false;
  $('task-error').hidden = true;
  $('task-name').value = s?.name || '';
  $('task-text').value = s?.text || '';
  $('task-sites').value = s?.sites.join(', ') || '';
  const when = s?.when || { type: 'every', minutes: 60 };
  document.querySelector(`input[name=task-when][value=${when.type}]`).checked = true;
  $('task-minutes').value = String(when.type === 'every' ? when.minutes : 60);
  if (!$('task-minutes').value) $('task-minutes').value = '60';
  $('task-time').value = when.type === 'daily' ? when.time : '09:00';
  const days = when.type === 'daily' && when.days?.length ? when.days : [0, 1, 2, 3, 4, 5, 6];
  document.querySelectorAll('#task-days input').forEach((c) => { c.checked = days.includes(Number(c.value)); });
  document.querySelector(`input[name=task-mode][value=${s?.mode || 'ask'}]`).checked = true;
  // which model this assistant runs with: the panel's choice unless it has its own
  $('task-model').innerHTML = '';
  for (const [id, name] of [['', t('taskModelDefault')], ...MODELS]) { const o = document.createElement('option'); o.value = id; o.textContent = id ? [name, settings.modelVersions?.[id]].filter(Boolean).join(' ') : name; $('task-model').appendChild(o); }
  $('task-model').value = s?.model || '';
  const recs = s ? recordsOf(s).length : 0;
  $('task-records').hidden = !s;
  $('task-records-text').textContent = recs ? t('taskRecordsHave', String(recs)) : t('taskRecordsNone');
  $('task-records-open').hidden = !recs;
  $('task-records-open').onclick = () => showRecords(s);
  taskFormSync();
  $('task-name').focus();
}
function taskFormSync() {
  const daily = document.querySelector('input[name=task-when]:checked').value === 'daily';
  $('task-days').hidden = !daily;
  $('task-auto-warn').hidden = document.querySelector('input[name=task-mode]:checked').value !== 'auto';
}
function taskFormClose() {
  taskEditing = null;
  $('task-form').hidden = true;
  $('tasks-browse').hidden = false;
  renderTasks();
}
let taskReq = 1;
const taskWaits = new Map();
function taskSave(e) {
  e.preventDefault();
  const kind = document.querySelector('input[name=task-when]:checked').value;
  const daily = kind === 'daily';
  const days = [...document.querySelectorAll('#task-days input:checked')].map((c) => Number(c.value));
  const schedule = {
    id: taskEditing || undefined,
    name: $('task-name').value, text: $('task-text').value, sites: $('task-sites').value,
    mode: document.querySelector('input[name=task-mode]:checked').value,
    model: $('task-model').value,
    when: kind === 'manual' ? { type: 'manual' } : daily ? { type: 'daily', time: $('task-time').value || '09:00', days: days.length === 7 ? [] : days } : { type: 'every', minutes: Number($('task-minutes').value) },
    enabled: taskEditing ? schedules.find((x) => x.id === taskEditing)?.enabled !== false : true,
  };
  if (daily && !days.length) { $('task-error').hidden = false; $('task-error').textContent = t('taskNoDays'); return; }
  const id = taskReq++;
  taskWaits.set(id, (r) => {
    if (r.ok) { taskFormClose(); return; }
    $('task-error').hidden = false;
    $('task-error').textContent = t('taskInvalid');
  });
  post({ type: 'schedule', op: 'save', id, schedule });
}
function tasksView(on) {
  document.body.classList.toggle('tasks-on', on);
  $('tasks').hidden = !on;
  $('btn-tasks').classList.toggle('on', on);
  if (on) {
    if (!$('history').hidden) historyView(false);
    if (!$('server').hidden) serverView(false);
    if (!$('about').hidden) aboutView(false);
    if (!$('cc').hidden) ccView(false);
    if (!$('notes').hidden) notesView(false);
    settingsView(false);
    taskFormClose();
    post({ type: 'schedule', op: 'list' });
    getNotes().then((n) => { notes = n; if (!$('tasks').hidden && taskEditing == null) renderTasks(); }); // for each card's record count
  }
}
for (const m of TASK_MINUTES) {
  const o = document.createElement('option');
  o.value = String(m);
  o.textContent = duration(m);
  $('task-minutes').appendChild(o);
}
for (const d of [1, 2, 3, 4, 5, 6, 0]) {
  const l = document.createElement('label');
  l.innerHTML = `<input type="checkbox" value="${d}"> <span></span>`;
  l.querySelector('span').textContent = dayName(d);
  $('task-days').appendChild(l);
}
$('btn-tasks').addEventListener('click', () => tasksView($('tasks').hidden));
$('task-new').addEventListener('click', () => taskForm(null));
// "Set up an assistant": the sentence goes to the agent in a chat of its own; it does the job once and saves it (assistant_save).
function assistantChat(text) {
  tasksView(false);
  post({ type: 'send', fresh: true, text });
}
$('as-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const job = $('as-text').value.trim();
  if (!job) { $('as-text').focus(); return; }
  $('as-text').value = '';
  assistantChat(t('assistantBuildMsg', job));
});
$('as-suggest').addEventListener('click', () => assistantChat(t('assistantSuggestMsg')));
$('task-cancel').addEventListener('click', taskFormClose);
$('task-form').addEventListener('submit', taskSave);
$('task-form').addEventListener('change', taskFormSync);

connect();
input.focus();

if (FULL) {
  document.title = `Errand · ${t('settings')}`;
  settingsView(true);
  // #skills etc. opens that section
  const fromHash = () => { const p = location.hash.slice(1); if (document.querySelector(`.set-page[data-page="${CSS.escape(p)}"]`)) setPage(p); };
  fromHash();
  addEventListener('hashchange', fromHash);
}
