import fs from 'fs'; import path from 'path';
import { normTitle, parseModel, parseStorage, parseRam, BRANDS, slugAr, arClean } from './lib/norm.mjs';
const BASE = (process.env.BASE_URL || 'https://mobiles.maelumatii.com').replace(/\/$/,'');
const SITE = 'معلومتي موبايلات';
const OUT = 'docs';
const CUR = { eg:{code:'EGP',sym:'ج.م',name:'مصر',flag:'🇪🇬'}, ae:{code:'AED',sym:'د.إ',name:'الإمارات',flag:'🇦🇪'}, sa:{code:'SAR',sym:'ر.س',name:'السعودية',flag:'🇸🇦'}, kw:{code:'KWD',sym:'د.ك',name:'الكويت',flag:'🇰🇼'} };
const CORDER = ['eg','sa','ae','kw'];
const today = new Date().toISOString().slice(0,10);
const esc = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const fmt = n => Math.round(n).toLocaleString('en-US');
const urlOf = p => BASE + encodeURI(p);

// ---------- load offers ----------
const rawDir='data/raw'; let offers=[]; const fetchedTimes=[]; const storeReport={};
for(const f of fs.readdirSync(rawDir)){ const j=JSON.parse(fs.readFileSync(path.join(rawDir,f),'utf8')); offers.push(...j.offers); fetchedTimes.push(j.fetchedAt); Object.assign(storeReport,{}); }
const fetchedAt = fetchedTimes.sort().slice(-1)[0] || new Date().toISOString();
const BAD = /(pre-?order|reservation|حجز مسبق|حافظة|حافظه|واقي|شاشة حماية|جراب|كفر|case|cover|protector|charger|renewed|refurbished|used|مجدد|مستعمل|open box|اوبن بوكس)/i;
const BUNDLE = /\+\s*[^+]{2,40}(free|هدية|مجان)/i;
const MIN = { EGP:1500, AED:150, SAR:150, KWD:15 };
const devices = new Map();
let skipped=0;
for(const o of offers){
  if(BAD.test(o.title)){skipped++;continue;}
  const m=parseModel(o.title); const st=parseStorage(o.title);
  if(!m||!st||o.price<MIN[o.currency]){skipped++;continue;}
  const key=`${m.key}-${st}`;
  let d=devices.get(key); if(!d){ d={key,model:m,storage:st,offers:[],rams:{},net5g:0,sim:{}}; devices.set(key,d); }
  const ram=parseRam(o.title); if(ram) d.rams[ram]=(d.rams[ram]||0)+1;
  const nt=normTitle(o.title); if(/5g|الجيل الخامس/.test(nt+o.title)) d.net5g++;
  if(/dual|بشريحتين|شريحتين/.test(nt+o.title)) d.sim.dual=(d.sim.dual||0)+1; if(/esim|e-sim/.test(nt)) d.sim.esim=(d.sim.esim||0)+1;
  d.offers.push(o);
}
// drop obvious outliers (imports/refurb mismatches): <55% or >170% of the country median when >=3 offers
for(const d of devices.values()){ const byC={}; for(const o of d.offers)(byC[o.country]=byC[o.country]||[]).push(o.price); const med={}; for(const c in byC){ const a=byC[c].sort((x,y)=>x-y); if(a.length>=3) med[c]=a[Math.floor(a.length/2)]; } d.offers=d.offers.filter(o=>!med[o.country]||(o.price>=med[o.country]*0.55&&o.price<=med[o.country]*1.7)); }
// best price per store+country per device
for(const d of devices.values()){
  const best=new Map();
  for(const o of d.offers){ const k=o.storeId+o.country; const b=best.get(k); if(!b||o.price<b.price) best.set(k,o); }
  d.best=[...best.values()];
  d.by={}; for(const o of d.best){ (d.by[o.country]=d.by[o.country]||[]).push(o); }
  for(const c in d.by) d.by[c].sort((a,b)=>a.price-b.price);
  d.countries=CORDER.filter(c=>d.by[c]);
  d.image=(d.best.find(o=>o.image&&o.storeId==='amazon'&&!BUNDLE.test(o.title))||d.best.find(o=>o.image&&!BUNDLE.test(o.title))||{}).image||null;
  d.ram=Object.entries(d.rams).sort((a,b)=>b[1]-a[1])[0]?.[0]||null;
}
// ---------- demand ----------
const ac=JSON.parse(fs.readFileSync('data/autocomplete.json','utf8'));
const demand=new Map(); const cw={eg:1.0,sa:0.8,ae:0.6};
for(const [gl,qs] of Object.entries(ac)) for(const list of Object.values(qs)) list.forEach((sug,i)=>{ const m=parseModel(sug); if(m){ demand.set(m.key,(demand.get(m.key)||0)+ (12-i)*cw[gl]); } });
for(const d of devices.values()) d.demand=demand.get(d.model.key)||0;
// ---------- history ----------
let hist={}; try{hist=JSON.parse(fs.readFileSync('data/history.json','utf8'));}catch{}
for(const d of devices.values()){
  const h=hist[d.key]=hist[d.key]||{};
  for(const c of d.countries){ const arr=h[c]=h[c]||[]; const p=d.by[c][0].price; const last=arr[arr.length-1]; if(last&&last[0]===today) last[1]=p; else arr.push([today,p]); }
  d.hist=h;
  // price drop vs previous distinct entry
  d.drop=null; for(const c of d.countries){ const arr=h[c]; if(arr.length>=2){ const prev=arr[arr.length-2][1], cur=arr[arr.length-1][1]; if(cur<prev*0.995){ const pct=Math.round((prev-cur)/prev*100*10)/10; if(!d.drop||pct>d.drop.pct) d.drop={c,prev,cur,pct}; } } }
}
fs.writeFileSync('data/history.json',JSON.stringify(hist));

// ---------- naming ----------
const stLabel = s => s>=1024? `${s/1024} تيرا`: `${s} جيجا`;
const devName = d => `${d.model.nameAr} ${stLabel(d.storage)}`;
const devSlug = d => '/'+slugAr(`سعر ${devName(d)}`)+'/';
const brandOf = d => BRANDS[d.model.brand];
const brandSlug = b => '/'+slugAr(`سعر موبايلات ${b.ar}`)+'/';
const ALL_SLUG = '/'+slugAr('اسعار الموبايلات')+'/';
const list = [...devices.values()].filter(d=>d.countries.length).sort((a,b)=> b.demand-a.demand || a.model.nameEn.localeCompare(b.model.nameEn) || a.storage-b.storage);
for(const d of list){ d.url=devSlug(d); }
const primaryCountry = d => d.countries[0];
const lowest = d => { const c=primaryCountry(d); return {c,o:d.by[c][0]}; };

// ---------- templates ----------
const CSS = `:root{--bg:#f6f7fb;--card:#fff;--ink:#14213d;--mut:#667085;--pri:#0b6e4f;--pri2:#e8f5ef;--line:#e5e7ee;--red:#c62828;--amb:#b45309}*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;font-family:"Segoe UI",Tahoma,"Noto Naskh Arabic","Noto Sans Arabic",system-ui,sans-serif;background:var(--bg);color:var(--ink);line-height:1.7;font-size:16px}a{color:var(--pri);text-decoration:none}a:hover{text-decoration:underline}.w{max-width:1080px;margin:0 auto;padding:0 16px}header.top{background:#fff;border-bottom:1px solid var(--line);position:sticky;top:0;z-index:5}.top .w{display:flex;align-items:center;gap:14px;height:58px}.logo{font-weight:800;font-size:19px;color:var(--ink);white-space:nowrap}.logo b{color:var(--pri)}.sb{flex:1;position:relative}.sb input{width:100%;height:40px;border:1px solid var(--line);border-radius:10px;padding:0 14px;font:inherit;background:var(--bg)}.sr{position:absolute;top:44px;inset-inline:0;background:#fff;border:1px solid var(--line);border-radius:10px;box-shadow:0 8px 24px #0001;display:none;max-height:420px;overflow:auto;z-index:9}.sr a{display:flex;justify-content:space-between;gap:8px;padding:9px 14px;color:var(--ink);border-bottom:1px solid var(--line)}.sr a:hover{background:var(--pri2);text-decoration:none}.sr small{color:var(--mut)}nav.cr{font-size:14px;color:var(--mut);margin:14px 0 6px}nav.cr a{color:var(--mut)}h1{font-size:26px;line-height:1.4;margin:6px 0 10px}h2{font-size:20px;margin:26px 0 10px}.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px}.hero{padding:26px 0 8px}.hero p{color:var(--mut);margin:0 0 14px}.chips{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}.chips a{background:#fff;border:1px solid var(--line);border-radius:999px;padding:6px 14px;color:var(--ink);font-size:15px}.chips a:hover{background:var(--pri2);text-decoration:none}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px}.dc{display:flex;flex-direction:column;gap:6px;background:#fff;border:1px solid var(--line);border-radius:14px;padding:12px;color:var(--ink)}.dc:hover{border-color:var(--pri);text-decoration:none}.dc img{width:100%;height:130px;object-fit:contain}.dc .n{font-weight:700;font-size:15px;line-height:1.4}.dc .p{color:var(--pri);font-weight:800}.dc .s{color:var(--mut);font-size:13px}.badge{display:inline-block;background:#fdecea;color:var(--red);border-radius:6px;padding:1px 8px;font-size:13px;font-weight:700}.top3{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px}.best{border:2px solid var(--pri);background:var(--pri2);border-radius:14px;padding:14px}.best .l{color:var(--mut);font-size:14px}.best .pr{font-size:28px;font-weight:800;color:var(--pri);line-height:1.3}.btn{display:inline-block;background:var(--pri);color:#fff;border-radius:10px;padding:8px 18px;font-weight:700;margin-top:6px}.btn:hover{text-decoration:none;opacity:.92}.dev{display:grid;grid-template-columns:200px 1fr;gap:18px;align-items:start}.dev img{width:200px;height:240px;object-fit:contain;background:#fff;border-radius:12px;border:1px solid var(--line)}table{width:100%;border-collapse:collapse}th,td{padding:9px 10px;border-bottom:1px solid var(--line);text-align:start;font-size:15px}th{color:var(--mut);font-weight:600;background:#fafbfd}tr.lo td{background:var(--pri2);font-weight:700}.tabs{display:flex;gap:6px;margin-bottom:8px}.tabs button{font:inherit;border:1px solid var(--line);background:#fff;border-radius:8px;padding:5px 14px;cursor:pointer}.tabs button.on{background:var(--pri);color:#fff;border-color:var(--pri)}.ch{width:100%;height:auto}.note{color:var(--mut);font-size:13px}.sp td:first-child{color:var(--mut);width:38%}footer{margin:36px 0 24px;color:var(--mut);font-size:13px}footer .card{background:transparent}@media(max-width:640px){h1{font-size:21px}.dev{grid-template-columns:1fr}.dev img{width:100%;height:200px}.logo{font-size:16px}th,td{padding:8px 6px;font-size:14px}.best .pr{font-size:24px}}`;
const SEARCHJS = `(function(){var i=document.getElementById('q'),r=document.getElementById('sr'),D=null;function n(s){return String(s).toLowerCase().replace(/[آأإ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[٠-٩]/g,function(d){return '٠١٢٣٤٥٦٧٨٩'.indexOf(d)}).replace(/\\s+/g,' ').trim()}function load(c){if(D)return c();fetch('/search-index.json').then(function(x){return x.json()}).then(function(j){D=j;c()})}i.addEventListener('input',function(){var q=n(i.value);if(q.length<2){r.style.display='none';return}load(function(){var t=q.split(' '),o=[];for(var k=0;k<D.length&&o.length<12;k++){var e=D[k],ok=true;for(var z=0;z<t.length;z++){if(e.k.indexOf(t[z])<0){ok=false;break}}if(ok)o.push(e)}r.innerHTML=o.length?o.map(function(e){return '<a href="'+e.u+'"><span>'+e.t+'</span><small>'+e.p+'</small></a>'}).join(''):'<a><span>مفيش نتايج</span></a>';r.style.display='block'})});document.addEventListener('click',function(e){if(!r.contains(e.target)&&e.target!==i)r.style.display='none'})})();`;
const TABSJS = `document.querySelectorAll('.tabs button').forEach(function(b){b.onclick=function(){document.querySelectorAll('.tabs button').forEach(function(x){x.classList.remove('on')});b.classList.add('on');document.querySelectorAll('[data-c]').forEach(function(p){p.style.display=p.getAttribute('data-c')===b.dataset.c?'':'none'})}});`;
function layout({title,desc,canonical,body,ld=[],js='',noindex=false}){
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${canonical}"><meta name="robots" content="${noindex?'noindex,follow':'index,follow,max-image-preview:large'}"><meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${canonical}"><meta property="og:locale" content="ar_AR"><meta name="theme-color" content="#0b6e4f"><style>${CSS}</style>${ld.map(x=>`<script type="application/ld+json">${JSON.stringify(x).replace(/</g,'\\u003c')}</script>`).join('')}</head><body><header class="top"><div class="w"><a class="logo" href="/">📱 <b>معلومتي</b> موبايلات</a><div class="sb"><input id="q" type="search" placeholder="دور على موبايل... مثلا: ايفون 16 برو ماكس" autocomplete="off" aria-label="بحث"><div class="sr" id="sr"></div></div></div></header><main class="w">${body}</main><footer class="w"><div class="card">الأسعار بتتجمع أوتوماتيك من صفحات المتاجر نفسها وبتتحدث كل كام ساعة، وممكن تختلف عن سعر المتجر وقت ما تشتري. اتأكد من السعر النهائي والضمان في صفحة المتجر قبل الشراء. آخر تجميع: ${fetchedAt.slice(0,16).replace('T',' ')} UTC.<br><a href="/">الرئيسية</a> · <a href="${ALL_SLUG}">كل الموبايلات</a></div></footer><script>${SEARCHJS}${js}</script></body></html>`;
}
const card = d => { const {c,o}=lowest(d); return `<a class="dc" href="${d.url}">${d.image?`<img src="${esc(d.image)}" alt="${esc('سعر '+devName(d))}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`:''}<span class="n">${esc(devName(d))}</span><span class="p">${fmt(o.price)} ${CUR[c].sym}</span><span class="s">${CUR[c].flag} ${esc(o.store)}${d.countries.length>1?' · +'+(d.countries.length-1)+' دولة':''}</span>${d.drop?`<span class="badge">انخفض ${d.drop.pct}%</span>`:''}</a>`; };

function chart(arr,c){
  const W=640,H=160,P=28;
  if(arr.length<2) return `<p class="note">بدأنا نتابع السعر النهاردة (${arr[0][1].toLocaleString('en-US')} ${CUR[c].sym}). الرسم البياني هيظهر بعد تحديث تاني للأسعار.</p>`;
  const vs=arr.map(a=>a[1]); const mn=Math.min(...vs), mx=Math.max(...vs); const span=(mx-mn)||1;
  const pts=arr.map((a,i)=>[P+i*(W-2*P)/(arr.length-1), H-P-(a[1]-mn)/span*(H-2*P)]);
  return `<svg class="ch" viewBox="0 0 ${W} ${H}" role="img" aria-label="تاريخ السعر"><polyline fill="none" stroke="#0b6e4f" stroke-width="2.5" points="${pts.map(p=>p.map(x=>x.toFixed(1)).join(',')).join(' ')}"/>${pts.map(p=>`<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3" fill="#0b6e4f"/>`).join('')}<text x="${W-4}" y="14" font-size="12" fill="#667085" text-anchor="end">${fmt(mx)}</text><text x="${W-4}" y="${H-6}" font-size="12" fill="#667085" text-anchor="end">${fmt(mn)}</text><text x="4" y="${H-6}" font-size="11" fill="#667085">${arr[0][0]}</text><text x="${W/2}" y="${H-6}" font-size="11" fill="#667085" text-anchor="middle">${arr[arr.length-1][0]}</text></svg>`;
}

fs.rmSync(OUT,{recursive:true,force:true}); fs.mkdirSync(OUT,{recursive:true});
const write=(p,html)=>{ const f=path.join(OUT,decodeURIComponent(p)); fs.mkdirSync(path.dirname(f.endsWith('/')?f+'x':f),{recursive:true}); fs.writeFileSync(f.endsWith('/')?f+'index.html':f,html); };
const urls=[];

// ---------- device pages ----------
for(const d of list){
  const b=brandOf(d); const nm=devName(d);
  const cnames=d.countries.map(c=>CUR[c].name).join(' و');
  const {c:lc,o:lo}=lowest(d);
  const title=`سعر ${nm} في ${cnames} النهاردة | ${SITE}`;
  const desc=`سعر ${nm} في ${cnames}: أقل سعر ${fmt(lo.price)} ${CUR[lc].sym} من ${lo.store}. قارن الأسعار بين المتاجر وشوف تاريخ السعر والمواصفات.`;
  const others=list.filter(x=>x.model.key===d.model.key&&x.key!==d.key);
  const rel=list.filter(x=>x.model.brand===d.model.brand&&x.model.key!==d.model.key).slice(0,8);
  const best=d.countries.map(c=>{const o=d.by[c][0]; return `<div class="best"><div class="l">${CUR[c].flag} أقل سعر في ${CUR[c].name}</div><div class="pr">${fmt(o.price)} ${CUR[c].sym}</div><div>من <b>${esc(o.store)}</b></div><a class="btn" href="${esc(o.url)}" target="_blank" rel="nofollow sponsored noopener">شوف العرض في ${esc(o.store)}</a></div>`;}).join('');
  const tbl=c=>`<table data-c="${c}"${c!==d.countries[0]?' style="display:none"':''}><thead><tr><th>المتجر</th><th>السعر</th><th></th></tr></thead><tbody>${d.by[c].map((o,i)=>`<tr${i===0?' class="lo"':''}><td>${esc(o.store)}</td><td>${fmt(o.price)} ${CUR[c].sym}${o.oldPrice&&o.oldPrice>o.price?` <small class="note"><s>${fmt(o.oldPrice)}</s></small>`:''}</td><td><a href="${esc(o.url)}" target="_blank" rel="nofollow sponsored noopener">افتح</a></td></tr>`).join('')}</tbody></table>`;
  const chs=c=>`<div data-c="${c}"${c!==d.countries[0]?' style="display:none"':''}>${chart(d.hist[c],c)}</div>`;
  const tabs=d.countries.length>1?`<div class="tabs">${d.countries.map((c,i)=>`<button data-c="${c}" class="${i===0?'on':''}">${CUR[c].flag} ${CUR[c].name}</button>`).join('')}</div>`:'';
  const specs=[['الماركة',b.ar+' ('+b.en+')'],['الموديل',d.model.nameEn],['سعة التخزين',stLabel(d.storage)],d.ram?['الرام',d.ram+' جيجا']:null,['شبكة الجيل الخامس',d.net5g?'5G مدعومة':'غير مذكورة في عناوين المتاجر'],(d.sim.dual?['الشرائح','شريحتين']:d.sim.esim?['الشرائح','شريحة + eSIM']:null)].filter(Boolean);
  const ld=[{'@context':'https://schema.org','@type':'Product',name:`${d.model.nameEn} ${d.storage}GB`,description:desc,brand:{'@type':'Brand',name:b.en},...(d.image?{image:d.image}:{}),offers:d.best.map(o=>({'@type':'Offer',url:o.url,priceCurrency:o.currency,price:o.price,availability:'https://schema.org/InStock',itemCondition:'https://schema.org/NewCondition',seller:{'@type':'Organization',name:o.store}}))},
    {'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',position:1,name:'الرئيسية',item:BASE+'/'},{'@type':'ListItem',position:2,name:`سعر موبايلات ${b.ar}`,item:urlOf(brandSlug(b))},{'@type':'ListItem',position:3,name:nm,item:urlOf(d.url)}]}];
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › <a href="${brandSlug(b)}">سعر موبايلات ${esc(b.ar)}</a> › ${esc(nm)}</nav><div class="dev">${d.image?`<img src="${esc(d.image)}" alt="${esc('سعر '+nm)}" decoding="async" referrerpolicy="no-referrer">`:'<div></div>'}<div><h1>سعر ${esc(nm)} في ${cnames}</h1>${d.drop?`<p><span class="badge">انخفض ${d.drop.pct}% في ${CUR[d.drop.c].name}: كان ${fmt(d.drop.prev)} وبقى ${fmt(d.drop.cur)} ${CUR[d.drop.c].sym}</span></p>`:''}<div class="top3">${best}</div></div></div><h2>الأسعار في المتاجر</h2><div class="card">${tabs}${d.countries.map(tbl).join('')}<p class="note">السعر المعروض هو أقل سعر لنفس الموديل والسعة في كل متجر وقت التجميع. الألوان ممكن تختلف.</p></div><h2>تاريخ السعر</h2><div class="card">${tabs.replace(/class="tabs"/,'class="tabs"')}${d.countries.map(chs).join('')}</div><h2>المواصفات</h2><div class="card"><table class="sp"><tbody>${specs.map(([k,v])=>`<tr><td>${k}</td><td>${esc(v)}</td></tr>`).join('')}</tbody></table><p class="note">المواصفات هنا مأخوذة من بيانات المتاجر. المواصفات الكاملة (الشاشة والبطارية والكاميرا) هتتضاف قريب.</p></div>${others.length?`<h2>سعات تانية من ${esc(d.model.nameAr)}</h2><div class="grid">${others.map(card).join('')}</div>`:''}${rel.length?`<h2>موبايلات ${esc(b.ar)} تانية</h2><div class="grid">${rel.map(card).join('')}</div>`:''}`;
  write(d.url,layout({title,desc,canonical:urlOf(d.url),body,ld,js:d.countries.length>1?TABSJS:''}));
  urls.push({u:d.url,p:0.8});
}
// ---------- brand pages ----------
const byBrand={}; for(const d of list) (byBrand[d.model.brand]=byBrand[d.model.brand]||[]).push(d);
for(const [bk,ds] of Object.entries(byBrand)){
  const b=BRANDS[bk]; const u=brandSlug(b);
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › سعر موبايلات ${esc(b.ar)}</nav><h1>سعر موبايلات ${esc(b.ar)} في مصر والإمارات</h1><p class="note">${ds.length} موبايل ${esc(b.ar)} بأسعار متجمعة من المتاجر. مرتبين حسب الأكثر بحثا.</p><div class="grid">${ds.map(card).join('')}</div>`;
  write(u,layout({title:`سعر موبايلات ${b.ar} ${new Date().getFullYear()} | كل موديلات ${b.ar} وأسعارها | ${SITE}`,desc:`أسعار موبايلات ${b.ar} في مصر والإمارات من المتاجر: ${ds.slice(0,3).map(devName).join('، ')} وغيرها. قارن واشتري بأقل سعر.`,canonical:urlOf(u),body}));
  urls.push({u,p:0.7});
}
// ---------- all index ----------
{
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › اسعار الموبايلات</nav><h1>اسعار الموبايلات في مصر والإمارات</h1><p class="note">${list.length} موبايل. مرتبين حسب الأكثر بحثا على جوجل.</p><div class="chips">${Object.keys(byBrand).map(k=>`<a href="${brandSlug(BRANDS[k])}">${esc(BRANDS[k].ar)}</a>`).join('')}</div><div class="grid">${list.map(card).join('')}</div>`;
  write(ALL_SLUG,layout({title:`اسعار الموبايلات في مصر النهاردة | ايفون وسامسونج وشاومي | ${SITE}`,desc:`اسعار الموبايلات في مصر والإمارات محدثة أوتوماتيك: ايفون، سامسونج، شاومي، اوبو، ريلمي وانفنكس. قارن الأسعار بين المتاجر.`,canonical:urlOf(ALL_SLUG),body}));
  urls.push({u:ALL_SLUG,p:0.9});
}
// ---------- content pages (all numbers from collected prices) ----------
const upd = new Date(fetchedAt).toLocaleString('ar-EG',{dateStyle:'long',timeStyle:'short',timeZone:'Africa/Cairo'});
const specLine = d => [stLabel(d.storage), d.ram?`رام ${d.ram} جيجا`:null, d.net5g?'5G':null].filter(Boolean).join(' · ');
const faqLd = qa => ({'@context':'https://schema.org','@type':'FAQPage',mainEntity:qa.map(([q,a])=>({'@type':'Question',name:q,acceptedAnswer:{'@type':'Answer',text:a}}))});
const rowFor = (d,c) => { const o=d.by[c][0]; return `<tr><td><a href="${d.url}">${esc(devName(d))}</a><br><span class="note">${esc(specLine(d))}</span></td><td>${fmt(o.price)} ${CUR[c].sym}</td><td><a href="${esc(o.url)}" rel="nofollow noopener sponsored" target="_blank">${esc(o.store)}</a></td></tr>`; };
const tblFor = (ds,c) => `<table><thead><tr><th>الموبايل</th><th>أقل سعر</th><th>المتجر</th></tr></thead><tbody>${ds.map(d=>rowFor(d,c)).join('')}</tbody></table>`;
const cityName = {eg:'مصر',ae:'الإمارات',sa:'السعودية',kw:'الكويت'};
const unitWord = {eg:'جنيه',ae:'درهم',sa:'ريال',kw:'دينار'};
const BANDS = {eg:[5000,8000,10000,15000,20000,30000],ae:[500,1000,1500,2000,3000],sa:[500,1000,1500,2000,3000],kw:[50,100,150,200,300]};
const contentLinks=[];
// best under X
for(const c of CORDER){ for(const X of (BANDS[c]||[])){
  const ds=list.filter(d=>d.by[c]&&d.by[c][0].price<=X).sort((a,b)=>b.demand-a.demand||a.by[c][0].price-b.by[c][0].price).slice(0,15);
  if(ds.length<4) continue;
  const cheapest=list.filter(d=>d.by[c]&&d.by[c][0].price<=X).sort((a,b)=>a.by[c][0].price-b.by[c][0].price)[0];
  const u='/'+slugAr(`افضل موبايل تحت ${X} ${unitWord[c]}`+(c==='eg'?'':' في '+cityName[c]))+'/';
  const h1=`أفضل موبايل تحت ${X.toLocaleString('en-US')} ${unitWord[c]} في ${cityName[c]}`;
  const faq=[[`ايه أرخص موبايل تحت ${X.toLocaleString('en-US')} ${unitWord[c]} في ${cityName[c]}؟`,`حسب أسعار المتاجر اللي بنتابعها، أرخص موبايل تحت ${X.toLocaleString('en-US')} ${unitWord[c]} هو ${devName(cheapest)} بسعر ${fmt(cheapest.by[c][0].price)} ${CUR[c].sym} من ${cheapest.by[c][0].store} (آخر تحديث ${upd}).`]];
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › ${esc(h1)}</nav><h1>${esc(h1)}</h1><p class="note">آخر تحديث للأسعار: ${esc(upd)}. الموبايلات هنا كلها سعرها ${X.toLocaleString('en-US')} ${unitWord[c]} أو أقل في ${cityName[c]} حسب المتاجر اللي بنتابعها، ومترتبة حسب الأكثر بحثاً على جوجل، مش حسب الجودة. الأسعار بتتغير، افتح رابط المتجر وتأكد قبل الشراء.</p><div class="card">${tblFor(ds,c)}</div><h2>أرخص موبايل تحت ${X.toLocaleString('en-US')} ${unitWord[c]}</h2><p>${esc(faq[0][1])}</p><h2>فئات سعر تانية</h2><div class="chips">${BANDS[c].filter(x=>x!==X).map(x=>`<a href="/${slugAr(`افضل موبايل تحت ${x} ${unitWord[c]}`+(c==='eg'?'':' في '+cityName[c]))}/">تحت ${x.toLocaleString('en-US')} ${unitWord[c]}</a>`).join('')}</div>`;
  write(u,layout({title:`${h1} | اسعار النهاردة | ${SITE}`,desc:`${h1}: ${ds.slice(0,3).map(devName).join('، ')} وغيرهم، بأسعار المتاجر محدثة ${upd}.`,canonical:urlOf(u),body,ld:[faqLd(faq)]}));
  urls.push({u,p:0.8}); contentLinks.push({u,t:h1});
}}
// cheapest per brand
for(const [bk,ds0] of Object.entries(byBrand)){
  const b=BRANDS[bk]; const secs=[];
  for(const c of CORDER){ const ds=ds0.filter(d=>d.by[c]).sort((a,b)=>a.by[c][0].price-b.by[c][0].price).slice(0,10); if(ds.length>=3) secs.push([c,ds]); }
  if(!secs.length) continue;
  const u='/'+slugAr(`ارخص ${b.ar} النهاردة`)+'/'; const h1=`أرخص ${b.ar} النهاردة`;
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › ${esc(h1)}</nav><h1>${esc(h1)} في ${secs.map(s=>cityName[s[0]]).join(' و')}</h1><p class="note">آخر تحديث للأسعار: ${esc(upd)}. أرخص موديلات ${esc(b.ar)} حسب أقل سعر لكل موبايل في المتاجر اللي بنتابعها. السعر ممكن يختلف حسب اللون والضمان.</p>${secs.map(([c,ds])=>`<h2>أرخص ${esc(b.ar)} في ${cityName[c]}</h2><div class="card">${tblFor(ds,c)}</div>`).join('')}<p><a href="${brandSlug(b)}">كل موبايلات ${esc(b.ar)}</a></p>`;
  write(u,layout({title:`${h1} | اسعار ${b.ar} في ${secs.map(s=>cityName[s[0]]).join(' و')} | ${SITE}`,desc:`${h1}: ${secs[0][1].slice(0,3).map(devName).join('، ')} بأقل سعر في ${cityName[secs[0][0]]}، محدث ${upd}.`,canonical:urlOf(u),body}));
  urls.push({u,p:0.8}); contentLinks.push({u,t:h1});
}
// comparisons: top-demand models, same storage, both priced in a common country
{
  const models=[]; for(const d of list){ if(!models.find(m=>m.key===d.model.key)) models.push({key:d.model.key,model:d.model,demand:d.demand}); }
  const top=models.sort((a,b)=>b.demand-a.demand).slice(0,10); let n=0;
  for(let i=0;i<top.length&&n<20;i++) for(let j=i+1;j<top.length&&n<20;j++){
    const A=top[i],B=top[j]; if(A.model.brand!==B.model.brand) continue; let pick=null;
    for(const da of list.filter(d=>d.model.key===A.key)) { const db=list.find(d=>d.model.key===B.key&&d.storage===da.storage); if(db){ const cc=CORDER.filter(c=>da.by[c]&&db.by[c]); if(cc.length){ pick={da,db,cc}; break; } } }
    if(!pick) continue; const {da,db,cc}=pick; n++;
    const nA=A.model.nameAr, nB=B.model.nameAr; const u='/'+slugAr(`الفرق بين ${nA} و ${nB}`)+'/'; const h1=`الفرق بين ${nA} و ${nB}`;
    const rows=cc.map(c=>{const pa=da.by[c][0],pb=db.by[c][0]; const diff=Math.round(Math.abs(pa.price-pb.price)/Math.min(pa.price,pb.price)*100); const cheaper=pa.price<pb.price?nA:nB; return `<tr><td>${CUR[c].flag} ${cityName[c]}</td><td>${fmt(pa.price)} ${CUR[c].sym}<br><a href="${esc(pa.url)}" rel="nofollow noopener sponsored" target="_blank">${esc(pa.store)}</a></td><td>${fmt(pb.price)} ${CUR[c].sym}<br><a href="${esc(pb.url)}" rel="nofollow noopener sponsored" target="_blank">${esc(pb.store)}</a></td><td>${esc(cheaper)} أرخص بحوالي ${diff}%</td></tr>`;}).join('');
    const sp=(d)=>[['السعة',stLabel(d.storage)],['الرام',d.ram?d.ram+' جيجا':'غير متاح في بيانات المتاجر'],['شبكة 5G',d.net5g?'مدعومة':'غير مذكورة'],['الشرائح',d.sim.esim?'eSIM مذكورة':d.sim.dual?'شريحتين':'غير مذكورة']];
    const sa=sp(da), sb=sp(db);
    const body=`<nav class="cr"><a href="/">الرئيسية</a> › ${esc(h1)}</nav><h1>${esc(h1)}: السعر والمواصفات</h1><p class="note">المقارنة على نفس السعة (${stLabel(da.storage)}). الأسعار هي أقل سعر في كل متجر، آخر تحديث ${esc(upd)}. المواصفات المعروضة مأخوذة من بيانات المتاجر فقط، ومفيش حكم على الأفضل.</p><h2>الأسعار</h2><div class="card"><table><thead><tr><th>الدولة</th><th>${esc(nA)}</th><th>${esc(nB)}</th><th>الفرق</th></tr></thead><tbody>${rows}</tbody></table></div><h2>المواصفات من بيانات المتاجر</h2><div class="card"><table><thead><tr><th></th><th>${esc(nA)}</th><th>${esc(nB)}</th></tr></thead><tbody>${sa.map((r,k)=>`<tr><td>${r[0]}</td><td>${esc(r[1])}</td><td>${esc(sb[k][1])}</td></tr>`).join('')}</tbody></table></div><p><a href="${da.url}">صفحة سعر ${esc(devName(da))}</a> · <a href="${db.url}">صفحة سعر ${esc(devName(db))}</a></p>`;
    write(u,layout({title:`${h1} | مقارنة السعر والمواصفات | ${SITE}`,desc:`${h1}: مقارنة السعر في ${cc.map(c=>cityName[c]).join(' و')} والمواصفات من المتاجر، محدثة ${upd}.`,canonical:urlOf(u),body}));
    urls.push({u,p:0.7}); contentLinks.push({u,t:h1});
  }
}
// price drops
{
  const ds=list.filter(d=>d.drop).sort((a,b)=>b.drop.pct-a.drop.pct).slice(0,30); const u='/'+slugAr('تخفيضات اسعار الموبايلات')+'/'; const h1='موبايلات نزل سعرها';
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › ${esc(h1)}</nav><h1>${esc(h1)}: أكبر تخفيضات الأسعار</h1><p class="note">المقارنة بين آخر سعرين سجلناهم لكل موبايل. آخر تحديث ${esc(upd)}.</p>${ds.length?`<div class="card"><table><thead><tr><th>الموبايل</th><th>كان</th><th>بقى</th><th>النزول</th></tr></thead><tbody>${ds.map(d=>`<tr><td><a href="${d.url}">${esc(devName(d))}</a> <span class="note">${cityName[d.drop.c]}</span></td><td>${fmt(d.drop.prev)} ${CUR[d.drop.c].sym}</td><td>${fmt(d.drop.cur)} ${CUR[d.drop.c].sym}</td><td>${d.drop.pct}%</td></tr>`).join('')}</tbody></table></div>`:'<p>لسه مفيش تخفيضات مسجلة. بنحدث الأسعار مرتين كل يوم وأي موبايل سعره ينزل هيظهر هنا.</p>'}`;
  write(u,layout({title:`${h1} | اسعار نزلت النهاردة | ${SITE}`,desc:`أكبر تخفيضات أسعار الموبايلات في مصر والخليج حسب أسعار المتاجر، محدثة ${upd}.`,canonical:urlOf(u),body,noindex:!ds.length}));
  if(ds.length) urls.push({u,p:0.8}); contentLinks.push({u,t:h1,hide:!ds.length});
}
globalThis.__contentLinks=contentLinks;

// ---------- home ----------
{
  const top=list.slice(0,24); const drops=list.filter(d=>d.drop).sort((a,b)=>b.drop.pct-a.drop.pct).slice(0,8);
  const stores=new Set(list.flatMap(d=>d.best.map(o=>o.storeId))).size;
  const body=`<section class="hero"><h1>اسعار الموبايلات في مصر والخليج</h1><p>قارن سعر أي موبايل بين المتاجر واعرف أقل سعر وتاريخ السعر. ${list.length} موبايل من ${stores} متاجر، والأسعار بتتحدث أوتوماتيك.</p><div class="chips">${Object.keys(byBrand).map(k=>`<a href="${brandSlug(BRANDS[k])}">سعر ${esc(BRANDS[k].ar)}</a>`).join('')}<a href="${ALL_SLUG}">كل الموبايلات</a></div></section>${drops.length?`<h2>أسعار نزلت</h2><div class="grid">${drops.map(card).join('')}</div>`:''}<h2>الأكثر بحثا</h2><div class="grid">${top.map(card).join('')}</div><h2>مقارنات وأفضل اختيارات</h2><div class="chips">${contentLinks.filter(x=>!x.hide).map(x=>`<a href="${x.u}">${esc(x.t)}</a>`).join('')}</div>`;
  const ld=[{'@context':'https://schema.org','@type':'WebSite',name:SITE,url:BASE+'/',inLanguage:'ar',potentialAction:{'@type':'SearchAction',target:BASE+'/?q={q}','query-input':'required name=q'}}];
  write('/',layout({title:`اسعار الموبايلات في مصر والخليج النهاردة | ${SITE}`,desc:`اسعار الموبايلات في مصر والإمارات محدثة أوتوماتيك: قارن سعر ايفون وسامسونج وشاومي بين المتاجر، واعرف أقل سعر وتاريخ السعر.`,canonical:BASE+'/',body,ld}));
  urls.push({u:'/',p:1.0});
}
// ---------- search index, sitemap, robots, headers ----------
const sidx=list.map(d=>{const {c,o}=lowest(d); return {t:devName(d),u:d.url,p:`${fmt(o.price)} ${CUR[c].sym}`,k:(arClean(devName(d)).toLowerCase()+' '+d.model.nameEn.toLowerCase()+' '+d.storage+' '+BRANDS[d.model.brand].en.toLowerCase()+' '+BRANDS[d.model.brand].ar+' سعر').replace(/\s+/g,' ')};});
fs.writeFileSync(path.join(OUT,'search-index.json'),JSON.stringify(sidx));
fs.writeFileSync(path.join(OUT,'sitemap.xml'),`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(x=>`<url><loc>${urlOf(x.u)}</loc><lastmod>${today}</lastmod><priority>${x.p}</priority></url>`).join('')}</urlset>`);
fs.writeFileSync(path.join(OUT,'robots.txt'),`User-agent: *\nAllow: /\nSitemap: ${BASE}/sitemap.xml\n`);
fs.writeFileSync(path.join(OUT,'_headers'),`/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n/search-index.json\n  Cache-Control: public, max-age=3600\n`);
fs.writeFileSync(path.join(OUT,'bot.html'),`<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>MaelumatiiBot</title><body style="font-family:sans-serif;max-width:600px;margin:40px auto"><h1>MaelumatiiBot</h1><p>زاحف أسعار موبايلات بيقرأ صفحات المنتجات العامة بس، بيحترم robots.txt وبيسيب فاصل 3 ثواني على الأقل بين الطلبات لكل موقع، وبيتشغل كام مرة في اليوم بالكتير.</p></body></html>`);
const summary={devices:list.length,pages:urls.length,brands:Object.keys(byBrand).length,skippedOffers:skipped,offers:offers.length,byCountry:{},byStore:{}};
for(const d of list){ for(const o of d.best){ summary.byCountry[o.country]=(summary.byCountry[o.country]||0)+1; summary.byStore[o.storeId+'_'+o.country]=(summary.byStore[o.storeId+'_'+o.country]||0)+1; } }
fs.writeFileSync('data/summary.json',JSON.stringify(summary,null,1));
console.log(JSON.stringify(summary,null,1)); console.log(list.slice(0,10).map(d=>devName(d)+' '+d.demand.toFixed(0)+' '+d.countries).join('\n'));
