// collect-noon.mjs — Noon Saudi / UAE prices for the devices we already carry.
//
// Noon is Akamai-gated: from a datacenter IP every path can come back as a
// connection reset. So this collector probes first, and if a market is not
// reachable it writes the reason to data/noon-status.json and writes no price
// file at all. A device with no Noon listing in a country simply gets no Noon
// row; nothing is converted, estimated or carried over.
//
// Real data only: a price comes from the product page's JSON-LD Product offer,
// with its currency checked against the market and its availability InStock.
import fs from 'fs';
import { politeGet } from './lib/http.mjs';
import { parseModel, parseStorage } from './lib/norm.mjs';

const MARKETS = [
  { cc: 'sa', base: 'https://www.noon.com/saudi-en', cur: 'SAR', file: 'data/raw/noon_sa.json' },
  { cc: 'ae', base: 'https://www.noon.com/uae-en', cur: 'AED', file: 'data/raw/noon_ae.json' },
];
// Which Amazon files define the Gulf coverage we are trying to stand up.
const SOURCE = { sa: /^asa\d*\.json$/, ae: /^aae\d*\.json$/ };

const DELAY = +process.env.NOON_DELAY_MS || 3000;
const MAX_S = +process.env.NOON_MAX_SECONDS || 1500;
const MAX_PER_MARKET = +process.env.NOON_MAX_ITEMS || 400;

const REJECT = new Set(['pro', 'max', 'plus', 'lite', 'se', 'fe', 'ultra', 'air', 'mini', 'neo', 'prime', 'fold', 'flip']);

function ldBlocks(html) {
  const out = [];
  const re = /<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g;
  let m;
  while ((m = re.exec(html))) {
    try { out.push(JSON.parse(m[1])); } catch { /* ignore malformed */ }
  }
  return out;
}

// whole-phrase match on the model name, with a suffix guard so "iphone 16"
// never matches "iphone 16 pro" and "galaxy s25" never matches "s25 ultra"
function modelMatch(title, nameEn) {
  const t = String(title || '').toLowerCase().replace(/[^a-z0-9.+]+/g, ' ').replace(/\s+/g, ' ').trim();
  const phrase = String(nameEn || '').toLowerCase().replace(/[^a-z0-9.+]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!phrase) return false;
  const i = t.indexOf(phrase);
  if (i < 0) return false;
  if (i > 0 && /[a-z0-9.+]/.test(t[i - 1])) return false;
  const after = t.slice(i + phrase.length);
  if (after && /[a-z0-9.+]/.test(after[0])) return false;
  const next = (after.trim().split(' ')[0] || '');
  return !REJECT.has(next);
}

function targetsFor(re) {
  const map = new Map();
  for (const f of fs.readdirSync('data/raw')) {
    if (!re.test(f)) continue;
    let j;
    try { j = JSON.parse(fs.readFileSync(`data/raw/${f}`, 'utf8')); } catch { continue; }
    for (const o of j.offers || []) {
      const m = parseModel(o.title);
      const st = parseStorage(o.title);
      if (!m || !st) continue;
      const key = `${m.key}-${st}`;
      if (!map.has(key)) map.set(key, { key, nameEn: m.nameEn, storage: st, modelKey: m.key });
    }
  }
  return [...map.values()];
}

// affiliate short link for a canonical noon product URL, when we have one
function affiliateMap() {
  const map = new Map();
  try {
    const rows = fs.readFileSync('data/noon_links.csv', 'utf8').trim().split('\n').slice(1);
    for (const line of rows) {
      const p = line.split(',');
      if (p.length !== 4) continue;
      const canon = p[2].trim().replace(/\/$/, '');
      const short = p[3].trim();
      if (/^https:\/\/s\.noon\.com\//.test(short) && /^https:\/\/www\.noon\.com\//.test(canon)) map.set(canon, short);
    }
  } catch { /* no affiliate file */ }
  return map;
}

const AFF = affiliateMap();
const status = { at: new Date().toISOString(), targets: {}, markets: {} };
const started = Date.now();
let totalOffers = 0;

for (const mk of MARKETS) {
  const targets = targetsFor(SOURCE[mk.cc]).slice(0, MAX_PER_MARKET);
  status.targets[mk.cc] = targets.length;
  const st = { reachable: null, requests: 0, offers: 0, matched: 0, errors: [], partial: false };
  status.markets[mk.cc] = st;
  const offers = [];

  // probe before doing anything: a blocked market must not look like "no listings"
  const probe = await politeGet(`${mk.base}/`, { delay: 1000, lang: 'en' });
  st.requests++;
  if (!probe.ok) {
    st.reachable = false;
    st.errors.push(`probe: ${probe.status || probe.skipped || probe.error || 'no response'}`);
    console.log(`::warning title=Noon ${mk.cc} unreachable::Noon ${mk.cc} refused the collector (${probe.status || probe.error || 'no response'}). No Noon prices collected for ${mk.cur}.`);
    continue;
  }
  st.reachable = true;

  for (const t of targets) {
    if ((Date.now() - started) / 1000 > MAX_S) { st.partial = true; st.errors.push('time budget reached'); break; }
    const q = encodeURIComponent(`${t.nameEn} ${t.storage}GB`);
    const sr = await politeGet(`${mk.base}/search/?q=${q}`, { delay: DELAY, lang: 'en' });
    st.requests++;
    if (!sr.ok) { st.errors.push(`search ${t.key}: ${sr.status || sr.error || 'fail'}`); if (st.errors.length > 6) break; continue; }

    let candidates = [];
    for (const b of ldBlocks(sr.text)) {
      const items = b && b['@type'] === 'ItemList' ? b.itemListElement || [] : [];
      for (const it of items) {
        if (!it || !it.url || !it.name) continue;
        if (it.isBuyable === false) continue;
        if (!modelMatch(it.name, t.nameEn)) continue;
        if (String(parseStorage(it.name) || '') !== String(t.storage)) continue;
        candidates.push({ name: it.name, url: it.url });
      }
    }
    if (!candidates.length) continue;

    // cheapest wins, but a product page has to confirm the price and stock
    for (const c of candidates.slice(0, 3)) {
      const canon = c.url.split('?')[0].replace(/\/$/, '');
      const pr = await politeGet(canon, { delay: DELAY, lang: 'en' });
      st.requests++;
      if (!pr.ok) { st.errors.push(`product ${t.key}: ${pr.status || pr.error || 'fail'}`); break; }
      const prod = ldBlocks(pr.text).find((b) => b && b['@type'] === 'Product');
      const off = prod && (Array.isArray(prod.offers) ? prod.offers[0] : prod.offers);
      if (!prod || !off || !(off.price > 0)) break;
      if (String(off.priceCurrency || '').toUpperCase() !== mk.cur) break;
      const avail = String(off.availability || '');
      if (avail && !/InStock/i.test(avail)) break;
      const short = AFF.get(canon);
      offers.push({
        store: 'نون',
        storeId: 'noon',
        country: mk.cc,
        currency: mk.cur,
        title: prod.name || c.name,
        url: short || canon + '/',
        noonUrl: canon + '/',
        price: Math.round(Number(off.price) * 100) / 100,
        oldPrice: null,
        image: null,
        seller: (off.seller && off.seller.name) || null,
        validFrom: off.validFrom || null,
      });
      st.matched++;
      break;
    }
  }

  if (offers.length) {
    fs.writeFileSync(mk.file, JSON.stringify({ fetchedAt: new Date().toISOString(), offers }, null, 1));
    st.offers = offers.length;
    totalOffers += offers.length;
    console.log(`noon ${mk.cc}: ${offers.length} offers from ${targets.length} targets (${st.requests} requests)`);
  } else {
    console.log(`noon ${mk.cc}: no priced listing matched any of ${targets.length} targets (${st.requests} requests)`);
  }
}

fs.mkdirSync('data', { recursive: true });
fs.writeFileSync('data/noon-status.json', JSON.stringify(status, null, 1));
console.log(`noon: ${totalOffers} offers total`);
