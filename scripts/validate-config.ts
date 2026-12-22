/**
 * Safe Environment & Key-Format Compatibility Check CLI
 * Run with: npx tsx scripts/validate-config.ts
 * Never prints actual secret values.
 */

import { config as loadDotenv } from 'dotenv';
import {
  isValidPublishableKeyFormat,
  isValidSecretKeyFormat,
  resolveServerEnv,
} from '../server/env';

loadDotenv({ path: '.env.local' });
loadDotenv({ path: '.env' });

const { report, errors } = resolveServerEnv();

console.log('FORM & FIT — Environment & Key Migration Status');
console.log('================================================');
for (const item of report) {
  const badge = item.valid ? 'OK  ' : item.source === 'missing' ? 'MISS' : 'FAIL';
  console.log(`[${badge}] ${item.name} (${item.scope}, source=${item.source}) — ${item.message}`);
}

// Verify key-format helper logic explicitly without touching real secrets.
const formatChecks = [
  { label: 'New publishable prefix check', pass: isValidPublishableKeyFormat('sb_publishable_1234567890abcdef') },
  { label: 'Legacy anon JWT compatibility', pass: isValidPublishableKeyFormat('eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoiYW5vbiJ9.sig') },
  { label: 'New secret prefix check', pass: isValidSecretKeyFormat('sb_secret_1234567890abcdef') },
  { label: 'Legacy service JWT compatibility', pass: isValidSecretKeyFormat('eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.sig') },
  { label: 'Rejects short invalid publishable key', pass: !isValidPublishableKeyFormat('short') },
  { label: 'Rejects short invalid secret key', pass: !isValidSecretKeyFormat('invalid') },
];

console.log('\nKey Format Compatibility Self-Checks');
console.log('------------------------------------');
let allFormatPass = true;
for (const c of formatChecks) {
  console.log(`[${c.pass ? 'PASS' : 'FAIL'}] ${c.label}`);
  if (!c.pass) allFormatPass = false;
}

if (errors.length > 0) {
  console.log('\nConfiguration Notes (variable names only):');
  for (const err of errors) {
    console.log(`- ${err}`);
  }
}

if (!allFormatPass) {
  process.exit(1);
}
