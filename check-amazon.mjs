// Amazon feed alarm. Runs last in the refresh workflow, after the deploy. It
// WARNS (annotation + step summary naming the cause and the age of the newest
// file) and does not fail the job: the PA-API keys cannot be obtained on demand,
// so a failing step would email the owner "All jobs have failed" twice a day for
// a deploy that landed fine. Stale Amazon rows are already dated and tagged on
// the site. Set AMAZON_ALARM_FATAL=1 to make it fail the run again.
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
  console.log(`::warning title=Amazon feed stale::${msg}`);
  summary.push(`**WARNING: ${msg}**`);
  summary.push('');
  summary.push('Every Amazon row on the site, and therefore every Saudi / UAE device page, is running on saved prices. Do not quote SA/AE numbers as current until this is fixed.');
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary.join('\n') + '\n');
  process.exit(process.env.AMAZON_ALARM_FATAL === '1' ? 1 : 0);
}

console.log(`amazon: ${a.offers} offers, newest ${a.newestFile} ${ageH.toFixed(1)}h old - OK`);
summary.push(`OK: newest Amazon file is ${ageH.toFixed(1)}h old.`);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary.join('\n') + '\n');
