// collect-extra.mjs — eXtra (extra.com, Saudi Arabia) prices for the devices we carry.
//
// eXtra answers a plain, honestly-identified bot fetch from a cloud address (measured 8 Dec 2026:
// 200, ~1 MB, ~0.8 s). Its listing pages are rendered client-side, so discovery goes through the
// product sitemaps, the same shape as collect-almanea.mjs: sitemap index -> product sitemaps ->
// match the slug against our devices -> read the price off the product page.
//
// Which price: the product page carries two numbers. `discountPrice` is what the shopper pays and
// `price` is the struck-through "was" figure; the page's own JSON-LD Offer repeats the selling
// price. This collector reads the JSON-LD Offer price by name, then asserts it equals
// `discountPrice` when that field exists (or `price` when there is no discount), and asserts it is
// below the compare-at figure. A page that fails either assertion is skipped and recorded, never
// published.
import fs from 'fs';
import { politeGet } from './lib/http.mjs';
import { parseModel, parseStorage } from './lib/norm.mjs';
import { stripTrailingCommas } from './lib/jsonld.mjs';

const INDEX = process.env.EXTRA_SITEMAP || 'https://www.extra.com/en-sa/sitemap.xml';
const OUT = 'data/raw/extra_sa.json';
const STATUS = 'data/extra-status.json';
const MIN_HOURS = +(process.env.EXTRA_MIN_HOURS || 6);
const DELAY = +(process.env.EXTRA_DELAY_MS || 2500);
const SM_DELAY = +(process.env.EXTRA_SITEMAP_DELAY_MS || 1200); // tiny XML files, still one request at a time
const CACHE = 'data/extra-urls.json';
const MAX_PAGES = +(process.env.EXTRA_MAX_PAGES || 120);
const MAX_SITEMAPS = +(process.env.EXTRA_MAX_SITEMAPS || 80);

const DIRTY = /(مجدد|مستعمل|renewed|refurbished|used|open box|اوبن بوكس|pre-?order|حجز مسبق|حافظة|حافظه|واقي|جراب|كفر|case|cover)/i;

// targets: the Saudi devices the site already carries, taken from the files that hold them
function targets() {
  const map = new Map();
  const files = fs.readdirSync('data/raw').filter((f) => /^asa\d*\.json$/.test(f) || f === 'almanea_sa.json');
  for (const f of files) {
    let j; try { j = JSON.parse(fs.readFileSync(`data/raw/${f}`, 'utf8')); } catch { continue; }
    for (const o of j.offers || []) {
      if (o.country && o.country !== 'sa') continue;
      const m = parseModel(o.title), st = parseStorage(o.title);
      if (!m || !st) continue;
      const key = `${m.key}-${st}`;
      const d = map.get(key) || { key, nameEn: m.nameEn, storage: st, title: null };
      if (!DIRTY.test(String(o.title)) && (!d.title || String(o.title).length < d.title.length)) d.title = String(o.title);
      map.set(key, d);
    }
  }
  for (const d of map.values()) if (!d.title) d.title = `${d.nameEn} ${d.storage}GB`;
  return [...map.values()];
}

const REJECT = new Set(['pro', 'max', 'plus', 'lite', 'se', 'fe', 'ultra', 'air', 'mini', 'neo', 'prime', 'fold', 'flip']);
function modelMatch(text, nameEn, storage) {
  const a = String(text || '').toLowerCase().replace(/[^a-z0-9.+]+/g, ' ').replace(/\s+/g, ' ').trim();
  const ph = String(nameEn || '').toLowerCase().replace(/[^a-z0-9.+]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!ph) return false;
  const i = a.indexOf(ph);
  if (i < 0) return false;
  if (i > 0 && /[a-z0-9.+]/.test(a[i - 1])) return false;
  const after = a.slice(i + ph.length);
  if (after && /[a-z0-9.+]/.test(after[0])) return false;
  if (REJECT.has(after.trim().split(' ')[0] || '')) return false;
  return String(parseStorage(text) || '') === String(storage);
}

const money = (v) => { const r = Math.round(v); return Math.abs(v - r) < 0.02 ? r : Math.round(v * 100) / 100; };

const status = { at: new Date().toISOString(), index: INDEX, targets: 0, sitemaps: 0, urls: 0, matched: 0, pages: 0, offers: 0, errors: [] };

try {
  const prev = JSON.parse(fs.readFileSync(OUT, 'utf8'));
  const h = (Date.now() - new Date(prev.fetchedAt).getTime()) / 36e5;
  if (h < MIN_HOURS) { console.log(`extra: last pass ${h.toFixed(1)}h ago, skipping (min ${MIN_HOURS}h)`); process.exit(0); }
} catch { /* first run */ }

const want = targets();
status.targets = want.length;
if (!want.length) { console.error('extra: no Saudi devices to match against, nothing to do'); process.exit(0); }

const writeStatus = () => { fs.mkdirSync('data', { recursive: true }); fs.writeFileSync(STATUS, JSON.stringify(status, null, 1)); };

const XML = 'application/xml,text/xml,*/*';

const ix = await politeGet(INDEX, { delay: 1000, lang: 'en', accept: XML });
if (!ix.ok) {
  status.errors.push(`index: ${ix.status || ix.skipped || ix.error || 'fail'}`);
  writeStatus();
  console.error(`::warning title=eXtra sitemap unreachable::${status.errors[0]}`);
  process.exit(0);
}
const sitemaps = [...new Set([...ix.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim()))].slice(0, MAX_SITEMAPS);
status.sitemaps = sitemaps.length;

// The phone URLs only change when eXtra's catalogue changes, so the scan is cached for 20h and the
// next runs read the cache instead of walking 65 sitemaps again. Discovery is ~80s at 1.2s a file.
let phoneUrls = [];
try {
  const c = JSON.parse(fs.readFileSync(CACHE, 'utf8'));
  if ((Date.now() - new Date(c.at).getTime()) / 36e5 < 20 && Array.isArray(c.urls) && c.urls.length) { phoneUrls = c.urls; status.cache = 'hit'; }
} catch { /* no cache */ }

if (!phoneUrls.length) {
  status.cache = 'scan';
  let refused = 0;
  for (const sm of sitemaps) {
    const r = await politeGet(sm, { delay: SM_DELAY, lang: 'en', accept: XML });
    if (!r.ok) { refused++; status.errors.push(`sitemap ${refused}: ${r.status || r.skipped || r.error || 'fail'}`); if (refused >= 3) break; continue; }
    const urls = [...r.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
    status.urls += urls.length;
    for (const u of urls) if (/\/(smartphone|mobiles)\//.test(u) && /\/p\/\d+$/.test(u)) phoneUrls.push(u);
  }
  if (phoneUrls.length) fs.writeFileSync(CACHE, JSON.stringify({ at: new Date().toISOString(), urls: phoneUrls }, null, 0));
}

const hits = new Map();
for (const u of phoneUrls) {
  const parts = u.split('/');
  const slug = parts[parts.length - 3]; // .../<slug>/p/<id>
  for (const d of want) {
    if (hits.has(d.key)) continue;
    if (modelMatch(slug, d.nameEn, d.storage)) hits.set(d.key, { url: u, target: d });
  }
}
status.matched = hits.size;
console.log(`extra: ${sitemaps.length} sitemaps, ${status.urls} urls, ${hits.size} of ${want.length} devices have a listing`);

const offers = [];
for (const h of hits.values()) {
  if (status.pages >= MAX_PAGES) break;
  status.pages++;
  const r = await politeGet(h.url, { delay: DELAY, lang: 'en' });
  if (!r.ok) { status.errors.push(`${h.target.key}: ${r.status || r.skipped || r.error || 'fail'}`); continue; }
  const blocks = r.text.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g) || [];
  let prod = null;
  // eXtra started emitting a trailing comma inside the Product block (30 Dec 2026), which is not valid
  // JSON, so a strict parse threw and every one of the 65 pages recorded "no product payload": the pass
  // matched 65 listings, published 0 offers, and the zero-offer alarm was the only thing that said so.
  // The repair lives in lib/jsonld.mjs and is string-aware: it drops a comma only when it sits outside a
  // quoted string and the next non-space character closes an object or an array, so it cannot edit a
  // product name that happens to contain ",}" (tests/jsonld-repair.test.mjs pins that case). It is tried
  // only after a strict parse has already failed, and the page-id check below still refuses a payload
  // that is not this page. status.repaired counts how often it was needed, so the store's own bug stays
  // visible instead of being quietly absorbed.
  for (const b of blocks) {
    const raw = b.replace(/^<script[^>]*>/, '').replace(/<\/script>$/, '');
    const shapes = [raw, stripTrailingCommas(raw)];
    for (let i = 0; i < shapes.length && !prod; i++) {
      try {
        const d = JSON.parse(shapes[i]);
        if (d && d['@type'] === 'Product' && d.offers) { prod = d; if (i > 0) status.repaired = (status.repaired || 0) + 1; }
      } catch { /* try the next shape */ }
    }
    if (prod) break;
  }
  if (!prod) { status.errors.push(`${h.target.key}: no product payload`); continue; }
  const pageId = (h.url.match(/\/p\/(\d+)$/) || [])[1];
  const ldId = String(prod.sku || (String(prod.url || '').match(/\/p\/(\d+)$/) || [])[1] || '');
  if (!pageId || ldId !== pageId) { status.errors.push(`${h.target.key}: payload is not this page (${ldId} vs ${pageId})`); continue; }
  const sell = parseFloat(prod.offers && prod.offers.price);
  if (!(sell > 0)) { status.errors.push(`${h.target.key}: json-ld price not positive`); continue; }
  const dp = r.text.match(/"discountPrice":\{"currencyIso":"SAR","value":([0-9.]+)/);
  const bp = r.text.match(/"price":\{"currencyIso":"SAR","value":([0-9.]+)/);
  const disc = dp ? +dp[1] : null;
  const base = bp ? +bp[1] : null;
  let was = null;
  if (disc !== null) {
    // a discount exists: discountPrice is what the shopper pays, price is the compare-at
    if (Math.abs(disc - sell) > 0.02) { status.errors.push(`${h.target.key}: json-ld ${sell} != discountPrice ${disc}`); continue; }
    if (base !== null && !(sell < base)) { status.errors.push(`${h.target.key}: selling ${sell} not below compare-at ${base}`); continue; }
    was = base !== null && base > sell ? base : null;
  } else {
    // no discount on the page: the single price is the selling price
    if (base !== null && Math.abs(base - sell) > 0.02) { status.errors.push(`${h.target.key}: json-ld ${sell} != page price ${base}`); continue; }
  }
  const stock = String((prod.offers && prod.offers.availability) || '');
  if (/OutOfStock|SoldOut/i.test(stock)) { status.errors.push(`${h.target.key}: out of stock`); continue; }
  // A selling price less than 60% of the compare-at on the same page is the shape of a page whose
  // JSON-LD belongs to another variant or an accessory, not a real discount. Two of the first 26
  // offers looked like that (iPhone 12 64GB at 999 against 3799, iPhone 15 Pro Max 256GB at 1710
  // against 5699), so the guard is explicit rather than assumed.
  if (was !== null && sell < was * 0.6) { status.errors.push(`${h.target.key}: selling ${sell} is under 60% of compare-at ${was}`); continue; }
  const title = h.target.title || `${h.target.nameEn} ${h.target.storage}GB`;
  offers.push({
    store: 'إكسترا', storeId: 'extra', country: 'sa', currency: 'SAR',
    title, storeTitle: prod.name ? String(prod.name).trim() : null,
    url: h.url, price: money(sell),
    oldPrice: was !== null ? money(was) : null,
    image: null, readField: 'json-ld offers.price',
  });
}

status.offers = offers.length;
// A pass that matched pages and published nothing is a failed refresh, not fresh evidence: the
// fallback-slot skip reads this marker (scripts/stale-check.mjs) and must retry instead of skipping.
status.failed = offers.length === 0;
status.at = new Date().toISOString();
if (offers.length) {
  fs.writeFileSync(OUT, JSON.stringify({ fetchedAt: status.at, offers }, null, 1));
  console.log(`extra: wrote ${offers.length} offers from ${status.pages} product pages`);
} else {
  console.log('extra: no priced listing this pass, keeping the previous file');
}
writeStatus();
