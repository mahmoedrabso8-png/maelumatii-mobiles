// Amazon price-feed freshness. One place, used by gate.mjs (report only) and
// check-amazon.mjs (alarm, fails the run), so a dead Amazon feed can never
// look healthy on the run page.
//
// Background: Amazon scraping was switched off on 28 Nov in favour of the
// official PA-API collector (paapi.mjs). If that collector stops writing, every
// Amazon row on the site silently ages and the Gulf pages (which are
// Amazon-only) keep looking live. This check makes that visible.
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
  if (!api) return 'paapi.mjs has never written a status file, so the official PA-API collector has not produced a result';
  if (api.creds === false) return 'AMAZON_PA_ACCESS_KEY / AMAZON_PA_SECRET_KEY are not set in the repo secrets, so Amazon is never queried at all';
  const m = api.markets || {};
  const bad = Object.entries(m).filter(([, v]) => !v.ok);
  if (!bad.length) return 'PA-API reported a successful market';
  const detail = bad.map(([cc, v]) => `${cc}: ${(v.errors || []).slice(0, 2).join('; ') || 'no offers returned'}`).join(' | ');
  return `PA-API returned nothing for every market (${detail})`;
}
