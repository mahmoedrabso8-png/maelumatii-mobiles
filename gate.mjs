// Freshness/coverage gate for the scheduled refresh.
// Fails the run (red, visible) when the Egypt backbone data is missing,
// too old, or too thin, so a broken collection never publishes as "success".
// The site keeps its last good deploy when this gate fails.
import fs from 'fs';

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

process.exit(fail ? 1 : 0);
