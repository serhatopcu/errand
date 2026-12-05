#!/usr/bin/env node
// Issues an Errand Pro license key (aientegre only). The signing key lives in the macOS Keychain
// (service "errand-license-signing", account "aientegre"), never in a file or in git.
//   node store/license-issue.js "Customer name" 2027-12-06     -> key valid through that date
//   node store/license-issue.js "Customer name" never          -> key without an expiry date
// Keys can't be revoked: the expiry date is the only way a key stops working.
'use strict';
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const license = require('../host/license');

const [name, exp] = process.argv.slice(2);
if (!name || !exp || (exp !== 'never' && !/^\d{4}-\d{2}-\d{2}$/.test(exp))) {
  console.error('usage: node store/license-issue.js "Customer name" <YYYY-MM-DD | never>');
  process.exit(1);
}
const der = execFileSync('security', ['find-generic-password', '-s', 'errand-license-signing', '-a', 'aientegre', '-w'], { encoding: 'utf8' }).trim();
const privateKey = crypto.createPrivateKey({ key: Buffer.from(der, 'base64'), format: 'der', type: 'pkcs8' });

const payload = { v: 1, id: crypto.randomUUID().slice(0, 8), name, plan: 'pro', exp: exp === 'never' ? null : exp };
const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
const key = `ERRAND-${body}.${crypto.sign(null, Buffer.from(body), privateKey).toString('base64url')}`;

const check = license.verify(key);
if (!check.ok) { console.error('the new key does not verify:', check.error); process.exit(1); }
console.log(key);
console.error(`id ${payload.id} · ${name} · ${payload.exp ? 'valid through ' + payload.exp : 'no expiry'}`);
