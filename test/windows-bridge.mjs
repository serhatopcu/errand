// Errand. Copyright (c) 2026 Serhat Topcu (aientegre). Open source under the GNU AGPL v3: see LICENSE.
// Windows check of the installed bridge (run by .github/workflows/windows.yml after install.ps1): starts it the way
// Chrome does (run-host.bat, length-prefixed JSON) and tries what differs on Windows. No Claude login is needed.
import { spawn, execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const HOST_DIR = process.argv[2] || path.join(os.homedir(), '.errand', 'app', 'host');
const bat = path.join(HOST_DIR, 'run-host.bat');
const host = spawn('cmd.exe', ['/d', '/s', '/c', `"${bat}"`], { stdio: ['pipe', 'pipe', 'inherit'], windowsVerbatimArguments: true });

const waiting = new Map(); // reqId -> resolve
const events = [];
const watchers = [];
let buf = Buffer.alloc(0);
host.stdout.on('data', (d) => {
  buf = Buffer.concat([buf, d]);
  while (buf.length >= 4) {
    const n = buf.readUInt32LE(0);
    if (buf.length < 4 + n) break;
    const m = JSON.parse(buf.subarray(4, 4 + n).toString('utf8'));
    buf = buf.subarray(4 + n);
    if (m.reqId != null && waiting.has(m.reqId)) { waiting.get(m.reqId)(m); waiting.delete(m.reqId); continue; }
    events.push(m);
    for (const w of [...watchers]) if (w.test(m)) { watchers.splice(watchers.indexOf(w), 1); w.resolve(m); }
  }
});
function send(o) {
  const b = Buffer.from(JSON.stringify(o), 'utf8');
  const h = Buffer.alloc(4);
  h.writeUInt32LE(b.length, 0);
  host.stdin.write(Buffer.concat([h, b]));
}
let nextReq = 1;
const late = (ms, what) => new Promise((_, reject) => setTimeout(() => reject(new Error(`no answer in ${ms / 1000} s: ${what}`)), ms));
function ask(o, ms = 30000) {
  const reqId = nextReq++;
  return Promise.race([new Promise((resolve) => { waiting.set(reqId, resolve); send({ ...o, reqId }); }), late(ms, JSON.stringify(o).slice(0, 80))]);
}
function event(test, ms = 30000, what = 'event') {
  const had = events.find(test);
  if (had) return Promise.resolve(had);
  return Promise.race([new Promise((resolve) => watchers.push({ test, resolve })), late(ms, what)]);
}
let failed = 0;
function check(name, ok, detail) {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `: ${JSON.stringify(detail)}`}`);
  if (!ok) failed++;
}

try {
  send({ type: 'hello' });
  const ready = await event((m) => m.type === 'ready', 20000, 'ready');
  check('the bridge starts from run-host.bat and says ready', ready.platform === 'win32' && ready.proFree === true, ready);

  // The setup page's question: Claude Code is there, not signed in (nobody logs in here), and how to sign in.
  let s = await ask({ type: 'setup_check' }, 60000);
  check('setup: Claude Code found, not signed in, with the sign-in command', s.ok && s.claude === 'ok' && s.loggedIn === false && Array.isArray(s.login) && s.login.slice(-2).join(' ') === 'auth login', s);

  let r = await ask({ type: 'shell', command: 'Write-Output "merhaba ğüşiöç"; node -e "process.exit(3)"' });
  check('terminal: PowerShell runs, UTF-8 output, exit code of the program', r.ok && r.code === 3 && r.output.includes('merhaba ğüşiöç'), r);

  r = await ask({ type: 'shell', command: `Write-Output 'a "b" c'; Write-Output "x|y&z %PATH% $(1+1)"` });
  check('terminal: quotes and special characters arrive unchanged', r.ok && r.output.includes('a "b" c') && r.output.includes('x|y&z %PATH% 2'), r);

  r = await ask({ type: 'shell', command: 'node -p "process.env.PATH.split(\';\').length > 1"; (Get-Command node).Source' });
  check('terminal: one PATH, with node on it', r.ok && r.code === 0 && /true/.test(r.output), r);

  let t = Date.now();
  r = await ask({ type: 'shell', command: 'node -e "setTimeout(()=>{},60000)"', timeout: 2 });
  check('terminal: a command over its time limit is stopped, with what it started', r.ok && r.timedOut && Date.now() - t < 15000, { ...r, ms: Date.now() - t });

  r = await ask({ type: 'shell', op: 'start', command: 'Write-Output started; node -e "setTimeout(()=>{},300000)"' });
  check('terminal: a background command starts', r.ok && r.started && !!r.id, r);
  const jobId = r.id;
  await new Promise((s) => setTimeout(s, 3000));
  r = await ask({ type: 'shell', op: 'status', id: jobId });
  check('terminal: its output can be read while it runs', r.ok && r.job.running && r.job.output.includes('started'), r);
  await ask({ type: 'shell', op: 'stop', id: jobId });
  const done = await event((m) => m.type === 'shell_done' && m.id === jobId, 15000, 'shell_done');
  check('terminal: stopping it ends it', !!done, done);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'errand-test-'));
  r = await ask({ type: 'fs', op: 'write', path: path.join(dir, 'not.txt'), content: 'içerik', folders: [dir] });
  const w = r;
  r = await ask({ type: 'fs', op: 'read', path: path.join(dir, 'not.txt'), folders: [dir] });
  check('files: write and read inside an allowed folder', w.ok && r.ok && r.text === 'içerik', { w, r });
  r = await ask({ type: 'fs', op: 'stat', path: path.join(os.homedir(), 'x.txt'), folders: [dir] });
  check('files: a path outside the folder is seen as outside', r.ok && r.inside === false, r);

  // The browser tools reach the bridge through a named pipe: start the MCP server as Claude Code would and call a tool.
  const pipes = execFileSync('powershell.exe', ['-NoProfile', '-Command', "[IO.Directory]::GetFiles('\\\\.\\pipe\\')"], { encoding: 'utf8' })
    .split(/\r?\n/).map((n) => n.trim().split('\\').pop()).filter((n) => n.startsWith('errand-bridge-'));
  check('tools: the bridge listens on a named pipe', pipes.length >= 1, pipes);
  const mcp = spawn(process.execPath, [path.join(HOST_DIR, 'mcp.js')], { env: { ...process.env, CC_SOCK: `\\\\.\\pipe\\${pipes[pipes.length - 1]}`, CC_RUN: 'test-run' }, stdio: ['pipe', 'pipe', 'inherit'] });
  let out = '';
  const answers = new Map();
  mcp.stdout.on('data', (d) => {
    out += d;
    let i;
    while ((i = out.indexOf('\n')) >= 0) { const line = out.slice(0, i); out = out.slice(i + 1); if (line.trim()) { const j = JSON.parse(line); answers.get(j.id)?.(j); } }
  });
  const rpc = (id, method, params) => Promise.race([new Promise((resolve) => { answers.set(id, resolve); mcp.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); }), late(20000, method)]);
  await rpc(1, 'initialize', {});
  const list = await rpc(2, 'tools/list', {});
  const term = list.result.tools.find((x) => x.name === 'terminal_run');
  check('tools: the terminal tool tells the model this is Windows PowerShell', /PowerShell/.test(term?.description || ''), term?.description?.slice(0, 200));
  const call = rpc(3, 'tools/call', { name: 'tabs_context', arguments: { a: 1 } });
  const tc = await event((m) => m.type === 'tool_call', 20000, 'tool_call');
  send({ type: 'tool_result', callId: tc.callId, content: [{ type: 'text', text: 'pong' }] });
  const res = await call;
  check('tools: a call goes pipe -> bridge -> extension and the answer comes back', tc.runId === 'test-run' && res.result?.content?.[0]?.text === 'pong', { tc, res });
  mcp.stdin.end();

  r = await ask({ type: 'cc', op: 'list' }, 60000);
  check('Claude Code sessions: the list answers', r.ok === true && Array.isArray(r.sessions), r);

  r = await ask({ type: 'tmux', op: 'list', where: 'local' });
  check('terminal view: says there is no tmux instead of hanging', r.ok === false && r.code === 'no_tmux', r);
} catch (e) {
  check('test run', false, e.message);
}
host.stdin.end();
setTimeout(() => process.exit(failed ? 1 : 0), 1500);
