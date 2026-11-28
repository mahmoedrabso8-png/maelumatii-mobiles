// Collect spec tables from the brand-supplied "technical details" on Amazon product pages (store data, polite, robots-aware).
import fs from 'fs';
import { politeGet } from './lib/http.mjs';
import { parseModel } from './lib/norm.mjs';
const PART=+(process.env.SP_PART||0), PARTS=+(process.env.SP_PARTS||1), TOP=+(process.env.SP_TOP||48);
const raw=fs.readdirSync('data/raw').flatMap(f=>JSON.parse(fs.readFileSync('data/raw/'+f)).offers);
const ac=JSON.parse(fs.readFileSync('data/autocomplete.json','utf8')); const demand=new Map(); const cw={eg:1,sa:.8,ae:.6};
for(const [gl,qs] of Object.entries(ac)) for(const l of Object.values(qs)) l.forEach((s,i)=>{const m=parseModel(s); if(m) demand.set(m.key,(demand.get(m.key)||0)+(12-i)*cw[gl]);});
const byModel=new Map();
for(const o of raw){ if(o.storeId!=='amazon'||!/amazon\.(ae|sa)/.test(o.url)) continue; if(/(renewed|refurbished|مجدد|case|cover|حافظة|واقي)/i.test(o.title)) continue; const m=parseModel(o.title); if(!m) continue; if(!byModel.has(m.key)) byModel.set(m.key,{m,urls:[]}); byModel.get(m.key).urls.push(o.url); }
const models=[...byModel.values()].sort((a,b)=>(demand.get(b.m.key)||0)-(demand.get(a.m.key)||0)).slice(0,TOP).filter((_,i)=>i%PARTS===PART);
const strip=s=>s.replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&#39;|&apos;/g,"'").replace(/&quot;/g,'"').replace(/\s+/g,' ').trim();
const MAP=[['screen',/^(display|screen size|display size|screen|display type|screen type)\b/i],['chip',/^(chip|processor|cpu model|cpu|chipset|processor type)\b/i],['camera',/^(camera|rear camera|main camera|rear camera resolution|camera resolution)\b/i],['front',/^(front camera|selfie camera|front camera resolution)/i],['battery',/^(battery|battery capacity|battery power|battery life)\b/i],['charging',/^charging/i],['os',/^(operating system|os)\b/i],['weight',/^(item weight|weight)\b/i],['dims',/^(dimensions|product dimensions|item dimensions)/i],['sim',/^sim\b/i],['ram',/^(ram|memory size|ram size|installed ram)\b/i],['refresh',/refresh rate/i],['network',/^(cellular technology|network|connectivity technology)/i]];
const out={}; try{Object.assign(out,JSON.parse(fs.readFileSync('data/specs.part'+PART+'.json','utf8')));}catch{}
for(const {m,urls} of models){
  const uniq=[...new Set(urls)].slice(0,3); let got=null;
  for(const u of uniq){
    const r=await politeGet(u,{lang:'en',delay:3000}); if(!r.ok) continue;
    const rows=[...r.text.matchAll(/<tr[^>]*>\s*<th[^>]*>([\s\S]*?)<\/th>\s*<td[^>]*>([\s\S]*?)<\/td>/g)].map(x=>[strip(x[1]),strip(x[2])]).filter(x=>x[0]&&x[1]&&x[1].length<400);
    const rows2=[...r.text.matchAll(/<tr[^>]*>\s*<td[^>]*>\s*<span[^>]*>([\s\S]*?)<\/span>\s*<\/td>\s*<td[^>]*>\s*<span[^>]*>([\s\S]*?)<\/span>/g)].map(x=>[strip(x[1]),strip(x[2])]).filter(x=>x[0]&&x[1]&&x[1].length<400);
    const spec={}; for(const [k,v] of [...rows,...rows2]){ for(const [f,re] of MAP){ if(!spec[f]&&re.test(k)) spec[f]=v; } }
    if(Object.keys(spec).length>=3){ got={source:u,fetchedAt:new Date().toISOString(),spec}; break; }
  }
  if(got){ out[m.key]=got; } console.log(m.key, got?Object.keys(got.spec).length:'none');
}
fs.writeFileSync('data/specs.part'+PART+'.json',JSON.stringify(out));
