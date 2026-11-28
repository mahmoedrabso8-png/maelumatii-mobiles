import fs from 'fs';
const dec=s=>s.replace(/&#0?39;/g,"'").replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&nbsp;/g,' ');
export function loadSpecs(){
  const out={};
  const add=(k,o)=>{(out[k]??=[]).push(o)};
  try{const s=JSON.parse(fs.readFileSync('data/specs.json','utf8'));for(const k in s)add(k,{src:s[k].source,srcName:'صفحة المنتج على أمازون (محفوظة من تجميع سابق)',blob:Object.values(s[k].spec||{}).join(' ; '),raw:s[k].spec||{}});}catch{}
  for(const f of fs.readdirSync('data').filter(f=>/^specs2\.part\d+\.json$/.test(f))){try{const s=JSON.parse(fs.readFileSync('data/'+f,'utf8'));for(const k in s){if(!s[k].spec||!Object.keys(s[k].spec).length)continue;add(k,{src:s[k].source,srcName:'جوميا مصر',blob:Object.values(s[k].spec).join(' ; '),raw:s[k].spec});}}catch{}}
  const res={};
  for(const k in out){
    const r={sources:[]};
    for(const e of out[k]){
      const t=dec(e.blob).replace(/[•]/g,' ; ');let m;
      const set=(f,v)=>{if(v&&!r[f])r[f]=v;};
      set('screen',(m=t.match(/(\d(?:\.\d{1,2})?)\s*(?:"|-?inch|inches|بوصة)/i))&&m[1]);
      set('chip',(m=t.match(/(?:Chipset|Platform)?\s*:?\s*((?:Qualcomm\s+)?(?:Snapdragon|Apple\s+A\d+|A\d{2}(?:\s*Pro)?|Dimensity|MediaTek|Mediatek|Helio|Exynos|Unisoc|Tiger|Kirin|Google Tensor)[A-Za-z0-9 +\-]{0,26}?(?:\(\d+\s*nm\))?)(?=\s*(?:;|CPU|Octa|Hexa|Memory|GPU|$))/i))&&m[1].trim());
      set('battery',(m=t.match(/(\d{4,5})\s*mAh/i))&&m[1]);
      set('weight',(m=t.match(/(\d{2,3})\s*g\b/))&&m[1]);
      set('dims',(m=t.match(/(\d{2,3}(?:\.\d)?\s*x\s*\d{2,3}(?:\.\d)?\s*x\s*\d{1,2}(?:\.\d{1,2})?)\s*mm/i))&&m[1].replace(/\s+/g,' '));
      set('charging',(m=t.match(/(\d{2,3})\s*W\b[^;]{0,30}?(?:charg|wired|fast)/i)||t.match(/(?:charg|wired)[^;]{0,30}?(\d{2,3})\s*W\b/i))&&m[1]);
      set('os',(m=t.match(/(Android\s*\d+|iOS\s*\d+|HarmonyOS\s*[\d.]+)/i))&&m[1]);
      set('cam',(m=t.match(/(\d{2,3})\s*MP/i))&&m[1]);
      set('year',(m=t.match(/(?:Released?|Announced)[^;]{0,12}?(20\d\d(?:,?\s*[A-Z][a-z]+)?)/))&&m[1]);
      r.sources.push({url:e.src,name:e.srcName});
    }
    res[k]=r;
  }
  return res;
}
export const rows=(s)=>{ if(!s)return []; const R=[];
  if(s.screen)R.push(['الشاشة',s.screen+' بوصة']);
  if(s.chip)R.push(['المعالج',s.chip]);
  if(s.cam)R.push(['الكاميرا الخلفية الرئيسية',s.cam+' ميجابكسل']);
  if(s.battery)R.push(['البطارية',(+s.battery).toLocaleString('en-US')+' مللي أمبير']);
  if(s.charging)R.push(['الشحن السريع',s.charging+' وات']);
  if(s.os)R.push(['نظام التشغيل',s.os.replace(/Android/i,'أندرويد')]);
  if(s.weight)R.push(['الوزن',s.weight+' جرام']);
  if(s.dims)R.push(['الأبعاد','\u202A'+s.dims+' mm\u202C']);
  if(s.year)R.push(['تاريخ الإصدار',s.year]);
  return R;};
