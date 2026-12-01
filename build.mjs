import fs from 'fs'; import path from 'path';
import { normTitle, parseModel, parseStorage, parseRam, BRANDS, slugAr, arClean } from './lib/norm.mjs';
import {THEMEJS,THEMEBODY,HEROJS,CMPJS,CALC2JS,CSS3,GUIDEJS} from './lib/ui.mjs';
const BASE = (process.env.BASE_URL || 'https://mobiles.maelumatii.com').replace(/\/$/,'');
const SITE = 'معلوماتي موبايلات';
const OUT = 'docs';
const CUR = { eg:{code:'EGP',sym:'ج.م',name:'مصر',flag:'<i class="cf">EG</i>'}, ae:{code:'AED',sym:'د.إ',name:'الإمارات',flag:'<i class="cf">AE</i>'}, sa:{code:'SAR',sym:'ر.س',name:'السعودية',flag:'<i class="cf">SA</i>'}, kw:{code:'KWD',sym:'د.ك',name:'الكويت',flag:'<i class="cf">KW</i>'} };
const CORDER = ['eg','sa','ae','kw'];
// 4G/5G variant splits: for these model keys the base listing is the 4G variant (verified against manufacturer spec pages, Nov 30).
// Offer/Noon titles naming 5G belong to the separate 5G variant and are excluded from the base listing.
const VARIANT5G_EXCLUDE=new Set(['xiaomi-redmi-note-15','samsung-galaxy-a06','xiaomi-redmi-note-14-pro','xiaomi-redmi-15','xiaomi-redmi-15c','infinix-hot-60i','xiaomi-redmi-a7-pro']);
const today = new Date().toISOString().slice(0,10);
const esc = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const fmt = n => Math.round(n).toLocaleString('en-US');
const urlOf = p => BASE + encodeURI(p);

// ---------- load offers ----------
const AMZ_TAGS={eg:'zezo008-21',ae:'zezo090-21',sa:'zezo0b8-21'};
const affUrl=o=>{ if(o.storeId!=='amazon'||!/^https:\/\/www\.amazon\.(eg|ae|sa)\//.test(o.url)) return o.url; const tag=AMZ_TAGS[new URL(o.url).hostname.split('.').pop()]; if(!tag) return o.url; const u=new URL(o.url); u.searchParams.set('tag',tag); return u.toString(); };
const NOON={}; { try{ for(const l of fs.readFileSync('data/noon_links.csv','utf8').trim().split('\n').slice(1)){ const p=l.split(','); if(p.length!==4) continue; const m=parseModel(p[1].replace(/\(.*?\)/,'')); const st=parseStorage(p[1]); if(!m||!st||!/^https:\/\/s\.noon\.com\//.test(p[3])) continue; if(p[0]==='Egypt'&&m.key==='xiaomi-redmi-note-15'&&st===256&&!/4g/i.test(p[2])) continue; if(VARIANT5G_EXCLUDE.has(m.key)&&/5g/i.test(p[1])) continue; const c={UAE:'ae',KSA:'sa',Egypt:'eg'}[p[0]]; if(c) (NOON[`${m.key}-${st}`]=NOON[`${m.key}-${st}`]||{})[c]={url:p[3].trim(),orig:p[2]}; } }catch{} }
const amzSearchUrl=(d,cc='eg')=>`https://www.amazon.${cc}/s?k=`+encodeURIComponent(d.model.nameEn+' '+d.storage+'GB')+'&tag='+AMZ_TAGS[cc];
const extBtns=d=>{ const nl=NOON[d.key]; const out=[]; if(nl) for(const c of Object.keys(nl)) out.push(`<a class="btn" href="${esc(nl[c].url)}" target="_blank" rel="nofollow sponsored noopener">${CUR[c].flag} نون ${CUR[c].name}</a>`); for(const c of ['eg','sa','ae']){ if(!d.best.some(o=>o.storeId==='amazon'&&o.country===c)) out.push(`<a class="btn" href="${amzSearchUrl(d,c)}" target="_blank" rel="nofollow sponsored noopener">${CUR[c].flag} أمازون ${CUR[c].name}</a>`); } return out; };

const rawDir='data/raw'; let offers=[]; const fetchedTimes=[]; const storeReport={};
for(const f of fs.readdirSync(rawDir)){ const j=JSON.parse(fs.readFileSync(path.join(rawDir,f),'utf8')); offers.push(...j.offers.map(o=>({...o,url:affUrl(o),fetchedAt:j.fetchedAt}))); fetchedTimes.push(j.fetchedAt); Object.assign(storeReport,{}); }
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
  if(VARIANT5G_EXCLUDE.has(m.key)&&/5g|الجيل الخامس/i.test(normTitle(o.title)+o.title)){skipped++;continue;}
  const key=`${m.key}-${st}`;
  let d=devices.get(key); if(!d){ d={key,model:m,storage:st,offers:[],rams:{},net5g:0,sim:{}}; devices.set(key,d); }
  const ram=parseRam(o.title); if(ram) d.rams[ram]=(d.rams[ram]||0)+1;
  const nt=normTitle(o.title); if(/5g|الجيل الخامس/.test(nt+o.title)) d.net5g++;
  if(/dual|بشريحتين|شريحتين/.test(nt+o.title)) d.sim.dual=(d.sim.dual||0)+1; if(/esim|e-sim/.test(nt)) d.sim.esim=(d.sim.esim||0)+1;
  d.offers.push(o);
}
// drop obvious outliers (imports/refurb mismatches): <55% or >170% of the country median when >=3 offers
for(const d of devices.values()){ const byC={}; for(const o of d.offers)(byC[o.country]=byC[o.country]||[]).push(o.price); const med={}; for(const c in byC){ const a=byC[c].sort((x,y)=>x-y); if(a.length>=3) med[c]=a[Math.floor(a.length/2)]; } d.offers=d.offers.filter(o=>!med[o.country]||(o.price>=med[o.country]*0.55&&o.price<=med[o.country]*1.7)); }
const stateOf=o=>{ if(o.storeId==='amazon') return 'stale'; const h=(Date.now()-new Date(o.fetchedAt||fetchedAt).getTime())/36e5; return h<=36?'fresh':h<=168?'recheck':'stale'; };
const STL={fresh:'',recheck:'يحتاج إعادة تأكيد',stale:''};
const dlbl=o=>'بتاريخ '+new Date(o.fetchedAt||fetchedAt).toLocaleDateString('ar-EG-u-nu-latn',{day:'numeric',month:'long',timeZone:'Africa/Cairo'});
// best price per store+country per device
for(const d of devices.values()){
  const best=new Map();
  for(const o of d.offers){ const k=o.storeId+o.country; const b=best.get(k); if(!b||o.price<b.price) best.set(k,o); }
  d.best=[...best.values()]; for(const o of d.best) o.state=stateOf(o);
  d.by={}; for(const o of d.best){ (d.by[o.country]=d.by[o.country]||[]).push(o); }
  const rk={fresh:0,recheck:1,stale:2};
  for(const c in d.by) d.by[c].sort((a,b)=>rk[a.state]-rk[b.state]||a.price-b.price);
  d.countries=CORDER.filter(c=>d.by[c]).sort((a,b)=>rk[d.by[a][0].state]-rk[d.by[b][0].state]);
  d.image=(d.best.find(o=>o.image&&o.storeId==='amazon'&&!BUNDLE.test(o.title))||d.best.find(o=>o.image&&!BUNDLE.test(o.title))||{}).image||null;
  d.ram=Object.entries(d.rams).sort((a,b)=>b[1]-a[1])[0]?.[0]||null;
}
const modelImg=new Map();
for(const d of devices.values()){ if(d.image&&!modelImg.has(d.model.key)) modelImg.set(d.model.key,d.image); }
for(const d of devices.values()){ if(!d.image) d.image=modelImg.get(d.model.key)||(d.offers.find(o=>o.image)||{}).image||null; }
// ---------- demand ----------
const ac=JSON.parse(fs.readFileSync('data/autocomplete.json','utf8'));
const demand=new Map(); const cw={eg:1.0,sa:0.8,ae:0.6};
for(const [gl,qs] of Object.entries(ac)) for(const list of Object.values(qs)) list.forEach((sug,i)=>{ const m=parseModel(sug); if(m){ demand.set(m.key,(demand.get(m.key)||0)+ (12-i)*cw[gl]); } });
for(const d of devices.values()) d.demand=demand.get(d.model.key)||0;
// ---------- history ----------
let hist={}; try{hist=JSON.parse(fs.readFileSync('data/history.json','utf8'));}catch{}
for(const d of devices.values()){
  const h=hist[d.key]=hist[d.key]||{};
  for(const c of d.countries){ if(d.by[c][0].state==='stale') continue; const arr=h[c]=h[c]||[]; const p=d.by[c][0].price; const last=arr[arr.length-1]; if(last&&last[0]===today) last[1]=p; else arr.push([today,p]); }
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
const CSS = `@media(max-width:700px){.flt{position:static!important}}@media(max-width:640px){.brands{grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px}.brands a{padding:10px 6px!important}.brands a span{font-size:12px}.hero2 .stats{display:none}}.stl{color:#b45309;font-size:.82em}:root{--bg:#f6f7fb;--card:#fff;--ink:#14213d;--mut:#667085;--pri:#0b6e4f;--pri2:#e8f5ef;--line:#e5e7ee;--red:#c62828;--amb:#b45309}*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;font-family:"Segoe UI",Tahoma,"Noto Naskh Arabic","Noto Sans Arabic",system-ui,sans-serif;background:var(--bg);color:var(--ink);line-height:1.7;font-size:16px}a{color:var(--pri);text-decoration:none}a:hover{text-decoration:underline}td a,p a{text-decoration:underline}td a.btn,p a.btn,td a.so,p a.so{text-decoration:none}.w{max-width:1080px;margin:0 auto;padding:0 16px}header.top{background:#fff;border-bottom:1px solid var(--line);position:sticky;top:0;z-index:5}.top .w{display:flex;align-items:center;gap:14px;height:58px}.logo{font-weight:800;font-size:19px;color:var(--ink);white-space:nowrap}.logo b{color:var(--pri)}.sb{flex:1;position:relative}.sb input{width:100%;height:40px;border:1px solid var(--line);border-radius:10px;padding:0 14px;font:inherit;background:var(--bg)}.sr{position:absolute;top:44px;inset-inline:0;background:#fff;border:1px solid var(--line);border-radius:10px;box-shadow:0 8px 24px #0001;display:none;max-height:420px;overflow:auto;z-index:9}.sr a{display:flex;justify-content:space-between;gap:8px;padding:9px 14px;color:var(--ink);border-bottom:1px solid var(--line)}.sr a:hover{background:var(--pri2);text-decoration:none}.sr small{color:var(--mut)}nav.cr{font-size:14px;color:var(--mut);margin:14px 0 6px}nav.cr a{color:var(--mut)}h1{font-size:26px;line-height:1.4;margin:6px 0 10px}h2{font-size:20px;margin:26px 0 10px}.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px}.hero{padding:26px 0 8px}.hero p{color:var(--mut);margin:0 0 14px}.chips{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}.chips a{background:#fff;border:1px solid var(--line);border-radius:999px;padding:6px 14px;color:var(--ink);font-size:15px}.chips a:hover{background:var(--pri2);text-decoration:none}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px}.dc{display:flex;flex-direction:column;gap:6px;background:#fff;border:1px solid var(--line);border-radius:14px;padding:12px;color:var(--ink)}.dc:hover{border-color:var(--pri);text-decoration:none}.dc img{width:100%;height:130px;object-fit:contain}.dc .n{font-weight:700;font-size:15px;line-height:1.4}.dc .p{color:var(--pri);font-weight:800}.dc .s{color:var(--mut);font-size:13px}.badge{display:inline-block;background:#fdecea;color:var(--red);border-radius:6px;padding:1px 8px;font-size:13px;font-weight:700}.top3{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px}.best{border:2px solid var(--pri);background:var(--pri2);border-radius:14px;padding:14px}.best .l{color:var(--mut);font-size:14px}.best .pr{font-size:28px;font-weight:800;color:var(--pri);line-height:1.3}.btn{display:inline-block;background:var(--pri);color:#fff;border-radius:10px;padding:8px 18px;font-weight:700;margin-top:6px}.btn:hover{text-decoration:none;opacity:.92}.dev{display:grid;grid-template-columns:200px 1fr;gap:18px;align-items:start}.dev img{width:200px;height:240px;object-fit:contain;background:#fff;border-radius:12px;border:1px solid var(--line)}table{width:100%;border-collapse:collapse}th,td{padding:9px 10px;border-bottom:1px solid var(--line);text-align:start;font-size:15px}th{color:var(--mut);font-weight:600;background:#fafbfd}tr.lo td{background:var(--pri2);font-weight:700}.tabs{display:flex;gap:6px;margin-bottom:8px}.tabs button{font:inherit;border:1px solid var(--line);background:#fff;border-radius:8px;padding:5px 14px;cursor:pointer}.tabs button.on{background:var(--pri);color:#fff;border-color:var(--pri)}.ch{width:100%;height:auto}.note{color:var(--mut);font-size:13px}.sp td:first-child{color:var(--mut);width:38%}footer{margin:36px 0 24px;color:var(--mut);font-size:13px}footer .card{background:transparent}@media(max-width:640px){h1{font-size:21px}.dev{grid-template-columns:1fr}.dev img{width:100%;height:200px}.logo{font-size:16px}th,td{padding:8px 6px;font-size:14px}.best .pr{font-size:24px}}.gvb{background:#fff;border:1px solid var(--line);border-top:4px solid #0284c7;border-radius:14px;box-shadow:0 1px 3px #0f172a14;padding:16px;margin:14px 0}.gvb-top{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:8px;flex-wrap:wrap}.gvb-label{font-size:13px;font-weight:700;color:#0369a1;background:#e0f2fe;padding:4px 12px;border-radius:999px}.gvb-sum{margin:0 0 12px;font-size:15px;color:#334155}.gvb-actions{display:flex;gap:10px;flex-wrap:wrap}tr.lo td{background:#fffbeb;font-weight:700;box-shadow:inset 4px 0 0 #f59e0b}.gsb{display:none}@media(max-width:680px){.gsb{display:flex;position:fixed;bottom:0;inset-inline:0;z-index:20;background:#fff;border-top:1px solid var(--line);box-shadow:0 -4px 16px #0001;padding:10px 14px;align-items:center;gap:10px;justify-content:space-between}.gsb .n{font-weight:700;font-size:14px}.gsb .p{color:var(--pri);font-weight:800;font-size:13px}.gsb .b{background:var(--pri);color:#fff;border-radius:10px;padding:8px 16px;font-weight:700;white-space:nowrap}body.has-gsb{padding-bottom:64px}}.gsb .b:focus-visible,.btn:focus-visible,.gvb-actions a:focus-visible{outline:2px solid var(--pri);outline-offset:2px}`;
const SEARCHJS = `(function(){var i=document.getElementById('q'),r=document.getElementById('sr'),D=null,CC=(document.body.getAttribute('data-cc')||'');function n(s){return String(s).toLowerCase().replace(/[آأإ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[٠-٩]/g,function(d){return '٠١٢٣٤٥٦٧٨٩'.indexOf(d)}).replace(/\\s+/g,' ').trim()}function load(c){if(D)return c();fetch('/search-index.json').then(function(x){return x.json()}).then(function(j){D=j;c()})}i.addEventListener('input',function(){var q=n(i.value);if(q.length<2){r.style.display='none';return}load(function(){var t=q.split(' '),o=[];for(var k=0;k<D.length&&o.length<12;k++){var e=D[k],ok=true;for(var z=0;z<t.length;z++){if(e.k.indexOf(t[z])<0){ok=false;break}}if(ok&&CC&&e.cs&&e.cs.indexOf(CC)<0){ok=false}if(ok)o.push(e)}r.textContent='';if(o.length){o.forEach(function(e){var u=String(e.u||'');if(u.charAt(0)!=='/'||!/^[\\u0621-\\u064Aa-zA-Z0-9%/-]*$/.test(u.slice(1)))return;var a=document.createElement('a');a.href=CC?u+'?c='+CC:u;var s=document.createElement('span');s.textContent=String(e.t||'');var m=document.createElement('small');m.textContent=String((CC&&e.pr&&e.pr[CC])||e.p||'');a.appendChild(s);a.appendChild(m);r.appendChild(a)})}else{var a=document.createElement('a');var s=document.createElement('span');s.textContent='مفيش نتايج';a.appendChild(s);r.appendChild(a)}r.style.display='block'})});document.addEventListener('click',function(e){if(!r.contains(e.target)&&e.target!==i)r.style.display='none'})})();`;
const CALCJS = `(function(){var P=document.getElementById('cal-p');if(!P)return;var C=document.getElementById('cal-c'),M=document.getElementById('cal-m'),R=document.getElementById('cal-r');function f(x){return x.toLocaleString('en-US',{maximumFractionDigits:(Math.round(x*100)%100)?2:0})}function go(){var p=parseFloat(P.value)||0,sym=C.value;function set(id,v){document.getElementById(id).textContent=p>0?f(v)+' '+sym:'\u2014'}set('cal-t4',p/4);set('cal-b12',p/12);var m=parseInt(M.value,10)||1;var r=parseFloat(R.value)||0;var tot=p*(1+(r/100)*(m/12));set('cal-cm',tot/m);set('cal-ct',tot);document.getElementById('cal-mv').textContent=m;document.getElementById('cal-rv').textContent=r}P.addEventListener('input',go);C.addEventListener('change',go);M.addEventListener('input',go);R.addEventListener('input',go);go()})();`;
const TABSJS = `(function(){function pick(c,save){if(!c)return;if(save){try{localStorage.setItem('mc',c)}catch(e){}}var top3=document.querySelector('.top3');if(top3){var cards=top3.querySelectorAll('.best[data-cc]');cards.forEach(function(el){el.classList.remove('active-cc')});var target=top3.querySelector('.best[data-cc="'+c+'"]');if(target){target.classList.add('active-cc');top3.prepend(target);}}var btns=document.querySelectorAll('.tabs button');if(btns.length){var hasBtn=[].some.call(btns,function(b){return b.dataset.c===c});if(hasBtn){btns.forEach(function(x){x.classList.toggle('on',x.dataset.c===c)});document.querySelectorAll('div[data-c],table[data-c]').forEach(function(p){p.style.display=p.getAttribute('data-c')===c?'':'none'});}}var gvb=document.querySelector('.gvb[data-summaries]');if(gvb){try{var sm=JSON.parse(gvb.getAttribute('data-summaries')||'{}');var sumEl=gvb.querySelector('.gvb-sum');if(sm[c]){gvb.style.display='';if(sumEl)sumEl.textContent=sm[c];}}catch(e){}}var gsb=document.querySelector('.gsb[data-gsb]');if(gsb){try{var gm=JSON.parse(gsb.getAttribute('data-gsb')||'{}');var gp=gsb.querySelector('.p');if(gm[c]&&gp)gp.textContent=gm[c];}catch(e){}}}document.querySelectorAll('.tabs button').forEach(function(b){b.onclick=function(){pick(b.dataset.c,true)}});var qp=null;try{qp=new URLSearchParams(location.search).get('c')}catch(e){}var mc=null;try{mc=localStorage.getItem('mc')}catch(e){}var init=qp||mc;if(init&&/^(eg|sa|ae|kw)$/.test(init)){pick(init,!!qp);}})();`;
const GULF=[['اللي لازم تعرفه عن','ما يجب أن تعرفه عن'],['المتاجر اللي بنتابعها','المتاجر التي نتابعها'],['مفيش سعر محدث حاليا','لا يوجد سعر محدّث حاليًا'],['مفيش مصدر مواصفات كاملة للموديل ده لسه.','لا يوجد مصدر مواصفات كامل لهذا الموديل بعد.'],['شوف العرض في','عرض المنتج في'],['شوف على','شاهد في'],['بنسجل','نسجّل'],['هيظهر هنا بعد ما يتجمع 7 أيام على الأقل','سيظهر هنا بعد اكتمال 7 أيام على الأقل'],['الكلام ده محسوب من الأسعار اللي عندنا، مش رأي.','هذه المعلومات محسوبة من الأسعار المتوفرة لدينا وليست رأيًا.'],['متجر واحد بس بيعرضه حاليا','متجر واحد فقط يعرضه حاليًا'],['سعره أرخص من حوالي','سعره أقل من حوالي'],['مش مؤكد حاليا','غير مؤكد حاليًا'],['مش داخل في أقل سعر','غير داخل في أقل سعر'],['المتجر ده متوقف عن التحديث','هذا المتجر متوقف عن التحديث'],['الألوان ممكن تختلف','قد تختلف الألوان'],['وممكن نكسب عمولة من غير تكلفة عليك','وقد نحصل على عمولة دون أي تكلفة إضافية عليك'],['بدون سعر محدث عندنا، السعر والتوفر عند نون. اللون ممكن يختلف.','لا نملك سعرًا محدّثًا، والسعر والتوفر لدى نون. قد يختلف اللون.'],['الأسعار دي بتاريخ آخر تجميع مسجل ومكتوب تاريخها في الجدول. اتأكد','هذه الأسعار بتاريخ آخر تجميع مسجل وتاريخها مكتوب في الجدول. تأكد'],['مفيش حاليا متجر بنحدث منه الأسعار في','لا يوجد حاليا متجر نحدّث منه الأسعار في'],[' - والتاريخ مكتوب جنب كل سعر. اتأكد',' - والتاريخ مكتوب بجانب كل سعر. تأكد'],['مفيش سعر مسجل لسه','لا يوجد سعر مسجل بعد'],['متاجر تانية بتوفر الموديل (السعر والتوفر عند المتجر):','متاجر أخرى توفر الموديل (السعر والتوفر لدى المتجر):'],['سعات تانية من','سعات أخرى من'],['تانية','أخرى'],['بتتجمع أوتوماتيك من صفحات المتاجر نفسها وبتتحدث كل كام ساعة، وممكن تختلف عن سعر المتجر وقت ما تشتري. اتأكد من السعر النهائي','تُجمع تلقائيًا من صفحات المتاجر نفسها وتُحدَّث كل بضع ساعات، وقد تختلف عن سعر المتجر وقت الشراء. تأكد من السعر النهائي'],['بنكسب','نكسب'],['وده مش بيأثر على','وهذا لا يؤثر على'],['بنتابع السعر','نتابع السعر'],['قارن سعر','قارن سعر']];
function gulfify(html){ return html.split(/(<script[\s\S]*?<\/script>|<[^>]+>)/).map(p=>p.startsWith('<')?p:GULF.reduce((t,[a,b])=>t.split(a).join(b),p)).join(''); }
const aleph=h=>h.split(/(<script[\s\S]*?<\/script>|<title>[\s\S]*?<\/title>|<[^>]+>)/).map(t=>t.startsWith('<')?t:t.replace(/(^|[^ء-ي])ايفون/g,'$1آيفون')).join('');
function layout(o){ let h=layoutRaw(o); h=aleph(h); if(o.gulf) h=gulfify(h); return addCrumbLd(h,o.canonical); }
// BreadcrumbList JSON-LD derived from the visible <nav class="cr"> breadcrumb, so it always matches the page. Skipped when the page already carries one.
function addCrumbLd(h,canonical){ if(!canonical||h.indexOf('"@type":"BreadcrumbList"')>=0) return h; const m=h.match(/<nav class="cr">([\s\S]*?)<\/nav>/); if(!m) return h; const items=[]; for(const s of m[1].split('›')){ const a=s.match(/<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/); if(a){ items.push({name:a[2].replace(/<[^>]+>/g,'').trim(),item:a[1]==='/'?BASE+'/':urlOf(a[1])}); } else { const t=s.replace(/<[^>]+>/g,'').trim(); if(t) items.push({name:t,item:canonical}); } } if(items.length<2) return h; const ld={'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:items.map((x,i)=>({'@type':'ListItem',position:i+1,name:x.name,item:x.item}))}; return h.replace('</head>',`<script type="application/ld+json">${JSON.stringify(ld).replace(/</g,'\\u003c')}</script></head>`); }
const shortTitle=t=>{ if(t.length<=70) return t; t=t.replace(' النهاردة','').replace(' | مقارنة السعر والمواصفات',''); if(t.length<=70) return t; return t.replace(` | ${SITE}`,''); };
const GH='/'+slugAr('ادله الشراء')+'/';
const HDRN={sa:'السعودية',ae:'الامارات',kw:'الكويت'}; const HDRU=c=>c==='eg'?'/':'/'+slugAr(`اسعار الجوالات في ${HDRN[c]}`)+'/'; const HDRS={eg:'ج.م',sa:'ر.س',ae:'د.إ',kw:'د.ك'};
const CALC_URL='/'+slugAr('حاسبة تقسيط الجوالات')+'/';
const FIND_URL='/'+slugAr('رشح لي موبايل')+'/';
const NAVH=`<nav class="tn" aria-label="القائمة"><a href="/${slugAr('افضل الجوالات')}/">الفئات السعرية</a><a href="/${slugAr('مقارنه الموبايلات')}/">المقارنات</a><a href="${CALC_URL}">التقسيط والشراء</a><a href="${GH}">حسب الاستخدام</a><a class="cta" href="${FIND_URL}">رشّح لي موبايل</a></nav><div class="ctl"><div class="cur" role="group" aria-label="الدولة">${['eg','sa','ae','kw'].map(c=>`<a href="${HDRU(c)}" data-c="${c}">${HDRS[c]}</a>`).join('')}</div><button class="tg" id="tg" type="button" aria-label="تبديل الوضع الفاتح والداكن">◐</button></div>`;
function layoutRaw({title,desc,canonical,body,ld=[],js='',noindex=false,bodyClass='',alts=null,cc=''}){
  title=shortTitle(title);
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(desc)}">${canonical?`<link rel="canonical" href="${canonical}">`:''}${alts?alts.map(([h,u])=>`<link rel="alternate" hreflang="${h}" href="${u}">`).join(''):''}<meta name="robots" content="${noindex?'noindex,follow':'index,follow,max-image-preview:large'}"><meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">${canonical?`<meta property="og:url" content="${canonical}">`:''}<meta property="og:locale" content="ar_AR"><meta property="og:site_name" content="${SITE}"><meta property="og:image" content="${BASE}/og-image.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#0b6e4f"><link rel="icon" href="/favicon.ico" sizes="any"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Cairo:wght@600;700;800;900&family=Tajawal:wght@400;500;700;800&display=swap" rel="stylesheet"><style>${CSS}${CSS2}${CSS3}</style><script>${THEMEJS}</script>${ld.map(x=>`<script type="application/ld+json">${JSON.stringify(x).replace(/</g,'\\u003c')}</script>`).join('')}</head><body${bodyClass?` class="${bodyClass}"`:''}${cc?` data-cc="${cc}"`:''}><header class="top"><div class="w"><a class="logo" href="/"><i>📱</i><span><b>معلوماتي</b> موبايلات</span></a><div class="sb"><input id="q" type="search" placeholder="دور على موبايل... مثلا: ايفون 16 برو ماكس" autocomplete="off" aria-label="بحث"><div class="sr" id="sr"></div></div>${NAVH}</div></header><main class="w">${body}</main><footer class="w"><div class="card">الأسعار بتتجمع أوتوماتيك من صفحات المتاجر نفسها وبتتحدث كل كام ساعة، وممكن تختلف عن سعر المتجر وقت ما تشتري. اتأكد من السعر النهائي والضمان في صفحة المتجر قبل الشراء. آخر تجميع: ${fetchedAt.slice(0,16).replace('T',' ')} UTC.<br><a href="/${slugAr('طريقة جمع الاسعار')}/">طريقة جمع الأسعار ومصادرها</a> · <a href="/${slugAr('تواصل معنا')}/">تواصل معنا</a> · <a href="/${slugAr('من نحن')}/">من نحن</a> · <a href="/${slugAr('سياسة الخصوصية')}/">سياسة الخصوصية</a> · <a href="/${slugAr('شروط الاستخدام')}/">شروط الاستخدام</a><br><span class="disc">إفصاح: بعض الروابط في الموقع روابط إحالة (أمازون ونون). بصفتنا مشاركين في برنامج أمازون أسوشيتس وبرنامج نون للعمولة بنكسب عمولة من المشتريات المؤهلة، من غير أي تكلفة إضافية عليك. وده مش بيأثر على ترتيب الأسعار.</span><br><a href="/">الرئيسية</a> · <a href="${ALL_SLUG}">كل الموبايلات</a><div class="os" style="margin-top:10px;padding-top:10px;border-top:1px solid #ffffff22"><b>مواقعنا:</b> <a href="https://www.maelumatii.com/">سعر الذهب اليوم</a> · <a href="https://jobs.maelumatii.com/">وظائف الخليج</a> · <a href="https://tools.maelumatii.com/">أدوات الخليج</a> · <a href="https://qahwa.maelumatii.com/">دليل القهوة الخليجي</a> · <a href="https://www.mawaqitak.tech/">مواقيتك</a></div></div></footer><script>${SEARCHJS}${THEMEBODY}${js}</script></body></html>`;
}
const card = d => { const {c,o}=lowest(d); return `<a class="dc" href="${d.url}">${d.image?`<img src="${esc(d.image)}" alt="${esc('سعر '+devName(d))}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`:''}<span class="n">${esc(devName(d))}</span><span class="p">${fmt(o.price)+' '+CUR[c].sym}</span><span class="s">${o.state==='fresh'?'':(o.state==='stale'?'':'<b class="stl">'+STL[o.state]+'</b> · ')}${CUR[c].flag} ${esc(o.store)}${d.countries.filter(x=>d.by[x][0].state!=='stale').length>1?' · +'+(d.countries.filter(x=>d.by[x][0].state!=='stale').length-1)+' دولة':''}</span>${d.drop?`<span class="badge">انخفض ${d.drop.pct}%</span>`:''}</a>`; };

function chart(arr,c){
  const W=640,H=160,P=28;
  if(arr.length<2) return `<p class="note">بدأنا نتابع السعر النهاردة (${arr[0][1].toLocaleString('en-US')} ${CUR[c].sym}). الرسم البياني هيظهر بعد تحديث تاني للأسعار.</p>`;
  const vs=arr.map(a=>a[1]); const mn=Math.min(...vs), mx=Math.max(...vs); const span=(mx-mn)||1;
  const pts=arr.map((a,i)=>[P+i*(W-2*P)/(arr.length-1), H-P-(a[1]-mn)/span*(H-2*P)]);
  return `<svg class="ch" viewBox="0 0 ${W} ${H}" role="img" aria-label="تاريخ السعر"><polyline fill="none" stroke="#38bdf8" stroke-width="2.5" points="${pts.map(p=>p.map(x=>x.toFixed(1)).join(',')).join(' ')}"/>${pts.map(p=>`<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3" fill="#38bdf8"/>`).join('')}<text x="${W-4}" y="14" font-size="12" fill="#94a3b8" text-anchor="end">${fmt(mx)}</text><text x="${W-4}" y="${H-6}" font-size="12" fill="#94a3b8" text-anchor="end">${fmt(mn)}</text><text x="4" y="${H-6}" font-size="11" fill="#94a3b8">${arr[0][0]}</text><text x="${W/2}" y="${H-6}" font-size="11" fill="#94a3b8" text-anchor="middle">${arr[arr.length-1][0]}</text></svg>`;
}

fs.rmSync(OUT,{recursive:true,force:true}); fs.mkdirSync(OUT,{recursive:true});
const write=(p,html)=>{ const isDir=p.endsWith('/'); const f=path.join(OUT,decodeURIComponent(p)); fs.mkdirSync(isDir?f:path.dirname(f),{recursive:true}); fs.writeFileSync(isDir?path.join(f,'index.html'):f,html); };
const urls=[];

const byBrand={}; for(const d of list) (byBrand[d.model.brand]=byBrand[d.model.brand]||[]).push(d);
// ---------- design v2 ----------
const BCOL={apple:'#111827',samsung:'#1428a0',xiaomi:'#ff6900',oppo:'#1d8f4e',realme:'#e8b100',infinix:'#0a9d6a',honor:'#0a7be2',vivo:'#415fff',oneplus:'#e01a2e',tecno:'#0b5fff',google:'#4285f4'};
const bcol=k=>BCOL[k]||'#0b6e4f';
const badge=(k,sz=36)=>{const b=BRANDS[k]; const t=(b.en||k).slice(0,1).toUpperCase(); return `<span class="bl" style="--c:${bcol(k)};width:${sz}px;height:${sz}px;font-size:${Math.round(sz*0.46)}px" aria-hidden="true">${t}</span>`;};
const CSS2=`
:root{--bg:#020617;--pri:#38bdf8;--pri2:rgba(56,189,248,.12);--ink:#f1f5f9;--mut:#94a3b8;--line:rgba(255,255,255,.1);--shadow:0 1px 2px #00000060,0 10px 30px #00000070;--red:#f87171;--amb:#fbbf24}
::selection{background:#0ea5e9;color:#fff}.stl{color:#fbbf24}
body{background:var(--bg);font-family:"Tajawal","Cairo","Segoe UI",Tahoma,"Noto Sans Arabic",system-ui,sans-serif;color:var(--ink)}
h1,h2,h3,.sec h2,.logo{font-family:"Cairo","Tajawal","Segoe UI",sans-serif}
a{color:var(--pri)}
header.top{background:rgba(15,23,42,.92);backdrop-filter:blur(10px);border-bottom:1px solid rgba(255,255,255,.08);box-shadow:0 2px 14px #0008}
header.top .w{height:64px}
.logo{color:#fff;font-size:20px;display:flex;align-items:center;gap:8px}.logo b{color:#38bdf8}.logo i{display:inline-grid;place-items:center;width:36px;height:36px;border-radius:12px;background:linear-gradient(135deg,#0284c7,#0c4a6e);font-style:normal;font-size:19px;box-shadow:0 2px 8px #0006}
.sb input{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.14);height:42px;border-radius:12px;color:#fff}
.sb input::placeholder{color:#64748b}
.sr{background:#1e293b;border:1px solid rgba(255,255,255,.12);box-shadow:0 8px 24px #000a}
.sr a{color:var(--ink);border-bottom:1px solid rgba(255,255,255,.08)}.sr a:hover{background:rgba(255,255,255,.06)}.sr small{color:var(--mut)}
.tn{display:flex;gap:4px}.tn a{color:#cbd5e1;padding:8px 12px;border-radius:9px;font-size:14px;white-space:nowrap}.tn a:hover{background:rgba(255,255,255,.08);text-decoration:none;color:#fff}
.hero2{position:relative;overflow:hidden;background:linear-gradient(180deg,#0f172a 0%,#0c2438 60%,#082f49 100%);color:#fff;margin:0 -16px 8px;padding:38px 16px 34px;border-radius:0 0 26px 26px}
.hero2::before{content:"";position:absolute;inset:0;opacity:.18;pointer-events:none;background-image:radial-gradient(#38bdf8 1px,transparent 1px);background-size:28px 28px}
.hero2::after{content:"";position:absolute;top:-90px;inset-inline-start:-90px;width:280px;height:280px;background:rgba(14,165,233,.22);border-radius:50%;filter:blur(70px);pointer-events:none}
.hero2>*{position:relative;z-index:1}
.hero2 h1{font-size:32px;margin:0 0 8px;color:#fff;line-height:1.35;font-weight:900}.hero2 p{margin:0 0 18px;color:#cbd5e1;max-width:620px;font-size:17px}
.hs{display:flex;max-width:640px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.16);border-radius:14px;padding:5px;backdrop-filter:blur(6px)}
.hs input{flex:1;border:0;outline:0;font:inherit;font-size:17px;padding:10px 14px;background:none;color:#fff;min-width:0}.hs input::placeholder{color:#64748b}
.hs a{background:linear-gradient(135deg,#0284c7,#0ea5e9);color:#fff;border-radius:10px;padding:10px 22px;font-weight:700}.hs a:hover{text-decoration:none;opacity:.92}
.stats{display:flex;flex-wrap:wrap;gap:10px;margin-top:20px}.stats div{background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14);border-radius:12px;padding:8px 16px;font-size:14px;color:#cbd5e1}.stats b{display:block;font-size:22px;color:#7dd3fc;line-height:1.2}
.cc{display:flex;gap:8px;flex-wrap:wrap;margin:16px 0 0}.cc a{background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14);color:#fff;border-radius:999px;padding:6px 14px;font-size:14px}.cc a:hover{text-decoration:none;background:rgba(255,255,255,.16)}.cc a small{display:block;font-size:11px;opacity:.75;line-height:1.3}
.bl{display:inline-grid;place-items:center;border-radius:50%;background:var(--c);color:#fff;font-weight:800;font-family:Arial,sans-serif;flex:none}
.brands{display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:10px;margin:8px 0 4px}.brands a{background:rgba(255,255,255,.05);border:1px solid var(--line);border-radius:14px;padding:14px 8px;display:flex;flex-direction:column;align-items:center;gap:8px;color:var(--ink);font-weight:700;font-size:14px;transition:.15s}.brands a:hover{transform:translateY(-2px);text-decoration:none;border-color:var(--pri)}
.sec{display:flex;align-items:baseline;justify-content:space-between;margin:28px 0 12px}.sec h2{margin:0;font-size:22px}.sec a{font-size:14px}
.grid{grid-template-columns:repeat(auto-fill,minmax(228px,1fr));gap:14px}
.card{background:rgba(255,255,255,.05);border:1px solid var(--line);border-radius:16px;box-shadow:var(--shadow)}
.dc{position:relative;background:rgba(255,255,255,.05);border:1px solid var(--line);border-radius:18px;padding:14px;gap:8px;transition:.15s}.dc:hover{transform:translateY(-3px);border-color:var(--pri)}
.dc .im{background:linear-gradient(180deg,#f7f9fc,#e8edf5);border-radius:12px;height:158px;display:grid;place-items:center;overflow:hidden}.dc .im img{width:100%;height:150px;object-fit:contain;mix-blend-mode:multiply}
.dc .bt{display:flex;align-items:center;gap:8px}.dc .bt small{color:var(--mut);font-size:12px}
.dc .n{font-size:15px;font-weight:800}.dc .pr{display:flex;align-items:baseline;gap:6px}.dc .pr b{font-size:21px;color:#7dd3fc}.dc .pr small{color:var(--mut);font-size:12px}
.dc .sp{display:flex;gap:5px;flex-wrap:wrap}.dc .sp span{background:rgba(255,255,255,.08);border-radius:6px;padding:1px 8px;font-size:12px;color:#cbd5e1}
.dc .cp{display:flex;gap:6px;flex-wrap:wrap;font-size:12px;color:var(--mut);border-top:1px dashed var(--line);padding-top:8px}
.dc .badge{position:absolute;top:10px;inset-inline-start:10px;background:#dc2626;color:#fff;border-radius:999px;font-size:12px;padding:1px 10px}
th,td{border-bottom:1px solid rgba(255,255,255,.08)}th{background:rgba(255,255,255,.04)}
.chips a{background:rgba(255,255,255,.06);border:1px solid var(--line);color:var(--ink)}.chips a:hover{background:rgba(56,189,248,.15);text-decoration:none;border-color:var(--pri)}
.tabs button{background:rgba(255,255,255,.06);border:1px solid var(--line);color:var(--ink)}.tabs button.on{background:#0ea5e9;color:#fff;border-color:#0ea5e9}
.btn{background:linear-gradient(135deg,#0284c7,#0ea5e9);color:#fff;box-shadow:0 2px 10px #0284c755}
.best{border:2px solid #38bdf8;background:rgba(56,189,248,.1);border-radius:16px}.best.active-cc{border-color:#fde047;box-shadow:0 0 0 2px rgba(253,224,71,.25)}.best .l{color:var(--mut)}.best .pr{color:#7dd3fc}
.pf-box{background:linear-gradient(135deg,#0b1730,#0f2a4a);border:1px solid rgba(255,255,255,.12);border-radius:22px;padding:22px;margin:18px 0}.pf-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.pf-box label{font-size:13px;color:#cbd5e1;display:flex;flex-direction:column;gap:6px}.pf-box select,.pf-box input[type=number]{height:44px;border-radius:10px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.07);color:#fff;font:inherit;padding:0 10px}.pf-box select option{color:#0f172a}.pf-box input[type=range]{width:100%}.pf-rk{display:inline-flex;align-self:flex-start;background:rgba(56,189,248,.16);color:#7dd3fc;border:1px solid rgba(56,189,248,.32);border-radius:999px;font-size:12px;font-weight:700;padding:2px 10px}@media(max-width:700px){.pf-grid{grid-template-columns:1fr}}
.dev img{border-radius:16px}
.badge{background:rgba(220,38,38,.18);color:#fca5a5}
tr.lo td{background:rgba(251,191,36,.07);font-weight:700;box-shadow:inset 4px 0 0 #f59e0b}
.gvb{background:rgba(255,255,255,.05);border:1px solid var(--line);border-top:4px solid #0ea5e9;border-radius:14px;box-shadow:var(--shadow)}.gvb-label{color:#7dd3fc;background:rgba(14,165,233,.15)}.gvb-sum{color:#cbd5e1}
.gsb{background:rgba(15,23,42,.97);border-top:1px solid rgba(255,255,255,.1)}.gsb .p{color:#7dd3fc}.gsb .b{background:linear-gradient(135deg,#0284c7,#0ea5e9)}
.flt{position:sticky;top:64px;z-index:4;background:rgba(2,6,23,.88);backdrop-filter:blur(10px);border:1px solid var(--line);border-radius:14px;padding:10px;display:flex;gap:8px;flex-wrap:wrap;margin:10px 0 16px;box-shadow:var(--shadow)}
.flt select,.flt input{font:inherit;border:1px solid rgba(255,255,255,.15);border-radius:10px;padding:8px 10px;background:#0f172a;color:var(--ink);min-width:0;flex:1 1 130px}
.cf{font-style:normal;font-family:Arial,sans-serif;font-size:10px;font-weight:700;background:rgba(255,255,255,.12);color:#cbd5e1;border-radius:4px;padding:0 5px;margin-inline-end:3px;display:inline-block;line-height:16px}.cc .cf,.hero2 .cf{background:rgba(255,255,255,.2);color:#fff}
.vs{display:grid;grid-template-columns:1fr auto 1fr;gap:12px;align-items:center;margin:14px 0}.vd{background:rgba(255,255,255,.05);border:1px solid var(--line);border-radius:18px;padding:16px;text-align:center}.vd img{height:190px;max-width:100%;object-fit:contain;border-radius:12px}.vd h2{margin:8px 0 2px;font-size:19px}.vd p{margin:0 0 8px;color:var(--mut)}.vsb{background:linear-gradient(135deg,#0284c7,#0ea5e9);color:#fff;border-radius:50%;width:46px;height:46px;display:grid;place-items:center;font-weight:800;font-family:Arial}
.pc{display:grid;grid-template-columns:1fr 1fr;gap:12px}.pc h3,.card h3{font-size:16px;margin:4px 0 8px}.pc ul{margin:0;padding-inline-start:18px}
.so{display:flex;justify-content:space-between;padding:7px 10px;border-radius:8px;color:var(--ink);font-size:14px}.so.lo{background:rgba(56,189,248,.14)}.so:hover{background:rgba(255,255,255,.07);text-decoration:none}
.sc{margin-bottom:10px}.cmpt td:first-child{color:var(--mut);width:22%;white-space:nowrap}@media(max-width:700px){.vs{grid-template-columns:1fr 1fr}.vsb{display:none}.pc{grid-template-columns:1fr}.vd img{height:130px}.vd h2{font-size:15px}}
.rs{color:var(--mut);font-size:14px;margin:0 0 10px}
.trust{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px;margin:30px 0}.trust div{background:rgba(255,255,255,.05);border:1px solid var(--line);border-radius:14px;padding:14px 16px;font-size:14px;color:var(--mut)}.trust b{display:block;color:var(--ink);font-size:16px;margin-bottom:2px}
.sts{display:flex;gap:8px;flex-wrap:wrap;margin:6px 0}.sts span{background:rgba(255,255,255,.06);border:1px solid var(--line);border-radius:999px;padding:4px 14px;font-size:13px}
footer .card{background:rgba(255,255,255,.04);color:#94a3b8;border:1px solid var(--line);padding:22px}footer a{color:#7dd3fc}
.cc2{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px;margin:12px 0}.cc2>a,.cc2>.card{background:rgba(255,255,255,.05);border:1px solid var(--line);border-radius:14px;padding:14px 16px;text-decoration:none;color:var(--ink)}.cc2 b{font-size:17px}.cc2 p{margin:6px 0 0;color:var(--mut);font-size:14px}
.calin{display:flex;gap:14px;flex-wrap:wrap}.calin label{display:flex;flex-direction:column;gap:4px;font-weight:700;font-size:14px}.calin input,.calin select{font:inherit;padding:8px 12px;border:1px solid rgba(255,255,255,.15);border-radius:10px;background:#0f172a;color:var(--ink);min-width:180px}
.calg{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px;margin-top:12px}.calc .calv{font-size:26px;font-weight:800;color:#7dd3fc;margin:8px 0 2px}.calc h3{margin:6px 0 2px}.calc .call{display:inline-block;background:rgba(14,165,233,.15);color:#7dd3fc;border-radius:999px;padding:2px 10px;font-size:12px;font-weight:700}.calc input[type=range]{width:100%;margin:6px 0;accent-color:#38bdf8}
@media(max-width:700px){.tn{display:none}.hero2 h1{font-size:24px}.hero2 p{font-size:15px}.grid{grid-template-columns:repeat(2,1fr);gap:10px}.dc{padding:10px}.dc .im{height:120px}.dc .im img{height:112px}.dc .pr b{font-size:17px}.dc .n{font-size:13.5px}.flt{top:64px}.logo{font-size:17px}.hs a{padding:10px 14px}}p a:not(.btn),li a,td a:not(.btn),footer a,.note a{text-decoration:underline;text-underline-offset:2px}
`;
const cardV2 = d => { const {c,o}=lowest(d); const b=brandOf(d); const bk=d.model.brand;
  const pd=CORDER.map(x=>d.by[x]?`data-${x}="${d.by[x][0].price}"`:'').join(' ');
  const others=d.countries.filter(x=>x!==c&&d.by[x][0].state!=='stale').map(x=>`<span>${CUR[x].flag} ${fmt(d.by[x][0].price)} ${CUR[x].sym} · <small>${esc(d.by[x][0].store)}${d.by[x][0].fetchedAt?' · '+new Date(d.by[x][0].fetchedAt).toLocaleDateString('ar-EG-u-nu-latn',{day:'numeric',month:'numeric',timeZone:'Africa/Cairo'}):''}</small></span>`).join('');
  return `<a class="dc" href="${d.url}" data-b="${bk}" data-d="${Math.round(d.demand)}" ${pd}>${d.drop?`<span class="badge">↓ ${d.drop.pct}%</span>`:''}<div class="im">${d.image?`<img src="${esc(d.image)}" alt="${esc('سعر '+devName(d))}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`:badge(bk,64)}</div><div class="bt">${badge(bk,22)}<small>${esc(b.ar)}</small></div><span class="n">${esc(devName(d))}</span><div class="sp">${[d.ram?'رام '+d.ram+' جيجا':null,d.net5g?'شبكة 5G':null].filter(Boolean).map(x=>`<span>${esc(x)}</span>`).join('')}</div><div class="pr"><b>${fmt(o.price)+' '+CUR[c].sym}</b><small>${o.state==='fresh'?'':(o.state==='stale'?dlbl(o)+' · ':'<b class="stl">'+STL[o.state]+'</b> · ')}${CUR[c].flag} ${esc(o.store)}</small></div>${others?`<div class="cp">${others}</div>`:''}</a>`; };
const FILTERJS=`(function(){var g=document.getElementById('fg');if(!g)return;var cs=[].slice.call(g.children),C=document.getElementById('fc'),B=document.getElementById('fb'),M=document.getElementById('fm'),S=document.getElementById('fs'),R=document.getElementById('fr');function run(){var c=C.value,b=B.value,m=+M.value||0,s=S.value,v=[];cs.forEach(function(e){var p=c?+e.getAttribute('data-'+c):Math.min.apply(null,['eg','sa','ae','kw'].map(function(x){return +e.getAttribute('data-'+x)||1e12}));var ok=(!c||p)&&(!b||e.getAttribute('data-b')===b)&&(!m||p<=m);e.style.display=ok?'':'none';if(ok){e._p=p;v.push(e)}});v.sort(function(x,y){return s==='p'?x._p-y._p:s==='d'?y._p-x._p:(+y.getAttribute('data-d'))-(+x.getAttribute('data-d'))});v.forEach(function(e){g.appendChild(e)});R.textContent=v.length+' موبايل'}[C,B,S].forEach(function(e){e.onchange=run});M.oninput=run;var q=location.hash.match(/c=(\\w+)/);if(q){C.value=q[1]}run()})();`;
const filterBar=`<div class="flt"><select id="fc" aria-label="الدولة"><option value="">كل الدول</option>${CORDER.filter(c=>list.some(d=>d.by[c])).map(c=>`<option value="${c}">${CUR[c].name}</option>`).join('')}</select><select id="fb" aria-label="الماركة"><option value="">كل الماركات</option>${Object.keys(byBrand).map(k=>`<option value="${k}">${esc(BRANDS[k].ar)}</option>`).join('')}</select><input id="fm" type="number" inputmode="numeric" placeholder="أقصى سعر (بعملة الدولة)" aria-label="أقصى سعر"><select id="fs" aria-label="الترتيب"><option value="">الأكثر بحثا</option><option value="p">الأرخص أولا</option><option value="d">الأغلى أولا</option></select></div><p class="rs" id="fr"></p>`;

const dedupeSpecs=(base,full)=>{ const fl=new Set(full.map(r=>r[0])); const out=[]; for(const r of base){ if(fl.has(r[0])) continue; if(r[0]==='شبكة الجيل الخامس'&&(fl.has('الشبكة'))) continue; out.push(r); } const seen=new Set(); return out.concat(full).filter(r=>{ const k=r[0]; if(seen.has(k)) return false; seen.add(k); return true; }); };
const FR=(d,c)=>(d.by[c]||[]).filter(o=>o.state==='fresh');
function needBlock(d,nm,b){
  const pts=[];
  const cs=d.countries.filter(c=>FR(d,c).length);
  for(const c of cs){const arr=FR(d,c);const lo=arr[0],hi=arr[arr.length-1];
    pts.push(`أقل سعر في ${CUR[c].name} هو ${fmt(lo.price)} ${CUR[c].sym} من ${esc(lo.store)}`+(arr.length>1&&hi.price>lo.price?` وأغلى عرض ${fmt(hi.price)} ${CUR[c].sym} من ${esc(hi.store)}، بفرق ${Math.round((hi.price-lo.price)/hi.price*100)}%.`:'، ومتجر واحد بس بيعرضه حاليا.'));}
  const c0=cs[0];
  if(!c0) pts.push('مفيش سعر مسجل لسه للموديل ده في المتاجر اللي بنتابعها، فمبنحسبش مقارنات سعر له.');
  if(c0){const mine=FR(d,c0)[0].price; const same=list.filter(x=>x.model.brand===d.model.brand&&x.key!==d.key&&x.model.key!==d.model.key); const sim=same.filter(x=>FR(x,c0).length&&Math.abs(FR(x,c0)[0].price-mine)/mine<=0.15);
    if(sim.length)pts.push(`موبايلات ${esc(b.ar)} قريبة في السعر (±15%) في ${CUR[c0].name}: ${sim.slice(0,3).map(x=>`<a href="${x.url}">${esc(devName(x))}</a>`).join('، ')}`);
    const all=list.filter(x=>FR(x,c0).length).map(x=>FR(x,c0)[0].price).sort((a,b)=>a-b); const rank=all.filter(p=>p<=mine).length; { const pc=rank/all.length; pts.push(pc<=0.25?`ده من أقل أسعار الموبايلات اللي عندنا لها سعر محدث في ${CUR[c0].name}`:pc>=0.75?`ده من أعلى أسعار الموبايلات اللي عندنا لها سعر محدث في ${CUR[c0].name}`:`سعره في منتصف أسعار الموبايلات اللي عندنا لها سعر محدث في ${CUR[c0].name}`); }}
  const faq=c0?[[`كام سعر ${nm}؟`,`أقل سعر لـ${nm} حاليا ${fmt(FR(d,c0)[0].price)} ${CUR[c0].sym} في ${CUR[c0].name} من ${FR(d,c0)[0].store}.`]]:[];
  return `<h2>اللي لازم تعرفه عن ${esc(nm)}</h2><div class="card"><ul>${pts.map(p=>`<li>${p}</li>`).join('')}</ul><p class="note">الكلام ده محسوب من الأسعار اللي عندنا، مش رأي.</p></div>`+(faq.length?`<script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@type':'FAQPage',mainEntity:faq.map(([q,a])=>({'@type':'Question',name:q,acceptedAnswer:{'@type':'Answer',text:a}}))})}</script>`:'');
}
import {loadSpecs,rows as specRows} from './lib/specnorm.mjs';
const NSP=loadSpecs();
let RS={}; try{RS=JSON.parse(fs.readFileSync('data/specsraya.json','utf8'));}catch{}
const RKEEP=[['نوع الشاشة','نوع الشاشة'],['حجم شاشة الموبايل','حجم الشاشة'],['دقة الشاشة','دقة الشاشة'],['معالج الموبيل','المعالج'],['نواة المعالج','نوى المعالج'],['اصدار نظام التشغيل','نظام التشغيل'],['سعة ذاكرة الرام','الرام'],['الكاميرا  الامامية','الكاميرا الأمامية'],['الكاميرا الامامية','الكاميرا الأمامية'],['الكاميرا الخلفية','الكاميرا الخلفية'],['سعة البطارية','البطارية'],['وزن الموبيل','الوزن'],['شريحة اتصال','الشرائح'],['شبكة الموبايل','الشبكة'],['واي فاي','واي فاي'],['بلوتوث','بلوتوث']];
const camFmt=(l,v)=>{ if(!/الكاميرا/.test(l)) return v; const ns=[...v.matchAll(/(\d+(?:\.\d+)?)\s*ميجا\s*بكسل/g)].map(m=>m[1]); if(!ns.length||ns.length!==(v.match(/ميجا\s*بكسل/g)||[]).length) return v; if(ns.length===1) return ns[0]+' ميجابكسل'; if(ns.every(n=>n===ns[0])) return ns.length+' كاميرات '+ns[0]+' ميجابكسل لكل منها'; return ns.join(' + ')+' ميجابكسل'; };
const rayaRows=k=>{ const e=RS[k]; if(!e) return []; const R=[]; for(const [a,l] of RKEEP){ const p=e.pairs.find(x=>x[0].replace(/\s+/g,' ').startsWith(a.replace(/\s+/g,' '))); if(p&&p[1]&&!R.some(r=>r[0]===l)) R.push([l,camFmt(l,p[1].replace(/\bاصدار\b/,'')).slice(0,160)]); } return R; };
const SUPP=['الشحن السريع','الأبعاد','تاريخ الإصدار'];
// ---------- device pages ----------
for(const d of list){
  const b=brandOf(d); const nm=devName(d);
  const liveC=d.countries.filter(c=>d.by[c][0].state!=='stale'); const cnames=(liveC.length?liveC:d.countries).map(c=>CUR[c].name).join(' و');
  const {c:lc,o:lo}=lowest(d);
  const title=`سعر ${nm.replace(/ايفون/g,'آيفون')} في ${cnames} النهاردة | ${SITE}`;
  const desc=`سعر ${nm.replace(/ايفون/g,'آيفون')} في ${cnames}: ${lo.state==='fresh'?'أقل سعر':'آخر سعر معروف'} ${fmt(lo.price)} ${CUR[lc].sym} من ${lo.store}. قارن الأسعار بين المتاجر وشوف تاريخ السعر والمواصفات.`;
  const others=list.filter(x=>x.model.key===d.model.key&&x.key!==d.key);
  const rel=list.filter(x=>x.model.brand===d.model.brand&&x.model.key!==d.model.key).slice(0,8);
  const best=d.countries.map(c=>{const o=d.by[c][0]; const staleNote=o.state==='fresh'?'':'مسجل '+dlbl(o); return `<div class="best" data-cc="${c}"${o.state==='stale'?' style="border-color:var(--line);background:rgba(255,255,255,.04)"':''}><div class="l">${CUR[c].flag} ${o.state==='fresh'?'أقل سعر بين المتاجر اللي بنتابعها':'آخر سعر مسجل'} في ${CUR[c].name}</div><div class="pr">${fmt(o.price)} ${CUR[c].sym}</div><div>من <b>${esc(o.store)}</b>${staleNote?` <span class="note">(${staleNote})</span>`:''}</div><a class="btn" href="${esc(o.url)}" target="_blank" rel="nofollow sponsored noopener">شوف العرض في ${esc(o.store)}</a></div>`;}).join('');
  const stc=d.countries.filter(c=>d.by[c][0].state==='stale'); const stl2=d.countries.flatMap(c=>d.by[c].filter(o=>o.state==='stale').slice(0,1)).map(o=>[o,d.countries.find(c=>d.by[c].includes(o))]); const staleRow=stl2.length?`<p class="note" style="margin:10px 0;font-size:.85em">متاجر تانية بتوفر الموديل (السعر والتوفر عند المتجر): ${stl2.map(([o,c])=>`<a href="${esc(o.url)}" target="_blank" rel="nofollow sponsored noopener">${esc(o.store)} ${CUR[c].name}</a>`).join(' · ')}</p>`:'';
  const noonL=NOON[d.key]; const ext=extBtns(d); const noonBlock=ext.length?`<div class="card" style="margin-top:12px"><b>شوف السعر بنفسك على:</b> <span class="note">(مش بنقرا أسعارهم حاليا، السعر والتوفر عند المتجر. اللون ممكن يختلف.)</span><div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">${ext.join('')}</div></div>`:'';
  const firstTab=liveC[0]||d.countries[0];
  const tbl=c=>`<table data-c="${c}"${c!==firstTab?' style="display:none"':''}><caption style="text-align:right;font-weight:700;padding:4px 0">الأسعار في ${CUR[c].name}</caption><thead><tr><th>المتجر</th><th>السعر</th><th>الرابط</th></tr></thead><tbody>${d.by[c].map((o,i)=>`<tr${i===0&&o.state==='fresh'?' class="lo"':''}${o.state==='stale'?' style="opacity:.82"':''}><td>${esc(o.store)}${/pre-order/i.test(o.url)?' <b class="stl">طلب مسبق</b>':''}${o.state==='recheck'?' <b class="stl">'+STL.recheck+'</b>':''}${o.state==='stale'?' <span class="note">(مسجل)</span>':''}<br><span class="note">بتاريخ ${new Date(o.fetchedAt||fetchedAt).toLocaleDateString('ar-EG-u-nu-latn',{day:'numeric',month:'long',timeZone:'Africa/Cairo'})}</span></td><td>${fmt(o.price)+' '+CUR[c].sym}${o.state!=='stale'&&o.oldPrice&&o.oldPrice>o.price?` <small class="note"><s>${fmt(o.oldPrice)}</s></small>`:''}</td><td><a href="${esc(o.url)}" target="_blank" rel="nofollow sponsored noopener">افتح</a></td></tr>`).join('')}</tbody></table>`;
  const HC=d.countries.filter(c=>(d.hist[c]||[]).length>=2&&(d.by[c]||[])[0].state!=='stale'); const HN=Math.max(0,...HC.map(c=>d.hist[c].length)); const H1=!HC.length&&d.countries.some(c=>(d.hist[c]||[]).length===1&&d.by[c][0].state!=='stale')?d.countries.find(c=>(d.hist[c]||[]).length===1&&d.by[c][0].state!=='stale'):null;
  const chs=c=>`<div data-c="${c}"${c!==HC[0]?' style="display:none"':''}>${chart(d.hist[c],c)}</div>`;
  const tabs=d.countries.length>1?`<div class="tabs">${d.countries.map(c=>`<button data-c="${c}" class="${c===firstTab?'on':''}">${CUR[c].flag} ${CUR[c].name}</button>`).join('')}</div>`:'';
  const specs=[['الماركة',b.ar+' ('+b.en+')'],['الموديل',d.model.nameEn],['سعة التخزين',stLabel(d.storage)],d.ram?['الرام',d.ram+' جيجا']:null,d.net5g?['شبكة الجيل الخامس','5G مدعومة']:null,(d.sim.dual?['الشرائح','شريحتين']:d.sim.esim?['الشرائح','شريحة + eSIM']:null)].filter(Boolean);
  const NS=NSP[d.model.key]; const RR=rayaRows(d.model.key); const FULL=RR.length?RR.concat(specRows(NS).filter(r=>SUPP.includes(r[0]))):specRows(NS); if(RR.length&&NS){NS.sources=NS.sources.filter(x=>!/rayashop/.test(x.url)); NS.sources.unshift({url:RS[d.model.key].source,name:'راية شوب'});} const NSX=NS||(RR.length?{sources:[{url:RS[d.model.key].source,name:'راية شوب'}]}:null); const MISSING=['الشاشة','المعالج','البطارية','الكاميرا الخلفية الرئيسية','الشحن السريع','نظام التشغيل','الوزن','الأبعاد','تاريخ الإصدار'].filter(k=>!FULL.some(r=>r[0]===k));
  const NEED=needBlock(d,nm,b);
  const loDate=new Date(lo.fetchedAt||fetchedAt).toLocaleDateString('ar-EG-u-nu-latn',{day:'numeric',month:'long',timeZone:'Africa/Cairo'});
  const frN=d.best.filter(o=>o.state==='fresh').length;
  const ccSummaries={}; const gsbMap={};
  for(const c of d.countries){ const oc=d.by[c][0]; const cfr=d.by[c].filter(x=>x.state==='fresh').length; ccSummaries[c]=oc.state==='fresh'?`أقل سعر محدث لـ${nm} في ${CUR[c].name} هو ${fmt(oc.price)} ${CUR[c].sym} من ${oc.store}${cfr>1?` (${cfr} عروض متاحة للمقارنة)`:''}. السعر النهائي والتوفر بيتأكدوا في صفحة المتجر قبل الشراء.`:`آخر سعر مسجل لـ${nm} في ${CUR[c].name} هو ${fmt(oc.price)} ${CUR[c].sym} من ${oc.store} (${dlbl(oc)}). تأكد من السعر الحالي في صفحة المتجر.`; gsbMap[c]=(oc.state==='fresh'?'أقل سعر محدث: ':'سعر مسجل: ')+`${fmt(oc.price)} ${CUR[c].sym} · ${oc.store}`; }
  const GVB=`<div class="gvb" data-summaries="${esc(JSON.stringify(ccSummaries))}"><div class="gvb-top"><span class="gvb-label">خلاصة سريعة</span><span class="note">الأسعار محدثة ${loDate}</span></div><p class="gvb-sum">${esc(ccSummaries[lc])}</p><div class="gvb-actions"><a class="btn" href="#prices">قارن الأسعار في المتاجر</a></div></div>`;
  const GSB=`<div class="gsb" data-gsb="${esc(JSON.stringify(gsbMap))}"><div><div class="n">${esc(nm)}</div><div class="p">${esc(gsbMap[lc])}</div></div><a class="b" href="#prices">شوف الأسعار</a></div>`;
  const freshPrimary=d.best.filter(o=>o.state==='fresh'&&o.currency===CUR[lc].code);
  const freshAll=d.best.filter(o=>o.state==='fresh');
  const toOfferLd=o=>({'@type':'Offer',url:o.url,priceCurrency:o.currency,price:o.price,itemCondition:'https://schema.org/NewCondition',seller:{'@type':'Organization',name:o.store}});
  const offersLd=freshPrimary.length>=2?{'@type':'AggregateOffer',lowPrice:Math.min(...freshPrimary.map(o=>o.price)),highPrice:Math.max(...freshPrimary.map(o=>o.price)),priceCurrency:CUR[lc].code,offerCount:freshPrimary.length,offers:freshPrimary.map(toOfferLd)}:(freshAll.length===1?toOfferLd(freshAll[0]):freshAll.map(toOfferLd));
  const ld=[{'@context':'https://schema.org','@type':'Product',name:`${d.model.nameEn} ${d.storage}GB`,description:desc,brand:{'@type':'Brand',name:b.en},...(d.image?{image:d.image}:{}),offers:offersLd},
    {'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',position:1,name:'الرئيسية',item:BASE+'/'},{'@type':'ListItem',position:2,name:`سعر موبايلات ${b.ar}`,item:urlOf(brandSlug(b))},{'@type':'ListItem',position:3,name:nm,item:urlOf(d.url)}]}];
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › <a href="${brandSlug(b)}">سعر موبايلات ${esc(b.ar)}</a> › ${esc(nm)}</nav><div class="dev">${d.image?`<img src="${esc(d.image)}" alt="${esc('سعر '+nm)}" decoding="async" referrerpolicy="no-referrer">`:'<div></div>'}<div><h1>سعر ${esc(nm)} في ${cnames}</h1>${GVB}${d.drop?`<p><span class="badge">انخفض ${d.drop.pct}% في ${CUR[d.drop.c].name}: كان ${fmt(d.drop.prev)} وبقى ${fmt(d.drop.cur)} ${CUR[d.drop.c].sym}</span></p>`:''}<div class="top3">${best}</div>${d.best.some(o=>o.storeId==='amazon')||ext.length?'<p class="note">إفصاح: روابط أمازون ونون روابط إحالة وممكن نكسب عمولة من غير تكلفة عليك.</p>':''}${staleRow}${noonBlock}</div></div>${d.countries.length?`<h2 id="prices">الأسعار في المتاجر</h2><div class="card">${tabs}${d.countries.map(tbl).join('')}<p class="note">السعر المعروض هو أقل سعر لنفس الموديل والسعة في كل متجر وقت التجميع. الألوان ممكن تختلف.</p></div>`:''}${H1?`<p class="note">بدأنا نسجل تاريخ السعر في ${d.hist[H1][0][0]} (${fmt(d.hist[H1][0][1])} ${CUR[H1].sym}). الرسم بيظهر من تاني يوم تسجيل.</p>`:''}${HC.length?`<h2>تاريخ السعر</h2><div class="card">${HC.length>1?tabs:''}${HC.map(chs).join('')}${HN<7?`<p class="note">الرسم مبني على ${HN==2?"يومين":HN+" أيام"} تسجيل بس، لسه بنجمع البيانات وهيكمل مع الوقت.</p>`:''}<p class="note">${HC.map(c=>{const a=(d.hist[c]||[]).slice(-30);const m=a.reduce((x,y)=>y[1]<x[1]?y:x);return `أقل سعر مسجل في آخر ${a.length} يوم في ${CUR[c].name}: ${fmt(m[1])} ${CUR[c].sym} (${m[0]})`}).join(' · ')}</p></div>`:''}<h2>المواصفات</h2><div class="card"><table class="sp"><tbody>${dedupeSpecs(specs,FULL).map(([k,v])=>`<tr><td>${k}</td><td>${esc(v)}</td></tr>`).join('')}</tbody></table><p class="note">${NSX&&NSX.sources.length?'مصدر المواصفات: '+NSX.sources.map(x=>`<a href="${esc(x.url)}" rel="nofollow noopener" target="_blank">${x.name}</a>`).join('، ')+'.':'مفيش مصدر مواصفات كاملة للموديل ده لسه.'}</p></div>${NEED}${others.length?`<h2>سعات تانية من ${esc(d.model.nameAr)}</h2><div class="grid">${others.map(cardV2).join('')}</div>`:''}${rel.length?`<h2>موبايلات ${esc(b.ar)} تانية</h2><div class="grid">${rel.map(cardV2).join('')}</div>`:''}${GSB}`;
  const allStale=d.best.every(o=>o.state==='stale'); d.allStale=allStale;
  write(d.url,layout({title,desc,canonical:urlOf(d.url),body,ld,js:TABSJS,noindex:allStale,gulf:!d.countries.includes('eg'),bodyClass:GSB?'has-gsb':''}));
  if(!allStale) urls.push({u:d.url,p:0.8,lm:new Date(Math.max(...d.offers.filter(o=>o.state==='fresh'||o.state==='recheck').map(o=>new Date(o.fetchedAt).getTime()))).toISOString().replace(/\.\d+Z$/,'+00:00')});
}
const STAT={}; for(const o of [...devices.values()].flatMap(d=>d.offers)){ const k=o.storeId+'_'+o.country; const e=STAT[k]=STAT[k]||{store:o.store,c:o.country,last:'',n:0}; if(o.fetchedAt>e.last) e.last=o.fetchedAt; e.n++; }
const statRows=Object.values(STAT).map(e=>`<tr><td>${esc(e.store)}</td><td>${CUR[e.c].name}</td><td>${new Date(e.last).toLocaleDateString('ar-EG-u-nu-latn',{day:'numeric',month:'long',year:'numeric',timeZone:'Africa/Cairo'})}</td><td>${e.n}</td><td>${e.store==='أمازون'?'محفوظ':'بيتحدث'}</td></tr>`).join('');
const EMAILJS=`document.querySelectorAll('.em').forEach(function(e){var a=e.getAttribute('data-u')+String.fromCharCode(64)+e.getAttribute('data-d');e.innerHTML='<a href="mailto:'+a+'">'+a+'</a>'});`;
const emailSpan='<span class="em" data-u="zza570310" data-d="gmail.com">zza570310 [at] gmail [dot] com</span>';
// ---------- methodology page ----------
{ const u='/'+slugAr('طريقة جمع الاسعار')+'/';
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › طريقة جمع الأسعار</nav><h1>طريقة جمع الأسعار ومصادرها</h1><div class="card"><h2>من فين بنجيب الأسعار؟</h2><p>بنقرا السعر المعروض في صفحات المتاجر نفسها. المتاجر اللي بنقرا منها حاليا: جوميا مصر وراية شوب (مصر). بنلتزم بملف robots.txt لكل متجر، وبنطلب الصفحات ببطء وبتعريف واضح، ومبنتخطاش أي حماية.</p><h2>كل قد إيه بنحدّث؟</h2><p>مرتين في اليوم تقريبا. السعر اللي عمره أقل من 36 ساعة بيتحسب محدّث. من 36 ساعة لـ7 أيام بنكتب عليه "يحتاج إعادة تأكيد". أكتر من 7 أيام مبنعتبروش سعر حالي ومبندخلوش في حساب أقل سعر، وبنفضل كاتبين تاريخ آخر تجميع جنبه.</p><h2>آخر تحديث ناجح لكل متجر</h2><table><thead><tr><th>المتجر</th><th>الدولة</th><th>آخر تحديث ناجح</th><th>عدد العروض</th><th>الحالة</th></tr></thead><tbody>${statRows}</tbody></table><h2>إيه حدود التغطية؟</h2><p>"أقل سعر" معناها أقل سعر بين المتاجر اللي بنتابعها بس، مش كل المتاجر. السعودية والإمارات مفيهمش حاليا متاجر بنحدّثها، والكويت عندنا متجر واحد بس (اكسايت) بعدد موديلات قليل، فالصفحات اللي ملهاش سعر محدّث بتتعرض من غير سعر. أسعار أمازون محفوظة من آخر تجميع لينا من صفحاتهم، وتاريخ التجميع مكتوب جنب كل سعر.</p><h2>المواصفات</h2><p>بتتجمع من صفحات المنتجات في المتاجر، وتحت كل جدول مواصفات رابط المصدر. أي خانة مفيش مصدر ليها بنخفيها بدل ما نخمّن.</p><h2>الروابط والعمولة</h2><p>بعض الروابط (أمازون ونون) روابط إحالة، بنكسب منها عمولة من غير أي تكلفة عليك، وده مبيأثرش على ترتيب الأسعار.</p><h2>لو لقيت سعر غلط</h2><p>السعر النهائي والتوفر والضمان بتتأكد منهم في صفحة المتجر قبل الشراء. لو لقيت سعر أو معلومة غلط ابعتلنا على ${emailSpan} وهنصلحها. <a href="/${slugAr('تواصل معنا')}/">صفحة التواصل</a>.</p></div>`;
  write(u,layout({title:`طريقة جمع الأسعار ومصادرها | ${SITE}`,desc:'إزاي بنجمع أسعار الموبايلات، من أي متاجر، كل قد إيه بنحدّث، وإيه حدود التغطية.',canonical:urlOf(u),body,js:EMAILJS}));
  urls.push({u,p:0.4}); }
{ const u='/'+slugAr('تواصل معنا')+'/';
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › تواصل معنا</nav><h1>تواصل معنا</h1><div class="card"><p>لو لقيت سعر أو معلومة غلط، أو عايز تضيف متجر، أو عندك ملاحظة على الموقع، ابعتلنا على الإيميل ده:</p><p><b>${emailSpan}</b></p><p>اكتب رابط الصفحة واللي عايز تصححه. وللتفاصيل عن مصادر الأسعار شوف <a href="/${slugAr('طريقة جمع الاسعار')}/">طريقة جمع الأسعار</a>.</p></div>`;
  write(u,layout({title:`تواصل معنا | ${SITE}`,desc:'تواصل معنا لتصحيح سعر أو معلومة أو اقتراح متجر جديد.',canonical:urlOf(u),body,js:EMAILJS}));
  urls.push({u,p:0.3}); }
// ---------- privacy, about, 404 ----------
{ const u='/'+slugAr('سياسة الخصوصية')+'/';
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › سياسة الخصوصية والكوكيز</nav><h1>سياسة الخصوصية والكوكيز</h1><p class="note">آخر تحديث: 29 نوفمبر 2026</p><div class="card"><h2>الخلاصة</h2><p>الموقع ده مفيهوش حسابات ولا تسجيل دخول، ومبنطلبش منك أي بيانات شخصية علشان تتصفح الأسعار. ومفيش على الموقع إعلانات ولا أدوات تحليل زوار حاليا.</p><h2>إيه اللي بيتخزن عندك؟</h2><p>الموقع نفسه مبيضعش كوكيز ولا بيخزن بيانات في متصفحك. البحث والفلاتر بتشتغل جوه صفحتك ومبتتبعتش لأي سيرفر.</p><h2>الاستضافة</h2><p>الموقع متاح على خدمة Cloudflare Pages. أي خدمة استضافة بتسجل بيانات تقنية عادية زي عنوان الـIP ونوع المتصفح والصفحة المطلوبة، لأغراض الأمان وتشغيل الموقع. بنطبق في ده سياسة Cloudflare.</p><h2>صور المنتجات</h2><p>صور الموبايلات بتتحمل مباشرة من سيرفرات المتاجر (زي جوميا وأمازون). وده معناه إن المتجر ممكن يشوف عنوان الـIP بتاعك وقت تحميل الصورة.</p><h2>روابط المتاجر والعمولة</h2><p>بعض الروابط (أمازون ونون) روابط إحالة. لما تدوس عليها وتروح للمتجر، المتجر بيتحكم في الكوكيز والبيانات اللي بيجمعها وفق سياسته، ومعلوماتي مش بتشوفها. الإحالة ممكن تجيبلنا عمولة من غير تكلفة عليك، وده مش بيأثر على ترتيب الأسعار.</p><h2>أطراف ثالثة والإعلانات</h2><p>لا نعرض حاليا إعلانات ولا نستخدم أدوات تتبع من أطراف ثالثة. لو ضفنا إعلانات أو أدوات تحليل في المستقبل، هنحدّث الصفحة دي بأسماء الجهات والكوكيز المستخدمة وطريقة رفضها قبل التفعيل.</p><h2>مصدر الأسعار</h2><p>الأسعار والمواصفات بتتجمع من صفحات المتاجر العامة، وده بيانات عن المنتجات مش عن المستخدمين.</p><h2>تواصل</h2><p>لأي سؤال عن الخصوصية: <a href="/${slugAr('تواصل معنا')}/">تواصل معنا</a>.</p></div>`;
  write(u,layout({title:`سياسة الخصوصية والكوكيز | ${SITE}`,desc:'سياسة الخصوصية والكوكيز في معلوماتي موبايلات: إيه البيانات اللي بتتجمع، والاستضافة، وروابط المتاجر.',canonical:urlOf(u),body}));
  urls.push({u,p:0.2}); }
{ const u='/'+slugAr('من نحن')+'/';
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › من نحن</nav><h1>عن معلوماتي موبايلات</h1><div class="card"><p>معلوماتي موبايلات موقع بيجمع أسعار الموبايلات من المتاجر وبيقارنها، علشان تعرف أقل سعر بين المتاجر اللي بنتابعها قبل ما تشتري. الموقع جزء من مواقع معلوماتي.</p><p>الأسعار بتتقرا أوتوماتيك من صفحات المتاجر نفسها مرتين في اليوم، وبنكتب تاريخ آخر تجميع على كل سعر.</p><p>التغطية دلوقتي: مصر (جوميا وراية شوب) وعدد محدود من موديلات الكويت (اكسايت). التفاصيل في <a href="/${slugAr('طريقة جمع الاسعار')}/">طريقة جمع الأسعار</a>.</p><p>الموقع بيكسب عمولة من بعض روابط المتاجر (أمازون ونون) من غير تكلفة عليك، وده مش بيأثر على ترتيب الأسعار. لتصحيح أي معلومة: <a href="/${slugAr('تواصل معنا')}/">تواصل معنا</a>.</p></div>`;
  write(u,layout({title:`من نحن | ${SITE}`,desc:'تعرف على معلوماتي موبايلات: موقع مقارنة أسعار الموبايلات من المتاجر، وإزاي بنجمع الأسعار.',canonical:urlOf(u),body}));
  urls.push({u,p:0.2}); }
{ const u='/'+slugAr('شروط الاستخدام')+'/';
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › شروط الاستخدام</nav><h1>شروط الاستخدام</h1><p class="note">آخر تحديث: 1 ديسمبر 2026</p><div class="card"><h2>طبيعة الموقع</h2><p>معلوماتي موبايلات موقع لمقارنة أسعار الموبايلات ومواصفاتها من المتاجر. المعلومات المعروضة للاسترشاد قبل الشراء، ومش عرض بيع ولا فاتورة منا؛ إحنا منبيعش أي منتجات.</p><h2>الأسعار والمعلومات</h2><p>الأسعار بتتجمع أوتوماتيك من صفحات المتاجر وممكن تتغير في أي وقت. السعر النهائي والتوفر والضمان والشحن بيتأكدوا في صفحة المتجر قبل الشراء، وأي عملية شراء بتتم بينك وبين المتجر مباشرة وإحنا مش طرف فيها. بنحاول ندقق في البيانات، لكن منضمنش خلو الموقع من الأخطاء أو انقطاعه، واستخدامك للموقع على مسؤوليتك.</p><h2>روابط المتاجر والعمولة</h2><p>بعض الروابط (أمازون ونون) روابط إحالة، بنكسب منها عمولة من غير أي تكلفة عليك، وده مبيأثرش على ترتيب الأسعار.</p><h2>الملكية الفكرية</h2><p>تصميم الموقع ومحتواه ملك لمعلوماتي. أسماء الماركات والموبايلات والشعارات ملك لأصحابها، وبنستخدمها للتعريف بالمنتجات بس.</p><h2>تعديل الشروط</h2><p>ممكن نحدّث الشروط دي من وقت للتاني، وتاريخ آخر تحديث مكتوب فوق الصفحة.</p><h2>تواصل</h2><p>لأي سؤال عن الشروط دي: <a href="/${slugAr('تواصل معنا')}/">تواصل معنا</a>.</p></div>`;
  write(u,layout({title:`شروط الاستخدام | ${SITE}`,desc:'شروط استخدام معلوماتي موبايلات: طبيعة الموقع، حدود الأسعار المعروضة، روابط العمولة، والملكية الفكرية.',canonical:urlOf(u),body}));
  urls.push({u,p:0.2}); }
// English-path aliases: the audited /about /contact /terms /privacy URLs redirect to the canonical Arabic pages.
for(const [en,ar,label] of [['about','من نحن','من نحن'],['contact','تواصل معنا','تواصل معنا'],['privacy','سياسة الخصوصية','سياسة الخصوصية والكوكيز'],['terms','شروط الاستخدام','شروط الاستخدام']]){ const t=urlOf('/'+slugAr(ar)+'/'); write('/'+en+'/',`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,follow"><link rel="canonical" href="${t}"><meta http-equiv="refresh" content="0;url=${t}"><title>${label} | ${SITE}</title></head><body style="font-family:sans-serif;text-align:center;padding:40px"><p><a href="${t}">${label}</a></p></body></html>`); }
{ const body=`<h1>الصفحة دي مش موجودة (404)</h1><div class="card"><p>الرابط اللي دخلت عليه مش موجود أو اتغير. جرّب البحث فوق، أو ارجع للرئيسية أو شوف <a href="${ALL_SLUG}">كل الموبايلات</a>.</p><p><a href="/">الرئيسية</a></p></div>`;
  fs.writeFileSync(path.join(OUT,'404.html'),layout({title:`الصفحة غير موجودة | ${SITE}`,desc:'الصفحة غير موجودة.',body,noindex:true})); }
// ---------- brand pages ----------
const BSYN={apple:'ايفون',samsung:'جالكسي',xiaomi:'ريدمي وبوكو',oppo:'اوبو',realme:'ريلمي',infinix:'انفنكس',honor:'هونر',vivo:'فيفو',tecno:'تيكنو',oneplus:'ون بلس',google:'جوجل بكسل'};
const d8=o=>new Date(o.fetchedAt).toLocaleDateString('ar-EG-u-nu-latn',{day:'numeric',month:'long',year:'numeric',timeZone:'Africa/Cairo'});
const tblStale=(rows,c)=>`<table><thead><tr><th>الموبايل</th><th>السعر المسجل</th><th>المتجر</th><th>آخر تجميع</th></tr></thead><tbody>${rows.map(([d,o])=>`<tr><td><a href="${d.url}${c!=='eg'?'?c='+c:''}">${esc(devName(d))}</a></td><td>${fmt(o.price)} ${CUR[c].sym}</td><td><a href="${esc(o.url)}" rel="nofollow noopener sponsored" target="_blank">${esc(o.store)}</a></td><td class="note">${esc(d8(o))}</td></tr>`).join('')}</tbody></table>`;
for(const [bk,ds] of Object.entries(byBrand)){
  const b=BRANDS[bk]; const u=brandSlug(b); const syn=BSYN[bk]||b.ar;
  const cs=CORDER.filter(c=>ds.some(d=>d.by[c]));
  const egFresh=ds.filter(d=>d.by.eg&&d.by.eg[0].state==='fresh');
  const gulfSecs=[];
  for(const c of ['sa','ae','kw']){
    const rows=ds.filter(d=>d.by[c]).map(d=>[d,d.by[c][0]]);
    if(!rows.length) continue;
    const fresh=rows.filter(([d,o])=>o.state==='fresh');
    if(fresh.length) gulfSecs.push(`<div class="sec"><h2>اسعار ${esc(b.ar)} في ${CUR[c].name}</h2></div><div class="grid">${fresh.map(([d])=>cardV2(d)).join('')}</div>`);
    const stale=rows.filter(([d,o])=>o.state!=='fresh');
    if(stale.length) gulfSecs.push(`<div class="sec"><h2>اسعار ${esc(b.ar)} في ${CUR[c].name}</h2></div><p class="note">الأسعار دي بتاريخ آخر تجميع مسجل ومكتوب تاريخها في الجدول. اتأكد من السعر الحالي في صفحة المتجر.</p>${tblStale(stale,c)}`);
  }
  const old=ds.filter(d=>!egFresh.includes(d)&&!['sa','ae','kw'].some(c=>d.by[c]));
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › اسعار موبايلات ${esc(b.ar)}</nav><h1>اسعار موبايلات ${esc(b.ar)} (${esc(syn)})</h1><p class="note">${ds.length} موبايل ${esc(b.ar)}. أسعار مصر بتتحدث أوتوماتيك مرتين في اليوم، وأسعار الخليج معروضة بتاريخ آخر تجميع. مرتبين حسب الأكثر بحثا.</p>${egFresh.length?`<div class="sec"><h2>اسعار ${esc(b.ar)} في مصر</h2></div><div class="grid">${egFresh.map(cardV2).join('')}</div>`:''}${gulfSecs.join('')}${old.length?`<div class="sec"><h2>موديلات ${esc(b.ar)} الأقدم</h2></div><div class="grid">${old.map(cardV2).join('')}</div>`:''}`;
  write(u,layout({title:`اسعار موبايلات ${b.ar} في ${cs.map(c=>CUR[c].name).join(' و')} | كل الموديلات | ${SITE}`,desc:`اسعار موبايلات ${b.ar} (${syn}): ${ds.slice(0,3).map(devName).join('، ')} وغيرها. قارن الأسعار بين المتاجر واشتري بأقل سعر.`,canonical:urlOf(u),body}));
  urls.push({u,p:0.7});
}
// ---------- all index ----------
{
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › اسعار الموبايلات</nav><h1>اسعار الموبايلات في مصر</h1><p class="note">${list.length} موبايل. مرتبين حسب الأكثر بحثا على جوجل.</p><div class="chips">${Object.keys(byBrand).map(k=>`<a href="${brandSlug(BRANDS[k])}">${esc(BRANDS[k].ar)}</a>`).join('')}</div>${filterBar}<div class="grid" id="fg">${list.map(cardV2).join('')}</div>`;
  write(ALL_SLUG,layout({title:`اسعار الموبايلات في مصر النهاردة | ايفون وسامسونج وشاومي | ${SITE}`,desc:`اسعار الموبايلات في مصر محدثة أوتوماتيك: ايفون، سامسونج، شاومي، اوبو، ريلمي وانفنكس. قارن الأسعار بين المتاجر.`,canonical:urlOf(ALL_SLUG),body,js:FILTERJS}));
  urls.push({u:ALL_SLUG,p:0.9});
}
// ---------- content pages (all numbers from collected prices) ----------
const upd = new Date(fetchedAt).toLocaleString('ar-EG-u-nu-latn',{dateStyle:'long',timeStyle:'short',timeZone:'Africa/Cairo'});
const specLine = d => [stLabel(d.storage), d.ram?`رام ${d.ram} جيجا`:null, d.net5g?'5G':null].filter(Boolean).join(' · ');
const faqLd = qa => ({'@context':'https://schema.org','@type':'FAQPage',mainEntity:qa.map(([q,a])=>({'@type':'Question',name:q,acceptedAnswer:{'@type':'Answer',text:a}}))});
const rowFor = (d,c) => { const o=d.by[c][0]; return `<tr><td><a href="${d.url}${c!=='eg'?'?c='+c:''}">${esc(devName(d))}</a><br><span class="note">${esc(specLine(d))}</span></td><td>${fmt(o.price)} ${CUR[c].sym}</td><td><a href="${esc(o.url)}" rel="nofollow noopener sponsored" target="_blank">${esc(o.store)}</a></td></tr>`; };
const tblFor = (ds,c) => `<table><thead><tr><th>الموبايل</th><th>أقل سعر</th><th>المتجر</th></tr></thead><tbody>${ds.map(d=>rowFor(d,c)).join('')}</tbody></table>`;
const cityName = {eg:'مصر',ae:'الإمارات',sa:'السعودية',kw:'الكويت'};
const unitWord = {eg:'جنيه',ae:'درهم',sa:'ريال',kw:'دينار'};
const BANDS = {eg:[5000,8000,10000,15000,20000,30000],ae:[500,1000,1500,2000,3000],sa:[500,1000,1500,2000,3000],kw:[50,100,150,200,300]};
const contentLinks=[];
// best under X
for(const c of CORDER){ for(const X of (BANDS[c]||[])){
  const ds=list.filter(d=>d.by[c]&&d.by[c][0].state==="fresh"&&d.by[c][0].price<=X).sort((a,b)=>b.demand-a.demand||a.by[c][0].price-b.by[c][0].price).slice(0,15);
  if(ds.length<4) continue;
  const cheapest=list.filter(d=>d.by[c]&&d.by[c][0].state==="fresh"&&d.by[c][0].price<=X).sort((a,b)=>a.by[c][0].price-b.by[c][0].price)[0];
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
  for(const c of CORDER){ const ds=ds0.filter(d=>d.by[c]&&d.by[c][0].state==="fresh").sort((a,b)=>a.by[c][0].price-b.by[c][0].price).slice(0,10); if(ds.length>=3) secs.push([c,ds]); }
  if(!secs.length) continue;
  const u='/'+slugAr(`ارخص ${b.ar} النهاردة`)+'/'; const h1=`أرخص ${b.ar} النهاردة`;
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › ${esc(h1)}</nav><h1>${esc(h1)} في ${secs.map(s=>cityName[s[0]]).join(' و')}</h1><p class="note">آخر تحديث للأسعار: ${esc(upd)}. أرخص موديلات ${esc(b.ar)} حسب أقل سعر لكل موبايل في المتاجر اللي بنتابعها. السعر ممكن يختلف حسب اللون والضمان.</p>${secs.map(([c,ds])=>`<h2>أرخص ${esc(b.ar)} في ${cityName[c]}</h2><div class="card">${tblFor(ds,c)}</div>`).join('')}<p><a href="${brandSlug(b)}">كل موبايلات ${esc(b.ar)}</a></p>`;
  write(u,layout({title:`${h1} | اسعار ${b.ar} في ${secs.map(s=>cityName[s[0]]).join(' و')} | ${SITE}`,desc:`${h1}: ${secs[0][1].slice(0,3).map(devName).join('، ')} بأقل سعر في ${cityName[secs[0][0]]}، محدث ${upd}.`,canonical:urlOf(u),body,gulf:secs.every(x=>x[0]!=='eg')}));
  urls.push({u,p:0.8}); contentLinks.push({u,t:h1});
}
// comparisons v2: images, side-by-side specs (store-supplied), prices per store, data-derived verdicts, FAQ
let SPECS={}; try{SPECS=JSON.parse(fs.readFileSync('data/specs.json','utf8'));}catch{}
const clean=v=>(v&&!/ERROR|#N\/A|^n\/a$/i.test(v))?v.replace(/[“”]/g,'"'):null;
const sp_of=d=>{const s=(SPECS[d.model.key]||{}).spec||{}; const o={}; for(const k in s){const v=clean(s[k]); if(v) o[k]=v;} delete o.os; return o;};
const nMah=s=>{if(!s)return null;if(/^\d{4,5}$/.test(s.trim()))return +s.trim();const m=s.match(/(?:milliamp(?:ere)?\s*hours?|mah|مللي أمبير)\s*(\d[\d,]{3,5})/i)||s.match(/(\d[\d,]{3,5})\s*(?:mah|milliamp|مللي أمبير)/i);return m?+m[1].replace(/,/g,''):null;};
const nIn=s=>{if(!s)return null;if(/^[4-8](?:\.\d{1,2})?$/.test(s.trim()))return +s.trim();const m=s.match(/(?:inches?|بوصة)\s*(\d(?:\.\d{1,2})?)/i)||s.match(/(\d(?:\.\d{1,2})?)\s*(?:"|inches?|in\b|بوصة)/i);return m?+m[1]:null;};
const nG=s=>{if(!s)return null;let m;if((m=s.match(/(?:kilograms?|kg)\s*([\d.]+)/i)||s.match(/([\d.]+)\s*(?:kilograms?|kg)/i)))return Math.round(+m[1]*1000);if((m=s.match(/ounces?\s*([\d.]+)/i)||s.match(/([\d.]+)\s*ounces?/i)))return Math.round(+m[1]*28.35);if((m=s.match(/(?:grams?|جرام)\s*(\d{2,3})/i)||s.match(/(\d{2,3})\s*(?:g|grams?|جرام)\b/i)))return +m[1];return null;};
const nRam=(d,s)=>{const v=d.ram||(s.ram&&(s.ram.match(/(\d+)/)||[])[1]); return v&&+v>=1&&+v<=32?+v:null;};
const SL=[['screen','الشاشة'],['chip','المعالج'],['ram','الرام'],['camera','الكاميرا الخلفية'],['front','الكاميرا الأمامية'],['battery','البطارية'],['charging','الشحن'],['os','نظام التشغيل'],['weight','الوزن'],['dims','الأبعاد'],['sim','الشرائح'],['network','الشبكة']];
const imgOf=d=>d.image?`<img src="${esc(d.image)}" alt="${esc('سعر '+devName(d))}" loading="lazy" referrerpolicy="no-referrer">`:badge(d.model.brand,80);
const storeTbl=(d,cc)=>cc.map(c=>`<div class="sc"><b>${CUR[c].flag} ${CUR[c].name}</b>${d.by[c].map((o,i)=>`<a class="so${i===0?' lo':''}" href="${esc(o.url)}" rel="nofollow noopener sponsored" target="_blank"><span>${esc(o.store)}</span><b>${fmt(o.price)} ${CUR[c].sym}</b></a>`).join('')}</div>`).join('');
{
  const models=[]; for(const d of list){ if(!models.find(m=>m.key===d.model.key)) models.push({key:d.model.key,model:d.model,demand:d.demand}); }
  const top=models.sort((a,b)=>b.demand-a.demand).slice(0,12);
  const seenP=new Set(), cand=[];
  const addC=(A,B)=>{ const k=[A.key,B.key].sort().join('|'); if(A.model.brand===B.model.brand&&!seenP.has(k)){ seenP.add(k); cand.push([A,B]); } };
  const byBr={}; for(const m of models) (byBr[m.model.brand]=byBr[m.model.brand]||[]).push(m);
  for(const br of Object.keys(byBr)){ const ms=byBr[br].sort((a,b)=>b.demand-a.demand).slice(0,4); for(let i=0;i<ms.length;i++) for(let j=i+1;j<ms.length;j++) addC(ms[i],ms[j]); }
  for(let i=0;i<top.length;i++) for(let j=i+1;j<top.length;j++) addC(top[i],top[j]);
  const cmpPages=[]; let n=0;
  for(const [A,B] of cand){ if(n>=60) break; let pick=null;
    for(const da of list.filter(d=>d.model.key===A.key)) { const db=list.find(d=>d.model.key===B.key&&d.storage===da.storage); if(db){ const cc=CORDER.filter(c=>da.by[c]&&db.by[c]); if(cc.length){ pick={da,db,cc}; break; } } }
    if(!pick) continue; const {da,db,cc}=pick; n++; (globalThis.__cmpQuick=globalThis.__cmpQuick||[]).push({t:`${A.model.nameAr} ضد ${B.model.nameAr}`,a:da.key,b:db.key});
    const nA=A.model.nameAr, nB=B.model.nameAr; const u='/'+slugAr(`الفرق بين ${nA} و ${nB}`)+'/'; const h1=`الفرق بين ${nA} و ${nB}`;
    const sa=sp_of(da), sb=sp_of(db); const c0=cc[0]; const pa=da.by[c0][0].price, pb=db.by[c0][0].price;
    const cheaper=pa<pb?nA:nB, dear=pa<pb?nB:nA; const pct=Math.round(Math.abs(pa-pb)/Math.max(pa,pb)*100); const diff=Math.abs(pa-pb);
    const pros={A:[],B:[]}; const verdict=[]; const faq=[];
    const cmp=(label,va,vb,fmtv,higherBetter,unit,key)=>{ if(va==null||vb==null||va===vb) return; const aw=higherBetter?va>vb:va<vb; (aw?pros.A:pros.B).push(`${label}: ${fmtv(aw?va:vb)} مقابل ${fmtv(aw?vb:va)}`); verdict.push([key,`${aw?nA:nB} (${fmtv(aw?va:vb)} مقابل ${fmtv(aw?vb:va)})`]); };
    (pa<pb?pros.A:pros.B).push(`أرخص بحوالي ${fmt(diff)} ${CUR[c0].sym} في ${cityName[c0]}`);
    cmp('بطارية',nMah(sa.battery),nMah(sb.battery),x=>x.toLocaleString('en-US')+' مللي أمبير',true,'','أكبر بطارية حسب المواصفات');
    cmp('شاشة',nIn(sa.screen),nIn(sb.screen),x=>x+' بوصة',true,'','أكبر شاشة حسب المواصفات');
    cmp('رام',nRam(da,sa),nRam(db,sb),x=>x+' جيجا',true,'','رام أكبر');
    cmp('وزن',nG(sa.weight),nG(sb.weight),x=>x+' جرام',false,'','أخف وزن');
    verdict.unshift(['أرخص سعر',`${cheaper} (فرق ${fmt(diff)} ${CUR[c0].sym} في ${cityName[c0]})`]);
    faq.push([`ايه الفرق في السعر بين ${nA} و ${nB}؟`,`حسب أسعار المتاجر اللي بنتابعها (${upd})، ${nA} ${stLabel(da.storage)} بـ ${fmt(pa)} ${CUR[c0].sym} و${nB} ${stLabel(db.storage)} بـ ${fmt(pb)} ${CUR[c0].sym} في ${cityName[c0]}. ${cheaper} أرخص بفرق ${fmt(diff)} ${CUR[c0].sym}.`]);
    faq.push([`أيهما أرخص ${nA} ولا ${nB}؟`,`${cheaper} هو الأرخص في ${cityName[c0]} حسب آخر تحديث.`]);
    const bt=verdict.find(v=>v[0]==='أكبر بطارية حسب المواصفات'); if(bt) faq.push([`أيهما بطارية أكبر ${nA} ولا ${nB}؟`,`حسب مواصفات المتاجر: ${bt[1]}.`]);
    const metric=(d,sp,k)=>{if(k==='ram')return nRam(d,sp)?nRam(d,sp)+' جيجا':null;if(k==='screen')return nIn(sp.screen)?nIn(sp.screen)+' بوصة':null;if(k==='battery')return nMah(sp.battery)?fmt(nMah(sp.battery))+' مللي أمبير':null;if(k==='weight')return nG(sp.weight)?nG(sp.weight)+' جرام':null;if(['os','dims','sim','network','charging'].includes(k))return null;return sp[k]||null;};
    const cells=SL.filter(([k])=>sa[k]||sb[k]||k==='ram').map(([k,l])=>[l,metric(da,sa,k),metric(db,sb,k)]);
    const emptyCells=cells.reduce((n,r)=>n+(!r[1]?1:0)+(!r[2]?1:0),0); const thin=emptyCells>3;
    const specRows=cells.filter(r=>r[1]&&r[2]).map(([l,va,vb])=>`<tr><td>${l}</td><td>${esc(va)}</td><td>${esc(vb)}</td></tr>`).join('');
    const srcs=[SPECS[A.key],SPECS[B.key]].filter(Boolean).map(x=>x.source);
    const cmpExt=[[da,nA],[db,nB]].map(([dd,nm])=>{ const bb=extBtns(dd); return bb.length?`<div style="margin:4px 0"><b>${esc(nm)}:</b> <span style="display:inline-flex;gap:8px;flex-wrap:wrap">${bb.join('')}</span></div>`:''; }).join('');
    const head=`<div class="vs"><div class="vd">${imgOf(da)}<h2>${esc(nA)}</h2><p>${stLabel(da.storage)} · من ${fmt(pa)} ${CUR[c0].sym}</p><a class="btn" href="${da.url}">كل الأسعار</a></div><div class="vsb">VS</div><div class="vd">${imgOf(db)}<h2>${esc(nB)}</h2><p>${stLabel(db.storage)} · من ${fmt(pb)} ${CUR[c0].sym}</p><a class="btn" href="${db.url}">كل الأسعار</a></div></div>`;
    const body=`<nav class="cr"><a href="/">الرئيسية</a> › ${esc(h1)}</nav><h1>${esc(h1)}: السعر والمواصفات</h1><p class="note">المقارنة على نفس السعة (${stLabel(da.storage)}). الأسعار هي أقل سعر في كل متجر، آخر تحديث ${esc(upd)}. كل الأرقام من المتاجر نفسها، ومفيش حكم على الجودة غير اللي الأرقام بتثبته.</p>${head}<h2>الخلاصة حسب الأرقام</h2><div class="gvb"><div class="gvb-top"><span class="gvb-label">خلاصة بالأرقام</span><span class="note">آخر تحديث للأسعار ${esc(upd)}</span></div><table><tbody>${verdict.map(v=>`<tr><td>${esc(v[0])}</td><td>${esc(v[1])}</td></tr>`).join('')}</tbody></table><p class="note">الخلاصة بتتحسب من الأسعار والمواصفات المنشورة في المتاجر. مفيش ترتيب للألعاب أو الكاميرا لأن مفيش رقم موثوق يقارن بيهم.</p></div><div class="pc"><div class="card"><h3>مميزات ${esc(nA)} حسب الأرقام</h3><ul>${pros.A.map(x=>`<li>${esc(x)}</li>`).join('')||'<li>مفيش ميزة رقمية واضحة في البيانات المتاحة</li>'}</ul></div><div class="card"><h3>مميزات ${esc(nB)} حسب الأرقام</h3><ul>${pros.B.map(x=>`<li>${esc(x)}</li>`).join('')||'<li>مفيش ميزة رقمية واضحة في البيانات المتاحة</li>'}</ul></div></div><h2>جدول المواصفات</h2><div class="card"><table class="cmpt"><thead><tr><th>البند</th><th>${esc(nA)}</th><th>${esc(nB)}</th></tr></thead><tbody><tr><td>السعة</td><td>${stLabel(da.storage)}</td><td>${stLabel(db.storage)}</td></tr>${specRows}${da.net5g&&db.net5g?'<tr><td>5G</td><td>مدعومة</td><td>مدعومة</td></tr>':''}</tbody></table><p class="note">المواصفات مأخوذة من صفحات المنتج في المتاجر${srcs.length?` (${srcs.map((s,k)=>`<a href="${esc(s)}" rel="nofollow noopener" target="_blank">مصدر ${k+1}</a>`).join('، ')})`:''} وممكن تختلف حسب النسخة. نعرض فقط المواصفات المتوفرة للجهازين؛ بيانات نظام التشغيل غير المتحققة لا تُعرض.</p></div><h2 id="prices">السعر في كل متجر</h2><div class="pc"><div class="card"><h3>${esc(nA)} ${stLabel(da.storage)}</h3>${storeTbl(da,cc)}</div><div class="card"><h3>${esc(nB)} ${stLabel(db.storage)}</h3>${storeTbl(db,cc)}</div></div>${cmpExt?`<h2>شوف السعر بنفسك</h2><div class="card"><p class="note">إفصاح: روابط أمازون ونون روابط إحالة وممكن نكسب عمولة من غير تكلفة عليك. مش بنقرا أسعارهم حاليا.</p>${cmpExt}</div>`:''}<h2>أسئلة شائعة</h2><div class="card">${faq.map(([q,a])=>`<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}</div><div class="gsb"><div><div class="n">${esc(nA)} × ${esc(nB)}</div><div class="p">الأرخص في ${cityName[c0]}: ${esc(cheaper)} · فرق ${fmt(diff)} ${CUR[c0].sym}</div></div><a class="b" href="#prices">شوف الأسعار</a></div>`;
    write(u,layout({title:`${h1} | مقارنة السعر والمواصفات | ${SITE}`,desc:`${h1}: مقارنة السعر في ${cc.map(c=>cityName[c]).join(' و')} والمواصفات من المتاجر وصور الجهازين، محدثة ${upd}.`,canonical:urlOf(u),body,ld:[faqLd(faq)],bodyClass:'has-gsb',noindex:thin}));
    if(!thin){urls.push({u,p:0.7}); contentLinks.push({u,t:h1}); cmpPages.push({u,t:h1,brand:A.model.brand});}
  }
  {
    const HUB='/'+slugAr('مقارنه الموبايلات')+'/';
    const bg={}; for(const x of cmpPages) (bg[x.brand]=bg[x.brand]||[]).push(x);
    const secs=Object.keys(bg).sort((a,b)=>bg[b].length-bg[a].length).map(br=>`<div class="sec"><h2>مقارنة موبايلات ${esc(BRANDS[br]?BRANDS[br].ar:br)}</h2></div><div class="chips">${bg[br].map(x=>`<a href="${x.u}">${esc(x.t)}</a>`).join('')}</div>`).join('');
    const body=`<nav class="cr"><a href="/">الرئيسية</a> › مقارنة الموبايلات</nav><h1>مقارنة الموبايلات بالسعر والمواصفات</h1><p class="note">قارن بين موبايلين من نفس السعة: السعر من المتاجر اللي بنتابعها (محدث مرتين يوميا) والمواصفات من صفحات المنتج في المتاجر نفسها. مفيش آراء أو تقييمات مدفوعة، الأرقام بس. آخر تحديث: ${esc(upd)}.</p>${compareTool('eg',1)}${secs}<div class="card"><p>مش لاقي المقارنة اللي بتدور عليها؟ شوف <a href="${ALL_SLUG}">كل الموبايلات</a> أو <a href="/${slugAr('افضل الجوالات')}/">افضل الجوالات</a></p></div>`;
    write(HUB,layout({title:`مقارنة الموبايلات: قارن بين موبايلين بالسعر والمواصفات | ${SITE}`,desc:`قارن بين الموبايلات من نفس السعة بالسعر المحدث والمواصفات من المتاجر: ${cmpPages.length} مقارنة بين أشهر الموبايلات في مصر.`,canonical:urlOf(HUB),body,ld:[],js:CMPJS}));
    urls.push({u:HUB,p:0.8}); contentLinks.push({u:HUB,t:'مقارنة الموبايلات'});
    globalThis.__cmpPages=cmpPages; globalThis.__cmpHub=HUB;
  }
}
// price drops
{
  const ds=list.filter(d=>d.drop).sort((a,b)=>b.drop.pct-a.drop.pct).slice(0,30); const u='/'+slugAr('تخفيضات اسعار الموبايلات')+'/'; const h1='موبايلات نزل سعرها';
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › ${esc(h1)}</nav><h1>${esc(h1)}: أكبر تخفيضات الأسعار</h1><p class="note">المقارنة بين آخر سعرين سجلناهم لكل موبايل. آخر تحديث ${esc(upd)}.</p>${ds.length?`<div class="card"><table><thead><tr><th>الموبايل</th><th>كان</th><th>بقى</th><th>النزول</th></tr></thead><tbody>${ds.map(d=>`<tr><td><a href="${d.url}">${esc(devName(d))}</a> <span class="note">${cityName[d.drop.c]}</span></td><td>${fmt(d.drop.prev)} ${CUR[d.drop.c].sym}</td><td>${fmt(d.drop.cur)} ${CUR[d.drop.c].sym}</td><td>${d.drop.pct}%</td></tr>`).join('')}</tbody></table></div>`:'<p>لسه مفيش تخفيضات مسجلة. بنحدث الأسعار مرتين كل يوم وأي موبايل سعره ينزل هيظهر هنا.</p>'}`;
  write(u,layout({title:`${h1} | اسعار نزلت النهاردة | ${SITE}`,desc:`أكبر تخفيضات أسعار الموبايلات في مصر حسب أسعار المتاجر، محدثة ${upd}.`,canonical:urlOf(u),body,noindex:!ds.length}));
  if(ds.length) urls.push({u,p:0.8}); contentLinks.push({u,t:h1,hide:!ds.length});
}
// ---------- country parity helpers ----------
const countryUrl=c=>c==='eg'?'/':'/'+slugAr(`اسعار الجوالات في ${cityName[c]}`)+'/';
const CHIP_SUB={eg:'أسعار محدثة مرتين يوميا',sa:'كل سعر مكتوب بجانبه تاريخ تجميعه',ae:'كل سعر مكتوب بجانبه تاريخ تجميعه',kw:'تغطية من اكسايت وأسعار مسجلة بتاريخها'};
const CHIP_N={eg:'موبايلات مصر',sa:'موبايلات السعودية',ae:'موبايلات الإمارات',kw:'جوالات الكويت'};
const countryChips=active=>`<div class="cc">${CORDER.map(c=>`<a href="${countryUrl(c)}"${c===active?' style="border-color:#38bdf8;background:rgba(56,189,248,.18)" aria-current="page"':''} onclick="try{localStorage.setItem('mc','${c}')}catch(x){}">${CUR[c].flag} ${CHIP_N[c]}<small>${CHIP_SUB[c]}</small></a>`).join('')}</div>`;
const cardC=(d,c)=>{ const o=d.by[c][0]; const b=brandOf(d); const bk=d.model.brand;
  const pd=CORDER.map(x=>d.by[x]?`data-${x}="${d.by[x][0].price}"`:'').join(' ');
  return `<a class="dc" href="${d.url}?c=${c}" data-b="${bk}" data-d="${Math.round(d.demand)}" ${pd}>${d.drop&&d.drop.c===c?`<span class="badge">↓ ${d.drop.pct}%</span>`:''}<div class="im">${d.image?`<img src="${esc(d.image)}" alt="${esc('سعر '+devName(d))}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`:badge(bk,64)}</div><div class="bt">${badge(bk,22)}<small>${esc(b.ar)}</small></div><span class="n">${esc(devName(d))}</span><div class="sp">${[d.ram?'رام '+d.ram+' جيجا':null,d.net5g?'شبكة 5G':null].filter(Boolean).map(x=>`<span>${esc(x)}</span>`).join('')}</div><div class="pr"><b>${fmt(o.price)+' '+CUR[c].sym}</b><small>${o.state==='fresh'?'':(o.state==='stale'?dlbl(o)+' · ':'<b class="stl">'+STL[o.state]+'</b> · ')}${CUR[c].flag} ${esc(o.store)}</small></div></a>`; };
const HB={eg:[5000,10000,20000,30000],sa:[500,1000,1500,2000],ae:[500,1000,1500,2000],kw:[50,100,150,200]};
function compareTool(cc,pref){ const q=(globalThis.__cmpQuick||[]).slice(0,4); return `<section class="cmpt" id="cmpt" data-cc="${cc}"${pref?' data-pref="1"':''}><span class="tag">أداة حسم القرار</span><h2>قارن بين أي جوالين (X ضد Y)</h2><p>اختر جوالين من القائمة وشوف الفرق في السعر والمواصفات من بيانات المتاجر الحقيقية.</p><div class="qk">${q.map(x=>`<button type="button" data-a="${esc(x.a)}" data-b="${esc(x.b)}">${esc(x.t)}</button>`).join('')}</div><div class="sel" style="grid-template-columns:1fr;margin-bottom:0"><label>الدولة (العملة تتبعها)<select id="ccs" aria-label="الدولة"><option value="eg">مصر (ج.م)</option><option value="sa">السعودية (ر.س)</option><option value="ae">الإمارات (د.إ)</option><option value="kw">الكويت (د.ك)</option></select></label></div><div id="cnote" role="status"></div><div class="sel"><label>الجوال الأول<select id="ca" aria-label="الجوال الأول"></select></label><span class="xvs" aria-hidden="true">ضد</span><label>الجوال الثاني<select id="cb" aria-label="الجوال الثاني"></select></label></div><div id="cout" aria-live="polite"></div></section>`; }
function heroHtml(c,sub,brandKeys,nStores){ const [a,b,m,e]=HB[c]; const sym=CUR[c].sym; const L=n=>n.toLocaleString('en-US');
  const buds=[['','الكل',0],[`0,${a}`,`تحت ${L(a)} ${sym}`],[`0,${b}`,`تحت ${L(b)} ${sym}`],[`${b},${m}`,`${L(b)}-${L(m)} ${sym}`],[`0,${e}`,`تحت ${L(e)} ${sym}`],[`${e},1e12`,'الفئة الرائدة','fl']];
  const trust=['كل سعر مكتوب بجانبه تاريخ تجميعه','روابط مباشرة لصفحة المنتج في المتجر',(c==='eg'?'تحديث آلي من جوميا وراية في مصر':`أسعار مسجلة من ${nStores} ${nStores===1?'متجر':'متاجر'}`),'حاسبة تقسيط بسعرك أنت'];
  return `<section class="hero2 cx"><span class="pill">آخر تحديث ${esc(upd)} · الأسعار من المتاجر مع تاريخ التجميع</span><h1>اسعار الموبايلات في <span class="gt">${cityName[c]}</span></h1><p>${sub}</p><div class="hsrch"><input id="hq" placeholder="ابحث عن موبايل: ايفون 16 برو ماكس، سامسونج S25..." aria-label="بحث"><button id="hsb" type="button">بحث فوري</button></div><div class="fr"><span>حسب الميزانية:</span>${buds.map(([v,t,f],i)=>`<button type="button" data-bud="${v}" aria-pressed="${i===0}" class="${i===0?'on ':''}${f==='fl'?'fl':''}">${t}</button>`).join('')}</div><div class="fr"><span>العلامة التجارية:</span><button type="button" data-br="" class="on" aria-pressed="true">كل الماركات</button>${brandKeys.slice(0,7).map(k=>`<button type="button" data-br="${k}" aria-pressed="false">${esc(BRANDS[k].ar)}</button>`).join('')}</div>${countryChips(c)}<div class="trs">${trust.map(x=>`<span>${x}</span>`).join('')}</div></section>`; }
const hgGrid=c=>`<div class="grid" id="hg">${list.filter(d=>d.by[c]).slice(0,60).map(d=>cardC(d,c)).join('')}</div><p class="note" id="hem" style="display:none" role="status">مفيش موبايلات بأسعار مسجلة في ${cityName[c]} في الميزانية أو الماركة دي. جرب فئة تانية.</p>`;
const GEOJS=`(function(){try{var H={sa:'${countryUrl('sa')}',ae:'${countryUrl('ae')}',kw:'${countryUrl('kw')}'};var m=null;try{m=localStorage.getItem('mc')}catch(x){}if(m){if(H[m]){location.replace(H[m]);return}if(m==='eg'){return}}try{if(sessionStorage.getItem('geo')){return}sessionStorage.setItem('geo','1')}catch(x){return}fetch('/cdn-cgi/trace').then(function(r){return r.text()}).then(function(t){var g=(t.match(/loc=([A-Z]{2})/)||[])[1];var c={SA:'sa',AE:'ae',KW:'kw'}[g];if(c){location.replace(H[c])}}).catch(function(){})}catch(e){}})();`;
const ALTS=[['ar-eg',BASE+'/'],['ar-sa',urlOf(countryUrl('sa'))],['ar-ae',urlOf(countryUrl('ae'))],['ar-kw',urlOf(countryUrl('kw'))],['x-default',BASE+'/']];
// ---------- Gulf country hubs ----------
const freshOf=(d,c)=>d.by[c]&&d.by[c][0].state==='fresh';
for(const c of ['sa','ae','kw']){
  const ds=list.filter(d=>d.by[c]).sort((a,b)=>b.demand-a.demand);
  if(!ds.length) continue;
  const fr=ds.filter(d=>freshOf(d,c));
  const st=ds.filter(d=>!freshOf(d,c));
  const u=countryUrl(c); const h1=`اسعار الموبايلات في ${cityName[c]}`;
  const stores=[...new Set(ds.flatMap(d=>d.by[c].map(o=>o.store)))];
  const cbrands=[...new Set(ds.map(d=>d.model.brand))];
  const cdrops=ds.filter(d=>d.drop&&d.drop.c===c).sort((a,b)=>b.drop.pct-a.drop.pct).slice(0,8);
  const top=fr.concat(st).slice(0,24);
  const note=fr.length?`${fr.length} موبايل بأسعار محدثة الآن من المتاجر في ${cityName[c]}، والباقي بأسعار مسجلة مكتوب بجانبها تاريخ تجميعها. آخر تحديث: ${upd}.`:`الأسعار المعروضة مسجلة بتاريخ آخر تجميع${st.length?` (${esc(d8(st[0].by[c][0]))})`:''}، والتاريخ مكتوب بجانب كل سعر. تأكد من السعر الحالي والتوفر في صفحة المتجر قبل الشراء.`;
  const gfaq=[
    ['هل الأسعار في هذه الصفحة محدثة؟', fr.length?`نعم، ${fr.length} موبايل بأسعار محدثة الآن من متاجر نتابعها في ${cityName[c]} (آخر تحديث ${upd})، وباقي الأسعار مسجلة بتاريخ تجميعها المكتوب بجانب كل سعر.`:`الأسعار هنا بتاريخ آخر تجميع مسجل لدينا، والتاريخ مكتوب بجانب كل سعر. تأكد من السعر الحالي والتوفر في صفحة المتجر قبل الشراء.`],
    ['كيف أتأكد أن الجوال بضمان الوكيل ونسخة الشرق الأوسط؟','راجع وصف المنتج في المتجر: ابحث عن عبارة «نسخة الشرق الأوسط» وضمان الوكيل الرسمي (لآيفون في السعودية مثلا حاسبات العرب أو المتاجر المعتمدة)، وتأكد أن البائع هو المتجر نفسه أو بائع معتمد. رقم موديل نسخة الخليج ينتهي غالبا برمز مثل AE/A أو AH/A.'],
    ['كيف أختار متجر شراء الجوال؟','قارن السعر النهائي لنفس الموديل والسعة، وراجع اسم البائع وسياسة الإرجاع والضمان ورسوم الشحن وشروط الدفع في صفحة المتجر. لا نفترض توفر تقسيط أو ضمان معين لدى أي متجر.']].concat((c==='sa'||c==='ae')?[['هل تختلف أسعار الجوالات بين السعودية والإمارات؟','نعم أحيانا، ومن أسباب الفرق ضريبة القيمة المضافة: 15% في السعودية و5% في الإمارات، إضافة إلى اختلاف العروض والشحن. السعر النهائي يؤكد في صفحة المتجر في كل دولة.']]:[]);
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › ${esc(h1)}</nav>${heroHtml(c,`قارن سعر أي موبايل بين المتاجر في ${cityName[c]} واعرف أقل سعر مسجل لدينا. كل سعر مكتوب بجانبه تاريخ تجميعه، والسعر النهائي والتوفر يتأكدان في صفحة المتجر قبل الشراء.`,cbrands,stores.length)}<p class="note">${note}</p><div class="sec"><h2>الماركات في ${cityName[c]}</h2></div><div class="brands">${cbrands.map(k=>`<a href="${brandSlug(BRANDS[k])}">${badge(k,44)}<span>${esc(BRANDS[k].ar)}</span></a>`).join('')}</div>${cdrops.length?`<div class="sec"><h2>أسعار نزلت في ${cityName[c]}</h2></div><div class="grid">${cdrops.map(d=>cardC(d,c)).join('')}</div>`:''}<div class="sec"><h2>الأكثر بحثا في ${cityName[c]}</h2><span class="note" id="hrs"></span></div>${hgGrid(c)}${compareTool(c)}${(globalThis.__cmpPages||[]).length?`<div class="sec"><h2>قارن بين موبايلين</h2><a href="${globalThis.__cmpHub}">كل المقارنات</a></div><div class="chips">${(globalThis.__cmpPages||[]).slice(0,8).map(x=>`<a href="${x.u}">${esc(x.t)}</a>`).join('')}</div>`:''}<div class="sec"><h2>أدوات وأدلة</h2></div><div class="chips"><a href="${FIND_URL}">رشّح لي موبايل</a><a href="/${slugAr('حاسبة تقسيط الجوالات')}/">حاسبة تقسيط الجوالات</a><a href="/${slugAr('ارخص جوال')}/">أرخص الجوالات</a><a href="/${slugAr('عروض الجوالات')}/">عروض الجوالات</a><a href="/${slugAr('طريقة جمع الاسعار')}/">كيف نجمع الأسعار</a></div><h2>أسئلة شائعة عن الأسعار في ${cityName[c]}</h2><div class="card">${gfaq.map(([q,a])=>`<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}</div>`;
  write(u,layout({title:`${h1} | قارن بين المتاجر | ${SITE}`,ld:[faqLd(gfaq)],desc:`${h1}: قارن أسعار الموبايلات والجوالات بين المتاجر في ${cityName[c]}. ${fr.length?`${fr.length} موبايل بأسعار محدثة الآن، و`:''}كل سعر مكتوب بجانبه تاريخ تجميعه.`,canonical:urlOf(u),body,gulf:true,cc:c,alts:ALTS,js:HEROJS+CMPJS}));
  urls.push({u,p:0.8}); contentLinks.push({u,t:h1});
}
// ---------- generic Gulf hubs ----------
{ const u='/'+slugAr('اسعار الجوالات')+'/'; const h1='اسعار الجوالات';
  const ccards=[[ 'مصر','أسعار محدثة أوتوماتيك مرتين في اليوم من جوميا وراية.',ALL_SLUG],['السعودية','أسعار مسجلة بتاريخ آخر تجميع.','/'+slugAr('اسعار الجوالات في السعودية')+'/'],['الإمارات','أسعار مسجلة بتاريخ آخر تجميع.','/'+slugAr('اسعار الجوالات في الامارات')+'/'],['الكويت','أسعار من اكسايت وأسعار مسجلة بتاريخها.','/'+slugAr('اسعار الجوالات في الكويت')+'/']];
  const top=list.filter(d=>lowest(d).o.state==='fresh').slice(0,12);
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › ${h1}</nav><h1>${h1}</h1><p class="note">قارن أسعار الجوالات بين المتاجر حسب الدولة. آخر تحديث: ${esc(upd)}.</p><div class="cc2">${ccards.map(([n,t,uu])=>`<a href="${uu}"><b>${n}</b><p>${t}</p></a>`).join('')}</div><div class="sec"><h2>الأكثر بحثا</h2></div><div class="grid">${top.map(cardV2).join('')}</div><div class="sec"><h2>حسب الماركة</h2></div><div class="brands">${Object.keys(byBrand).map(k=>`<a href="${brandSlug(BRANDS[k])}">${badge(k,44)}<span>${esc(BRANDS[k].ar)}</span></a>`).join('')}</div>`;
  write(u,layout({title:`${h1} | قارن بين المتاجر | ${SITE}`,desc:`${h1} في مصر والسعودية والإمارات والكويت: قارن بين المتاجر واعرف أقل سعر، محدث ${upd}.`,canonical:urlOf(u),body,gulf:true}));
  urls.push({u,p:0.9}); contentLinks.push({u,t:h1}); }
{ const u='/'+slugAr('عروض الجوالات')+'/'; const h1='عروض الجوالات';
  const drops=list.filter(d=>d.drop&&lowest(d).o.state==='fresh').sort((a,b)=>b.drop.pct-a.drop.pct).slice(0,20);
  const cheap=list.filter(d=>freshOf(d,'eg')).sort((a,b)=>a.by.eg[0].price-b.by.eg[0].price).slice(0,10);
  const dRows=drops.map(d=>{const o=d.by[d.drop.c][0]; return `<tr><td><a href="${d.url}">${esc(devName(d))}</a></td><td><s>${fmt(d.drop.prev)}</s></td><td><b>${fmt(d.drop.cur)} ${CUR[d.drop.c].sym}</b></td><td>↓ ${d.drop.pct}%</td><td><a href="${esc(o.url)}" rel="nofollow noopener sponsored" target="_blank">${esc(o.store)}</a></td></tr>`;}).join('');
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › ${h1}</nav><h1>${h1}</h1><p class="note">العروض هنا مبنية على نزول سعر مسجل عندنا بين آخر تحديثين، مش كلام متاجر. آخر تحديث: ${esc(upd)}.</p>${drops.length?`<div class="sec"><h2>أسعار نزلت</h2></div><table><thead><tr><th>الموبايل</th><th>كان</th><th>بقى</th><th>النزول</th><th>المتجر</th></tr></thead><tbody>${dRows}</tbody></table>`:'<div class="card"><p>مفيش نزول أسعار مسجل في آخر تحديثين. الصفحة بتتحدث مع كل تحديث للأسعار.</p></div>'}<div class="sec"><h2>أرخص جوالات حاليا في مصر</h2></div>${tblFor(cheap,'eg')}<div class="card"><p>شوف كمان: <a href="/${slugAr('ارخص جوال')}/">أرخص الجوالات</a> · <a href="/${slugAr('تخفيضات اسعار الموبايلات')}/">تخفيضات اسعار الموبايلات</a></p></div>`;
  write(u,layout({title:`${h1} وتخفيضات الأسعار | ${SITE}`,desc:`${h1}: جوالات نزل سعرها فعلا حسب سجلات الأسعار عندنا، محدثة ${upd}.`,canonical:urlOf(u),body,gulf:true}));
  urls.push({u,p:0.8}); contentLinks.push({u,t:h1}); }
{ const u='/'+slugAr('ارخص جوال')+'/'; const h1='أرخص الجوالات';
  const eg=list.filter(d=>freshOf(d,'eg')).sort((a,b)=>a.by.eg[0].price-b.by.eg[0].price).slice(0,15);
  const kw=list.filter(d=>freshOf(d,'kw')).sort((a,b)=>a.by.kw[0].price-b.by.kw[0].price).slice(0,10);
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › ${h1}</nav><h1>${h1}</h1><p class="note">أرخص الجوالات حسب أقل سعر محدث في المتاجر اللي بنتابعها. آخر تحديث: ${esc(upd)}.</p><div class="sec"><h2>أرخص الجوالات في مصر</h2></div>${tblFor(eg,'eg')}${kw.length?`<div class="sec"><h2>أرخص الجوالات في الكويت</h2></div>${tblFor(kw,'kw')}`:''}<div class="card"><p>للسعودية والإمارات الأسعار مسجلة بتاريخ آخر تجميع: <a href="/${slugAr('اسعار الجوالات في السعودية')}/">اسعار الجوالات في السعودية</a> · <a href="/${slugAr('اسعار الجوالات في الامارات')}/">اسعار الجوالات في الإمارات</a></p></div>`;
  write(u,layout({title:`${h1} | أقل الأسعار المحدثة | ${SITE}`,desc:`${h1}: أقل أسعار الموبايلات المحدثة من المتاجر في مصر${kw.length?' والكويت':''}، محدثة ${upd}.`,canonical:urlOf(u),body,gulf:true}));
  urls.push({u,p:0.8}); contentLinks.push({u,t:h1}); }
{ const u='/'+slugAr('افضل الجوالات')+'/'; const h1='أفضل الجوالات';
  const top=list.filter(d=>freshOf(d,'eg')).slice(0,12);
  const bands=[[8000,'أقل من 8,000 جنيه'],[15000,'أقل من 15,000 جنيه'],[30000,'أقل من 30,000 جنيه']].map(([X,t])=>{ const ds=list.filter(d=>freshOf(d,'eg')&&d.by.eg[0].price<=X).sort((a,b)=>b.demand-a.demand).slice(0,5); return ds.length>=3?`<div class="sec"><h2>${t}</h2></div>${tblFor(ds,'eg')}`:''; }).join('');
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › ${h1}</nav><h1>${h1}</h1><p class="note">الترتيب مبني على بحث الناس عن الموديلات على جوجل وأسعار المتاجر اللي بنتابعها، مش رأي شخصي. آخر تحديث: ${esc(upd)}.</p><div class="sec"><h2>الأكثر بحثا بأسعار محدثة</h2></div><div class="grid">${top.map(cardV2).join('')}</div>${bands}<div class="card"><p>لو بتدور على أرخص حاجة: <a href="/${slugAr('ارخص جوال')}/">أرخص الجوالات</a>. ولو محتاج مقارنة بين موديلين، شوف <a href="/">الرئيسية</a> وقسم المقارنات.</p></div>`;
  write(u,layout({title:`${h1} | الأكثر بحثا بأسعار محدثة | ${SITE}`,desc:`${h1}: الموبايلات الأكثر بحثا بأسعار محدثة من المتاجر، مع اختيارات حسب الميزانية، محدثة ${upd}.`,canonical:urlOf(u),body,gulf:true}));
  urls.push({u,p:0.8}); contentLinks.push({u,t:h1}); }
// ---------- used phones (reference only) ----------
{ const u='/'+slugAr('موبايلات مستعملة')+'/'; const h1='موبايلات مستعملة';
  const ref=list.filter(d=>freshOf(d,'eg')&&d.demand>0).slice(0,10);
  const ip=list.filter(d=>d.model.brand==='apple'&&freshOf(d,'eg')).slice(0,10);
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › ${h1}</nav><h1>${h1}: قارن بسعر الجديد قبل ما تشتري</h1><p class="note">مبنبيعش موبايلات مستعملة ومبنجمعش أسعارها. الصفحة دي مرجع: أسعار الجديد الحالية من المتاجر عشان تحكم على سعر المستعمل. آخر تحديث: ${esc(upd)}.</p><div class="card"><h2>نصايح سريعة قبل شراء مستعمل</h2><ul><li>قارن سعر المستعمل بسعر الجديد الحالي في الجداول تحت. لو الفرق صغير، الجديد بضمانه غالبا أحسن.</li><li>اتأكد من حالة البطارية والشاشة ورقم الموديل والسيريال.</li><li>اسأل عن الفاتورة وأي ضمان باقي، واتفق على حق الفحص والرجوع.</li></ul></div><div class="sec"><h2>سعر الجديد حاليا للموديلات الأكثر بحثا</h2></div>${tblFor(ref,'eg')}${ip.length?`<div class="sec"><h2>ايفون مستعمل؟ دي أسعار الجديد المحدثة</h2></div>${tblFor(ip,'eg')}`:''}`;
  write(u,layout({title:`${h1} | قارن بسعر الجديد قبل الشراء | ${SITE}`,desc:`${h1}: أسعار الجديد المحدثة للموديلات المنتشرة كمرجع قبل شراء موبايل مستعمل أو ايفون مستعمل، محدثة ${upd}.`,canonical:urlOf(u),body,gulf:true}));
  urls.push({u,p:0.7}); contentLinks.push({u,t:'موبايلات مستعملة (مرجع)'}); }
// ---------- where to buy (neutral) ----------
{ const u='/'+slugAr('فين تشتري جوال')+'/'; const h1='تشتري جوال منين؟ محل ولا أونلاين';
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › فين تشتري جوال</nav><h1>${h1}</h1><p class="note">دليل محايد يساعدك تختار. مفيش ترتيب مدفوع ولا تفضيل لمتجر.</p><div class="cc2"><div class="card"><b>من محل جوالات</b><p>تشوف الجهاز وتجربه بإيدك قبل الدفع، وتستلمه في الحال. اسأل عن الضمان المحلي الرسمي والفاتورة، وقارن سعر المحل بالأسعار الأونلاين قبل ما تدفع.</p></div><div class="card"><b>من متجر أونلاين</b><p>تقارن الأسعار بسهولة وغالبا فيه إرجاع خلال مدة معينة. راجع سياسة الإرجاع والضمان واسم البائع، واتأكد من السعر النهائي شامل الشحن في صفحة المتجر.</p></div></div><div class="card"><h2>نصايح عامة</h2><ul><li>قارن سعر نفس الموديل ونفس السعة في أكثر من متجر - فرق السعر بين متجرين بيوصل لمبالغ كبيرة أحيانا.</li><li>السعر النهائي والتوفر والضمان بتتأكد منهم في صفحة المتجر قبل الشراء.</li><li>من المتاجر الأونلاين المعروفة في المنطقة: جوميا وأمازون ونون وراية واكسايت. إحنا بنتابع أسعار بعضهم وتقدر تقارنها هنا.</li></ul><p>إزاي بنجمع الأسعار ومنين: <a href="/${slugAr('طريقة جمع الاسعار')}/">طريقة جمع الأسعار ومصادرها</a>. أسعار محدثة: <a href="${ALL_SLUG}">اسعار الموبايلات في مصر</a> · <a href="/${slugAr('اسعار الجوالات')}/">اسعار الجوالات</a></p></div>`;
  write(u,layout({title:`تشتري جوال منين؟ محل ولا أونلاين | ${SITE}`,desc:'دليل محايد: الشراء من محل جوالات ولا من متجر أونلاين، ونصايح المقارنة والضمان والإرجاع.',canonical:urlOf(u),body,gulf:true}));
  urls.push({u,p:0.5}); contentLinks.push({u,t:'فين تشتري جوال'}); }
// ---------- installment calculator (Gulf tool, pure math) ----------
{ const u='/'+slugAr('حاسبة تقسيط الجوالات')+'/'; const h1='حاسبة تقسيط الجوالات';
  const faq=[
    ['هل تقسيط تابي وتمارا بدون فوائد فعلا؟','الحاسبة لا تتحقق من عروض تابي أو تمارا. قسمة السعر على 4 مثال حسابي فقط؛ راجع الرسوم والشروط والموافقة في صفحة الدفع.'],
    ['ما الفرق بين تقسيط البنوك وشركات التمويل؟','بعض البنوك توفر تقسيطا على البطاقات الائتمانية بدون فوائد لمدد محددة (مثل 6 أو 12 شهرا) عند متاجر معينة، بينما شركات التمويل وبعض المتاجر قد تضيف هامش ربح على الخطط الأطول. استخدم الخطة المخصصة في الحاسبة وأدخل النسبة المعلنة لدى المتجر لتعرف الإجمالي التقريبي.'],
    ['هل تتوفر خدمات التقسيط في كل دول الخليج؟','لا نؤكد توفر خدمة تمويل في دولة أو متجر معين. تحقق من وسائل الدفع والشروط في صفحة المتجر.'],
    ['هل الأسعار داخل الحاسبة أسعار حقيقية؟','لا، الحاسبة تحسب أي سعر تدخله أنت ولا تعرض أسعارا من عندنا. الأسعار التي نعرضها في صفحات الجوالات مسجلة بتاريخ آخر تجميع ومكتوب تاريخها بجانب كل سعر، والسعر النهائي يؤكد في صفحة المتجر.']];
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › ${h1}</nav><h1>${h1}: تابي وتمارا والبنوك</h1><div class="calx"><div><span class="pill2">حاسبة التقسيط</span><h2>احسب قسط جوالك</h2><p class="note" style="color:#cbd5e1">اختر جوالا من القائمة أو أدخل سعرا لحساب مثال تقريبي. الحساب لا يشمل رسوما غير مدخلة.</p><div class="ctl2"><label>الدولة<select id="cal-c"><option value="sa">السعودية (ر.س)</option><option value="ae">الإمارات (د.إ)</option><option value="kw">الكويت (د.ك)</option><option value="eg">مصر (ج.م)</option></select></label><label>اختر جوالاً سريعاً (اختياري)<select id="cal-ph"><option value="">— اختر جوالاً من القائمة —</option></select></label><label>سعر الجوال: <b id="cal-pv"></b><input id="cal-s" type="range" min="100" max="10000" step="50" value="3000" aria-label="سعر الجوال"></label><input id="cal-p" type="number" min="0" step="any" value="3000" inputmode="numeric" aria-label="سعر الجوال بالرقم"></div></div><div class="plans"><div class="plan"><div class="pt"><b>4 دفعات</b><span>إن وفّر المتجر الخدمة</span></div><h3>تابي / تمارا</h3><p class="sm">دفعة أولى + 3 دفعات شهرية حسب شروط المتجر.</p><div class="big" id="cal-t4">—</div><p class="sm">كل دفعة (قسمة السعر على 4)</p><a class="go" id="cal-l" href="${ALL_SLUG}">قارن أسعار المتاجر ←</a></div><div class="plan"><div class="pt"><b>12 شهراً</b><span>إن وفّر المتجر أو البنك</span></div><h3>تقسيط البنوك</h3><p class="sm">مثال حسابي: قسمة السعر على 12، بافتراض عدم وجود فوائد أو رسوم. ليس عرضا من بنك.</p><div class="big" id="cal-b12">—</div><p class="sm">قسط شهري لمدة سنة</p></div><div class="plan"><div class="pt"><b>خطة مخصصة</b><span>أدخل شروط المتجر</span></div><h3>تمويل بهامش ربح</h3><p class="sm">عدد الشهور: <b id="cal-mv">24</b> · هامش ربح سنوي: <b id="cal-rv">0</b>%</p><input id="cal-m" type="range" min="3" max="36" step="1" value="24" aria-label="عدد الشهور"><input id="cal-r" type="range" min="0" max="30" step="0.5" value="0" aria-label="هامش الربح السنوي"><div class="big" id="cal-cm">—</div><p class="sm">قسط شهري · الإجمالي التقريبي: <b id="cal-ct">—</b></p></div></div></div><div class="card"><p class="note">الحاسبة بتحسب أي سعر تدخله أنت، ومش بتعرض عروض تمويل من عندنا. الشروط النهائية (الموافقة، الرسوم، هامش الربح) بتختلف حسب المتجر وشركة التمويل، فتأكد منها في صفحة المتجر قبل الشراء. لأسعار الجوالات: <a href="/${slugAr('اسعار الجوالات في السعودية')}/">السعودية</a> · <a href="/${slugAr('اسعار الجوالات في الامارات')}/">الإمارات</a> · <a href="/${slugAr('اسعار الجوالات في الكويت')}/">الكويت</a></p></div>
  <h2>أسئلة شائعة عن تقسيط الجوالات</h2><div class="card">${faq.map(([q,a])=>`<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}</div>`;
  write(u,layout({title:`حاسبة تقسيط الجوالات: قسط تابي وتمارا والبنوك | ${SITE}`,desc:'أمثلة حسابية لقسمة سعر الجوال على 4 أو 12 دفعة وخطة مخصصة. ليست عروض تمويل؛ تحقق من الرسوم والشروط لدى المتجر.',canonical:urlOf(u),body,ld:[faqLd(faq)],js:CALC2JS,gulf:true}));
  urls.push({u,p:0.7}); contentLinks.push({u,t:'حاسبة التقسيط (تابي وتمارا)'}); }
// ---------- interactive phone finder ("رشح لي موبايل") ----------
{ const u=FIND_URL; const h1='رشّح لي موبايل حسب الميزانية والاستخدام';
  const FINDERJS=`(function(){
    var C=document.getElementById('pf-c'),B=document.getElementById('pf-b'),BN=document.getElementById('pf-bn'),P=document.getElementById('pf-p'),BR=document.getElementById('pf-br'),OUT=document.getElementById('pf-out'),ST=document.getElementById('pf-st');
    if(!C||!OUT)return;
    var CFG={eg:{min:4000,max:120000,step:1000,def:20000,sym:'ج.م'},sa:{min:300,max:8000,step:100,def:2000,sym:'ر.س'},ae:{min:300,max:8000,step:100,def:2000,sym:'د.إ'},kw:{min:30,max:700,step:10,def:150,sym:'د.ك'}};
    var DATA=null;
    try{var qp=new URLSearchParams(location.search).get('c');var mc=localStorage.getItem('mc');var ic=qp||mc;if(ic&&CFG[ic])C.value=ic;}catch(e){}
    function syncCfg(resetVal){
      var cfg=CFG[C.value]||CFG.eg;
      B.min=cfg.min;B.max=cfg.max;B.step=cfg.step;BN.min=cfg.min;BN.max=cfg.max;BN.step=cfg.step;
      if(resetVal){B.value=cfg.def;BN.value=cfg.def;}
    }
    function score(d,cc,pri,maxB){
      var pr=d.p[cc].v, ram=d.ram||0, sto=d.sto||0, mah=d.mah||0, n5=d.n5?1:0;
      if(pri==='battery') return mah*10+ram*20+(sto/8)-(pr/maxB)*5;
      if(pri==='gaming') return ram*120+(d.s&&d.s.chip?60:0)+(mah/100)+(n5?40:0)+sto*0.2;
      if(pri==='5g') return n5*10000+ram*80+sto*0.5+(mah/200);
      if(pri==='storage') return sto*10+ram*50+(mah/200)-(pr/maxB)*5;
      if(pri==='budget') return -pr+(ram*30+sto*0.3+mah/500);
      return (ram*60+sto*0.4+mah/120+n5*50)+(pr/maxB)*80;
    }
    function render(){
      if(!DATA)return;
      var cc=C.value, maxB=parseFloat(BN.value)||CFG[cc].def, pri=P.value, br=BR.value;
      var list=DATA.filter(function(d){return d.p&&d.p[cc]&&d.p[cc].v>0&&d.p[cc].v<=maxB&&(!br||d.b===br);});
      if(pri==='5g') list.sort(function(a,b){return (b.n5-a.n5)||score(b,cc,pri,maxB)-score(a,cc,pri,maxB);});
      else list.sort(function(a,b){return score(b,cc,pri,maxB)-score(a,cc,pri,maxB);});
      var top=list.slice(0,6);
      ST.textContent=top.length?('أفضل '+top.length+' ترشيحات من أصل '+list.length+' جوال ضمن ميزانيتك'):'لا توجد موديلات مطابقة لهذه الميزانية في الدولة المختارة — جرّب رفع الميزانية.';
      OUT.textContent='';
      top.forEach(function(d,idx){
        var a=document.createElement('a'); a.className='dc'; a.href=d.u+'?c='+cc;
        if(d.im){var im=document.createElement('div');im.className='im';var img=document.createElement('img');img.src=d.im;img.alt=d.n;img.loading='lazy';img.referrerPolicy='no-referrer';im.appendChild(img);a.appendChild(im);}
        var rk=document.createElement('span'); rk.className='pf-rk'; rk.textContent='#'+(idx+1)+' · '+d.b; a.appendChild(rk);
        var nm=document.createElement('span'); nm.className='n'; nm.textContent=d.n; a.appendChild(nm);
        var pr=document.createElement('span'); pr.className='p'; pr.textContent=d.p[cc].l; a.appendChild(pr);
        var specs=[];
        if(d.ram) specs.push('رام '+d.ram+' جيجا');
        if(d.st) specs.push(d.st);
        if(d.mah) specs.push(d.mah+' mAh');
        if(d.n5) specs.push('5G');
        var sp=document.createElement('span'); sp.className='s'; sp.textContent=specs.join(' · ')||(d.s&&d.s.screen||''); a.appendChild(sp);
        var dt=document.createElement('span'); dt.className='note'; dt.textContent=d.p[cc].f?'سعر محدث':'مسجل '+d.p[cc].d; a.appendChild(dt);
        OUT.appendChild(a);
      });
    }
    syncCfg(true);
    fetch('/compare-data.json').then(function(r){return r.json()}).then(function(j){
      DATA=j;
      var bs=[]; j.forEach(function(d){if(d.b&&bs.indexOf(d.b)<0)bs.push(d.b);});
      bs.sort().forEach(function(b){var o=document.createElement('option');o.value=b;o.textContent=b;BR.appendChild(o);});
      render();
    });
    C.addEventListener('change',function(){try{localStorage.setItem('mc',C.value)}catch(e){}syncCfg(true);render();});
    B.addEventListener('input',function(){BN.value=B.value;render();});
    BN.addEventListener('input',function(){B.value=BN.value;render();});
    P.addEventListener('change',render);
    BR.addEventListener('change',render);
  })();`;
  const faq=[
    ['كيف يرشّح الموقع أفضل موبايل لميزانيتي؟','تعتمد الأداة على بيانات الأسعار الفعلية المجمّعة من المتاجر والمواصفات الموثقة (الرام، البطارية، التخزين، ودعم 5G) داخل ميزانيتك دون أي ترشيح مدفوع.'],
    ['هل الأسعار تشمل متاجر مصر والخليج؟','نعم، يمكنك التبديل بين مصر والسعودية والإمارات والكويت بعملة كل دولة، مع توضيح تاريخ وحالة تحديث كل سعر.']];
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › رشّح لي موبايل</nav><h1>${h1}</h1><p class="note">اختر الدولة والميزانية والأولوية (بطارية، ألعاب، 5G، مساحة، أو أفضل قيمة)، وسيرشّح لك الموقع أفضل 6 هواتف متوفرة فعلياً ببيانات المتاجر.</p><div class="pf-box"><div class="pf-grid"><label>الدولة<select id="pf-c"><option value="eg">مصر (ج.م)</option><option value="sa">السعودية (ر.س)</option><option value="ae">الإمارات (د.إ)</option><option value="kw">الكويت (د.ك)</option></select></label><label>أولوية الاستخدام<select id="pf-p"><option value="balanced">أفضل توازن شامل</option><option value="battery">أقوى بطارية</option><option value="gaming">أداء وألعاب (رام ومعالج)</option><option value="5g">دعم شبكات 5G</option><option value="storage">أكبر سعة تخزين</option><option value="budget">الأرخص سعراً</option></select></label><label>الماركة (اختياري)<select id="pf-br"><option value="">كل الماركات</option></select></label><label>الحد الأقصى للميزانية<div style="display:flex;gap:10px;align-items:center"><input id="pf-b" type="range" min="4000" max="120000" step="1000" value="20000" style="flex:1"><input id="pf-bn" type="number" min="30" step="10" value="20000" inputmode="numeric" aria-label="الميزانية بالرقم" style="width:120px"></div></label></div></div><p class="note" id="pf-st" role="status">جارٍ تحميل بيانات الموبايلات...</p><div class="grid" id="pf-out"></div><h2>أسئلة شائعة</h2><div class="card">${faq.map(([q,a])=>`<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}</div>`;
  const appLd={'@context':'https://schema.org','@type':'WebApplication',name:h1,url:urlOf(u),applicationCategory:'UtilitiesApplication',operatingSystem:'Any',inLanguage:'ar',offers:{'@type':'Offer',price:'0',priceCurrency:'USD'}};
  write(u,layout({title:`${h1} | ${SITE}`,desc:'أداة ذكية لترشيح أفضل موبايل حسب ميزانيتك في مصر والسعودية والإمارات والكويت بناءً على أسعار المتاجر الفعلية.',canonical:urlOf(u),body,ld:[appLd,faqLd(faq)],js:FINDERJS,gulf:true}));
  urls.push({u,p:0.8}); contentLinks.push({u,t:'رشّح لي موبايل (أداة اختيار الهاتف)'}); }

// ---------- Gaming & Camera high-intent SEO pages ----------
{
  const gmUrl='/'+slugAr('افضل موبايلات للالعاب ببجي')+'/';
  const gmList=list.filter(d=>{const s=sp_of(d); const r=nRam(d,s)||0; const m=nMah(s.battery)||0; return r>=8&&m>=4500;}).sort((a,b)=>((nRam(b,sp_of(b))||0)*100+(b.net5g?50:0)+b.demand)-((nRam(a,sp_of(a))||0)*100+(a.net5g?50:0)+a.demand)).slice(0,15);
  if(gmList.length>=4){
    const h1='أفضل موبايلات للألعاب وببجي (60/90 فريم) في مصر والخليج';
    const secs=['eg','sa','ae'].map(c=>{const sub=gmList.filter(d=>d.by[c]).slice(0,10);return sub.length?`<h2>أسعار موبايلات الألعاب في ${cityName[c]}</h2><div class="card">${tblFor(sub,c)}</div>`:'';}).join('');
    const faq=[['ما المواصفات المطلوبة لتشغيل ببجي بسلاسة؟','يُنصح بذاكرة رام لا تقل عن 8 جيجابايت ومعالج قوي من الفئة المتوسطة العليا أو الرائدة وبطارية 5000 مللي أمبير لتقليل السخونة واستقرار الإطارات.']];
    const itemList={'@context':'https://schema.org','@type':'ItemList',name:h1,numberOfItems:gmList.length,itemListElement:gmList.map((d,i)=>({'@type':'ListItem',position:i+1,url:urlOf(d.url),name:devName(d)}))};
    const body=`<nav class="cr"><a href="/">الرئيسية</a> › أفضل موبايلات للألعاب</nav><h1>${h1}</h1><p class="note">موبايلات بذاكرة رام 8 جيجا فأكثر وبطاريات قوية لأداء مستقر في الألعاب مثل PUBG وCOD، بأسعار المتاجر المسجلة حتى ${esc(upd)}.</p>${secs}<h2>أسئلة شائعة</h2><div class="card">${faq.map(([q,a])=>`<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}</div>`;
    write(gmUrl,layout({title:`${h1} | ${SITE}`,desc:'أفضل هواتف الألعاب وببجي (رام 8 و12 جيجا) بأسعار المتاجر في مصر والسعودية والإمارات.',canonical:urlOf(gmUrl),body,ld:[itemList,faqLd(faq)],gulf:true}));
    urls.push({u:gmUrl,p:0.8}); contentLinks.push({u:gmUrl,t:'أفضل موبايلات للألعاب وببجي'});
  }
  const cmUrl='/'+slugAr('افضل موبايلات للكاميرا والتصوير')+'/';
  const cmList=list.filter(d=>sp_of(d).camera).sort((a,b)=>b.demand-a.demand).slice(0,15);
  if(cmList.length>=4){
    const h1='أفضل موبايلات للكاميرا والتصوير في مصر والخليج';
    const rows=cmList.map(d=>{const lc=d.countries[0]; const o=d.by[lc][0]; return `<tr><td><a href="${d.url}${lc!=='eg'?'?c='+lc:''}">${esc(devName(d))}</a><br><span class="note">${esc(sp_of(d).camera||'')}</span></td><td>${fmt(o.price)} ${CUR[lc].sym}</td><td><a href="${esc(o.url)}" rel="nofollow noopener sponsored" target="_blank">${esc(o.store)}</a></td></tr>`;}).join('');
    const faq=[['ما الذي يحدد جودة الكاميرا بعيداً عن الميجابكسل؟','حجم المستشعر، التثبيت البصري OIS، فتحة العدسة، ومعالجة الصور في المعالج أهم من عدد الميجابكسل وحده.']];
    const itemList={'@context':'https://schema.org','@type':'ItemList',name:h1,numberOfItems:cmList.length,itemListElement:cmList.map((d,i)=>({'@type':'ListItem',position:i+1,url:urlOf(d.url),name:devName(d)}))};
    const body=`<nav class="cr"><a href="/">الرئيسية</a> › أفضل موبايلات للكاميرا</nav><h1>${h1}</h1><p class="note">موبايلات مميزة بمواصفات الكاميرا الموثقة من المتاجر، مرتبة حسب البحث والطلب في مصر والخليج حتى ${esc(upd)}.</p><div class="card"><table><thead><tr><th>الموبايل والكاميرا</th><th>أقل سعر مسجل</th><th>المتجر</th></tr></thead><tbody>${rows}</tbody></table></div><h2>أسئلة شائعة</h2><div class="card">${faq.map(([q,a])=>`<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}</div>`;
    write(cmUrl,layout({title:`${h1} | ${SITE}`,desc:'قائمة أفضل هواتف التصوير والكاميرا مع مواصفات الكاميرا والأسعار في مصر والسعودية والإمارات.',canonical:urlOf(cmUrl),body,ld:[itemList,faqLd(faq)],gulf:true}));
    urls.push({u:cmUrl,p:0.8}); contentLinks.push({u:cmUrl,t:'أفضل موبايلات للكاميرا والتصوير'});
  }
}
globalThis.__contentLinks=contentLinks;

// ---------- guides hub (real pages only) ----------
{ const u=GH; const cats=['الفئات السعرية','المقارنات (X ضد Y)','التقسيط والشراء','حسب الاستخدام'];
  const cat=t=>/الفرق بين|ضد/.test(t)?cats[1]:/تقسيط|تشتري/.test(t)?cats[2]:/تحت|أقل من|ميزانية/.test(t)?cats[0]:cats[3];
  const SUM={[cats[0]]:'موبايلات ضمن الفئة السعرية حسب أسعار المتاجر وتاريخ تجميعها.',[cats[1]]:'مقارنة بالأرقام: السعر المسجل والمواصفات من المتاجر نفسها.',[cats[2]]:'أدوات ونصايح للتقسيط والشراء، والحساب بسعرك أنت.',[cats[3]]:'قوائم مبنية على الأسعار المسجلة والمواصفات، بدون تقييمات مدفوعة.'};
  const items=contentLinks.filter(x=>!x.hide);
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › أدلة الشراء</nav><h1>أدلة الشراء والمقارنات المصنفة</h1><p class="note">اختر المحور المناسب لاحتياجك. كل صفحة هنا مبنية على أسعار مجمعة فعلا من المتاجر، وتاريخ التجميع مكتوب جنب كل سعر.</p><section class="lp"><div class="gtabs" role="group" aria-label="التصنيف"><button type="button" class="on" data-k="" aria-pressed="true">الكل (${items.length})</button>${cats.map(c=>`<button type="button" data-k="${esc(c)}" aria-pressed="false">${esc(c)} (${items.filter(x=>cat(x.t)===c).length})</button>`).join('')}</div><div class="gg">${items.map(x=>{const c=cat(x.t); return `<a class="gc" data-k="${esc(c)}" href="${x.u}"><div class="gm"><b>${esc(c)}</b><span>أسعار حقيقية</span></div><div class="gt2">${esc(x.t)}</div><div class="gs">${SUM[c]}</div><div class="gr">افتح الصفحة وقارن الأسعار ←</div></a>`;}).join('')}</div></section>`;
  write(u,layout({title:`أدلة الشراء والمقارنات المصنفة | ${SITE}`,desc:'أدلة شراء الموبايلات مصنفة حسب الميزانية والمقارنات والتقسيط والاستخدام، مبنية على أسعار حقيقية من المتاجر.',canonical:urlOf(u),body,gulf:true,js:GUIDEJS}));
  urls.push({u,p:0.7}); }
// ---------- home ----------
{
  const frs=d=>lowest(d).o.state==='fresh'; const top=list.filter(frs).slice(0,24); const drops=list.filter(d=>d.drop&&frs(d)).sort((a,b)=>b.drop.pct-a.drop.pct).slice(0,8);
  const stores=new Set(list.flatMap(d=>d.best.map(o=>o.storeId))).size;
  const nst=[...new Set(list.flatMap(d=>(d.by.eg||[]).filter(o=>o.state==='fresh').map(o=>o.store)))]; const ncs=[...new Set(list.flatMap(d=>d.countries.filter(c=>d.by[c][0].state!=='stale')))];
  const body=`${heroHtml('eg','قارن سعر أي موبايل بين المتاجر، واعرف أقل سعر بين المتاجر اللي بنتابعها (دلوقتي جوميا وراية في مصر). أسعار مصر بتتحدث أوتوماتيك مرتين في اليوم. باقي الدول فيها أسعار مسجلة بتاريخ تجميعها المكتوب على كل سعر.',Object.keys(byBrand),nst.length)}<div class="sec"><h2>الماركات</h2></div><div class="brands">${Object.keys(byBrand).map(k=>`<a href="${brandSlug(BRANDS[k])}">${badge(k,44)}<span>${esc(BRANDS[k].ar)}</span></a>`).join('')}</div>${drops.length?`<div class="sec"><h2>أسعار نزلت</h2><a href="/${slugAr('تخفيضات اسعار الموبايلات')}/">الكل</a></div><div class="grid">${drops.map(cardV2).join('')}</div>`:''}<div class="sec"><h2>الأكثر بحثا</h2><span class="note" id="hrs"></span></div>${hgGrid('eg')}${compareTool('eg',1)}${(globalThis.__cmpPages||[]).length?`<div class="sec"><h2>قارن بين جوالين (X ضد Y)</h2><a href="${globalThis.__cmpHub}">كل المقارنات</a></div><div class="chips">${(globalThis.__cmpPages||[]).slice(0,8).map(x=>`<a href="${x.u}">${esc(x.t)}</a>`).join('')}</div>`:''}<div class="sec"><h2>مقارنات وأفضل اختيارات</h2></div><div class="chips">${contentLinks.filter(x=>!x.hide).map(x=>`<a href="${x.u}">${esc(x.t)}</a>`).join('')}</div><div class="sec"><h2>المتاجر اللي بنتابعها</h2></div><div class="sts">${nst.map(s=>`<span>${esc(s)}</span>`).join('')}</div><div class="trust"><div><b>أسعار من المتاجر مباشرة</b>كل سعر ليه رابط لصفحة المنتج في المتجر نفسه.</div><div><b>تحديث مرتين في اليوم</b>وبنحفظ كل سعر عشان نعرض رسم تاريخ السعر من تاني يوم تسجيل، وبيكتمل مع الوقت.</div><div><b>بدون تقييمات مدفوعة</b>الترتيب حسب البحث على جوجل، مش حسب الإعلانات.</div><div><b>زاحف محترم</b>بنحترم robots.txt وبنزحف بهدوء.</div></div>`;
  const ld=[{'@context':'https://schema.org','@type':'WebSite',name:SITE,url:BASE+'/',inLanguage:'ar',potentialAction:{'@type':'SearchAction',target:BASE+'/?q={q}','query-input':'required name=q'}},{'@context':'https://schema.org','@type':'Organization',name:'معلوماتي',url:'https://www.maelumatii.com/',sameAs:['https://www.maelumatii.com/','https://jobs.maelumatii.com/','https://tools.maelumatii.com/','https://qahwa.maelumatii.com/','https://www.mawaqitak.tech/',BASE+'/']},{'@context':'https://schema.org','@type':'ItemList',name:'موبايلات بأسعار محدثة في مصر',numberOfItems:top.length,itemListElement:top.map((d,i)=>({'@type':'ListItem',position:i+1,url:urlOf(d.url),name:devName(d)}))}];
  write('/',layout({title:`اسعار الموبايلات في مصر النهاردة | ${SITE}`,desc:`اسعار الموبايلات في مصر محدثة أوتوماتيك: قارن سعر ايفون وسامسونج وشاومي بين المتاجر، واعرف أقل سعر.`,canonical:BASE+'/',body,ld,js:GEOJS+HEROJS+CMPJS,cc:'eg',alts:ALTS}));
  urls.push({u:'/',p:1.0});
}
// ---------- search index, sitemap, robots, headers ----------
const sidx=list.map(d=>{const {c,o}=lowest(d); const pr={}; for(const x of d.countries){const ox=d.by[x][0]; pr[x]=ox.state==='stale'?dlbl(ox):`${fmt(ox.price)} ${CUR[x].sym}`;} return {t:devName(d),u:d.url,p:o.state==='stale'?dlbl(o):`${fmt(o.price)} ${CUR[c].sym}`,cs:d.countries,pr,k:(arClean(devName(d)).toLowerCase()+' '+d.model.nameEn.toLowerCase()+' '+d.storage+' '+BRANDS[d.model.brand].en.toLowerCase()+' '+BRANDS[d.model.brand].ar+' سعر').replace(/\s+/g,' ')};});
fs.writeFileSync(path.join(OUT,'search-index.json'),JSON.stringify(sidx));
{ const t=x=>x?String(x).slice(0,90):undefined; const cdat=list.map(d=>{const s=sp_of(d); const p={}; for(const c of d.countries){const o=d.by[c][0]; p[c]={v:Math.round(o.price),l:`${fmt(o.price)} ${CUR[c].sym}`,d:dlbl(o),f:o.state==='fresh'};} return {k:d.key,n:devName(d).replace(/ايفون/g,'آيفون'),u:d.url,im:d.image||'',b:BRANDS[d.model.brand].ar,st:stLabel(d.storage),sto:d.storage,ram:nRam(d,s)||0,n5:d.net5g?1:0,mah:nMah(s.battery)||0,p,s:{screen:nIn(s.screen)?nIn(s.screen)+' بوصة':undefined,chip:t(s.chip),camera:t(s.camera),front:t(s.front),battery:nMah(s.battery)?nMah(s.battery).toLocaleString('en-US')+' مللي أمبير':undefined,charging:t(s.charging),os:t(s.os),weight:nG(s.weight)?nG(s.weight)+' جرام':undefined}};}); fs.writeFileSync(path.join(OUT,'compare-data.json'),JSON.stringify(cdat)); }
fs.writeFileSync(path.join(OUT,'sitemap.xml'),`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(x=>`<url><loc>${urlOf(x.u)}</loc><lastmod>${x.lm&&x.lm!=='Invalid Date'&&/^\d{4}/.test(x.lm)?x.lm:new Date(fetchedAt).toISOString().slice(0,10)}</lastmod><priority>${x.p}</priority></url>`).join('')}</urlset>`);
fs.writeFileSync(path.join(OUT,'robots.txt'),`User-agent: *\nAllow: /\nSitemap: ${BASE}/sitemap.xml\n`);
fs.writeFileSync(path.join(OUT,'llms.txt'),`# ${SITE} (${BASE}/)\n\n> Phone prices, price history, specs and side-by-side comparisons across Egypt (EGP), Saudi Arabia (SAR), UAE (AED), and Kuwait (KWD), updated automatically from store product pages with explicit collection dates.\n\n## Main sections\n- [Egypt mobile prices](${BASE}/)\n- [Saudi mobile prices](${BASE}${countryUrl('sa')})\n- [UAE mobile prices](${BASE}${countryUrl('ae')})\n- [Kuwait mobile prices](${BASE}${countryUrl('kw')})\n- [Phone Finder](${BASE}${FIND_URL})\n- [Installment calculator](${BASE}${CALC_URL})\n- [Gaming & PUBG phones](${BASE}/${slugAr('افضل موبايلات للالعاب ببجي')}/)\n- [Camera phones](${BASE}/${slugAr('افضل موبايلات للكاميرا والتصوير')}/)\n- [Methodology & sources](${BASE}/${slugAr('طريقة جمع الاسعار')}/)\n`);
if(fs.existsSync('favicon.ico')) fs.copyFileSync('favicon.ico',path.join(OUT,'favicon.ico'));
if(fs.existsSync('og-image.png')) fs.copyFileSync('og-image.png',path.join(OUT,'og-image.png'));
fs.writeFileSync(path.join(OUT,'_headers'),`/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: SAMEORIGIN\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n  Strict-Transport-Security: max-age=15552000\n/search-index.json\n  Cache-Control: public, max-age=3600\n`);
fs.writeFileSync(path.join(OUT,'ads.txt'),'google.com, pub-1982414703735990, DIRECT, f08c47fec0942fa0\n');
fs.writeFileSync(path.join(OUT,'_redirects'),`https://mobiles-maelumatii.pages.dev/* https://mobiles.maelumatii.com/:splat 301!\n`);
fs.writeFileSync(path.join(OUT,'bot.html'),`<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>MaelumatiiBot</title><body style="font-family:sans-serif;max-width:600px;margin:40px auto"><h1>MaelumatiiBot</h1><p>زاحف أسعار موبايلات بيقرأ صفحات المنتجات العامة بس، بيحترم robots.txt وبيسيب فاصل 3 ثواني على الأقل بين الطلبات لكل موقع، وبيتشغل كام مرة في اليوم بالكتير.</p></body></html>`);
const summary={devices:list.length,pages:urls.length,brands:Object.keys(byBrand).length,skippedOffers:skipped,offers:offers.length,byCountry:{},byStore:{}};
for(const d of list){ for(const o of d.best){ summary.byCountry[o.country]=(summary.byCountry[o.country]||0)+1; summary.byStore[o.storeId+'_'+o.country]=(summary.byStore[o.storeId+'_'+o.country]||0)+1; } }
fs.writeFileSync('data/summary.json',JSON.stringify(summary,null,1));
console.log(JSON.stringify(summary,null,1)); console.log(list.slice(0,10).map(d=>devName(d)+' '+d.demand.toFixed(0)+' '+d.countries).join('\n'));
