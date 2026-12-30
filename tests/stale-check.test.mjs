// What counts as "we tried" for the fallback-slot skip, and the case that made the rule change.
//
// On 30 Dec 2026 eXtra's collector matched 65 pages and published 0 offers (its JSON-LD had a
// trailing comma). The pass wrote status.at, the old rule read that as "we tried, it is not stale
// evidence", and the 07:19Z scheduled fire skipped the whole collection while the freshness alarm
// in the same run was red because the store's data was 9.9h old. A pass that collects nothing must
// not buy six hours of not retrying.
//
// The rule now: a status timestamp counts as an attempt only when the collector marks the pass
// failed. A status file that does not say failed counts from its data, so a new collector that
// forgets the marker fails toward retrying, not toward silence.
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const script = join(here, '..', 'scripts', 'stale-check.mjs');
const NOW = '2026-12-30T09:00:00.000Z';
const ago = h => new Date(Date.parse(NOW) - h * 36e5).toISOString();

// Every store fresh at 1h except the one under test.
function fixture({ dataHours, statusAt, statusExtra = {} }) {
  const dir = mkdtempSync(join(tmpdir(), 'stale-'));
  mkdirSync(join(dir, 'data', 'raw'), { recursive: true });
  const raw = (name, h) => writeFileSync(join(dir, 'data', 'raw', name), JSON.stringify({ fetchedAt: ago(h), offers: [1] }));
  raw('jumia.json', 1); raw('raya.json', 1);
  raw('extra_sa.json', dataHours);
  writeFileSync(join(dir, 'data', 'almanea-status.json'), JSON.stringify({ at: ago(1), offers: 3 }));
  writeFileSync(join(dir, 'data', 'apple-status.json'), JSON.stringify({ at: ago(1), offers: 3 }));
  writeFileSync(join(dir, 'data', 'raw', 'almanea_sa.json'), JSON.stringify({ fetchedAt: ago(1), offers: [1] }));
  writeFileSync(join(dir, 'data', 'raw', 'apple_ae.json'), JSON.stringify({ fetchedAt: ago(1), offers: [1] }));
  writeFileSync(join(dir, 'data', 'samsung-status.json'), JSON.stringify({ at: ago(1), markets: { sa: { at: ago(1), offers: 2 }, ae: { at: ago(1), offers: 2 } } }));
  writeFileSync(join(dir, 'data', 'raw', 'samsung_sa.json'), JSON.stringify({ fetchedAt: ago(1), offers: [1] }));
  writeFileSync(join(dir, 'data', 'raw', 'samsung_ae.json'), JSON.stringify({ fetchedAt: ago(1), offers: [1] }));
  writeFileSync(join(dir, 'data', 'extra-status.json'), JSON.stringify({ at: statusAt, offers: 0, errors: ['x: no product payload'], ...statusExtra }));
  return dir;
}

function run(dir) {
  const r = spawnSync(process.execPath, [script], { cwd: dir, env: { ...process.env, STALE_CHECK_NOW: NOW }, encoding: 'utf8' });
  const lines = (r.stdout || '').trim().split('\n');
  return { out: r.stdout, oldest: lines.find(l => l.startsWith('oldest=')), skip: (lines.find(l => l.startsWith('skip=')) || '').replace('skip=', '') };
}

let n = 0;
const ok = (name, fn) => { fn(); n++; console.log(`ok ${n} - ${name}`); };

ok('a pass that collected nothing and is not marked failed does not buy a skip', () => {
  const dir = fixture({ dataHours: 10, statusAt: ago(2) });
  try {
    const r = run(dir);
    assert.equal(r.skip, 'false', `expected skip=false, got ${r.skip} (${r.oldest})`);
    assert.match(r.oldest, /^oldest=extra_sa 10\.0h \(data\)$/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

ok('a pass the collector marks failed still counts as an attempt', () => {
  const dir = fixture({ dataHours: 10, statusAt: ago(2), statusExtra: { failed: true } });
  try {
    const r = run(dir);
    assert.equal(r.skip, 'true', `expected skip=true, got ${r.skip} (${r.oldest})`);
    assert.match(r.oldest, /^oldest=extra_sa 2\.0h \(attempt\)$/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

ok('a status that only says skipped counts from the data, as before', () => {
  const dir = fixture({ dataHours: 10, statusAt: ago(2), statusExtra: { skipped: true } });
  try {
    const r = run(dir);
    assert.equal(r.skip, 'false');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

ok('every store fresh: the slot skips', () => {
  const dir = fixture({ dataHours: 1, statusAt: ago(1) });
  try {
    const r = run(dir);
    assert.equal(r.skip, 'true');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

console.log(`stale-check: ${n} cases pass`);
