#!/usr/bin/env node
// Generate admin login values for .env / Coolify.
//   node scripts/gen-admin.js "your new password"      -> new salt + hash + new session secret
//   node scripts/gen-admin.js                           -> random temporary password
// Run on a trusted machine. Never commit the output.
const c = require('crypto');
let pw = process.argv[2];
let temp = false;
if (!pw) { pw = c.randomBytes(12).toString('base64url'); temp = true; }
if (pw.length < 12) { console.error('Use a password of at least 12 characters.'); process.exit(1); }
const salt = c.randomBytes(32);
console.log('ADMIN_PASSWORD_SALT=' + salt.toString('hex'));
console.log('ADMIN_PASSWORD_HASH=' + c.scryptSync(pw, salt, 64).toString('hex'));
console.log('SESSION_SECRET=' + c.randomBytes(48).toString('hex'));
if (temp) console.error('\nTemporary password (change it): ' + pw);
