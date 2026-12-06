// Freshness/coverage gate for the scheduled refresh.
// Fails the run (red, visible) when the Egypt backbone data is missing,
// too old, or too thin, so a broken collection never publishes as "success".
// The site keeps its last good deploy when this gate fails.
import fs from 'fs';
import { amazonStatus, apiCause } from './lib/amazon.mjs';

const need = { jumia: { min: 100 }, raya: { min: 40 } }; // xcite is small, warn-only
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

try {
  const { h, n } = read('data/raw/xcite.json');
  console.log(`xcite: ${n} offers, ${h.toFixed(1)}h old (warn only)`);
} catch { console.log('xcite: missing/unreadable (warn only)'); }

// Amazon feed: reported here, failed in check-amazon.mjs, which runs after the
// deploy. A dead Amazon feed must not also stop Egypt from publishing.
const a = amazonStatus();
if (a.stale) {
  const age = isFinite(a.ageH) ? `${a.ageH.toFixed(0)}h old` : 'no Amazon files at all';
  console.log(`::warning title=Amazon feed stale::newest Amazon file ${a.newestFile || 'missing'} (${age}). ${apiCause(a.api)}`);
} else {
  console.log(`amazon: ${a.offers} offers, newest ${a.newestFile} ${a.ageH.toFixed(1)}h old - OK`);
}

process.exit(fail ? 1 : 0);
