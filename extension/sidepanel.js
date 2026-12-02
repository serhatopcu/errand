// Side panel: chat view. All state lives in the background; the panel only renders.
const $ = (id) => document.getElementById(id);
const t = (key, ...subs) => chrome.i18n.getMessage(key, subs.map(String)) || key;

for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
for (const el of document.querySelectorAll('[data-i18n-title]')) { el.title = t(el.dataset.i18nTitle); el.setAttribute('aria-label', el.title); }
for (const el of document.querySelectorAll('[data-i18n-placeholder]')) el.placeholder = t(el.dataset.i18nPlaceholder);
document.documentElement.lang = chrome.i18n.getUILanguage();
const log = $('log');
const input = $('input');
const MODEL_NAMES = { sonnet: 'Sonnet', opus: 'Opus', haiku: 'Haiku' };

let port;
let events = [];
let busy = false;
let settings = { model: 'sonnet', mode: 'ask', allowedSites: [] };
let hostState = { status: 'connecting', error: '' };
let attachments = []; // { mediaType, data, url }
const nodes = []; // events[i] -> DOM node

// ---------------------------------------------------------------- connection
function connect() {
  port = chrome.runtime.connect({ name: 'panel' });
  port.onMessage.addListener(onMessage);
  port.onDisconnect.addListener(() => setTimeout(connect, 500)); // reconnect if the service worker restarted
}
function post(msg) { port.postMessage(msg); }

function onMessage(m) {
  switch (m.op) {
    case 'init':
      events = m.events; busy = m.busy; settings = m.settings; hostState = m.host;
      renderAll(); renderSettings(); renderHost(); renderBusy();
      break;
    case 'push':
      events[m.idx] = m.ev; renderEvent(m.idx); scrollDown();
      break;
    case 'update':
      events[m.idx] = m.ev; renderEvent(m.idx); scrollDown();
      break;
    case 'reset':
      events = []; renderAll();
      break;
    case 'busy':
      busy = m.busy; renderBusy();
      break;
    case 'activity':
      $('activity-text').textContent = m.text;
      break;
    case 'host':
      hostState = m.host; renderHost();
      break;
    case 'settings':
      settings = m.settings; renderSettings();
      break;
    case 'tmux':
      tmuxPending.get(m.id)?.(m);
      tmuxPending.delete(m.id);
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
      el.innerHTML = `<strong></strong><div class="what"></div>
        <div class="btns">
          <button class="primary" data-d="once"></button>
          <button data-d="always"></button>
          <button data-d="deny"></button>
        </div>`;
      el.querySelector('[data-d=once]').textContent = t('permOnce');
      el.querySelector('[data-d=always]').textContent = t('permAlways');
      el.querySelector('[data-d=deny]').textContent = t('permDeny');
      el.querySelector('strong').textContent = t('permTitle', ev.domain) + status;
      el.querySelector('.what').textContent = ev.label;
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
  $('send').hidden = busy;
  $('stop').hidden = !busy;
  $('activity').hidden = !busy;
  if (busy) $('activity-text').textContent = t('activityWorking');
}

function renderHost() {
  const b = $('host-banner');
  if (hostState.status === 'ready' || hostState.status === 'connecting') { b.hidden = true; return; }
  b.hidden = false;
  if (hostState.status === 'not_installed') {
    b.innerHTML = '<strong></strong><br><span class="body"></span><br><code>./install.sh</code><br><button id="retry"></button>';
    b.querySelector('strong').textContent = t('hostNotInstalledTitle');
    b.querySelector('.body').textContent = t('hostNotInstalledBody');
  } else {
    b.innerHTML = '<strong></strong><br><span class="err"></span><br><button id="retry"></button>';
    b.querySelector('strong').textContent = t('hostErrorTitle');
    b.querySelector('.err').textContent = hostState.error || '';
  }
  b.querySelector('#retry').textContent = t('retry');
  b.querySelector('#retry').addEventListener('click', () => post({ type: 'retry_host' }));
}

function renderSettings() {
  $('set-model').value = settings.model;
  $('set-mode').value = settings.mode;
  $('model-tag').textContent = MODEL_NAMES[settings.model] || settings.model;
  $('mode-hint').textContent = settings.mode === 'ask' ? t('modeAskHint') : t('modeAutoHint');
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
    if (!line.trim()) { i++; continue; }
    const para = [];
    while (i < lines.length && lines[i].trim() && !/^(```|#{1,3}\s|\s*[-*]\s|\s*\d+[.)]\s)/.test(lines[i])) para.push(lines[i++]);
    html += `<p>${para.map(inline).join('<br>')}</p>`;
  }
  return html;
}

// ---------------------------------------------------------------- sending
async function send(text) {
  text = text.trim();
  if ((!text && !attachments.length) || busy) return;
  const win = await chrome.windows.getCurrent();
  post({
    type: 'send',
    text: text || 'Look at the attached image.',
    windowId: win.id,
    images: attachments.map(({ mediaType, data }) => ({ mediaType, data })),
  });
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
$('btn-new').addEventListener('click', () => { if (events.length) post({ type: 'new_chat' }); input.focus(); });
document.querySelectorAll('.chip').forEach((c) => c.addEventListener('click', () => send(c.textContent)));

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
function renderAttachments() {
  const box = $('attachments');
  box.hidden = !attachments.length;
  box.innerHTML = '';
  attachments.forEach((a, i) => {
    const d = document.createElement('div');
    d.className = 'thumb';
    d.innerHTML = '<img alt=""><button type="button">×</button>';
    d.querySelector('button').setAttribute('aria-label', t('remove'));
    d.querySelector('img').src = a.url;
    d.querySelector('button').addEventListener('click', () => { attachments.splice(i, 1); renderAttachments(); });
    box.appendChild(d);
  });
}

// settings
$('btn-settings').addEventListener('click', () => { $('settings').hidden = !$('settings').hidden; });
$('set-model').addEventListener('change', (e) => post({ type: 'settings', patch: { model: e.target.value } }));
$('set-mode').addEventListener('change', (e) => post({ type: 'settings', patch: { mode: e.target.value } }));

// ---------------------------------------------------------------- server view (tmux sessions over SSH)
const tmuxPending = new Map();
let tmuxNext = 1;
function tmux(req) {
  return new Promise((resolve) => {
    const id = tmuxNext++;
    tmuxPending.set(id, resolve);
    post({ type: 'tmux', id, ...req });
  });
}
const srvInput = $('srv-input');
let srvSession = '';
let srvTimer = null;
let srvReading = false;
const SRV_LAST = 'errand.srvSession';

function srvNote(text, isError) {
  const n = $('srv-note');
  n.hidden = !text;
  n.textContent = text || '';
  n.classList.toggle('err', !!isError);
}
function srvError(r) { return r.code === 'no_server' ? t('srvNoServer') : t('srvError', r.error || ''); }

async function srvList() {
  const r = await tmux({ op: 'list' });
  if (!r.ok) { srvNote(srvError(r), true); return; }
  const sel = $('srv-session');
  sel.innerHTML = '';
  for (const s of r.sessions) {
    const o = document.createElement('option');
    o.value = s.name;
    o.textContent = s.command ? `${s.name} · ${s.command}` : s.name;
    sel.appendChild(o);
  }
  if (!r.sessions.length) { srvNote(t('srvNoSessions')); srvSession = ''; $('srv-screen').textContent = ''; return; }
  let last = '';
  try { last = localStorage.getItem(SRV_LAST) || ''; } catch {}
  const pick = [srvSession, last].find((n) => r.sessions.some((s) => s.name === n)) || r.sessions[0].name;
  sel.value = pick;
  srvPick(pick);
}

function srvPick(name) {
  srvSession = name;
  try { localStorage.setItem(SRV_LAST, name); } catch {}
  srvInput.placeholder = t('srvPlaceholder', name);
  srvInput.title = t('srvDigitHint');
  srvNote('');
  $('srv-screen').textContent = '';
  srvRead(true);
}

let srvAgain = false;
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
  if (screen.textContent !== r.text) screen.textContent = r.text;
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
  if (on) { srvList(); srvInput.focus(); } else input.focus();
}

async function srvKey(key) {
  if (!srvSession) return;
  const r = await tmux({ op: 'key', session: srvSession, key });
  if (!r.ok) srvNote(srvError(r), true);
  setTimeout(() => srvRead(true), 400);
}

async function srvSend() {
  const text = srvInput.value;
  if (!text.trim() || !srvSession) return;
  // A lone digit answers a menu ("1. …", "2. …"): press the key instead of pasting text + Enter.
  if (/^\s*[1-9]\s*$/.test(text)) { srvInput.value = ''; return srvKey(text.trim()); }
  $('srv-send').disabled = true;
  const r = await tmux({ op: 'send', session: srvSession, text });
  $('srv-send').disabled = false;
  if (!r.ok) { srvNote(srvError(r), true); return; }
  srvInput.value = '';
  srvNote(t('srvSent', srvSession));
  setTimeout(() => srvRead(true), 800);
}

$('btn-server').addEventListener('click', () => serverView($('server').hidden));
$('srv-session').addEventListener('change', (e) => srvPick(e.target.value));
$('srv-refresh').addEventListener('click', () => srvList());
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

connect();
input.focus();
