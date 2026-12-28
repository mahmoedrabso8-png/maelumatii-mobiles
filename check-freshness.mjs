// Freshness alarm for the stores the site actually publishes. Runs last in the refresh workflow,
// after the deploy, on scheduled and manual runs.
//
// This replaces the Amazon feed alarm. Amazon stopped being a price source on 8 Dec 2026: their
// linking terms allow a price to be shown only through a unit they serve or through their API, so
// the site shows Amazon as a tagged link with no price. The old alarm read files that nothing
// refreshes any more, which meant a permanent red - and a permanently red alarm teaches everyone to
// ignore red. What matters now is the freshness of the sources that do put a number on a page.
//
// RED    a store we publish is missing its file, or its file is older than the window the site
//        itself advertises (build.mjs stateOf(): a price is fresh up to 36h, needs re-confirmation
//        up to 168h, and beyond that it shows as a recorded price). Red means a reader is looking
//        at a stale price from a store we can actually read - a real defect.
// AMBER  a store returned nothing this run, so no page shows its price. Not staleness, but worth a
//        line in the summary: it is coverage silently shrinking.
// GREEN  every published source is inside the window.
//
// It runs after the deploy on purpose: a red run never blocks prices that did land. Scheduled and
// manual runs run it unconditionally; a push run runs it only when the push itself changed this file
// (refresh.yml, "Exercise the freshness alarm"), so a change to the alarm is exercised by the run
// that carries it rather than by whichever refresh happens to fire next.
import fs from 'fs';

const FRESH_H = 36;
const NAME = { eg: 'مصر eg', sa: 'السعودية sa', ae: 'الإمارات ae' };

// Every file the build reads as a live price source, with the market it prices. Keep this list in
// step with the collectors in refresh.yml and with LIVE_STORES in build.mjs: a source collected but
// not listed here is a source nobody alarms about.
const SOURCES = [
  { file: 'data/raw/jumia.json', market: 'eg', store: 'جوميا' },
  { file: 'data/raw/raya.json', market: 'eg', store: 'راية' },
  { file: 'data/raw/almanea_sa.json', market: 'sa', store: 'المنيع' },
  { file: 'data/raw/extra_sa.json', market: 'sa', store: 'إكسترا' },
  { file: 'data/raw/samsung_sa.json', market: 'sa', store: 'سامسونج' },
  { file: 'data/raw/apple_ae.json', market: 'ae', store: 'آبل' },
  { file: 'data/raw/samsung_ae.json', market: 'ae', store: 'سامسونج' },
  // Amazon video prices are a live price on a page: the description of a video episode carries the
  // device's price, collected by collect-amazon-products.mjs. Main, 28 Dec 2026: its failure was
  // swallowed by `|| echo` and this alarm did not read its file, so nothing would have told us if it
  // stopped. Its file has a different shape from the store files - {updatedAt, devices:{}} with one
  // device per country - so it carries its own reader rather than being bent into the same one.
  { file: 'data/amazon-products.json', market: 'amazon', store: 'أمازون (أسعار الفيديو)',
    at: j => Date.parse(j.updatedAt), offers: j => Object.keys(j.devices || {}).length },
];

const fmtAge = h => (h === null ? 'missing' : `${h.toFixed(1)}h`);

const rows = SOURCES.map(s => {
  let at = 0, offers = 0, ok = false;
  try {
    const j = JSON.parse(fs.readFileSync(s.file, 'utf8'));
    at = s.at ? (s.at(j) || 0) : (Date.parse(j.fetchedAt) || 0);
    offers = s.offers ? s.offers(j) : (j.offers || []).length;
    ok = Number.isFinite(at) && at > 0;
  } catch { /* missing or unreadable counts as no served data */ }
  const ageH = ok ? (Date.now() - at) / 36e5 : null;
  return { ...s, offers, ageH, inside: ok && ageH !== null && ageH <= FRESH_H };
});

const lines = rows.map(r => `${r.store} ${r.market}: ${r.file}, ${r.offers} offers, ${fmtAge(r.ageH)} old, ${r.inside ? `inside ${FRESH_H}h` : `OUTSIDE ${FRESH_H}h`}`);
for (const l of lines) console.log(l);

const byMarket = Object.keys(NAME).map(m => {
  const rs = rows.filter(r => r.market === m && r.offers > 0);
  const worst = rs.length ? Math.max(...rs.map(r => (r.ageH === null ? Infinity : r.ageH))) : null;
  return `${m}: ${rs.filter(r => r.inside).length}/${rs.length} sources inside ${FRESH_H}h${worst === null ? '' : `, oldest ${worst === Infinity ? 'missing' : worst.toFixed(1) + 'h'}`}`;
});
console.log(`by market - ${byMarket.join(' | ')}`);

const summary = [];
summary.push('## Published price sources');
summary.push('');
summary.push(`- the site's own window: a price is fresh up to ${FRESH_H}h, needs re-confirmation up to 168h, then it shows as a recorded price`);
summary.push(`- per market: ${byMarket.join(' | ')}`);
summary.push('');
for (const l of lines) summary.push(`- ${l}`);
summary.push('');

const writeSummary = () => { if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary.join('\n') + '\n'); };

// A pass that matches nothing writes no price file, so the store goes on looking merely slow: the old
// file stays in place, this alarm reports an age, and the guard keeps dispatching without anyone being
// told the collector has stopped finding anything (21 Dec 2026: Almanea matched 31 of its 187 targets,
// and a pass that matched none would have looked identical to a store that is merely a few hours old).
// A status file newer than the price file, with zero offers in it, is that failure, and it says so.
const ZERO_WATCH = [
  { status: 'data/almanea-status.json', raw: 'data/raw/almanea_sa.json', store: 'Almanea', field: 'matched' },
  { status: 'data/extra-status.json', raw: 'data/raw/extra_sa.json', store: 'eXtra', field: 'offers' },
  { status: 'data/apple-status.json', raw: 'data/raw/apple_ae.json', store: 'Apple UAE', field: 'offers' },
];
const zeroPasses = [];
for (const w of ZERO_WATCH) {
  let st;
  try { st = JSON.parse(fs.readFileSync(w.status, 'utf8')); } catch { continue; }
  let rawAt = 0;
  try { rawAt = Date.parse(JSON.parse(fs.readFileSync(w.raw, 'utf8')).fetchedAt) || 0; } catch { /* no file at all */ }
  const at = Date.parse(st.at) || 0;
  const n = Number(st[w.field] ?? st.offers ?? 0);
  if (at && at > rawAt && n === 0) zeroPasses.push({ ...w, at });
}

if (zeroPasses.length) {
  const first = zeroPasses[0];
  const msg = zeroPasses.map(z => `${z.store} ran a pass at ${new Date(z.at).toISOString().slice(0, 16).replace('T', ' ')} UTC and matched zero offers; it wrote no price file, so the store now looks merely stale and the freshness guard will keep dispatching for it`).join('; ');
  console.log(`::error title=${first.store} matched zero offers::${msg}`);
  summary.push(`**FAIL: ${first.store} matched zero offers.** ${msg}`);
  writeSummary();
  process.exit(1);
}

// A store that returned nothing cannot show a stale price, so it is not red - but it is not healthy
// either, and it must not disappear into a green run without a line.
const empty = rows.filter(r => r.offers === 0);
const stale = rows.filter(r => r.offers > 0 && !r.inside);

if (stale.length) {
  const detail = stale.map(r => `${NAME[r.market] || r.market} ${r.store}: ${r.file} is ${fmtAge(r.ageH)} old (window ${FRESH_H}h)`).join('; ');
  const msg = `a store the site publishes is outside its own freshness window - ${detail}. Readers are seeing a price we cannot back as current.`;
  console.log(`::error title=Price source stale::${msg}`);
  summary.push(`**FAIL: ${msg}**`);
  writeSummary();
  process.exit(1);
}

if (empty.length) {
  const msg = `inside the window, but these sources returned nothing this run, so no page shows their price: ${empty.map(r => `${r.store} ${r.market}`).join(', ')}.`;
  console.log(`::warning title=Price source empty::${msg}`);
  summary.push(`**WARNING: ${msg}**`);
  writeSummary();
  process.exit(0);
}

console.log('freshness: every published source is inside the window.');
summary.push('OK: every published source is inside the window.');
writeSummary();
