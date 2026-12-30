// The eXtra JSON-LD repair, and the case that keeps it honest.
//
// The "Cable,} 2m" product name is the reason this file exists and it stays here permanently: a
// repair that strips a comma before any closing brace also strips it out of a quoted product name,
// which is a silently wrong title rather than a crash. If someone replaces stripTrailingCommas with
// a regex, this test fails on that case and says why.
import assert from 'node:assert/strict';
import { stripTrailingCommas } from '../lib/jsonld.mjs';

// The implementation this file exists to keep out: kept so the test can prove it discriminates.
const broadRegex = s => s.replace(/,\s*([}\]])/g, '$1');

let n = 0;
const ok = (name, fn) => { fn(); n++; console.log(`ok ${n} - ${name}`); };

ok('leaves a product name containing a comma before a brace untouched', () => {
  const payload = '{"name":"Cable,} 2m","price":10}';
  assert.equal(stripTrailingCommas(payload), payload);
  // and the version we replaced would corrupt it, which is why this case is here
  assert.notEqual(broadRegex(payload), payload);
});

ok('leaves a product name containing a comma before a bracket untouched', () => {
  const payload = '{"name":"Set [a,] b","price":10}';
  assert.equal(stripTrailingCommas(payload), payload);
  assert.notEqual(broadRegex(payload), payload);
});

ok('leaves an escaped quote inside a string alone', () => {
  const payload = '{"name":"He said \\"hi,\\" then left","price":10}';
  assert.equal(stripTrailingCommas(payload), payload);
  assert.equal(JSON.parse(stripTrailingCommas(payload)).name, 'He said "hi," then left');
});

ok('repairs the shape eXtra actually ships: a comma before a nested closing brace', () => {
  const broken = '{"@type":"Product","name":"Phone","offers":{"price":5199,"seller":{"name":"eXtra","address":{"city":"Al Khobar"}\n },\n },"sku":"100292282"}';
  const fixed = stripTrailingCommas(broken);
  assert.equal(JSON.parse(fixed).offers.price, 5199);
  assert.equal(JSON.parse(fixed).sku, '100292282');
  assert.equal(JSON.parse(fixed).offers.seller.address.city, 'Al Khobar');
});

ok('repairs a trailing comma before the final brace and before an array close', () => {
  assert.equal(stripTrailingCommas('{"a":1,}'), '{"a":1}');
  assert.equal(stripTrailingCommas('[1,2,]'), '[1,2]');
  assert.equal(stripTrailingCommas('{"a":[1,],}'), '{"a":[1]}');
});

ok('leaves valid JSON byte-identical', () => {
  const valid = '{"a":1,"b":[1,2],"c":{"d":"x,y"}}';
  assert.equal(stripTrailingCommas(valid), valid);
});

console.log(`jsonld repair: ${n} cases pass`);
