// Amazon product-page collection for the video descriptions.
//
// The site no longer shows Amazon prices (see the 2838cc9 commit on build.mjs): Amazon only
// allows a price to be shown through a link it serves or through its API. The video
// descriptions are a different surface and the owner decided they keep the Amazon price, so
// this script fetches the specific product pages an episode features - three to six pages,
// not a search sweep - and records each price with the moment it was read.
//
// Input:  data/video-episodes.json  [{ep, title, devices:[{name, asin, cc}]}]
// Output: data/amazon-products.json {updatedAt, devices:{"ep3/B0HH...":{...}}}
//
// Guards are the ones the rest of the collector uses: robots.txt is read over the same
// transport, one retry on a 5xx, a block/captcha page is never written over a good value,
// a page without a price records "no price" instead of guessing, and a device that refuses
// keeps whatever we had. curl is the transport because Amazon answers node's fetch with a
// 503 block page from the runner.
import fs from 'fs';
import { BOT_UA } from './lib/http.mjs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const pexec = promisify(execFile);

const DELAY = +process.env.AMZ_PRODUCT_DELAY || 20000;   // ms between requests, per host
const EPISODES = 'data/video-episodes.json';
const OUT = 'data/amazon-products.json';
const MAX_AGE_H = +process.env.AMZ_PRODUCT_MAX_AGE_H || 12;
const ONLY_EP = process.env.AMZ_EP ? String(process.env.AMZ_EP) : null;
const FORCE = process.env.AMZ_FORCE === '1';

const CUR = { eg: 'EGP', ae: 'AED', sa: 'SAR' };
const TAG = { eg: 'zezo008-21', ae: 'zezo090-21', sa: 'zezo0b8-21' };

const sleep = ms => new Promise(r => setTimeout(r, ms));
const lastHit = new Map();
const robots = new Map();

async function curl(url, { lang = 'ar', timeout = 30000 } = {}) {
  try {
    const { stdout } = await pexec('curl', ['-sS', '-m', String(Math.round(timeout / 1000)), '-A', BOT_UA,
      '-H', `Accept-Language: ${lang}`, '-H', 'Accept: text/html,application/xhtml+xml',
      '-L', '--compressed', '-w', '\n%{http_code}', url], { maxBuffer: 64 * 1024 * 1024, timeout: timeout + 15000 });
    const i = stdout.lastIndexOf('\n');
    const code = +stdout.slice(i + 1);
    return { code: Number.isFinite(code) ? code : 0, text: stdout.slice(0, i) };
  } catch (e) {
    if (e && (e.code === 'ENOENT' || e.code === 127)) {
      console.log('::error title=Amazon transport missing::curl is not installed here, so the product pages were not read at all.');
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
    else if ((k === 'disallow' || k === 'allow') && cur) { cur.rules.push([k, v]); }
  }
  const mine = groups.find(g => g.agents.some(a => a !== '*' && a.length > 2 && 'maelumatiibot'.includes(a))) || groups.find(g => g.agents.includes('*'));
  return mine ? mine.rules.filter(([, v]) => v) : [];
}

async function allowed(url) {
  const u = new URL(url), host = u.host;
  if (!robots.has(host)) {
    const r = await curl(`https://${host}/robots.txt`, { lang: 'en' });
    const rules = (r.code === 200 && !/<html/i.test(r.text || '')) ? parseRobots(r.text) : [];
    if (!rules.length) console.log(`robots: ${host} unreadable or empty (HTTP ${r.code || r.error}) - rules unknown`);
    robots.set(host, rules);
  }
  const path = u.pathname + u.search;
  for (const [k, v] of robots.get(host)) {
    if (k !== 'disallow') continue;
    if (new RegExp('^' + v.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')).test(path)) return false;
  }
  return true;
}

async function fetchPage(url) {
  if (!(await allowed(url))) return { ok: false, status: 0, skipped: 'robots', text: '' };
  const host = new URL(url).host;
  const wait = (lastHit.get(host) || 0) + DELAY - Date.now();
  if (wait > 0) await sleep(wait);
  lastHit.set(host, Date.now());
  let r = await curl(url);
  if (!r.code || r.code >= 500) { console.log(`retry: ${url.slice(0, 90)} (${r.code || r.error})`); await sleep(DELAY); r = await curl(url); }
  return { ok: r.code >= 200 && r.code < 300, status: r.code, text: r.text || '', error: r.error };
}

function readPage(text) {
  const blocked = /validateCaptcha|Type the characters you see|Enter the characters you see|api-services-support@amazon|automated access/i.test(text);
  const price = (text.match(/a-price-whole">([0-9,]+)/) || [])[1] || null;
  const title = (text.match(/id="productTitle"[^>]*>\s*([^<]+)/) || [])[1];
  const unavailable = /Currently unavailable|غير متوفر حاليا|غير متاح للشراء/i.test(text);
  return { blocked, price: price ? +price.replace(/,/g, '') : null, title: title ? title.replace(/&amp;/g, '&').trim() : null, unavailable };
}

const eps = JSON.parse(fs.readFileSync(EPISODES, 'utf8'));
let db = { updatedAt: null, devices: {} };
try { db = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch {}
const fresh = ts => ts && (Date.now() - new Date(ts).getTime()) / 36e5 < MAX_AGE_H;

let read = 0, refused = 0, skipped = 0;
for (const ep of eps) {
  if (ONLY_EP && String(ep.ep) !== ONLY_EP) continue;
  for (const dev of ep.devices || []) {
    const id = `ep${ep.ep}/${dev.asin || dev.name}`;
    const prev = db.devices[id] || {};
    if (!dev.asin) { console.log(`${id}: no ASIN on file (${dev.name}) - nothing to fetch`); db.devices[id] = { ...prev, name: dev.name, cc: dev.cc || 'eg', state: 'no-listing' }; skipped++; continue; }
    if (!FORCE && fresh(prev.fetchedAt)) { console.log(`${id}: fresh (${prev.fetchedAt}), skipping`); skipped++; continue; }
    const cc = dev.cc || 'eg';
    const url = `https://www.amazon.${cc}/dp/${dev.asin}`;
    const r = await fetchPage(url);
    if (!r.ok) { console.log(`${id}: refused HTTP ${r.status || r.skipped || r.error} - keeping previous value`); refused++; continue; }
    const p = readPage(r.text);
    if (p.blocked) { console.log(`${id}: block page - keeping previous value`); refused++; continue; }
    if (!p.price) {
      console.log(`${id}: page has no price (${p.unavailable ? 'unavailable' : 'no price block'}) - recording that, not a number`);
      db.devices[id] = { ...prev, name: dev.name, cc, asin: dev.asin, url, state: p.unavailable ? 'unavailable' : 'no-price', title: p.title || prev.title || null, fetchedAt: new Date().toISOString() };
      continue;
    }
    const tagged = `${url}?tag=${TAG[cc]}`;
    db.devices[id] = { name: dev.name, cc, asin: dev.asin, url, tagged, currency: CUR[cc], price: p.price, title: p.title, state: 'ok', fetchedAt: new Date().toISOString() };
    console.log(`${id}: ${p.price} ${CUR[cc]} on ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC - ${p.title ? p.title.slice(0, 60) : ''}`);
    read++;
  }
}
db.updatedAt = new Date().toISOString();
fs.mkdirSync('data', { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(db, null, 1));
console.log(`done: ${read} read, ${refused} refused, ${skipped} skipped`);
if (refused && !read) console.log('::warning title=Amazon product pages::every page this pass refused - nothing written over the previous values');
