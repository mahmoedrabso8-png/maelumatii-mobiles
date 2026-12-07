// Amazon product-page collection (/dp/<ASIN>) for the Amazon rows the built pages
// actually show.
//
// Why this exists: from the runner, Amazon's /s?k= search pages answer 503 for every
// request, while /dp/<ASIN> answers 200 (probe, 7 Dec 2026). Search collection is
// therefore dead and the product page is the only path left. There are ~3,900 Amazon
// offers in data/raw and only ~316 of them appear on a built page, so this collects the
// shown ones only: the two cheapest offers per device and country, which is what build
// picks from. Two, not one, because a refreshed price that rises would otherwise let a
// stale sibling offer become "the cheapest" and put a too-low price on the page.
//
// What a /dp/ page actually gives us (re-measured 7 Dec 2026, ae/sa/eg): the buybox price IS in
// the server-side HTML, inside corePriceDisplay_desktop_feature_div, in the element carrying the
// priceToPay class. That is the only price this collector reads. An earlier version fell back to
// the first price on the page when it could not find the buybox block, and that fallback read the
// "New (3) from X" third-party line: it put a 3,405-riyal phone on the site at 936. The fallback is
// gone. No buybox, no price - the page is recorded as no_buybox in data/amazon-dp-status.json and
// the offer keeps its previous price. A missing price is honest; a plausible price from the wrong
// element is the bug that has cost this site twice in one day.
//
// Debug flags (no effect on a normal run): AMZ_DP_LIST=1 prints the target list and stops,
// AMZ_DP_PARSE=<file>:<cc> parses one saved page and prints what was read, AMZ_DP_DRY=1 fetches
// and reports but writes nothing, AMZ_DP_LIMIT=N caps the pages per market.
//
// Output: data/raw/amazon_dp_<cc>.json, one file per market, holding ONLY the offers it
// refreshed, each a copy of the existing offer with a new price and date. build.mjs
// dedupes by URL keeping the newest fetchedAt, so the refreshed rows win and every offer
// this run did not touch keeps its own older date. Nothing is written device-level.
// A page with no price keeps the previous value by simply not being written; it is
// listed in data/amazon-dp-status.json instead.
//
// Guards, the same ones the rest of the collectors use: robots.txt read first over the
// same transport, 3.5s between requests to a host, one request per page, a block/captcha
// page is never written, a host that starts refusing mid-run stops that market (its
// previous file stays), and a market with more than AMZ_DP_MAX_FAIL_PCT refused pages
// keeps its previous file instead of a thin one.
import fs from 'fs';
import { BOT_UA } from './lib/http.mjs';
import { parseModel, parseStorage, normTitle } from './lib/norm.mjs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const pexec = promisify(execFile);

const DELAY = +process.env.AMZ_DP_DELAY || 3500;          // ms between requests, per host
const PER_SLOT = +process.env.AMZ_DP_PER_SLOT || 2;        // cheapest N offers per device+country
const LIMIT = +process.env.AMZ_DP_LIMIT || 0;              // cap pages per market (smoke test)
const MAX_FAIL_PCT = +process.env.AMZ_DP_MAX_FAIL_PCT || 10;
const MIN_SHARE = +(process.env.AMZ_DP_MIN_SHARE ?? 0.5);   // a market writes only if this share of its pages priced
const BLOCK_STOP = +process.env.AMZ_DP_BLOCK_STOP || 3;    // consecutive refusals before a market stops
// A /dp/ read that lands far from the price this same offer carried is not a price change, it is
// the wrong element on the page: the "New (N) from X" line quotes the cheapest third-party new
// offer, which can be a different seller, a different variant or an add-on. Measured 7 Dec 2026:
// 16 of ~330 reads came back under 60% of the offer's previous price, and five of them put a
// 3,405-riyal phone on the site at 936. Outside this band the read is dropped and the previous
// price is kept.
const RATIO_LOW = +(process.env.AMZ_DP_MIN_RATIO ?? 0.6);
const RATIO_HIGH = +(process.env.AMZ_DP_MAX_RATIO ?? 2.0);

// One request shape, chosen on 7 Dec 2026 after measuring it: amazon.ae and amazon.sa serve the
// desktop layout with the price rendered client-side, and the mobile layout with the price in the
// HTML. On 7 Dec 2026 this request was switched to an iPhone Safari user agent because a
// 12-ASIN sample priced 8 with it against 0-1 with the bot one. Reverted the same evening, on
// the owner's instruction, after the evidence went the other way: run 47877008178 at 17:17Z,
// with the honest bot user agent, priced eg 37/38, ae 24/202, sa 7/175; run 47885938427 at
// 18:02Z, the first run after the switch, was walled on its first request in all three markets,
// and a second run from a different runner was walled the same way. Same addresses, same repo,
// forty minutes apart: the variable was the user agent, not the address. A datacenter claiming
// to be a phone is what gets refused; a declared bot from a datacenter is tolerated.
// So the page request identifies as the bot. There is exactly ONE shape: no user-agent
// rotation, no second path, no proxies, no retry through another shape. robots.txt is read and
// honoured as the bot. A captcha, a block page, a 429 or a sustained run of 503s stops that
// market for the run and is recorded. A refusal is accepted, never worked around.
const DRY = process.env.AMZ_DP_DRY === '1';
const MARKETS = (process.env.AMZ_DP_MARKETS || 'eg,ae,sa').split(',').map(s => s.trim()).filter(Boolean);
const STATUS = 'data/amazon-dp-status.json';
const RAW = 'data/raw';

const CUR = { eg: 'EGP', ae: 'AED', sa: 'SAR' };
const CUR_RE = { eg: /(?:EGP|ج\.م|جنيه)/i, ae: /(?:AED|د\.إ|درهم)/i, sa: /(?:SAR|ر\.س|ريال)/i };
const HOST = { eg: 'https://www.amazon.eg', ae: 'https://www.amazon.ae', sa: 'https://www.amazon.sa' };

// ---- the same offer filters build.mjs applies, so the target list cannot drift ----
// (keep these three in step with build.mjs if they ever change there)
const BAD = /(pre-?order|reservation|حجز مسبق|حافظة|حافظه|واقي|شاشة حماية|جراب|كفر|case|cover|protector|charger|renewed|refurbished|used|مجدد|مستعمل|open box|اوبن بوكس)/i;
const MIN = { EGP: 1500, AED: 150, SAR: 150, KWD: 15 };
const VARIANT5G_EXCLUDE = new Set(['xiaomi-redmi-note-15', 'samsung-galaxy-a06', 'xiaomi-redmi-note-14-pro', 'xiaomi-redmi-15', 'xiaomi-redmi-15c', 'infinix-hot-60i', 'xiaomi-redmi-a7-pro']);

const sleep = ms => new Promise(r => setTimeout(r, ms));
const ar2en = s => String(s).replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x0660));

// ---------------------------------------------------------------- targets
function loadOffers() {
  const offers = [];
  for (const f of fs.readdirSync(RAW)) {
    if (!f.endsWith('.json')) continue;
    let j; try { j = JSON.parse(fs.readFileSync(`${RAW}/${f}`, 'utf8')); } catch { continue; }
    for (const o of (j.offers || [])) offers.push({ ...o, fetchedAt: j.fetchedAt });
  }
  const uniq = new Map();
  for (const o of offers) { const p = uniq.get(o.url); if (!p || String(o.fetchedAt) > String(p.fetchedAt)) uniq.set(o.url, o); }
  return [...uniq.values()];
}

function targets() {
  const all = loadOffers();
  const devices = new Map();
  for (const o of all) {
    if (o.storeId !== 'amazon') continue;
    // any amazon product URL for one of our three markets, whatever its extra params:
    // the canonical /dp/<ASIN> page is what gets fetched, and the ASIN is the identity
    const au = String(o.url || '').match(/^https:\/\/www\.amazon\.(eg|ae|sa)\/(?:dp|gp\/product)\/([A-Z0-9]{10})/);
    if (!au) continue;
    if (au[1] !== o.country) continue;                        // a URL on another market's host is not this country's price
    o.asin = au[2];
    if (BAD.test(o.title)) continue;
    const m = parseModel(o.title), st = parseStorage(o.title);
    if (!m || !st || o.price < MIN[o.currency]) continue;
    if (VARIANT5G_EXCLUDE.has(m.key) && /5g|الجيل الخامس/i.test(normTitle(o.title) + o.title)) continue;
    const key = `${m.key}-${st}`;
    let d = devices.get(key); if (!d) { d = { key, offers: [] }; devices.set(key, d); }
    d.offers.push(o);
  }
  // build.mjs drops offers under 55% or over 170% of the country median when >=3 offers
  for (const d of devices.values()) {
    const byC = {};
    for (const o of d.offers) (byC[o.country] = byC[o.country] || []).push(o.price);
    const med = {};
    for (const c in byC) { const a = byC[c].sort((x, y) => x - y); if (a.length >= 3) med[c] = a[Math.floor(a.length / 2)]; }
    d.offers = d.offers.filter(o => !med[o.country] || (o.price >= med[o.country] * 0.55 && o.price <= med[o.country] * 1.7));
  }
  // build.mjs keeps the cheapest offer per store + country + marketplace variant
  const out = [];
  for (const d of devices.values()) {
    const slots = new Map();
    for (const o of d.offers) {
      const k = `${o.country}|${o.storeId}${o.marketplace ? '-mp' : ''}`;
      (slots.get(k) || slots.set(k, []).get(k)).push(o);
    }
    for (const [k, arr] of slots) {
      arr.sort((a, b) => a.price - b.price);
      const seenAsin = new Set();
      for (const o of arr) {
        if (seenAsin.has(o.asin)) continue;                   // one product page reached by two URLs: fetch it once
        seenAsin.add(o.asin);
        out.push({ cc: o.country, asin: o.asin, url: `https://www.amazon.${o.country}/dp/${o.asin}`, device: d.key, prev: o });
        if (seenAsin.size >= PER_SLOT) break;
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------- transport
async function curl(url, { lang = 'ar', timeout = 40000, ua = BOT_UA } = {}) {
  try {
    const { stdout } = await pexec('curl', ['-sS', '-m', String(Math.round(timeout / 1000)), '-A', ua,
      '-H', `Accept-Language: ${lang}`, '-H', 'Accept: text/html,application/xhtml+xml',
      '-L', '--compressed', '-w', '\n%{http_code}', url], { maxBuffer: 64 * 1024 * 1024, timeout: timeout + 15000 });
    const i = stdout.lastIndexOf('\n');
    const code = +stdout.slice(i + 1);
    return { code: Number.isFinite(code) ? code : 0, text: stdout.slice(0, i) };
  } catch (e) {
    if (e && (e.code === 'ENOENT' || e.code === 127)) {
      console.log('::error title=Amazon dp transport missing::curl is not installed here, so no product page was read at all.');
      process.exit(2);
    }
    return { code: 0, text: '', error: String((e && (e.code || e.message)) || e).slice(0, 60) };
  }
}

function parseRobots(txt) {
  const groups = []; let cur = null;
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim(); if (!line) continue;
    const i = line.indexOf(':'); if (i < 0) continue;
    const k = line.slice(0, i).trim().toLowerCase(), v = line.slice(i + 1).trim();
    if (k === 'user-agent') { if (!cur || cur.rules.length) { cur = { agents: [], rules: [] }; groups.push(cur); } cur.agents.push(v.toLowerCase()); }
    else if ((k === 'disallow' || k === 'allow') && cur) cur.rules.push([k, v]);
  }
  const mine = groups.find(g => g.agents.some(a => a !== '*' && a.length > 2 && 'maelumatiibot'.includes(a))) || groups.find(g => g.agents.includes('*'));
  return mine ? mine.rules.filter(([, v]) => v) : [];
}
const toRe = p => new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*'));
async function robotsRules(cc) {
  const r = await curl(`${HOST[cc]}/robots.txt`, { lang: 'en', timeout: 20000, ua: BOT_UA });
  if (r.code !== 200 || /<html/i.test(r.text || '')) { console.log(`robots: ${cc} unreadable (HTTP ${r.code || r.error}) - rules unknown`); return null; }
  return parseRobots(r.text).map(([k, v]) => [k, v, toRe(v)]);
}
function allowedBy(rules, p) {
  if (!rules) return true;
  let best = null;
  for (const [k, v, re] of rules) { if (re.test(p)) { if (!best || v.length > best.len || (v.length === best.len && k === 'allow')) best = { k, len: v.length }; } }
  return !(best && best.k === 'disallow');
}

// ---------------------------------------------------------------- parsing
const BLOCK_SIGNS = [/Enter the characters you see below/i, /api-services-support@amazon/i, /Robot Check/i, /<title>\s*عذرًا!?\s*<\/title>/];
function blocked(html) {
  if (!html || html.length < 20000) return true;              // a real /dp/ page is ~1 MB; the wall page is ~4 KB
  return BLOCK_SIGNS.some(re => re.test(html));
}

// Price reading. Only the BUYBOX is read: the price Amazon is actually selling this ASIN for.
// Server-side that price lives in corePriceDisplay_desktop_feature_div (or corePrice_feature_div),
// inside the element Amazon marks with the priceToPay class. Nothing else on the page is a
// candidate. The other a-price-whole elements are carousels ("similar items") and the
// "New (3) from X" third-party line, and reading those is how a 3,405-riyal phone was published
// at 936 on 7 Dec 2026. There is no fallback: no buybox, no price. The collector then records
// nothing for that page and the previous price stands. A missing price is honest; a plausible
// price read from the wrong element is not.
//
// Bidi marks (U+200E/U+200F and friends) sit inside these spans on the Arabic pages, so they are
// stripped before matching.
const stripBidi = s => String(s).replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '');
const BB_IDS = ['corePriceDisplay_desktop_feature_div', 'corePrice_feature_div'];
function parseDp(html, cc) {
  const h = stripBidi(ar2en(html));
  const curRe = CUR_RE[cc];
  // Two server-side shapes carry the buybox price, and only these two are read:
  //   a) the element Amazon marks with the priceToPay class - the price to pay for this ASIN. It is
  //      the most direct marker and it survives layout changes that move or rename the container
  //      (measured 7 Dec 2026: several sa pages carry priceToPay with no corePriceDisplay block);
  //   b) otherwise the corePrice container, when the page renders it.
  // Neither found means no price. The rest of the page is never scanned: the other a-price-whole
  // elements are carousels and the other-sellers widget, which is how 936 got published for a
  // 3,405-riyal phone.
  const ptpAt = h.indexOf('priceToPay');
  let start = -1;
  for (const id of BB_IDS) { const at = h.indexOf(`id="${id}"`); if (at >= 0) { start = at; break; } }
  if (ptpAt < 0 && start < 0) return { availability: 'no_buybox' };
  const box = ptpAt >= 0
    ? h.slice(Math.max(0, ptpAt - 400), Math.min(h.length, ptpAt + 1500))
    : h.slice(start, Math.min(h.length, start + 6000));   // the price is at the top of the block
  const re = /class="a-price-whole"/g;
  let m;
  while ((m = re.exec(box))) {
    const at = m.index;
    const tagAt = box.lastIndexOf('class="a-price', at);
    const tag = tagAt >= 0 ? box.slice(tagAt, tagAt + 140) : '';
    if (/a-text-price/.test(tag)) continue;                        // struck-through list price
    const win = box.slice(at, at + 400);
    const label = box.slice(Math.max(0, at - 900), at);
    if (!curRe.test(win) && !curRe.test(label)) continue;           // no currency marker near it
    if (/used|مستعمل/i.test(label.replace(/<[^>]+>/g, ' ').slice(-200))) continue;
    const whole = (win.match(/class="a-price-whole">\s*([\d.,\u066b]+)/) || [])[1];
    if (!whole) continue;
    const frac = (win.match(/class="a-price-fraction">\s*(\d{1,2})/) || [])[1] || '0';
    const price = Math.round(+whole.replace(/[^\d]/g, '') + (+frac) / 100);
    if (!(price >= MIN[CUR[cc]])) continue;
    return { price, availability: 'in_stock', where: ptpAt >= 0 ? 'priceToPay' : 'buybox' };
  }
  const txt = h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  if (/id="outOfStock"|currently unavailable|غير متوفر حالياً/i.test(h + txt)) return { availability: 'unavailable' };
  return { availability: 'no_buybox_price' };
}

// ---------------------------------------------------------------- run
const sleepHost = new Map();
async function get(url) {
  const host = new URL(url).host;
  const wait = (sleepHost.get(host) || 0) + DELAY - Date.now();
  if (wait > 0) await sleep(wait);
  sleepHost.set(host, Date.now());
  return curl(url);
}

(async () => {
  if (process.env.AMZ_DP_PARSE) {                            // debug: parse one saved page, no network
    const [f, cc] = process.env.AMZ_DP_PARSE.split(':');
    const html = fs.readFileSync(f, 'utf8');
    console.log(JSON.stringify({ file: f, bytes: html.length, blocked: blocked(html), ...parseDp(html, cc) }));
    process.exit(0);
  }
  const t0 = Date.now();
  const list = targets();
  const byM = {};
  for (const t of list) (byM[t.cc] = byM[t.cc] || []).push(t);
  console.log(`targets: ${list.length} pages (${Object.entries(byM).map(([c, a]) => `${c} ${a.length}`).join(', ')})`);

  if (process.env.AMZ_DP_LIST === '1') {                     // print the target list and stop (no network)
    for (const t of list) console.log(`${t.cc} ${t.asin} ${t.prev.price} ${t.device}`);
    process.exit(0);
  }

  const status = { at: new Date().toISOString(), delayMs: DELAY, perSlot: PER_SLOT, markets: {} };

  for (const cc of MARKETS) {
    let tg = (byM[cc] || []).slice();
    if (LIMIT) tg = tg.slice(0, LIMIT);
    const st = { targets: tg.length, refreshed: 0, noPrice: 0, refused: 0, blocked: 0, wrote: false, file: `amazon_dp_${cc}.json`, noPriceAsins: [], implausibleAsins: [], reasons: {} };
    status.markets[cc] = st;
    if (!tg.length) { console.log(`${cc}: no targets`); continue; }

    const rules = await robotsRules(cc);
    const mk = [];                                            // offers to write
    let streak = 0, stopReason = null;
    for (const t of tg) {
      const p = `/dp/${t.asin}`;
      if (!allowedBy(rules, p)) { st.refused++; st.reasons.robots = (st.reasons.robots || 0) + 1; streak++; if (streak >= BLOCK_STOP) { stopReason = 'robots'; break; } continue; }
      const r = await get(HOST[cc] + p);
      if (r.code !== 200 || blocked(r.text)) {
        st.refused++; streak++;
        const why = r.code === 200 ? 'block' : `http${r.code || 'x'}`;
        if (r.code === 200) st.blocked++;
        st.reasons[why] = (st.reasons[why] || 0) + 1;
        if (DRY) console.log(`${cc} ${t.asin} ${why}`);
        // A refusal is accepted, never worked around: a block page, a captcha or a 429 stops the
        // market for this run at once; a run of 503s stops it after BLOCK_STOP. No second shape.
        if (r.code === 200 || r.code === 429) { stopReason = why; break; }
        if (streak >= BLOCK_STOP) { stopReason = why; break; }
        continue;
      }
      streak = 0;
      const v = parseDp(r.text, cc);
      const prev = t.prev;
      const ratio = v.price && prev.price ? v.price / prev.price : 1;
      if (v.price && prev.price && (ratio < RATIO_LOW || ratio > RATIO_HIGH)) {
        st.implausible = (st.implausible || 0) + 1;
        st.implausibleAsins.push(`${t.asin}:${v.price}/${prev.price}`);
        st.reasons.implausible = (st.reasons.implausible || 0) + 1;
        if (DRY) console.log(`${cc} ${t.asin} implausible ${v.price} ${CUR[cc]} vs previous ${prev.price} - kept previous`);
        continue;
      }
      if (v.price) {
        st.refreshed++;
        mk.push({ ...prev, price: v.price, dpPrice: true, dpAt: new Date().toISOString(), dpOfferCount: v.offerCount || undefined, dpAvailability: v.availability });
        if (DRY) console.log(`${cc} ${t.asin} ${v.price} ${CUR[cc]} (was ${prev.price}, ${v.offerCount} offers)`);
      } else {
        st.noPrice++; st.noPriceAsins.push(t.asin);
        st.reasons[v.availability] = (st.reasons[v.availability] || 0) + 1;
        if (DRY) console.log(`${cc} ${t.asin} no price (${v.availability}) - previous ${t.prev.price} kept`);
      }
    }
    if (stopReason) { st.stopped = stopReason; console.log(`::warning title=Amazon dp market stopped::amazon.${cc} stopped for this run (${stopReason}) after ${st.refused} refusals; its previous file stays and the rest of this market was not requested. A refusal is recorded, not worked around.`); }

    const failPct = st.targets ? (100 * st.refused / st.targets) : 0;
    const share = st.targets ? st.refreshed / st.targets : 0;
    st.share = +share.toFixed(3);
    const tooManyRefused = failPct > MAX_FAIL_PCT;
    const thin = share < MIN_SHARE;
    if (!mk.length) { st.wrote = false; st.verdict = 'nothing priced'; console.log(`::warning title=Amazon dp::amazon.${cc}: nothing refreshed, previous file kept.`); }
    else if (tooManyRefused) { st.wrote = false; st.verdict = 'too many refused'; console.log(`::warning title=Amazon dp::amazon.${cc}: ${st.refused} of ${st.targets} pages refused (${failPct.toFixed(0)}% > ${MAX_FAIL_PCT}%), so the whole market keeps its previous file rather than a thin one.`); }
    else if (thin) { st.wrote = false; st.verdict = 'thin'; console.log(`::warning title=Amazon dp thin::amazon.${cc}: only ${st.refreshed} of ${st.targets} pages priced (${(share * 100).toFixed(0)}% < ${MIN_SHARE * 100}%), so this market keeps its previous file and does not count as fresh.`); }
    else if (!DRY) {
      const out = { fetchedAt: new Date().toISOString(), source: 'amazon-dp', country: cc, currency: CUR[cc], offers: mk };
      fs.writeFileSync(`${RAW}/${st.file}`, JSON.stringify(out, null, 1));
      st.wrote = true; st.verdict = 'fresh';
      console.log(`amazon.${cc}: ${st.refreshed} of ${st.targets} pages priced (${(share * 100).toFixed(0)}%) -> ${RAW}/${st.file}`);
    }
  }

  const mins = ((Date.now() - t0) / 60000);
  status.durationMin = +mins.toFixed(1);
  const line = MARKETS.map(cc => {
    const s = status.markets[cc]; if (!s) return `${cc} none`;
    return `${cc} ${s.refreshed}/${s.targets} priced (${((s.share || 0) * 100).toFixed(0)}%)${s.wrote ? ' written' : ` kept previous (${s.verdict || 'thin'})`}${s.refused ? `, ${s.refused} refused` : ''}${s.noPrice ? `, ${s.noPrice} no price` : ''}${s.implausible ? `, ${s.implausible} implausible` : ''}`;
  }).join(' | ');
  console.log(`amazon dp: ${line} in ${mins.toFixed(1)} min`);
  if (!DRY) fs.writeFileSync(STATUS, JSON.stringify(status, null, 1));
  else console.log('dry run: nothing written');
})().catch(e => { console.log(`::error title=Amazon dp crashed::${String(e && e.message || e).slice(0, 200)}`); process.exit(1); });
