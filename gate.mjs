// Freshness/coverage gate for the scheduled refresh.
// Fails the run (red, visible) when the Egypt backbone data is missing,
// too old, or too thin, so a broken collection never publishes as "success".
// The site keeps its last good deploy when this gate fails.
import fs from 'fs';
import { amazonStatus, apiCause, dpStatus, dpCounts, DP_MIN_SHARE } from './lib/amazon.mjs';

// ---- per-country freshness -------------------------------------------------
// The Egypt gate below answers "is the backbone alive?". This answers "is any
// country dark?", one country at a time: the newest fetchedAt across all raw
// files hides a dead country behind a live one, which is how Kuwait sat on
// 2 December prices for five days with every run green.
const COUNTRY_MAXH = 40;
const CN = { eg: 'مصر (eg)', sa: 'السعودية (sa)', ae: 'الإمارات (ae)', kw: 'الكويت (kw)' };
// Explicit list of countries with an ACTIVE collector. Never inferred from data/raw:
// a file left behind by a dead collector would otherwise keep a country in the alarm forever.
const ALARM = ['eg', 'sa', 'ae'];
const EXCLUDED = { kw: 'no live source (the Kuwait source was dropped on 6 Dec 2026: 1 in-stock phone out of 133 phone pages; removed from the site on 7 Dec 2026)' };
const logExcluded = () => { for (const [c, why] of Object.entries(EXCLUDED)) console.log(`${c}: excluded from the country alarm, ${why}`); };
function countryFreshness() {
  const by = new Map();
  let files = 0;
  const st = dpStatus();
  const dp = [];
  for (const f of fs.readdirSync('data/raw')) {
    let j;
    try { j = JSON.parse(fs.readFileSync(`data/raw/${f}`, 'utf8')); } catch { continue; }
    const t = Date.parse(j.fetchedAt);
    if (!isFinite(t)) continue;
    // Amazon no longer prices anything on the site (8 Dec 2026): its files still hold ASINs for the
    // tagged links, but a fresh Amazon file must never turn a country green.
    if (/^amazon_/.test(f)) continue;
    // An Amazon dp file counts towards a country's freshness only when the dp run priced a real
    // share of that market's pages. A thin file must not turn a country green.
    const c = dpCounts(f, st);
    if (c.dp) {
      dp.push({ file: f, cc: c.cc, share: c.share, counted: !!c.counted, why: c.why });
      if (!c.counted) { console.log(`dp ${f}: not counted for ${CN[c.cc] || c.cc} freshness - ${c.why}${c.share === undefined ? '' : ` (${(c.share * 100).toFixed(0)}% of its pages priced)`}`); continue; }
    }
    files++;
    for (const o of (j.offers || [])) {
      const c = o.country;
      if (!c) continue;
      const cur = by.get(c);
      if (!cur || t > cur.t) by.set(c, { t, f });
    }
  }
  const rows = [...by].map(([c, { t, f }]) => ({ c, f, h: (Date.now() - t) / 36e5 }))
    .sort((x, y) => x.c.localeCompare(y.c));
  return { files, rows, dp };
}

// `node gate.mjs --countries` is the post-deploy country alarm: it runs after
// the publish, so a dark country turns the run red without stopping Egypt (or
// any other live country) from deploying. Same shape as check-amazon.mjs.
if (process.argv.includes('--countries')) {
  const { files, rows: allRows, dp } = countryFreshness();
  logExcluded();
  for (const d of dp.filter(x => x.counted)) console.log(`dp ${d.file}: counts for ${CN[d.cc] || d.cc} freshness - ${(d.share * 100).toFixed(0)}% of its target pages priced (a market needs ${DP_MIN_SHARE * 100}% to count)`);
  const rows = allRows.filter(r => ALARM.includes(r.c));
  if (!allRows.length) {
    console.error(`::error title=Country freshness::no country found in data/raw (${files} files read) - every country is dark`);
    process.exit(1);
  }
  let dark = 0;
  for (const { c, f, h } of rows) {
    const label = CN[c] || c;
    if (h > COUNTRY_MAXH) {
      console.error(`::error title=Stale country prices::${label}: newest price is ${h.toFixed(0)}h old (>${COUNTRY_MAXH}h), newest file data/raw/${f}`);
      dark++;
    } else {
      console.log(`country ${label}: newest price ${h.toFixed(1)}h old (data/raw/${f}) - OK`);
    }
  }
  // A country that vanishes from the data entirely is the same silent gap as a
  // stale one, so the four countries we publish are expected by name.
  const seen = new Set(rows.map(r => r.c));
  for (const c of ALARM) {
    if (!seen.has(c)) { console.error(`::error title=Missing country prices::${CN[c]}: no offer at all in data/raw`); dark++; }
  }
  if (dark) console.error(`GATE FAIL: ${dark} country/countries with no price newer than ${COUNTRY_MAXH}h`);
  process.exit(dark ? 1 : 0);
}

const need = { jumia: { min: 100 }, raya: { min: 40 } };
let fail = false;

const read = f => {
  const j = JSON.parse(fs.readFileSync(f, 'utf8'));
  return { h: (Date.now() - new Date(j.fetchedAt).getTime()) / 36e5, n: j.offers.length };
};

for (const [tag, { min }] of Object.entries(need)) {
  const f = `data/raw/${tag}.json`;
  if (!fs.existsSync(f)) { console.error(`GATE FAIL: ${f} missing`); fail = true; continue; }
  const { h, n } = read(f);
  const bad = [];
  if (h > 40) bad.push(`${h.toFixed(1)}h old (>40h)`);
  if (n < min) bad.push(`${n} offers (<${min})`);
  if (bad.length) { console.error(`GATE FAIL: ${tag}: ${bad.join(', ')}`); fail = true; }
  else console.log(`${tag}: ${n} offers, ${h.toFixed(1)}h old - OK`);
}


// Per-country freshness, informational here. The alarm step after the deploy
// fails the run on a dark country; this run only reports it.
logExcluded();
for (const { c, f, h } of countryFreshness().rows.filter(r => ALARM.includes(r.c))) {
  const label = CN[c] || c;
  console.log(`country ${label}: newest price ${h.toFixed(1)}h old (data/raw/${f})${h > COUNTRY_MAXH ? ' - STALE, the country alarm will fail this run' : ''}`);
}

// Brand facets that answered 404 on page 1 twice. The brand is skipped for that pass and everything
// else publishes, so this is information, not a gate. It is printed here because the run verdict is
// what gets read: a first pass is news, a fifth is a decision that has been waiting four passes.
try{
  const open=Object.values(JSON.parse(fs.readFileSync('data/facet-gaps.json','utf8'))||{});
  if(open.length){
    console.log(`FACET GAPS: ${open.length} brand facet(s) missing from the last pass (skipped, the rest published)`);
    for(const g of open) console.log(`  ${g.store}/${g.brand}: ${g.passes} consecutive pass(es), first ${g.firstSeenAt}, last ${g.lastSeenAt} - ${g.status}${g.passes>1?' (repeat)':' (first)'}`);
  }
}catch{}

process.exit(fail ? 1 : 0);
