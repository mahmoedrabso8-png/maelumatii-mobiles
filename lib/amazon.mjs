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
export const MAX_AGE_H = 72;

export function amazonStatus(dir = 'data/raw') {
  const files = fs.existsSync(dir)
    ? fs.readdirSync(dir).filter(f => f.endsWith('.json') && AMZ_FILE.test(f)).sort()
    : [];
  const rows = [];
  let newest = 0, newestFile = null, offers = 0;
  for (const f of files) {
    let t = 0, n = 0;
    try {
      const j = JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8'));
      t = Date.parse(j.fetchedAt) || 0;
      n = (j.offers || []).length;
    } catch { /* unreadable file counts as no data */ }
    offers += n;
    if (t > newest) { newest = t; newestFile = f; }
    rows.push({ file: f, at: t ? new Date(t).toISOString() : null, offers: n });
  }
  const ageH = newest ? (Date.now() - newest) / 36e5 : Infinity;
  let api = null;
  try { api = JSON.parse(fs.readFileSync('data/paapi-status.json', 'utf8')); } catch { /* never written */ }
  return { files: rows, newest, newestFile, offers, ageH, stale: !newest || ageH > MAX_AGE_H, api };
}

// Name the cause in words, so the run page answers "is it broken or blocked?"
// without anyone having to read a log.
export function apiCause(api) {
  const scrape = 'Amazon search pages are queried by collect.mjs (the amazon_* lines of the Collect step), so a file this old means those passes were refused (for example HTTP 503) or did not run; the page status of each attempt is in that step\'s log';
  if (!api) return `paapi.mjs has never written a status file (no PA-API result). ${scrape}`;
  if (api.creds === false) return `the PA-API keys are not set, which is expected; ${scrape}`;
  const m = api.markets || {};
  const bad = Object.entries(m).filter(([, v]) => !v.ok);
  if (!bad.length) return 'PA-API reported a successful market';
  const detail = bad.map(([cc, v]) => `${cc}: ${(v.errors || []).slice(0, 2).join('; ') || 'no offers returned'}`).join(' | ');
  return `PA-API returned nothing for every market (${detail})`;
}
