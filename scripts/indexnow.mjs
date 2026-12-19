import fs from 'node:fs';

const HOST = process.argv[2] || 'mobiles.maelumatii.com';
const SITEMAP = process.argv[3] || 'docs/sitemap.xml';
const KEY = 'e4a9f2c8b1d047e6a3c58f12d9e7b401';
const MAX_PER_REQUEST = 10000; // IndexNow's own limit for one request

// Sends every URL in the sitemap, not the first slice of it.
//
// The old code took the first 200 URLs and the workflow step ended in `|| true`, so a partial ping
// looked exactly like a full one and the tail of the site was never announced: 200 of 466 on
// 19 Dec 2026, always the same 200 in sitemap order. A failed request is now a warning in the run
// output with its status and the URL range it covered - it still does not fail the deploy, because
// the deploy has already landed by the time this runs, but it can no longer vanish.

let urls = [];
try {
  const xml = fs.readFileSync(SITEMAP, 'utf8');
  urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].trim()).filter(Boolean);
} catch (e) {
  console.warn(`IndexNow skipped (${HOST}): cannot read ${SITEMAP}: ${e.message}`);
  process.exit(0);
}
if (!urls.length) {
  console.warn(`IndexNow skipped (${HOST}): ${SITEMAP} lists no URLs`);
  process.exit(0);
}

let sent = 0, notSent = 0;
for (let i = 0; i < urls.length; i += MAX_PER_REQUEST) {
  const batch = urls.slice(i, i + MAX_PER_REQUEST);
  const range = `${i + 1}-${i + batch.length} of ${urls.length}`;
  try {
    const res = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList: batch }),
      signal: AbortSignal.timeout(30000),
    });
    if (res.ok) {
      sent += batch.length;
      console.log(`IndexNow ${HOST}: HTTP ${res.status}, ${batch.length} URLs sent (${range})`);
    } else {
      notSent += batch.length;
      const body = await res.text().catch(() => '');
      console.warn(`IndexNow ${HOST}: HTTP ${res.status}, ${batch.length} URLs not accepted (${range})${body ? ': ' + body.slice(0, 200) : ''}`);
    }
  } catch (e) {
    notSent += batch.length;
    console.warn(`IndexNow ${HOST}: request failed, ${batch.length} URLs not sent (${range}): ${e.message}`);
  }
}
console.log(`IndexNow ${HOST}: ${sent} of ${urls.length} URLs accepted${notSent ? `, ${notSent} not accepted` : ''}`);
