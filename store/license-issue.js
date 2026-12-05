#!/usr/bin/env node
// Issues an Errand Pro license key (aientegre only). The signing key lives in the macOS Keychain
// (service "errand-license-signing", account "aientegre"), never in a file or in git.
//   node store/license-issue.js "Customer" --email person@example.com 2027-12-06   one person's Claude account
//   node store/license-issue.js "Company" --org <Claude organization ID> never      a whole Claude Team organization
// The customer gives the email they log in to Claude with; the organization ID is the "orgId" that
// `claude auth status` prints on their computer. Keys can't be revoked: the expiry date is the only way a key stops.
'use strict';
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const license = require('../host/license');

const [name, kind, value, exp] = process.argv.slice(2);
if (!name || !['--email', '--org'].includes(kind) || !value || !exp || (exp !== 'never' && !/^\d{4}-\d{2}-\d{2}$/.test(exp))
  || (kind === '--email' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value))) {
  console.error('usage: node store/license-issue.js "Customer name" (--email <address> | --org <orgId>) <YYYY-MM-DD | never>');
  process.exit(1);
}
const der = execFileSync('security', ['find-generic-password', '-s', 'errand-license-signing', '-a', 'aientegre', '-w'], { encoding: 'utf8' }).trim();
const privateKey = crypto.createPrivateKey({ key: Buffer.from(der, 'base64'), format: 'der', type: 'pkcs8' });

const payload = { v: 2, id: crypto.randomUUID().slice(0, 8), name, plan: 'pro', exp: exp === 'never' ? null : exp };
payload[kind === '--email' ? 'email' : 'org'] = license.bindHash(value);
const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
const key = `ERRAND-${body}.${crypto.sign(null, Buffer.from(body), privateKey).toString('base64url')}`;

const account = kind === '--email' ? { email: value } : { orgId: value };
const check = license.verify(key, account);
if (!check.ok) { console.error('the new key does not verify:', check.error); process.exit(1); }
console.log(key);
console.error(`id ${payload.id} · ${name} · ${kind.slice(2)} ${value} · ${payload.exp ? 'valid through ' + payload.exp : 'no expiry'}`);
