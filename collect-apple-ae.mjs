// collect-apple-ae.mjs — Apple Store UAE prices for the iPhones we carry in the UAE.
//
// Apple's buy pages are served with their whole SKU catalogue in the HTML: one
// entry per colour, each with a name like "iPhone 18 Pro 512GB Black" and a
// fullPrice in AED. Colour does not change the price, so the catalogue collapses
// to one price per model and capacity.
//
// Real data only: a row exists only where Apple lists that exact model and
// capacity for the UAE store. Nothing is converted, estimated or borrowed from
// another country.
import fs from 'fs';
import { politeGet } from './lib/http.mjs';
import { parseModel, parseStorage } from './lib/norm.mjs';

const PAGES = (process.env.APPLE_PAGES || 'iphone-18-pro,iphone-17,iphone-17e,iphone-16,iphone-air,iphone-duo')
  .split(',').map((s) => s.trim()).filter(Boolean);
const BASE = 'https://www.apple.com/ae/shop/buy-iphone/';
const OUT = 'data/raw/apple_ae.json';
const STATUS = 'data/apple-status.json';
const MIN_HOURS = +(process.env.APPLE_MIN_HOURS || 6);
const DELAY = +(process.env.APPLE_DELAY_MS || 2000);

// the UAE devices we already carry, with a title build.mjs can parse
const DIRTY = /(مجدد|مستعمل|renewed|refurbished|used|open box|اوبن بوكس|pre-?order|حجز مسبق|حافظة|حافظه|واقي|جراب|كفر)/i;
function targets() {
  const map = new Map();
  for (const f of fs.readdirSync('data/raw')) {
    if (!/^aae\d*\.json$/.test(f)) continue;
    let j;
    try { j = JSON.parse(fs.readFileSync(`data/raw/${f}`, 'utf8')); } catch { continue; }
    for (const o of j.offers || []) {
      const m = parseModel(o.title), st = parseStorage(o.title);
      if (!m || !st) continue;
      const key = `${m.key}-${st}`;
      const d = map.get(key) || { key, nameEn: m.nameEn, storage: st, title: null };
      if (!DIRTY.test(String(o.title)) && (!d.title || String(o.title).length < d.title.length)) d.title = String(o.title);
      map.set(key, d);
    }
  }
  for (const d of map.values()) if (!d.title) d.title = `${d.nameEn} ${d.storage}GB`;
  return map;
}

const status = { at: new Date().toISOString(), pages: PAGES.length, skus: 0, matched: 0, offers: 0, errors: [] };

try {
  const prev = JSON.parse(fs.readFileSync(OUT, 'utf8'));
  const h = (Date.now() - new Date(prev.fetchedAt).getTime()) / 36e5;
  if (h < MIN_HOURS) { console.log(`apple-ae: last pass ${h.toFixed(1)}h ago, skipping (min ${MIN_HOURS}h)`); process.exit(0); }
} catch { /* first run */ }

const want = targets();
let added = 0;
const offers = new Map(); // key -> offer
for (const page of PAGES) {
  const url = BASE + page;
  const r = await politeGet(url, { delay: DELAY, lang: 'en' });
  if (!r.ok) { status.errors.push(`${page}: ${r.status || r.error || 'fail'}`); continue; }
  // the catalogue arrives JSON-escaped inside the page payload
  const body = r.text.replace(/\\"/g, '"');
  if (!/Shop iPhone|Buy iPhone/.test(body)) { status.errors.push(`${page}: not a buy page`); continue; }
  const re = /"price":\{"fullPrice":([\d.]+)\}[^{}]*?"name":"(iPhone[^"]{2,70}?)"/g;
  let m;
  while ((m = re.exec(body))) {
    status.skus++;
    const price = Math.round(+m[1] * 100) / 100;
    const name = m[2].replace(/\\u2011/g, '-');
    const model = parseModel(name), st = parseStorage(name);
    if (!model || !st) continue;
    const key = `${model.key}-${st}`;
    // The UAE catalogue used to be the frozen Amazon AE dumps alone, which capped Apple at
    // whatever Amazon listed in November. Apple's own buy page is the real UAE catalogue for
    // Apple, so a model and capacity Apple sells here becomes a device even when the old dumps
    // never carried it. DIRTY still keeps refurbished and accessory rows out, and parseModel
    // still has to recognise the name, so this adds real Apple SKUs and nothing else.
    let t = want.get(key);
    if (!t) {
      if (DIRTY.test(name)) continue;
      added++;
      t = { key, nameEn: model.nameEn, storage: st, title: name };
    }
    const prev = offers.get(key);
    if (!prev || price < prev.price) {
      offers.set(key, {
        store: 'آبل',
        storeId: 'apple',
        country: 'ae',
        currency: 'AED',
        title: t.title,
        storeTitle: name,
        url,
        price,
        oldPrice: null,
        priceValidTo: null,
        image: null,
      });
    }
  }
}

status.matched = want.size;
status.addedFromStore = added;
status.offers = offers.size;
// Declared, not inferred: a pass that published nothing is a failed refresh for the skip rule.
status.failed = offers.size === 0;
status.at = new Date().toISOString();
const list = [...offers.values()].sort((a, b) => a.price - b.price);
if (list.length) {
  fs.writeFileSync(OUT, JSON.stringify({ fetchedAt: status.at, offers: list }, null, 1));
  console.log(`apple-ae: wrote ${list.length} offers`);
} else {
  console.log('apple-ae: no priced listing this pass, keeping the previous file');
}
fs.mkdirSync('data', { recursive: true });
fs.writeFileSync(STATUS, JSON.stringify(status, null, 1));
