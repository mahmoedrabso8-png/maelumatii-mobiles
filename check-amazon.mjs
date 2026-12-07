// Amazon feed alarm. Runs last in the refresh workflow, after the deploy. It
// WARNS (annotation + step summary naming the cause and the age of the newest
// file) and does not fail the job: the PA-API keys cannot be obtained on demand,
// so a failing step would email the owner "All jobs have failed" twice a day for
// a deploy that landed fine. Stale Amazon rows are already dated and tagged on
// the site. Set AMAZON_ALARM_FATAL=1 to make it fail the run again.
import fs from 'fs';
import { amazonStatus, apiCause, MAX_AGE_H, dpStatus, DP_MIN_SHARE } from './lib/amazon.mjs';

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

for (const r of a.files) console.log(`amazon file ${r.file}: ${r.at || 'unreadable'} ${r.offers} offers${r.counted === false ? ` - NOT counted: ${r.why}` : ''}`);

// What the product-page (dp) run did, in plain words: which markets are behind the Amazon feed and
// which kept their previous file. A market counts as fresh only when at least DP_MIN_SHARE of its
// target pages came back with a price.
const st = dpStatus();
if (st) {
  const rows = Object.entries(st.markets || {}).map(([cc, m]) => {
    const share = m.targets ? m.refreshed / m.targets : 0;
    const verdict = m.wrote && share >= DP_MIN_SHARE ? 'fresh' : (m.wrote ? 'thin' : 'kept previous file');
    return `${cc} ${m.refreshed}/${m.targets} pages priced (${(share * 100).toFixed(0)}%)${m.noPrice ? `, ${m.noPrice} no price` : ''}${m.refused ? `, ${m.refused} refused` : ''} - ${verdict}`;
  });
  const thin = Object.entries(st.markets || {}).filter(([, m]) => !m.wrote || (m.targets ? m.refreshed / m.targets : 0) < DP_MIN_SHARE).map(([cc]) => cc);
  summary.push(`- dp run at ${st.at} (${st.durationMin || '?'} min): ${rows.join(' | ')}`);
  summary.push(`- "fresh" for a market means at least ${DP_MIN_SHARE * 100}% of its target pages priced; below that the market keeps its previous file and does not count`);
  if (thin.length) summary.push(`- thin, previous file kept: ${thin.join(', ')}`);
  console.log(`amazon dp: ${rows.join(' | ')}`);
  if (thin.length) console.log(`::warning title=Amazon dp thin::${thin.join(', ')} kept its previous file: fewer than ${DP_MIN_SHARE * 100}% of its target pages came back with a price.`);
} else {
  summary.push('- dp run: no status file yet (the product-page collector has not run)');
}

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
