// Which store decides the fallback-slot skip.
//
// The fallback slot (cron 47 * * * *) exists to catch a refresh that never happened, so it has to
// look at the OLDEST store we publish, not the newest file in data/raw: on 13 Dec 2026 one fresh
// Egyptian file (jumia 03:32Z) hid five Gulf stores that had not been collected since 21:00Z the
// day before, and the 06:06Z slot skipped the whole Collect step.
//
// But a store we tried and failed to refresh is a known failure, not stale evidence. Counting it
// from its old data would let one unreachable store force a full collection at every slot: Samsung
// answered 403 to the runner on 13 Dec 2026, and that alone would have meant eight 2069-page Jumia
// collections a day for no gain. So a store counts from its last attempt when that attempt failed,
// and from its data when it did not. A deliberate skip by the collector's own minimum-hours floor
// is not a failure and does not count as an attempt.
//
// Output, one line each: "oldest=<store> <hours>h (<from>)" and "skip=<true|false>".
import fs from 'node:fs';

const HOURS = 6;
const now = process.env.STALE_CHECK_NOW ? Date.parse(process.env.STALE_CHECK_NOW) : Date.now();

// A store's status file records the last pass. For Samsung it is per market, and `skipped` there
// means the collector's own floor declined to fetch, which is not a failure.
const STORES = [
  { id: 'jumia', raw: 'data/raw/jumia.json' },
  { id: 'raya', raw: 'data/raw/raya.json' },
  { id: 'almanea_sa', raw: 'data/raw/almanea_sa.json', status: 'data/almanea-status.json' },
  { id: 'extra_sa', raw: 'data/raw/extra_sa.json', status: 'data/extra-status.json' },
  { id: 'apple_ae', raw: 'data/raw/apple_ae.json', status: 'data/apple-status.json' },
  { id: 'samsung_sa', raw: 'data/raw/samsung_sa.json', status: 'data/samsung-status.json', market: 'sa' },
  { id: 'samsung_ae', raw: 'data/raw/samsung_ae.json', status: 'data/samsung-status.json', market: 'ae' },
];

const readJson = p => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };

let oldest = null;
for (const s of STORES) {
  const raw = readJson(s.raw);
  const fetched = raw ? Date.parse(raw.fetchedAt) : NaN;
  let t = Number.isFinite(fetched) ? fetched : NaN;
  let from = 'data';

  if (s.status) {
    const st = readJson(s.status);
    const part = st && s.market ? (st.markets || {})[s.market] : st;
    // Samsung records the pass time once at the top of the file, not per market.
    const at = part ? Date.parse(part.at || st.at) : NaN;
    const skipped = !!(part && part.skipped);
    // A pass that finished after the data was written and did not skip is a failed attempt.
    if (Number.isFinite(at) && at > (Number.isFinite(t) ? t : 0) && !skipped) { t = at; from = 'attempt'; }
  }

  if (!Number.isFinite(t)) continue;
  if (!oldest || t < oldest.t) oldest = { id: s.id, t, from };
}

if (!oldest) {
  console.log('oldest=none');
  console.log('skip=false');
  process.exit(0);
}
const h = (now - oldest.t) / 36e5;
console.log(`oldest=${oldest.id} ${h.toFixed(1)}h (${oldest.from})`);
console.log(`skip=${h < HOURS ? 'true' : 'false'}`);
