// collect-almanea.mjs — Almanea (almanea.sa) prices for the Saudi devices we carry.
//
// Almanea is the one Saudi retailer that answers a plain, honestly-identified
// bot fetch. Their robots.txt lists a per-category sitemap, and every product
// slug carries the model and capacity, so the crawl is: sitemap -> match slugs
// against our devices -> read the price off the product page. No search, no
// paging endpoint, no guessing.
//
// Real data only: a row exists only where Almanea has a listing for that exact
// model and capacity. Nothing is converted, estimated or carried over from
// another store.
import fs from 'fs';
import { politeGet } from './lib/http.mjs';
import { parseModel, parseStorage, normTitle } from './lib/norm.mjs';

const SITEMAP = process.env.ALMANEA_SITEMAP || 'https://www.almanea.sa/mobiles-tablets-c-7423-sitemap.xml';
const OUT = 'data/raw/almanea_sa.json';
const STATUS = 'data/almanea-status.json';
const MIN_HOURS = +(process.env.ALMANEA_MIN_HOURS || 6); // 6h: the primary slots are 12h apart, so a 10h floor left no slack when a primary run slipped (13 Dec 2026: 03:27 UTC run found the last pass 6.5h old and every Gulf collector skipped)
const DELAY = +(process.env.ALMANEA_DELAY_MS || 2500);
const MAX_PAGES = +(process.env.ALMANEA_MAX_PAGES || 200);

// the devices we already carry in Saudi: the ones with a Gulf row today
// build.mjs throws away any offer whose title reads as used, refurbished or
// pre-order, so the title we borrow from the Saudi file has to be a clean one.
// If a device only ever shows up in a used listing there, the title is built
// from the model itself instead - a dropped offer would be a price the page
// claims not to have.
const DIRTY = /(مجدد|مستعمل|renewed|refurbished|used|open box|اوبن بوكس|pre-?order|حجز مسبق|حافظة|حافظه|واقي|جراب|كفر)/i;
function targets() {
  const map = new Map();
  for (const f of fs.readdirSync('data/raw')) {
    if (!/^asa\d*\.json$/.test(f)) continue;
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
  if (REJECT.has((after.trim().split(' ')[0] || ''))) return false;
  return String(parseStorage(text) || '') === String(storage);
}

// SAR prices arrive as VAT math (e.g. 1249.003501); show what the store shows
const money = (v) => {
  const r = Math.round(v);
  return Math.abs(v - r) < 0.02 ? r : Math.round(v * 100) / 100;
};

const status = { at: new Date().toISOString(), sitemap: SITEMAP, targets: 0, urls: 0, matched: 0, offers: 0, errors: [] };

// one pass a day: skip when today's file is still fresh
try {
  const prev = JSON.parse(fs.readFileSync(OUT, 'utf8'));
  const h = (Date.now() - new Date(prev.fetchedAt).getTime()) / 36e5;
  if (h < MIN_HOURS) { console.log(`almanea: last pass ${h.toFixed(1)}h ago, skipping (min ${MIN_HOURS}h)`); process.exit(0); }
} catch { /* first run */ }

const want = targets();
status.targets = want.length;
if (!want.length) { console.error('almanea: no Saudi devices to match against, nothing to do'); process.exit(0); }

const sm = await politeGet(SITEMAP, { delay: 1000, lang: 'en' });
if (!sm.ok) {
  status.errors.push(`sitemap: ${sm.status || sm.skipped || sm.error || 'fail'}`);
  fs.mkdirSync('data', { recursive: true });
  fs.writeFileSync(STATUS, JSON.stringify(status, null, 1));
  console.error(`::warning title=Almanea sitemap unreachable::${status.errors[0]}`);
  process.exit(0);
}
const urls = [...new Set([...sm.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim()))];
status.urls = urls.length;

// match slugs first, so we only fetch pages we actually need
const hits = new Map();
for (const u of urls) {
  const slug = u.split('/').pop().replace(/-p-\d+$/, '');
  for (const d of want) {
    if (hits.has(d.key)) continue;
    if (modelMatch(slug, d.nameEn, d.storage)) hits.set(d.key, { url: u, key: d.key, target: d });
  }
}
status.matched = hits.size;
console.log(`almanea: ${urls.length} sitemap urls, ${hits.size} of ${want.length} devices have a listing`);

const offers = [];
let fetched = 0;
for (const h of hits.values()) {
  if (fetched >= MAX_PAGES) break;
  fetched++;
  const r = await politeGet(h.url, { delay: DELAY, lang: 'ar' });
  if (!r.ok) { status.errors.push(`${h.key}: ${r.status || r.error || 'fail'}`); continue; }
  const nd = r.text.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
  if (!nd) { status.errors.push(`${h.key}: no payload`); continue; }
  let payload;
  try { payload = JSON.parse(nd[1]); } catch { status.errors.push(`${h.key}: bad payload`); continue; }
  const prod = payload.props?.pageProps?.product || payload.props?.pageProps?.data || {};
  const px = prod.prices_with_tax || {};
  if (!(px.price > 0)) { status.errors.push(`${h.key}: no price`); continue; }
  const rawName = Array.isArray(prod.name) ? prod.name[0] : prod.name;
  const storeTitle = rawName ? String(rawName).trim() : null;
  // build.mjs groups offers by parsing the title into a device key, so the row
  // carries the device title we already parse; the store's own wording is kept
  // in storeTitle for anyone checking the listing.
  const title = h.target.title || `${h.target.nameEn} ${h.target.storage}GB`;
  offers.push({
    store: 'المنيع',
    storeId: 'almanea',
    country: 'sa',
    currency: 'SAR',
    title,
    storeTitle,
    url: h.url,
    price: money(+px.price),
    oldPrice: px.original_price && +px.original_price > +px.price ? money(+px.original_price) : null,
    priceValidTo: px.discounted_price_to || null,
    image: null,
  });
}

status.offers = offers.length;
// Declared, not inferred: a pass that published nothing is a failed refresh for the skip rule.
status.failed = offers.length === 0;
status.at = new Date().toISOString();
if (offers.length) {
  fs.writeFileSync(OUT, JSON.stringify({ fetchedAt: status.at, offers }, null, 1));
  console.log(`almanea: wrote ${offers.length} offers from ${fetched} product pages`);
} else {
  console.log('almanea: no priced listing this pass, keeping the previous file');
}
fs.mkdirSync('data', { recursive: true });
fs.writeFileSync(STATUS, JSON.stringify(status, null, 1));
