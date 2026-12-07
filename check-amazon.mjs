// Amazon feed alarm. Runs last in the refresh workflow, after the deploy, on scheduled runs.
//
// Since 7 Dec 2026 the ONLY thing that proves the Amazon feed is alive is the product-page
// collector's own result: data/amazon-dp-status.json plus the data/raw/amazon_dp_<cc>.json files
// it wrote. The old search-path files (amazon_*, aae*, asa*, aeg*) are history and never count -
// the search endpoints answer HTTP 503 to cloud addresses and that path was retired.
//
// The verdict:
//   RED    no dp data at all (no status file, or no market wrote a file) - the Amazon rows on the
//          site are all running on old prices and nothing will fix them by itself
//   RED    the newest dp file is older than MAX_AGE_H - the collector stopped writing
//   WARN   a market is thin (under DP_MIN_SHARE of its target pages priced) - it kept its previous
//          file, the other markets are fine
//   OK     at least one market is fresh and the newest dp file is inside MAX_AGE_H
//
// It is a red step on purpose: Amazon is the only live source behind every Saudi and UAE device
// page, so silence there is worse than an email. It runs after the deploy, so a red run never
// blocks the prices that did land.
import fs from 'fs';
import { amazonStatus, apiCause, MAX_AGE_H, dpStatus, DP_MIN_SHARE } from './lib/amazon.mjs';

const a = amazonStatus();
const st = dpStatus();
const ageH = isFinite(a.ageH) ? a.ageH : null;

const summary = [];
summary.push('## Amazon price feed (product-page collector)');
summary.push('');
summary.push('- the only Amazon signal that counts is data/amazon-dp-status.json and the data/raw/amazon_dp_<cc>.json files it wrote');
summary.push('- the search-path files are frozen history and are not counted');
summary.push('');

for (const r of a.files) {
  if (r.counted === false) console.log(`amazon file ${r.file}: ${r.at || 'unreadable'} ${r.offers} offers - NOT counted: ${r.why}`);
  else console.log(`amazon file ${r.file}: ${r.at || 'unreadable'} ${r.offers} offers`);
}

const markets = st ? Object.entries(st.markets || {}) : [];
const rows = markets.map(([cc, m]) => {
  const share = m.targets ? m.refreshed / m.targets : 0;
  const verdict = m.wrote && share >= DP_MIN_SHARE ? 'fresh' : (m.wrote ? 'thin' : 'kept previous file');
  return { cc, m, share, verdict, line: `${cc} ${m.refreshed}/${m.targets} pages priced (${(share * 100).toFixed(0)}%)${m.noPrice ? `, ${m.noPrice} no price` : ''}${m.refused ? `, ${m.refused} refused` : ''} - ${verdict}` };
});
const fresh = rows.filter(r => r.verdict === 'fresh');
const thin = rows.filter(r => r.verdict !== 'fresh');

if (st) {
  summary.push(`- dp run at ${st.at} (${st.durationMin || '?'} min): ${rows.map(r => r.line).join(' | ')}`);
  summary.push(`- "fresh" for a market means at least ${DP_MIN_SHARE * 100}% of its target pages priced; below that the market keeps its previous file and does not count`);
  console.log(`amazon dp: ${rows.map(r => r.line).join(' | ')}`);
}

const fail = (msg, detail) => {
  console.log(`::error title=Amazon feed dead::${msg}`);
  summary.push(`**FAIL: ${msg}**`);
  if (detail) summary.push('');
  if (detail) summary.push(detail);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary.join('\n') + '\n');
  process.exit(1);
};

// 1) nothing at all
if (!st || !fresh.length) {
  const why = !st
    ? 'no dp status file: the product-page collector has never run, or wrote nothing at all'
    : `no market is fresh (${thin.map(r => `${r.cc}: ${r.verdict}`).join(', ')})`;
  fail(`the Amazon product-page collector produced nothing usable. ${why}. Every Amazon row on the site keeps its earlier date and nothing will refresh it by itself. Cause: ${apiCause(a.api)}.`);
}

// 2) it wrote once, but has stopped writing
if (a.stale) {
  fail(`the newest Amazon product-page file is ${a.newestFile || 'missing'}${ageH === null ? '' : ` at ${ageH.toFixed(0)}h old (limit ${MAX_AGE_H}h)`}, so the collector stopped writing. Cause: ${apiCause(a.api)}.`);
}

// 3) fresh, with thin markets named
if (thin.length) {
  const msg = `${thin.map(r => `${r.cc} kept its previous file (${(r.share * 100).toFixed(0)}% of its target pages priced)`).join(', ')}: fewer than ${DP_MIN_SHARE * 100}% of that market's pages came back with a price. The other markets are fine.`;
  console.log(`::warning title=Amazon dp thin::${msg}`);
  summary.push(`**WARNING: ${msg}**`);
}

console.log(`amazon: ${a.offers} offers from the product-page collector, newest ${a.newestFile} ${ageH === null ? '?' : ageH.toFixed(1)}h old - OK`);
summary.push(`OK: newest counted Amazon file is ${a.newestFile} (${ageH === null ? '?' : ageH.toFixed(1)}h old), ${fresh.map(r => r.cc).join(', ')} fresh.`);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary.join('\n') + '\n');
