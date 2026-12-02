import fs from 'node:fs';

const HOST = process.argv[2] || 'mobiles.maelumatii.com';
const SITEMAP = process.argv[3] || 'docs/sitemap.xml';
const KEY = 'e4a9f2c8b1d047e6a3c58f12d9e7b401';

try {
  const xml = fs.readFileSync(SITEMAP, 'utf8');
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).slice(0, 200);
  if (!urls.length) process.exit(0);
  const res = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList: urls }),
    signal: AbortSignal.timeout(15000),
  });
  console.log(`IndexNow ${HOST}: HTTP ${res.status} (${urls.length} URLs)`);
} catch (e) {
  console.warn(`IndexNow skipped (${HOST}): ${e.message}`);
}
