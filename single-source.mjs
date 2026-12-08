import fs from 'fs';
import path from 'path';
import { parseModel, parseStorage } from './lib/norm.mjs';

const rawDir = 'data/raw';
const now = Date.now();
const offers = [];
for (const f of fs.readdirSync(rawDir)) {
  let j;
  try { j = JSON.parse(fs.readFileSync(path.join(rawDir, f), 'utf8')); } catch { continue; }
  for (const o of j.offers || []) {
    if (o.storeId === 'amazon' || o.storeId === 'twob') continue;
    offers.push({ ...o, fetchedAt: j.fetchedAt });
  }
}
const live = (o) => (now - new Date(o.fetchedAt || 0).getTime()) / 36e5 <= 36;

for (const cc of ['eg', 'sa', 'ae']) {
  const by = new Map();
  for (const o of offers) {
    if (o.country !== cc || !live(o)) continue;
    const m = parseModel(o.title), st = parseStorage(o.title);
    if (!m || !st) continue;
    const k = `${m.key}-${st}`;
    const e = by.get(k) || { stores: new Map(), title: o.title };
    const cur = e.stores.get(o.storeId);
    if (!cur || o.price < cur) e.stores.set(o.storeId, o.price);
    by.set(k, e);
  }
  const one = [...by.entries()].filter(([, e]) => e.stores.size === 1);
  const many = [...by.entries()].filter(([, e]) => e.stores.size > 1);
  console.log(`\n== ${cc}: ${by.size} devices with a live price | one source: ${one.length} | two or more: ${many.length}`);
  const tally = {};
  for (const [, e] of by) for (const s of e.stores.keys()) tally[s] = (tally[s] || 0) + 1;
  console.log('   sources:', JSON.stringify(tally));
  for (const [k, e] of one.slice(0, 12)) console.log(`   single: ${k.padEnd(34)} ${[...e.stores.keys()][0]}`);
  for (const [k, e] of many.slice(0, 6)) console.log(`   multi : ${k.padEnd(34)} ${[...e.stores.keys()].join('+')}`);
}
