// Self-host the two web fonts (Cairo + Tajawal) so no third-party font request is
// needed and the swap can be made deterministic. Re-run to refresh the files.
import fs from 'node:fs';
import path from 'node:path';

const URL_CSS = 'https://fonts.googleapis.com/css2?family=Cairo:wght@600;700;800;900&family=Tajawal:wght@400;500;700;800&display=optional';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const OUT_DIR = 'assets/fonts';
const OUT_CSS = 'lib/fonts.css';

const css = await (await fetch(URL_CSS, { headers: { 'User-Agent': UA } })).text();
fs.mkdirSync(OUT_DIR, { recursive: true });

const parts = css.split(/\/\*\s*([a-z-]+)\s*\*\//i);
const faces = [];
const downloaded = new Map();
// parts: [pre, subset, block, subset, block, ...]
for (let i = 1; i < parts.length; i += 2) {
  const subset = parts[i];
  const block = parts[i + 1] || '';
  const family = (block.match(/font-family:\s*'([^']+)'/) || [])[1];
  const weight = (block.match(/font-weight:\s*(\d+)/) || [])[1];
  const src = (block.match(/src:\s*url\((https:[^)]+)\)/) || [])[1];
  const range = (block.match(/unicode-range:\s*([^;]+);/) || [])[1];
  const style = (block.match(/font-style:\s*([a-z]+)/) || [])[1] || 'normal';
  if (!family || !src) continue;
  if (!downloaded.has(src)) downloaded.set(src, { family, subset, weights: new Set(), bytes: 0 });
  downloaded.get(src).weights.add(weight);
  faces.push({ family, weight, style, src, range, subset });
}

// One file can serve several weights (Cairo ships as a variable font): name it without the weight then.
for (const [url, v] of downloaded) {
  const buf = Buffer.from(await (await fetch(url)).arrayBuffer());
  v.name = `${v.family.toLowerCase()}-${v.weights.size > 1 ? '' : [...v.weights][0] + '-'}${v.subset}.woff2`;
  v.bytes = buf.length;
  fs.writeFileSync(path.join(OUT_DIR, v.name), buf);
}
const fileOf = url => downloaded.get(url).name;

const out = faces.map(f => `@font-face{font-family:'${f.family}';font-style:${f.style};font-weight:${f.weight};font-display:optional;src:url(/fonts/${fileOf(f.src)}) format('woff2');${f.range ? `unicode-range:${f.range.trim()};` : ''}}`).join('\n') + '\n';
fs.writeFileSync(OUT_CSS, out);
console.log('faces', faces.length, 'files', downloaded.size, 'bytes', [...downloaded.values()].reduce((a, b) => a + b.bytes, 0));
for (const [url, v] of downloaded) console.log(v.bytes, v.name, url);
