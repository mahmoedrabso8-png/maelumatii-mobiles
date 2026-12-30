// collect-samsung.mjs — prices from Samsung's own storefront for the UAE and Saudi phones we carry.
//
// Samsung's all-smartphones listing is server-rendered and carries a schema.org ItemList in a
// JSON-LD block: one entry per model with offers.price, offers.priceCurrency and offers.availability.
// No browser, no JavaScript, no CSS selectors. One request per market returns the whole catalogue.
//
// What this source is: Samsung's own store, so its price is the official one and often the RRP. It is
// never a marketplace price and never a "cheapest" claim; the store label on the page says سامسونج.
//
// Matching: the listing gives a capacity in the URL slug only for the product-page entries
// (.../galaxy-a27-5g-light-pink-128gb-sm-a276bliimea/). The buy-page entries (.../galaxy-s26-ultra/buy/
// ?modelCode=SM-S948BZWPMEA) carry a model code but no capacity anywhere in the JSON-LD, so they are
// counted and reported, not guessed at: a price with an unknown capacity cannot be attached to a
// capacity-specific page. Saudi names are Arabic, so the slug is the only thing matched against.
import fs from 'fs';
import { politeGet } from './lib/http.mjs';
import { parseModel, parseStorage } from './lib/norm.mjs';

const MARKETS = {
  ae: {
    url: 'https://www.samsung.com/ae/smartphones/all-smartphones/',
    currency: 'AED',
    lang: 'en',
    out: 'data/raw/samsung_ae.json',
    sources: /^(aae\d*|apple_ae)\.json$/,
    // The UAE has no multi-brand retailer we can read, so Samsung's own listing is the catalogue
    // for Samsung devices there. Amazon AE used to supply it and is retired, which left the UAE
    // able to price only the few Samsung models the November dumps happened to carry.
    brandDirect: true,
  },
  sa: {
    url: 'https://www.samsung.com/sa/smartphones/all-smartphones/',
    currency: 'SAR',
    lang: 'ar',
    out: 'data/raw/samsung_sa.json',
    sources: /^(asa\d*|almanea_sa|extra_sa)\.json$/,
  },
};

const DELAY = +(process.env.SAMSUNG_DELAY_MS || 2500);
const MIN_HOURS = +(process.env.SAMSUNG_MIN_HOURS || 6);
// A bundle is not the phone, and a used or accessory row is not the model we carry.
const DIRTY = /(bundle|combo|كومبو|باندل|renewed|refurb|used|مجدد|مستعمل|case|cover|charger|حافظة|جراب|كفر|شاحن)/i;

const normFam = s => String(s).toLowerCase().replace(/^samsung-/, '').replace(/[^a-z0-9]/g, '');

// Our catalogue for one market: family + capacity -> the device key and a title build.mjs can parse.
function targets(sources) {
  const map = new Map();
  for (const f of fs.readdirSync('data/raw')) {
    if (!sources.test(f)) continue;
    let j;
    try { j = JSON.parse(fs.readFileSync(`data/raw/${f}`, 'utf8')); } catch { continue; }
    for (const o of j.offers || []) {
      const m = parseModel(o.title), st = parseStorage(o.title);
      if (!m || !st || !String(m.key).startsWith('samsung-')) continue;
      const id = `${normFam(m.key)}|${st}`;
      const d = map.get(id) || { key: `${m.key}-${st}`, nameEn: m.nameEn, storage: st, title: null };
      if (!DIRTY.test(String(o.title)) && (!d.title || String(o.title).length < d.title.length)) d.title = String(o.title);
      map.set(id, d);
    }
  }
  for (const d of map.values()) if (!d.title) d.title = `${d.nameEn} ${d.storage}GB`;
  return map;
}

// The ItemList out of whichever JSON-LD block carries it.
function itemList(html) {
  const re = /<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) {
    let d;
    try { d = JSON.parse(m[1]); } catch { continue; }
    for (const it of Array.isArray(d) ? d : [d]) {
      if (it && it['@type'] === 'ItemList' && Array.isArray(it.itemListElement)) return it.itemListElement;
    }
  }
  return null;
}

// Family slug from a product URL, capacity in GB when the slug carries it.
function readSlug(id) {
  const path = String(id).split('?')[0];
  const slug = path.replace(/\/$/, '').split('/').pop() || '';
  // the model code sits at the end of the product-page slug, after the capacity
  const noCode = slug.replace(/-sm-[a-z0-9]+$/i, '');
  const cap = noCode.match(/-(\d+)gb$/i);
  const fam = noCode.replace(/-(\d+)gb$/i, '');
  return { slug, fam, cap: cap ? +cap[1] : null };
}

const status = { at: new Date().toISOString(), markets: {} };
let wrote = 0;

for (const [m, cfg] of Object.entries(MARKETS)) {
  const st = { url: cfg.url, entries: 0, priced: 0, withCapacity: 0, noCapacity: 0, outOfStock: 0, bundles: 0, matched: 0, targets: 0, unmatched: [], errors: [] };
  status.markets[m] = st;

  try {
    const prev = JSON.parse(fs.readFileSync(cfg.out, 'utf8'));
    const h = (Date.now() - new Date(prev.fetchedAt).getTime()) / 36e5;
    if (h < MIN_HOURS) { console.log(`samsung-${m}: last pass ${h.toFixed(1)}h ago, skipping (min ${MIN_HOURS}h)`); st.skipped = true; continue; }
  } catch { /* first run */ }

  const want = targets(cfg.sources);
  st.targets = want.size;

  const r = await politeGet(cfg.url, { delay: DELAY, lang: cfg.lang });
  if (!r.ok) { st.errors.push(`listing: ${r.status || r.error || 'fail'}`); console.log(`samsung-${m}: listing failed (${r.status || r.error}), keeping the previous file`); continue; }

  const items = itemList(r.text);
  if (!items) { st.errors.push('listing: no ItemList in JSON-LD'); console.log(`samsung-${m}: no ItemList, keeping the previous file`); continue; }
  st.entries = items.length;

  const offers = new Map();
  for (const e of items) {
    const p = e.item || e;
    const o = p.offers || {};
    const price = Math.round(+o.price * 100) / 100;
    const id = p['@id'] || p.url || '';
    if (!price || !isFinite(price)) continue;
    if (String(o.priceCurrency || '').toUpperCase() !== cfg.currency) continue;
    st.priced++;
    if (/OutOfStock/i.test(String(o.availability || ''))) { st.outOfStock++; continue; }

    const { slug, fam, cap } = readSlug(id);
    if (DIRTY.test(slug)) { st.bundles++; continue; }
    if (!cap) { st.noCapacity++; continue; }
    st.withCapacity++;

    // Longest family prefix that exists in our catalogue for this market. FE, Ultra and Plus are
    // separate models here, so dropping one would land the price on the wrong page. 5G/LTE is
    // droppable: our Samsung keys carry no 5G marker, and the store lists both A17 (SM-A175F) and
    // A17 5G (SM-A176B) against one A17 page per capacity, so the lower of the two wins. Counted.
    const toks = fam.split('-');
    const VARIANT = /^(ultra|plus|fe)$/i;
    let hit = null;
    for (let n = toks.length; n > 0 && !hit; n--) {
      if (toks.slice(n).some(t => VARIANT.test(t))) break;
      if (toks.slice(n).some(t => /^(5g|4g|lte)$/i.test(t))) st.variantDropped = (st.variantDropped || 0) + 1;
      const f = normFam(toks.slice(0, n).join('-'));
      const t = want.get(`${f}|${cap}`);
      if (t) hit = t;
    }
    if (!hit && cfg.brandDirect && /^galaxy-(s|a|z)\d/i.test(fam)) {
      // Build the device from the listing's own family and capacity through the repo's parser, so
      // the key is the same one build.mjs derives and a new device only appears when the name
      // genuinely parses. Tablets, watches and bundles never reach here: the family must be a
      // Galaxy S, A or Z phone and DIRTY already dropped the combos.
      // Prefer the listing's own product name; fall back to the slug family when it does not parse.
      const raw = String(p.name || '').trim();
      const t2 = (raw && parseModel(raw) && parseStorage(raw)) ? raw : `${fam.replace(/-/g, ' ')} ${cap}GB`;
      const mm = parseModel(t2), ss = parseStorage(t2);
      if (mm && ss && String(mm.key).startsWith('samsung-')) {
        hit = { key: `${mm.key}-${ss}`, nameEn: mm.nameEn, storage: ss, title: t2 };
        st.addedFromStore = (st.addedFromStore || 0) + 1;
      }
    }
    if (!hit) { st.unmatched.push(`${slug} (${cap}GB)`); continue; }

    const prev = offers.get(hit.key);
    if (prev && prev.price <= price) continue;
    offers.set(hit.key, {
      store: 'سامسونج',
      storeId: 'samsung',
      country: m,
      currency: cfg.currency,
      title: hit.title,
      storeTitle: String(p.name || ''),
      url: id,
      price,
      oldPrice: null,
      priceValidTo: null,
      image: p.image ? String(p.image).replace(/^\/\//, 'https://') : null,
    });
  }

  // matched = our device keys that got a price this pass; leftOver = keys the store does not price.
  st.matched = offers.size;
  st.offers = offers.size;
  // Per market, and only for a pass that actually tried: a floor skip is not a failure.
  st.failed = !st.skipped && offers.size === 0;
  st.leftOver = [...want.values()].filter(t => !offers.has(t.key)).map(t => t.key).sort();
  const list = [...offers.values()].sort((a, b) => a.price - b.price);
  if (list.length) {
    fs.writeFileSync(cfg.out, JSON.stringify({ fetchedAt: status.at, offers: list }, null, 1));
    wrote++;
    console.log(`samsung-${m}: wrote ${list.length} offers from ${st.entries} listing entries (${st.noCapacity} entries had no capacity in the URL)`);
  } else {
    console.log(`samsung-${m}: nothing matched this pass, keeping the previous file`);
  }
}

fs.mkdirSync('data', { recursive: true });
fs.writeFileSync('data/samsung-status.json', JSON.stringify(status, null, 1));
if (!wrote) console.log('samsung: no file written this pass');
