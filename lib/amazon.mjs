// Amazon price-feed freshness. One place, used by gate.mjs (report only) and
// check-amazon.mjs (alarm, fails the run), so a dead Amazon feed can never
// look healthy on the run page.
//
// Background: Amazon search-page collection (collect.mjs, amazon_* lines) was off from
// 28 Nov and was switched back on by the owner on 7 Dec. paapi.mjs is the preferred path when
// keys exist. If neither writes, every Amazon row on the site silently ages and the Gulf
// pages keep looking live. This check makes that visible.
import fs from 'fs';

const AMZ_FILE = /^(?:amazon_|aae|asa|aeg|paapi_)/;
// The retired search path. Its files stay in data/raw as history, but they are frozen: never evidence
// that the Amazon feed is alive, only that it once was.
const SEARCH_FILE = /^(?:amazon_|aae|asa|aeg)/;
export const MAX_AGE_H = 72;

// A dp file (data/raw/amazon_dp_<cc>.json) is a freshness signal ONLY when that market's dp run
// priced a real share of its target pages. The status file the collector writes
// (data/amazon-dp-status.json) is the authority for that: without it, or with a thin result, the
// dp file is listed but does not count towards freshness. A thin file that turned a country green
// would be worse than no data at all, because it stops anyone looking.
export const DP_MIN_SHARE = 0.5;   // "fresh" means at least half of the market's target pages came back with a price
const DP_FILE = /^amazon_dp_([a-z]{2})\.json$/;

export function dpStatus(file = 'data/amazon-dp-status.json') {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

// {dp:false} for any other file. For a dp file: counted true/false, and why when not counted.
export function dpCounts(file, st = dpStatus()) {
  const m = DP_FILE.exec(file);
  if (!m) return { dp: false };
  const cc = m[1];
  if (!st) return { dp: true, cc, counted: false, why: 'no dp status file' };
  const ageH = (Date.now() - Date.parse(st.at)) / 36e5;
  const mk = (st.markets || {})[cc];
  if (!mk) return { dp: true, cc, counted: false, why: 'this market is not in the dp status file' };
  const share = mk.targets ? mk.refreshed / mk.targets : 0;
  if (!(ageH <= MAX_AGE_H)) return { dp: true, cc, share, counted: false, why: `the dp status is ${ageH.toFixed(0)}h old` };
  if (!mk.wrote) return { dp: true, cc, share, counted: false, why: 'that market kept its previous file' };
  if (share < DP_MIN_SHARE) return { dp: true, cc, share, counted: false, why: `only ${(share * 100).toFixed(0)}% of its target pages priced` };
  return { dp: true, cc, share, counted: true };
}

export function amazonStatus(dir = 'data/raw') {
  const files = fs.existsSync(dir)
    ? fs.readdirSync(dir).filter(f => f.endsWith('.json') && AMZ_FILE.test(f)).sort()
    : [];
  const rows = [];
  const st = dpStatus();
  let newest = 0, newestFile = null, offers = 0;
  for (const f of files) {
    let t = 0, n = 0;
    try {
      const j = JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8'));
      t = Date.parse(j.fetchedAt) || 0;
      n = (j.offers || []).length;
    } catch { /* unreadable file counts as no data */ }
    if (SEARCH_FILE.test(f) && !/^amazon_dp_/.test(f)) {     // frozen: the search path is retired
      rows.push({ file: f, at: t ? new Date(t).toISOString() : null, offers: n, counted: false, why: 'the Amazon search path was retired on 7 Dec 2026, so this file is history and cannot show the feed is alive' });
      continue;
    }
    const c = dpCounts(f, st);
    if (c.dp && !c.counted) {                                // listed, but not evidence of a live feed
      rows.push({ file: f, at: t ? new Date(t).toISOString() : null, offers: n, counted: false, why: c.why });
      continue;
    }
    offers += n;
    if (t > newest) { newest = t; newestFile = f; }
    rows.push({ file: f, at: t ? new Date(t).toISOString() : null, offers: n, counted: true });
  }
  const ageH = newest ? (Date.now() - newest) / 36e5 : Infinity;
  let api = null;
  try { api = JSON.parse(fs.readFileSync('data/paapi-status.json', 'utf8')); } catch { /* never written */ }
  return { files: rows, newest, newestFile, offers, ageH, stale: !newest || ageH > MAX_AGE_H, api };
}

// Name the cause in words, so the run page answers "is it broken or blocked?"
// without anyone having to read a log.
export function apiCause(api) {
  const scrape = 'Amazon prices come from collect-amazon-dp.mjs, which reads /dp/<ASIN> product pages and writes data/raw/amazon_dp_<cc>.json plus data/amazon-dp-status.json. The search path was retired on 7 Dec 2026 because /s?k= answers HTTP 503 to cloud addresses, so its files are history and no longer count';
  if (!api) return `paapi.mjs has never written a status file (no PA-API result). ${scrape}`;
  if (api.creds === false) return `the PA-API keys are not set, which is expected; ${scrape}`;
  const m = api.markets || {};
  const bad = Object.entries(m).filter(([, v]) => !v.ok);
  if (!bad.length) return 'PA-API reported a successful market';
  const detail = bad.map(([cc, v]) => `${cc}: ${(v.errors || []).slice(0, 2).join('; ') || 'no offers returned'}`).join(' | ');
  return `PA-API returned nothing for every market (${detail})`;
}
