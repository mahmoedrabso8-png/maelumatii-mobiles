// Amazon feed alarm. Runs last in the refresh workflow, after the deploy, on scheduled runs.
//
// It reports two separate facts and only goes red on the one that is actually bad:
//
//   1. COVERAGE of this run, per market - how many of that market's target pages came back with a
//      price this time (data/amazon-dp-status.json).
//   2. AGE of the file the site is actually serving, per market - data/raw/amazon_dp_<cc>.json and
//      its own fetchedAt, measured against the window the site itself advertises: build.mjs marks a
//      price 'fresh' up to 36h and 'recheck' up to 168h, and beyond that it shows as a recorded price.
//
//   RED    a served file is missing or outside FRESH_H - the site is advertising a price it cannot back
//   AMBER  this run priced little (a thin market), but every served file is still inside the window:
//          the site is fine, this run simply added nothing
//   GREEN  both are fine
//
// The old version went red whenever a run was thin, which on 7 Dec 2026 meant shouting "nothing will
// refresh it by itself" about a feed whose served files were four hours old and healthy. An alarm that
// fires on healthy data is an alarm people learn to ignore, and that morning it was the only reason the
// 2B defect was found at all.
//
// It is still a red step when the served data really is outside the window: Amazon is the only live
// source behind every Saudi and UAE device page. It runs after the deploy, so a red run never blocks
// prices that did land.
import fs from 'fs';
import { amazonStatus, dpStatus, DP_MIN_SHARE } from './lib/amazon.mjs';

// The window the site advertises, taken from build.mjs stateOf(): <=36h fresh, <=168h recheck.
const FRESH_H = 36;
const MARKETS = ['eg', 'ae', 'sa'];
const NAME = { eg: 'مصر eg', ae: 'الإمارات ae', sa: 'السعودية sa' };

const a = amazonStatus();
const st = dpStatus();

const summary = [];
summary.push('## Amazon price feed');
summary.push('');
summary.push(`- the site's own window: a price is fresh up to ${FRESH_H}h, needs re-confirmation up to 168h, then it shows as a recorded price`);
summary.push('');

// ---- 1) coverage of this run -------------------------------------------------
const cov = MARKETS.map(cc => {
  const m = (st && st.markets && st.markets[cc]) || null;
  const targets = m ? m.targets : 0;
  const priced = m ? m.refreshed : 0;
  const share = targets ? priced / targets : 0;
  return { cc, m, targets, priced, share, thin: !m || !m.wrote || share < DP_MIN_SHARE };
});

// ---- 2) age of the file the site is serving ---------------------------------
const served = MARKETS.map(cc => {
  const file = `data/raw/amazon_dp_${cc}.json`;
  let t = 0, offers = 0, ok = false;
  try {
    const j = JSON.parse(fs.readFileSync(file, 'utf8'));
    t = Date.parse(j.fetchedAt) || 0;
    offers = (j.offers || []).length;
    ok = isFinite(t) && t > 0;
  } catch { /* missing or unreadable counts as no served data */ }
  const ageH = ok ? (Date.now() - t) / 36e5 : null;
  return { cc, file, offers, ageH, inside: ok && ageH <= FRESH_H };
});

const fmtAge = h => (h === null ? 'missing' : `${h.toFixed(1)}h`);
const covLine = cov.map(c => `${c.cc} ${c.priced}/${c.targets}${c.targets ? ` (${(c.share * 100).toFixed(0)}%)` : ''}`).join(', ');
const ageLine = served.map(s => `${s.cc} ${fmtAge(s.ageH)}${s.inside ? '' : ` of ${FRESH_H}h`}`).join(', ');

console.log(`amazon coverage this run: ${covLine}`);
console.log(`amazon served files: ${ageLine}`);
for (const s of served) console.log(`amazon ${s.file}: ${s.offers} offers, ${fmtAge(s.ageH)} old, ${s.inside ? `inside the ${FRESH_H}h window` : `OUTSIDE the ${FRESH_H}h window`}`);
for (const r of a.files) {
  if (r.counted === false) console.log(`amazon file ${r.file}: ${r.at || 'unreadable'} ${r.offers} offers - not counted for freshness: ${r.why}`);
}

summary.push(`- coverage of this run: ${covLine}`);
summary.push(`- age of the file the site is serving: ${ageLine}`);
summary.push('');

const outOfWindow = served.filter(s => !s.inside);
const thinMarkets = cov.filter(c => c.thin);

const writeSummary = () => { if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary.join('\n') + '\n'); };

// ---- RED: the site is serving a price it cannot back -------------------------
if (outOfWindow.length) {
  const detail = outOfWindow.map(s => `${NAME[s.cc] || s.cc}: ${s.file} is ${fmtAge(s.ageH)} old (window ${FRESH_H}h)`).join('; ');
  const msg = `the price the site is serving is outside its own freshness window - ${detail}. This run priced ${covLine}.`;
  console.log(`::error title=Amazon feed stale::${msg}`);
  summary.push(`**FAIL: ${msg}**`);
  writeSummary();
  process.exit(1);
}

// ---- AMBER: this run added nothing, but what the site serves is still fine ---
if (thinMarkets.length) {
  const msg = `this run priced little (${covLine}), so those markets kept their previous file, but the file the site is serving is still inside the window (${ageLine}). Nothing is broken; nothing was refreshed.`;
  console.log(`::warning title=Amazon dp thin::${msg}`);
  summary.push(`**WARNING: ${msg}**`);
  writeSummary();
  process.exit(0);
}

// ---- GREEN -------------------------------------------------------------------
const msg = `both fine - this run priced ${covLine} and the served files are inside the window (${ageLine}).`;
console.log(`amazon: ${msg}`);
summary.push(`OK: ${msg}`);
writeSummary();
