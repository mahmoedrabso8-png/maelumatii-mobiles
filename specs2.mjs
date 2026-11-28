// Spec tables from Jumia Egypt product pages (retailer-published, GSMArena-style key: value lists). Polite, robots-aware.
import fs from 'fs';
import { politeGet } from './lib/http.mjs';
import { parseModel } from './lib/norm.mjs';
const PART=+(process.env.SP_PART||0), PARTS=+(process.env.SP_PARTS||1), MAXN=+(process.env.SP_MAX||999);
const raw=fs.readdirSync('data/raw').flatMap(f=>JSON.parse(fs.readFileSync('data/raw/'+f)).offers);
const byModel=new Map();
for(const o of raw){ if(o.storeId!=='jumia') continue; if(/(renewed|refurbished|مجدد|case|cover|حافظة|واقي|pre-?order)/i.test(o.title)) continue; const m=parseModel(o.title); if(!m) continue; if(!byModel.has(m.key)) byModel.set(m.key,{m,urls:[]}); byModel.get(m.key).urls.push(o.url); }
const KEYS=['Display','OS','Memory','IP Rating','Official Colours','Network Technology','Dimensions','Weight','Body','SIM Card Type','SIM','Water Resistance','Display Type','Display Size','Resolution','Protection','Operating System','Upgrades','Chipset','CPU','GPU','Memory Card Slot','Internal Storage','Main Camera','Selfie','Selfie Camera','Selfie camera','Battery Type','Battery','Charging','Announced','Released','Status','Colors','Sensors','USB','NFC','Bluetooth','WLAN','Loudspeaker','Features','Video'];
const SRC={ network:['Network Technology'], dims:['Dimensions'], weight:['Weight'], sim:['SIM Card Type','SIM'], screen:['Display Size','Display'], displaytype:['Display Type'], resolution:['Resolution'], os:['Operating System','OS'], chip:['Chipset'], cpu:['CPU'], gpu:['GPU'], camera:['Main Camera'], front:['Selfie Camera','Selfie camera','Selfie'], battery:['Battery Type','Battery'], charging:['Charging'], release:['Announced','Released'], water:['Water Resistance','IP Rating'], body:['Body'], storage:['Internal Storage'] };
const strip=s=>s.replace(/<script[\s\S]*?<\/script>/g,' ').replace(/<style[\s\S]*?<\/style>/g,' ').replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/\s+/g,' ').trim();
const out={}; for(const f of fs.readdirSync('data').filter(f=>/^specs2\.part\d+\.json$/.test(f))) Object.assign(out,JSON.parse(fs.readFileSync('data/'+f,'utf8')));
const models=[...byModel.values()].filter((_,i)=>i%PARTS===PART).filter(x=>!out[x.m.key]).slice(0,MAXN);
const alt=KEYS.map(k=>k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|');
for(const {m,urls} of models){
  let got=null;
  for(const u of [...new Set(urls)].slice(0,2)){
    const r=await politeGet(u,{lang:'ar',delay:3000,timeout:60000}); if(!r.ok) continue;
    const t=strip(r.text.replace(/&#0?39;\s*,\s*&#0?39;/g,' ; ')); const i=t.indexOf('Specifications'); if(i<0) continue; const seg=t.slice(i,i+6000);
    const re=new RegExp('('+alt+')\\s*:\\s*(.+?)(?=\\s;\\s|\\s(?:'+alt+')\\s*:|$)','g'); const kv={};
    for(const x of seg.matchAll(re)){ if(!kv[x[1]]) kv[x[1]]=x[2].trim().slice(0,260); }
    const spec={}; for(const [f,ks] of Object.entries(SRC)){ for(const k of ks){ if(kv[k]){ spec[f]=kv[k]; break; } } }
    if(Object.keys(spec).length>=4){ got={source:u,fetchedAt:new Date().toISOString(),spec}; break; }
  }
  if(got) out[m.key]=got; console.log(m.key, got?Object.keys(got.spec).length:'none'); fs.writeFileSync('data/specs2.part'+PART+'.json',JSON.stringify(out));
}
const f='data/specs2.part'+PART+'.json'; fs.writeFileSync(f,JSON.stringify(Object.fromEntries(Object.entries(out).filter(([k])=>true))));
