// Errand Pro license: a key signed by aientegre (Ed25519), checked offline. The free tier (side panel, files)
// needs none; server features (tasks from the server, server sessions) need a valid, unexpired key.
// Key format: ERRAND-<base64url JSON {v, id, name, plan, exp}>.<base64url signature of that JSON part>
'use strict';
const crypto = require('crypto');
const fs = require('fs');

const PUBLIC_KEY = crypto.createPublicKey({
  key: Buffer.from('MCowBQYDK2VwAyEA1HeBX5/HT1OOwujXce/sQ2LA0MpuNje4ehxGgK/J8fM=', 'base64'),
  format: 'der',
  type: 'spki',
});

// -> { ok: true, id, name, plan, exp } or { ok: false, error: 'invalid' | 'expired' }
function verify(key) {
  const m = /^ERRAND-([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(String(key || '').trim());
  if (!m) return { ok: false, error: 'invalid' };
  let data;
  try {
    if (!crypto.verify(null, Buffer.from(m[1]), PUBLIC_KEY, Buffer.from(m[2], 'base64url'))) return { ok: false, error: 'invalid' };
    data = JSON.parse(Buffer.from(m[1], 'base64url').toString('utf8'));
  } catch { return { ok: false, error: 'invalid' }; }
  if (data.v !== 1 || data.plan !== 'pro') return { ok: false, error: 'invalid' };
  // exp is a date (YYYY-MM-DD): the key works through the end of that day
  if (data.exp && Date.now() > Date.parse(data.exp + 'T23:59:59Z')) return { ok: false, error: 'expired', name: data.name, exp: data.exp };
  return { ok: true, id: data.id, name: data.name, plan: data.plan, exp: data.exp || null };
}

function load(file) {
  try { return verify(fs.readFileSync(file, 'utf8')); } catch { return { ok: false, error: 'none' }; }
}

module.exports = { verify, load };
