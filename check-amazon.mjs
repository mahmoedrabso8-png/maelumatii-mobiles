// Amazon feed alarm. Runs last in the refresh workflow, after the deploy, so a
// dead Amazon feed turns the run red without stopping the Egypt collection
// from publishing. Before this, a dead Amazon feed and a healthy one produced
// identical green runs.
import fs from 'fs';
import { amazonStatus, apiCause, MAX_AGE_H } from './lib/amazon.mjs';

const a = amazonStatus();
const ageH = isFinite(a.ageH) ? a.ageH : null;

const summary = [];
summary.push('## Amazon price feed');
summary.push('');
summary.push(`- files: ${a.files.length}, offers: ${a.offers}`);
summary.push(`- newest: ${a.newestFile || 'none'}${ageH === null ? '' : ` (${ageH.toFixed(1)}h old)`}`);
summary.push(`- limit: ${MAX_AGE_H}h`);
if (a.api) {
  const mk = Object.entries(a.api.markets || {}).map(([cc, v]) => `${cc}=${v.ok ? 'ok' : 'fail'}(${v.offers || 0})`).join(', ');
  summary.push(`- PA-API status: creds=${a.api.creds}, ${mk || 'no markets recorded'} (${a.api.at || '?'})`);
} else {
  summary.push('- PA-API status: no status file (collector never wrote one)');
}
summary.push('');

for (const r of a.files) console.log(`amazon file ${r.file}: ${r.at || 'unreadable'} ${r.offers} offers`);

if (a.stale) {
  const cause = apiCause(a.api);
  const msg = `Amazon price feed is dead: newest Amazon file is ${a.newestFile || 'missing'}`
    + (ageH === null ? '' : ` at ${ageH.toFixed(0)}h old (limit ${MAX_AGE_H}h)`)
    + `. Cause: ${cause}.`;
  console.error(`::error title=Amazon feed stale::${msg}`);
  summary.push(`**FAIL: ${msg}**`);
  summary.push('');
  summary.push('Every Amazon row on the site, and therefore every Saudi / UAE device page, is running on saved prices. Do not quote SA/AE numbers as current until this is fixed.');
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary.join('\n') + '\n');
  process.exit(1);
}

console.log(`amazon: ${a.offers} offers, newest ${a.newestFile} ${ageH.toFixed(1)}h old - OK`);
summary.push(`OK: newest Amazon file is ${ageH.toFixed(1)}h old.`);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary.join('\n') + '\n');
