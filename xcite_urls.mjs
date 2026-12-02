// Lists Xcite phone product URLs from the sitemap Xcite publishes (robots-allowed). Writes data/xcite_urls.json
import fs from 'fs'; import {politeGet} from './lib/http.mjs';
const idx=await politeGet('https://www.xcite.com/sitemaps/sitemap-pdps.xml',{delay:2500});
const files=[...idx.text.matchAll(/<loc>([^<]+)/g)].map(m=>m[1]);
const PH=/(iphone|galaxy|redmi|poco|xiaomi-\d|honor-|oppo-|reno|vivo-|realme|infinix|tecno|pixel|oneplus|nothing-phone|samsung-galaxy|huawei-(nova|pura|mate)|smartphone|mobile-phone)/i;
const BAD=/(pre-?order|case|cover|charger|cable|protector|glass|strap|watch|band|buds|earbud|earphone|headphone|wallet|magsafe|gimbal|tablet|galaxy-tab|ipad|laptop|holder|stand|adapter|power-?bank|speaker|tripod|sleeve|pouch|folio|dock|mount|stylus|pen-|lens|screen|bumper|airpod|solarin)/i;
const out=new Set(); let done=[]; try{ for(const u of JSON.parse(fs.readFileSync('data/xcite_urls.json','utf8'))) if(PH.test(u)&&!BAD.test(u)) out.add(u); done=JSON.parse(fs.readFileSync('data/xcite_done.json','utf8')); }catch{}
fs.writeFileSync('data/xcite_urls.json',JSON.stringify([...out]));
const T0=Date.now();
const MAX_MS=+(process.env.XCITE_MS||40000);
for(const f of files){ if(done.includes(f)) continue; if(Date.now()-T0>MAX_MS) break; const r=await politeGet(f,{delay:2500,timeout:60000}); if(!r.text) continue; for(const m of r.text.matchAll(/<loc>([^<]+)/g)){ const u=m[1]; if(/\/ar-KW\//.test(u)) continue; if(PH.test(u)&&!BAD.test(u)) out.add(u);} done.push(f); fs.writeFileSync('data/xcite_done.json',JSON.stringify(done)); fs.writeFileSync('data/xcite_urls.json',JSON.stringify([...out])); console.log(f,out.size); }
