// Raya product pages publish a spec list (Arabic label/value). Robots-allowed pages, polite delay.
import fs from 'fs'; import {politeGet} from './lib/http.mjs'; import {parseModel,parseStorage} from './lib/norm.mjs';
const unesc=s=>s.replace(/&quot;/g,'"').replace(/&amp;/g,'&').replace(/&#39;/g,"'").replace(/&nbsp;/g,' ').trim();
const f='data/specsraya.json'; let out={}; try{out=JSON.parse(fs.readFileSync(f,'utf8'));}catch{}
const offers=JSON.parse(fs.readFileSync('data/raw/raya.json','utf8')).offers; const T0=Date.now();
for(const o of offers){ const m=parseModel(o.title); if(!m) continue; if(out[m.key]) continue; if(Date.now()-T0>90000) break;
  const r=await politeGet(o.url,{delay:3000,timeout:60000}); if(!r.ok) continue;
  const pairs=[]; for(const mm of r.text.matchAll(/<li class="flex items-center[^"]*"[^>]*><span class="text-secondary-500"[^>]*>([^<]+)<\/span>\s*<span class="ml-auto text-primary-700"[^>]*>([^<]+)<\/span>/g)) pairs.push([unesc(mm[1]),unesc(mm[2])]);
  out[m.key]={source:o.url,fetchedAt:new Date().toISOString(),pairs}; fs.writeFileSync(f,JSON.stringify(out)); console.log(m.key,pairs.length); }
