// Errand. Copyright (c) 2026 Serhat Topcu (aientegre). Open source under the GNU AGPL v3: see LICENSE.
// The setup page (welcome.html): opens on first install. It shows, in plain words and pictures, how to put Errand's helper (the
// bridge) on this computer, and asks the background every 2 s where things stand (the background tries the helper again
// and, with a 1.13.7+ helper, whether Claude Code is there and signed in). When everything works it says Ready on its own.
import { t, setLanguage, language, locale } from './i18n.js';

const $ = (id) => document.getElementById(id);
await setLanguage((await chrome.storage.local.get('settings')).settings?.language || 'auto');
document.documentElement.lang = locale();
document.title = t('wPageTitle');
for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);

const plat = String(navigator.userAgentData?.platform || navigator.platform || '').toLowerCase();
const OS = /win/.test(plat) ? 'win' : /cros|chrome ?os/.test(plat) ? 'cros' : /linux|x11/.test(plat) ? 'linux' : 'mac';
const TERM = OS === 'win' ? 'PowerShell' : 'Terminal';
// The same command as INSTALL_CMD in sidepanel.js.
const INSTALL_CMD = OS === 'win' ? 'irm https://aientegre.com/errand/install.ps1 | iex' : 'curl -fsSL https://aientegre.com/errand/install | bash';
// Anthropic's own installer, for a computer that has the helper but lost Claude Code (re-running ours on Windows would find the helper in use).
const CLAUDE_CMD = OS === 'win' ? 'irm https://claude.ai/install.ps1 | iex' : 'curl -fsSL https://claude.ai/install.sh | bash';
const pick = (mac, win, linux) => (OS === 'win' ? win : OS === 'linux' ? linux : mac);

$('help-link').href = language() === 'tr' ? 'https://aientegre.com/errand' : 'https://aientegre.com/en/errand';
$('win-note').hidden = OS !== 'win';

// ---------------------------------------------------------------- the steps
const openPic = () => $(`tpl-open-${OS === 'win' ? 'win' : OS === 'linux' ? 'linux' : 'mac'}`).content.cloneNode(true);
$('t1-title').textContent = t('wT1Title', TERM);
$('t1-body').textContent = t(pick('wT1BodyMac', 'wT1BodyWin', 'wT1BodyLinux'));
$('pic-open-slot').append(openPic());
$('t3-body').textContent = t(pick('wT3BodyMac', 'wT3BodyWin', 'wT3BodyLinux'));

// The paste picture: this computer's window, the line pasted in, and the keys to press.
const SVG = 'http://www.w3.org/2000/svg';
function svgEl(name, attrs, text) {
  const e = document.createElementNS(SVG, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text != null) e.textContent = text;
  return e;
}
{
  const line = OS === 'win' ? `PS> ${INSTALL_CMD}` : `% ${INSTALL_CMD}`;
  $('term-line').textContent = line;
  $('term-cursor').setAttribute('x', 14);
  $('term-mac').style.display = OS === 'win' ? 'none' : '';
  $('term-win').style.display = OS === 'win' ? '' : 'none';
  if (OS === 'win') $('term-box').setAttribute('style', 'fill:#012456');
  const keys = pick([['⌘', 'V'], ['return']], [['Ctrl', 'V'], ['Enter']], [['Ctrl', 'Shift', 'V'], ['Enter']]);
  const g = $('paste-keys');
  let x = 2;
  keys.forEach((group, gi) => {
    if (gi) { g.append(svgEl('text', { class: 'txt', x: x + 14, y: 152, 'text-anchor': 'middle', style: 'font-size:20px' }, '→')); x += 30; }
    group.forEach((k, ki) => {
      if (ki) { g.append(svgEl('text', { class: 'txt', x: x + 10, y: 152, 'text-anchor': 'middle', style: 'font-size:18px' }, '+')); x += 20; }
      const w = Math.max(48, 18 + k.length * 10);
      g.append(svgEl('rect', { class: 'key', x, y: 122, width: w, height: 44, rx: 9 }));
      g.append(svgEl('text', { class: 'key-txt', x: x + w / 2, y: 150, 'text-anchor': 'middle', style: k.length === 1 ? 'font-size:18px' : '' }, k));
      x += w + 6;
    });
  });
}

// A line to copy: the text, and one big button that says Copied for a moment.
function setCopy(box, text) {
  if (box.dataset.text === text) return;
  box.dataset.text = text;
  box.querySelector('code').textContent = text;
  const b = box.querySelector('.copy');
  b.textContent = t('copy');
  b.onclick = async () => {
    try { await navigator.clipboard.writeText(text); } catch { return; }
    b.textContent = `✓ ${t('copied')}`;
    b.classList.add('done');
    clearTimeout(b.timer);
    b.timer = setTimeout(() => { b.textContent = t('copy'); b.classList.remove('done'); }, 2500);
  };
}
setCopy($('install-cmd'), INSTALL_CMD);
setCopy($('app-prompt'), t('wAppPrompt'));

// The two ways: Terminal first (fewest steps, and the sign-in happens in the same window), the Claude app second.
$('tab-term').innerHTML = '';
$('tab-term').append(t('wTabTerm', TERM), Object.assign(document.createElement('span'), { className: 'tag', textContent: t('wRecommended') }));
$('tab-app').textContent = t('wTabApp');
function showPath(which) {
  for (const [tab, panel] of [['tab-term', 'path-term'], ['tab-app', 'path-app']]) {
    const on = panel === which;
    $(tab).setAttribute('aria-selected', String(on));
    $(panel).hidden = !on;
  }
}
$('tab-term').addEventListener('click', () => showPath('path-term'));
$('tab-app').addEventListener('click', () => showPath('path-app'));

// ---------------------------------------------------------------- Open Errand
// The side panel opens only in answer to a click, so the window is known before the click comes.
let windowId = null;
chrome.windows.getCurrent().then((w) => { windowId = w.id; }).catch(() => {});
$('open-errand').addEventListener('click', () => {
  const show = () => { $('open-hint').hidden = false; };
  if (windowId == null) { show(); return; }
  try { chrome.sidePanel.open({ windowId }).catch(show); } catch { show(); }
});

// ---------------------------------------------------------------- where things stand
const ICONS = {
  ok: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  todo: '<svg viewBox="0 0 24 24"><path d="M12 6v7" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><circle cx="12" cy="18" r="1.8" fill="currentColor"/></svg>',
};
// The sign-in command by full path (a new terminal may not know `claude` yet), quoted for this computer's shell.
function loginCmd(parts) {
  if (!Array.isArray(parts) || parts.length < 3) return 'claude auth login';
  const prog = parts.slice(0, -2);
  if (OS === 'win') return `& ${prog.map((p) => `'${String(p).replace(/'/g, "''")}'`).join(' ')} auth login`;
  return `${prog.map((p) => (/^~?[A-Za-z0-9_./-]+$/.test(p) ? p : `'${String(p).replace(/'/g, "'\\''")}'`)).join(' ')} auth login`;
}

let state = 'checking';
let shown = '';
function render(host) {
  const setup = host?.setup;
  if (OS === 'cros') state = 'unsupported';
  else if (!host) state = 'checking';
  else if (host.status === 'ready') state = setup?.claude === 'missing' ? 'noclaude' : setup?.loggedIn === false ? 'login' : 'ready';
  else if (host.status === 'not_installed') state = 'none';
  else if (host.status === 'error') state = 'error';
  else state = 'checking';
  const login = state === 'login' ? loginCmd(setup?.login) : '';
  const key = JSON.stringify([state, login, state === 'error' ? host.error : '']);
  if (key === shown) return;
  shown = key;

  const look = { checking: 'checking', ready: 'ready', none: 'none', error: 'error', unsupported: 'error', noclaude: 'almost', login: 'almost' }[state];
  $('status').dataset.state = look;
  $('status-dot').innerHTML = state === 'checking' ? '' : state === 'ready' ? ICONS.ok : ICONS.todo;
  const text = {
    checking: [t('wChecking'), ''],
    ready: [t('wReadyTitle'), t('wReadyBody')],
    none: [t('wStNoneTitle'), t('wStNoneBody')],
    error: [t('wStErrorTitle'), t('wStErrorBody')],
    unsupported: [t('wStUnsupportedTitle'), t('wStUnsupportedBody')],
    noclaude: [t('wStNoClaudeTitle'), t('wStNoClaudeBody', TERM)],
    login: [t('wStLoginTitle'), t('wStLoginBody', TERM)],
  }[state];
  $('status-title').textContent = text[0];
  $('status-body').textContent = text[1];
  $('status-body').hidden = !text[1];

  // Claude Code missing or signed out: one line to run, with how to open the window it goes in.
  const oneLine = state === 'noclaude' || state === 'login';
  $('status-open').hidden = !oneLine;
  $('status-open').textContent = oneLine ? `${t('wT1Title', TERM)}: ${t(pick('wT1BodyMac', 'wT1BodyWin', 'wT1BodyLinux'))}` : '';
  $('status-pic').replaceChildren(...(oneLine ? [openPic()] : []));
  $('status-cmd').hidden = !oneLine;
  if (oneLine) setCopy($('status-cmd'), state === 'login' ? login : CLAUDE_CMD);

  $('lead').hidden = ['ready', 'noclaude', 'login'].includes(state); // "one thing is left: the helper" no longer holds once it's there
  $('ready-actions').hidden = state !== 'ready';
  $('pin').hidden = state !== 'ready';
  $('setup').hidden = !['none', 'error', 'checking'].includes(state) || (state === 'checking' && !host);
  $('status-details').hidden = state !== 'error' || !host?.error;
  if (state === 'error') $('status-details').querySelector('code').textContent = host.error || '';
}

// Every 2 s until Ready (each answer can take a few seconds: the next question waits for it), then now and then.
let timer = null;
let asking = false;
async function poll() {
  clearTimeout(timer);
  if (asking || OS === 'cros') return;
  asking = true;
  let info = null;
  try { info = await chrome.runtime.sendMessage({ type: 'setup_status' }); } catch {}
  asking = false;
  if (info?.host) render(info.host);
  timer = setTimeout(poll, state === 'ready' ? 15000 : 2000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
render(null);
poll();
