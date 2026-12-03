#!/usr/bin/env node
// Chrome native messaging host: the bridge between the extension and the local Claude Code.
//  - writes the user's messages to a `claude -p` (stream-json) process,
//  - streams Claude's output back to the extension,
//  - relays browser tool calls from mcp.js to the extension and returns the results,
//  - optionally accepts tasks from Claude Code on a remote server (via an SSH tunnel),
//  - lets the panel read and type into tmux sessions on that server.
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');

const VERSION = '1.5.0';
const DATA_DIR = path.join(os.homedir(), '.errand');
const WORK_DIR = path.join(DATA_DIR, 'work');
const LOG_FILE = path.join(DATA_DIR, 'host.log');
const SOCK_PATH = path.join(DATA_DIR, `bridge-${process.pid}.sock`);
const CONFIG = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8'));
const REMOTE_FILE = path.join(DATA_DIR, 'remote.json'); // { port, token, ssh }, written by remote-setup.sh

fs.mkdirSync(WORK_DIR, { recursive: true });
fs.chmodSync(DATA_DIR, 0o700); // holds the tool socket and the remote token

function log(...args) {
  try {
    const line = `[${new Date().toISOString()}] ${args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ')}\n`;
    fs.appendFileSync(LOG_FILE, line);
  } catch {}
}

// --- native messaging framing (4-byte length + JSON) ---
let inBuf = Buffer.alloc(0);
process.stdin.on('data', (chunk) => {
  inBuf = Buffer.concat([inBuf, chunk]);
  while (inBuf.length >= 4) {
    const len = inBuf.readUInt32LE(0);
    if (inBuf.length < 4 + len) break;
    const body = inBuf.subarray(4, 4 + len).toString('utf8');
    inBuf = inBuf.subarray(4 + len);
    try { onExtension(JSON.parse(body)); } catch (e) { log('bad message', e.message); }
  }
});
process.stdin.on('end', shutdown);

function send(msg) {
  const body = Buffer.from(JSON.stringify(msg), 'utf8');
  const head = Buffer.alloc(4);
  head.writeUInt32LE(body.length, 0);
  process.stdout.write(Buffer.concat([head, body]));
}

// --- socket the MCP server connects to ---
const toolSockets = new Map(); // tool call id -> { socket, mcpId }
let nextCallId = 1;

try { fs.unlinkSync(SOCK_PATH); } catch {}
const server = net.createServer((socket) => {
  socket.setEncoding('utf8');
  let buf = '';
  socket.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + 1);
      if (!line) continue;
      const { id, name, args } = JSON.parse(line);
      const callId = nextCallId++;
      toolSockets.set(callId, { socket, mcpId: id });
      send({ type: 'tool_call', callId, name, args });
    }
  });
  socket.on('error', () => {});
});
server.listen(SOCK_PATH);

// --- tasks from a remote server (SSH tunnel -> 127.0.0.1:port, token-authenticated) ---
const remoteTasks = new Map(); // taskId -> { socket, id }
let nextTaskId = 1;
let remoteServer = null;

function startRemoteServer() {
  let cfg;
  try { cfg = JSON.parse(fs.readFileSync(REMOTE_FILE, 'utf8')); } catch { return; }
  const token = Buffer.from(cfg.token);
  remoteServer = net.createServer((socket) => {
    socket.setEncoding('utf8');
    let buf = '';
    let authed = false;
    const authTimer = setTimeout(() => socket.destroy(), 5000);
    socket.on('data', (d) => {
      buf += d;
      if (buf.length > 1_000_000) return socket.destroy();
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i);
        buf = buf.slice(i + 1);
        let msg;
        try { msg = JSON.parse(line); } catch { return socket.destroy(); }
        if (!authed) {
          const got = Buffer.from(String(msg.auth || ''));
          if (got.length !== token.length || !require('crypto').timingSafeEqual(got, token)) {
            log('remote auth failed');
            return socket.destroy();
          }
          authed = true;
          clearTimeout(authTimer);
          socket.write(JSON.stringify({ type: 'hello', busy }) + '\n');
          continue;
        }
        onRemote(socket, msg);
      }
    });
    socket.on('error', () => {});
    socket.on('close', () => {
      for (const [taskId, t] of remoteTasks) if (t.socket === socket) remoteTasks.delete(taskId);
    });
  });
  remoteServer.on('error', (e) => { log('remote server error', e.message); remoteServer = null; });
  remoteServer.listen(cfg.port, '127.0.0.1', () => log('remote listening', cfg.port));
}

function onRemote(socket, msg) {
  const reply = (o) => { try { socket.write(JSON.stringify({ id: msg.id, ...o }) + '\n'); } catch {} };
  if (msg.type === 'status') return reply({ text: busy ? 'The browser agent is busy.' : 'The browser agent is ready.' });
  if (msg.type !== 'task') return reply({ isError: true, text: `Unknown request: ${msg.type}` });
  if (busy || remoteTasks.size) return reply({ isError: true, text: 'The browser agent is busy with another task. Try again shortly.' });
  const taskId = nextTaskId++;
  remoteTasks.set(taskId, { socket, id: msg.id });
  send({ type: 'remote_task', taskId, text: String(msg.text || ''), newSession: !!msg.newSession, screenshot: !!msg.screenshot });
}

// --- tmux sessions on the server: the panel reads them and types into them over SSH ---
const SESSION_RE = /^[A-Za-z0-9_.-]{1,64}$/;
// Keys the panel may press: enough to answer Claude Code's menus (arrows, Tab, Space, option numbers).
const TMUX_KEYS = new Set(['Escape', 'Enter', 'Up', 'Down', 'Left', 'Right', 'Tab', 'BTab', 'Space', '1', '2', '3', '4', '5', '6', '7', '8', '9']);

function sshTarget() {
  try { return JSON.parse(fs.readFileSync(REMOTE_FILE, 'utf8')).ssh || null; } catch { return null; }
}

// Runs a shell command on the server. One shared SSH connection keeps the panel's polling cheap.
function ssh(cmd, input) {
  return new Promise((resolve, reject) => {
    const target = sshTarget();
    if (!target) return reject(Object.assign(new Error('no ssh target'), { code: 'no_server' }));
    const p = spawn('ssh', [
      '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10',
      '-o', 'ControlMaster=auto', '-o', `ControlPath=${path.join(DATA_DIR, 'ssh-%C')}`, '-o', 'ControlPersist=120',
      // Non-interactive SSH shells often miss Homebrew / /usr/local paths.
      target, `PATH="$PATH:/usr/local/bin:/opt/homebrew/bin"; ${cmd}`,
    ], { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    const timer = setTimeout(() => p.kill('SIGKILL'), 20000);
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { err += d; });
    p.on('error', (e) => { clearTimeout(timer); reject(e); });
    p.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(out);
      else reject(new Error(err.trim() || `ssh exit ${code}`));
    });
    p.stdin.end(input || '');
  });
}

async function onTmux(msg) {
  const reply = (o) => send({ type: 'tmux_result', reqId: msg.reqId, ...o });
  try {
    if (msg.op === 'list') {
      const out = await ssh("command -v tmux >/dev/null || { echo 'tmux is not installed on the server' >&2; exit 3; }; "
        + "tmux list-sessions -F '#{session_name}|#{session_attached}|#{pane_current_command}' 2>/dev/null || true");
      const sessions = out.split('\n').filter(Boolean).map((l) => {
        const [name, attached, command] = l.split('|');
        return { name, attached: attached !== '0', command };
      });
      return reply({ ok: true, sessions });
    }
    if (!SESSION_RE.test(msg.session || '')) return reply({ ok: false, error: 'bad session name' });
    const target = `=${msg.session}:`; // exact session name, its active pane
    if (msg.op === 'read') {
      const out = await ssh(`tmux capture-pane -p -e -J -t '${target}' -S -200`); // -e keeps the colours
      return reply({ ok: true, text: out.replace(/\s+$/, '') });
    }
    if (msg.op === 'send') {
      const text = String(msg.text || '');
      if (!text.trim()) return reply({ ok: false, error: 'empty message' });
      // Bracketed paste keeps a multi-line message in one piece; Enter then submits it.
      const buf = `errand-${process.pid}-${Date.now()}`;
      log('tmux send', { session: msg.session, chars: text.length });
      await ssh(`tmux load-buffer -b ${buf} - && tmux paste-buffer -p -d -b ${buf} -t '${target}' && sleep 0.4 && tmux send-keys -t '${target}' Enter`, text);
      return reply({ ok: true });
    }
    if (msg.op === 'key') {
      if (!TMUX_KEYS.has(msg.key)) return reply({ ok: false, error: 'key not allowed' });
      await ssh(`tmux send-keys -t '${target}' ${msg.key}`);
      return reply({ ok: true });
    }
    reply({ ok: false, error: `unknown op ${msg.op}` });
  } catch (e) {
    reply({ ok: false, code: e.code, error: e.message });
  }
}

// --- files on this computer: the extension decides (settings + the user's approval), the host does the work ---
const IMAGE_TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' };
const MAX_TEXT = 300_000;
const MAX_IMAGE = 5_000_000;

function expandHome(p) { return p === '~' ? os.homedir() : p.startsWith('~/') ? path.join(os.homedir(), p.slice(2)) : p; }
// Real path of p, following symlinks; for a path that doesn't exist yet, of its nearest existing parent.
function realOf(p) {
  let cur = p;
  const rest = [];
  for (;;) {
    try { return path.join(fs.realpathSync(cur), ...rest.reverse()); } catch {}
    const up = path.dirname(cur);
    if (up === cur) return p;
    rest.push(path.basename(cur));
    cur = up;
  }
}
function fsStat(raw, folders) {
  const roots = (folders || []).map((f) => path.resolve(expandHome(f)));
  const p = path.resolve(roots[0] || os.homedir(), expandHome(String(raw || roots[0] || '~')));
  const real = realOf(p);
  const realRoots = roots.map(realOf);
  const folder = realRoots.find((r) => real === r || real.startsWith(r + path.sep)) || null;
  let st = null;
  try { st = fs.statSync(real); } catch {}
  return { real, inside: !!folder, folder, exists: !!st, isDir: !!st?.isDirectory(), size: st?.size ?? 0 };
}

function onFs(msg) {
  const reply = (o) => send({ type: 'fs_result', reqId: msg.reqId, ...o });
  try {
    const st = fsStat(msg.path, msg.folders);
    if (msg.op === 'stat') return reply({ ok: true, ...st });
    const real = st.real;
    if (msg.op === 'list') {
      if (!st.exists && st.inside) fs.mkdirSync(real, { recursive: true }); // the Errand folder on first use
      const items = fs.readdirSync(real, { withFileTypes: true }).filter((d) => !d.name.startsWith('.')).slice(0, 500).map((d) => {
        let size = 0;
        try { size = d.isDirectory() ? 0 : fs.statSync(path.join(real, d.name)).size; } catch {}
        return { name: d.name, dir: d.isDirectory(), size };
      });
      return reply({ ok: true, real, items });
    }
    if (msg.op === 'read') {
      const type = IMAGE_TYPES[path.extname(real).toLowerCase()];
      if (type) {
        if (st.size > MAX_IMAGE) return reply({ ok: false, error: 'The image is larger than 5 MB.' });
        return reply({ ok: true, real, image: { data: fs.readFileSync(real).toString('base64'), mimeType: type } });
      }
      if (st.size > MAX_TEXT) return reply({ ok: false, error: `The file is ${st.size} bytes; only text files up to ${MAX_TEXT} bytes can be read.` });
      const buf = fs.readFileSync(real);
      if (buf.subarray(0, 8000).includes(0)) return reply({ ok: false, error: 'This is a binary file. It can be uploaded to a page with upload_file, not read as text.' });
      return reply({ ok: true, real, text: buf.toString('utf8') });
    }
    if (msg.op === 'write') {
      fs.mkdirSync(path.dirname(real), { recursive: true });
      fs.writeFileSync(real, String(msg.content ?? ''));
      log('file write', { path: real, bytes: Buffer.byteLength(String(msg.content ?? '')) });
      return reply({ ok: true, real });
    }
    reply({ ok: false, error: `unknown op ${msg.op}` });
  } catch (e) {
    reply({ ok: false, error: e.code === 'ENOENT' ? 'No such file or folder.' : e.message });
  }
}

// --- Claude Code process ---
const SYSTEM_PROMPT = fs.readFileSync(path.join(__dirname, 'system-prompt.md'), 'utf8');
let proc = null;
let procModel = null;
let sessionId = null;
let busy = false;
let stderrTail = '';

function startClaude(model, resumeId) {
  const mcpConfig = {
    mcpServers: {
      browser: { command: CONFIG.node, args: [path.join(__dirname, 'mcp.js')], env: { CC_SOCK: SOCK_PATH } },
    },
  };
  const args = [
    '-p',
    '--input-format', 'stream-json',
    '--output-format', 'stream-json',
    '--verbose',
    '--include-partial-messages',
    '--tools', '',
    '--setting-sources', '',
    '--strict-mcp-config',
    '--mcp-config', JSON.stringify(mcpConfig),
    '--allowedTools', 'mcp__browser',
    '--permission-mode', 'dontAsk',
    '--system-prompt', SYSTEM_PROMPT,
  ];
  if (model) args.push('--model', model);
  if (resumeId) args.push('--resume', resumeId);

  // With an API key in the environment Claude Code bills the API instead of the user's
  // Claude Code login; drop it unless the user opted in (install.sh --use-api-key).
  const env = { ...process.env, PATH: CONFIG.path };
  if (!CONFIG.useApiKey) {
    delete env.ANTHROPIC_API_KEY;
    delete env.ANTHROPIC_AUTH_TOKEN;
  }

  log('spawn claude', { model, resumeId });
  stderrTail = '';
  const p = spawn(CONFIG.claude, args, { cwd: WORK_DIR, env, stdio: ['pipe', 'pipe', 'pipe'] });
  proc = p;
  procModel = model;

  let outBuf = '';
  p.stdout.setEncoding('utf8');
  p.stdout.on('data', (d) => {
    outBuf += d;
    let i;
    while ((i = outBuf.indexOf('\n')) >= 0) {
      const line = outBuf.slice(0, i);
      outBuf = outBuf.slice(i + 1);
      if (!line.trim()) continue;
      try { onClaudeEvent(JSON.parse(line)); } catch (e) { log('bad claude line', line.slice(0, 200)); }
    }
  });
  p.stderr.setEncoding('utf8');
  p.stderr.on('data', (d) => { stderrTail = (stderrTail + d).slice(-2000); log('claude stderr', d); });
  p.on('exit', (code, signal) => {
    log('claude exit', { code, signal });
    if (proc !== p) return;
    proc = null;
    if (busy) {
      busy = false;
      if (!p.killedByUs) {
        send({ type: 'error', code: 'claude_exited', detail: `(exit ${code}) ${stderrTail.trim()}`.trim() });
      }
      send({ type: 'turn_end', stopped: !!p.killedByUs });
    }
  });
  p.on('error', (e) => {
    log('spawn error', e.message);
    if (proc === p) proc = null;
    busy = false;
    send({ type: 'error', code: 'spawn_failed', detail: e.message });
    send({ type: 'turn_end' });
  });
}

function stopClaude() {
  if (!proc) return;
  proc.killedByUs = true;
  try { proc.kill('SIGTERM'); } catch {}
  const p = proc;
  setTimeout(() => { try { p.kill('SIGKILL'); } catch {} }, 3000);
}

function onClaudeEvent(ev) {
  switch (ev.type) {
    case 'system':
      if (ev.subtype === 'init') {
        sessionId = ev.session_id;
        log('session init', { sessionId, model: ev.model, apiKeySource: ev.apiKeySource });
        send({ type: 'session', sessionId, model: ev.model });
      }
      break;
    case 'stream_event': {
      const e = ev.event;
      if (ev.parent_tool_use_id) break;
      if (e.type === 'content_block_start' && e.content_block?.type === 'text') send({ type: 'text_start' });
      else if (e.type === 'content_block_delta' && e.delta?.type === 'text_delta') send({ type: 'text_delta', text: e.delta.text });
      else if (e.type === 'content_block_start' && e.content_block?.type === 'thinking') send({ type: 'thinking' });
      break;
    }
    case 'result':
      busy = false;
      if (ev.is_error) send({ type: 'error', detail: ev.result || ev.subtype || 'Unknown error' });
      send({ type: 'turn_end', usage: ev.usage, durationMs: ev.duration_ms, numTurns: ev.num_turns });
      break;
    default:
      break;
  }
}

function onExtension(msg) {
  switch (msg.type) {
    case 'hello':
      send({ type: 'ready', version: VERSION, busy, sessionId });
      break;
    case 'user_message': {
      if (busy) { send({ type: 'error', code: 'busy' }); return; }
      if (msg.sessionId !== undefined && msg.sessionId !== sessionId) {
        // The extension switched conversations (or the host restarted): resume that session.
        stopClaude();
        proc = null;
        sessionId = msg.sessionId;
      }
      if (proc && procModel !== (msg.model || null)) { stopClaude(); proc = null; }
      if (!proc) startClaude(msg.model || null, sessionId);
      busy = true;
      const content = [];
      for (const img of msg.images || []) {
        content.push({ type: 'image', source: { type: 'base64', media_type: img.mediaType, data: img.data } });
      }
      content.push({ type: 'text', text: msg.text });
      proc.stdin.write(JSON.stringify({ type: 'user', message: { role: 'user', content } }) + '\n');
      break;
    }
    case 'stop':
      // Don't wait for the process to die; the next message starts a new one with --resume.
      stopClaude();
      proc = null;
      if (busy) { busy = false; send({ type: 'turn_end', stopped: true }); }
      break;
    case 'new_chat':
      stopClaude();
      proc = null;
      sessionId = null;
      busy = false;
      break;
    case 'remote_task_result': {
      const t = remoteTasks.get(msg.taskId);
      if (!t) return;
      remoteTasks.delete(msg.taskId);
      try { t.socket.write(JSON.stringify({ id: t.id, text: msg.text, isError: !!msg.isError, image: msg.image || null }) + '\n'); } catch {}
      break;
    }
    case 'tmux':
      onTmux(msg);
      break;
    case 'fs':
      onFs(msg);
      break;
    case 'tool_result': {
      const entry = toolSockets.get(msg.callId);
      if (!entry) return;
      toolSockets.delete(msg.callId);
      entry.socket.write(JSON.stringify({ id: entry.mcpId, content: msg.content, isError: !!msg.isError }) + '\n');
      break;
    }
    default:
      log('unknown message', msg.type);
  }
}

function shutdown() {
  stopClaude();
  try { server.close(); } catch {}
  try { remoteServer?.close(); } catch {}
  try { fs.unlinkSync(SOCK_PATH); } catch {}
  setTimeout(() => process.exit(0), 200);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

startRemoteServer();
log('host started', { pid: process.pid });
