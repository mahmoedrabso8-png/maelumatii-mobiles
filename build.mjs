import fs from 'fs'; import path from 'path';
import { normTitle, parseModel, parseStorage, parseRam, BRANDS, slugAr, arClean } from './lib/norm.mjs';
import {THEMEJS,THEMEBODY,HEROJS,CMPJS,CALC2JS,CSS3,GUIDEJS} from './lib/ui.mjs';
import { dpStatus, DP_MIN_SHARE } from './lib/amazon.mjs';
const STOREN={jumia:'جوميا',raya:'راية',extra:'إكسترا',almanea:'المنيع',apple:'آبل',samsung:'سامسونج'};
const LIVE_STORES=new Set(Object.keys(STOREN));
const BASE = (process.env.BASE_URL || 'https://mobiles.maelumatii.com').replace(/\/$/,'');
const SITE = 'معلوماتي موبايلات';
const OUT = 'docs';
// Self-hosted Cairo/Tajawal faces (scripts/fetch-fonts.mjs). font-display:optional, so a late font never swaps in after paint.
const FONTCSS = fs.existsSync(path.join('lib','fonts.css')) ? fs.readFileSync(path.join('lib','fonts.css'),'utf8') : '';
const CUR = { eg:{code:'EGP',sym:'ج.م',name:'مصر',flag:'<i class="cf">EG</i>'}, ae:{code:'AED',sym:'د.إ',name:'الإمارات',flag:'<i class="cf">AE</i>'}, sa:{code:'SAR',sym:'ر.س',name:'السعودية',flag:'<i class="cf">SA</i>'}, kw:{code:'KWD',sym:'د.ك',name:'الكويت',flag:'<i class="cf">KW</i>'} };
const CORDER = ['eg','sa','ae','kw'];
// 4G/5G variant splits: for these model keys the base listing is the 4G variant (verified against manufacturer spec pages, Nov 30).
// Offer/Noon titles naming 5G belong to the separate 5G variant and are excluded from the base listing.
const VARIANT5G_EXCLUDE=new Set(['xiaomi-redmi-note-15','samsung-galaxy-a06','xiaomi-redmi-note-14-pro','xiaomi-redmi-15','xiaomi-redmi-15c','infinix-hot-60i','xiaomi-redmi-a7-pro']);
const today = new Date().toISOString().slice(0,10);
const esc = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const fmt = n => Math.round(n).toLocaleString('en-US');
// The number and the currency are isolated runs, so the same order renders on every card whatever the currency:
// "108,185 ج.م" and "6,699 ر.س" used to come out mirrored from each other.
const money = (n,c) => `<bdi>${fmt(n)}</bdi> <bdi>${CUR[c].sym}</bdi>`;
const urlOf = p => BASE + encodeURI(p);
// Amazon rows collected from the product page carry the LOWEST NEW OFFER price, not the buybox
// price, so the store name says which number the reader is looking at (owner decision, 7 Dec 2026).
// Only offers the dp collector refreshed carry dpPrice; older search-collected rows keep the plain name.
const sName = o => o && o.storeId==='amazon' && o.dpPrice ? 'أمازون · أقل عرض جديد' : (o ? o.store : '');

// ---------- load offers ----------
const AMZ_TAGS={eg:'zezo008-21',ae:'zezo090-21',sa:'zezo0b8-21'};
const affUrl=o=>{ if(o.storeId!=='amazon'||!/^https:\/\/www\.amazon\.(eg|ae|sa)\//.test(o.url)) return o.url; const tag=AMZ_TAGS[new URL(o.url).hostname.split('.').pop()]; if(!tag) return o.url; const u=new URL(o.url); u.searchParams.set('tag',tag); return u.toString(); };
const NOON={}; { try{ for(const l of fs.readFileSync('data/noon_links.csv','utf8').trim().split('\n').slice(1)){ const p=l.split(','); if(p.length!==4) continue; const m=parseModel(p[1].replace(/\(.*?\)/,'')); const st=parseStorage(p[1]); if(!m||!st||!/^https:\/\/s\.noon\.com\//.test(p[3])) continue; if(p[0]==='Egypt'&&m.key==='xiaomi-redmi-note-15'&&st===256&&!/4g/i.test(p[2])) continue; if(VARIANT5G_EXCLUDE.has(m.key)&&/5g/i.test(p[1])) continue; const c={UAE:'ae',KSA:'sa',Egypt:'eg'}[p[0]]; if(c) (NOON[`${m.key}-${st}`]=NOON[`${m.key}-${st}`]||{})[c]={url:p[3].trim(),orig:p[2]}; } }catch{} }
// spec citations point at Amazon too, so they get the tag as well (8 Dec 2026, Main's call)
const affAny=u=>/^https:\/\/www\.amazon\.(eg|ae|sa)\//.test(String(u||''))?affUrl({storeId:'amazon',url:u}):u;
const amzSearchUrl=(d,cc='eg')=>`https://www.amazon.${cc}/s?k=`+encodeURIComponent(d.model.nameEn+' '+d.storage+'GB')+'&tag='+AMZ_TAGS[cc];
const extBtns=(d,only)=>{ const nl=NOON[d.key]; const out=[]; if(nl) for(const c of Object.keys(nl)){ if(only&&c!==only) continue; out.push(`<a class="btn-sec" href="${esc(nl[c].url)}" target="_blank" rel="nofollow sponsored noopener">${CUR[c].flag} نون ${CUR[c].name}</a>`);} for(const c of ['eg','sa','ae']){ if(only&&c!==only) continue; if(!d.best.some(o=>o.storeId==='amazon'&&o.country===c)) out.push(`<a class="btn-sec" href="${AMZ[d.key]&&AMZ[d.key][c]?affUrl({storeId:'amazon',url:AMZ[d.key][c].url}):amzSearchUrl(d,c)}" target="_blank" rel="nofollow sponsored noopener">${CUR[c].flag} أمازون ${CUR[c].name}</a>`); } return out; };

const rawDir='data/raw'; let offers=[]; const fetchedTimes=[]; const storeReport={};
for(const f of fs.readdirSync(rawDir)){ const j=JSON.parse(fs.readFileSync(path.join(rawDir,f),'utf8')); offers.push(...j.offers.filter(o=>o.storeId!=='amazon').map(o=>({...o,url:affUrl(o),fetchedAt:j.fetchedAt}))); fetchedTimes.push(j.fetchedAt); Object.assign(storeReport,{}); }

// Amazon is a link, not a price (8 Dec 2026). Amazon's linking requirements allow a site to show
// their prices only where Amazon serves the display or the data comes from their Product Advertising
// / Creators API, and neither is open to us. The dp files still hold the ASIN per device and country,
// so the Amazon row becomes a tagged product link instead of a number.
const AMZ={}; const AMZT={};
for(const f of fs.readdirSync(rawDir)){
  if(!/^amazon_dp_/.test(f)) continue;
  let j; try{ j=JSON.parse(fs.readFileSync(path.join(rawDir,f),'utf8')); }catch{ continue; }
  for(const o of j.offers||[]){ const m=parseModel(o.title), st=parseStorage(o.title); if(!m||!st) continue; const k=`${m.key}-${st}`; (AMZ[k]=AMZ[k]||{})[o.country]={url:o.url}; AMZT[k]=o.title; }
}
// Devices we have published before, by the name we published them under. Amazon dp titles used to be
// the only source of a name for a device with no price, so a device that lost its last offer and had no
// dp entry dropped out of the build entirely: no page, no sitemap row, and its URL 404'd (12 Dec 2026).
// data/titles.json is keyed by the published slug and only holds names that parse back to that same
// slug, so this seeds identity without inventing a device or a URL.
const TITLES={}; { try{
  const j=JSON.parse(fs.readFileSync('data/titles.json','utf8'));
  for(const [slug,name] of Object.entries(j)){
    const m=parseModel(name), st=parseStorage(name); if(!m||!st) continue;
    const back=slugAr(`سعر ${m.nameAr} ${st>=1024?`${st/1024} تيرا`:`${st} جيجا`}`);
    if(back!==slug.replace(/^\/|\/$/g,'')) continue;   // identity check: a wrong parse must not create a page
    TITLES[`${m.key}-${st}`]=name;
  }
}catch{} }
// Dedupe on the device and the store, never on the offer URL: Apple publishes every storage variant
// of a model on one buy page, so eleven UAE offers share five URLs, and keying on the URL threw six
// devices with a real price out of the build (8 Dec 2026). One row per device per store, cheapest
// wins; the other rows stay in data/raw for the history.
{ const groups=new Map(); for(const o of offers){ const m=parseModel(o.title), st=parseStorage(o.title); const k=(m&&st)?`${o.storeId}|${o.country}|${m.key}-${st}`:o.url; if(!groups.has(k)) groups.set(k,[]); groups.get(k).push(o); }
  const uniq=[]; for(const g of groups.values()){ let best=g[0]; for(const o of g){ if(String(o.fetchedAt)>String(best.fetchedAt)) best=o; } // newest collection wins
    for(const o of g){ if(String(o.fetchedAt)===String(best.fetchedAt)&&o.price<best.price) best=o; } // cheapest within that collection
    uniq.push(best); }
  offers=uniq; }
// 2B (storeId 'twob') is out of the comparison as of 7 Dec 2026. Their product pages show a compare-at
// "was" price next to the selling price, and the collector stored the "was" figure: iPhone 18 Pro Max
// 256GB was stored at 163,499 while 2B's selling price was 115,799, and the same pattern ran across all
// 85 pages that carried a 2B row (+36% to +92% over every other store, always the highest row). 2B now
// answers 403 to us, so the rows cannot be re-read or corrected. The snapshot stays in data/raw/twob.json
// as history; it is never rendered, counted for freshness, or used in a cheapest-price comparison.
offers=offers.filter(o=>o.storeId!=='twob');
const fetchedAt = fetchedTimes.sort().slice(-1)[0] || new Date().toISOString();
// ---------- Amazon feed honesty ----------
// The footer stamp is the time of the collection attempt, NOT the age of every price: the Amazon
// dp files are collected on their own schedule and can be days old while the run itself is minutes
// old. So the page states the age of the price data it is actually serving, per market, and says
// when a market's coverage is too thin to read as a full price list. Same 36h window stateOf() uses.
const FRESH_H = 36;
const ageAr = h => { if(h==null||!isFinite(h)) return ''; if(h<1) return 'أقل من ساعة'; if(h<48) return `${Math.max(1,Math.round(h))} ساعة`; const d=Math.round(h/24); return d===1?'يوم واحد':d===2?'يومين':`${d} أيام`; };
// أقدم سعر معروض، لا آخر محاولة: الختم في الفوتر هو وقت المحاولة، فصفحة بُنيت على أسعار قديمة
// تقرأ كأنها حديثة. فوق ثماني ساعات (والحارس يعدّ المتجر متأخرًا عند ست) الصفحة تقولها بصراحة (19 Dec، أحمد).
const OLDEST_NOTE_H = 8;
const oldestOfferAt = offers.reduce((min, o) => { const t = Date.parse(o.fetchedAt || fetchedAt) || Infinity; return t < min ? t : min; }, Infinity);
const oldestOfferAgeH = isFinite(oldestOfferAt) ? (Date.now() - oldestOfferAt) / 36e5 : null;
const oldestNote = oldestOfferAgeH !== null && oldestOfferAgeH > OLDEST_NOTE_H
  ? `<br><b>أقدم سعر معروض في الصفحة اتجمع قبل ${ageAr(oldestOfferAgeH)}، فممكن يكون اتغير في المتجر من ساعتها.</b>`
  : '';
const AMZ_C = ['eg','sa','ae'];
function amzNotice(){
  // Amazon is a tagged link only since 8 Dec 2026 (no price rows on any page), so there is no
  // Amazon price on the page for this notice to describe. It stays here for the day Amazon
  // prices return; until then it renders nothing rather than warning about prices nobody sees.
  if(!LIVE_STORES.has('amazon')) return '';
  const st = dpStatus();
  const rows = [];
  for(const c of AMZ_C){
    let at=0, n=0;
    try { const j=JSON.parse(fs.readFileSync(`data/raw/amazon_dp_${c}.json`,'utf8')); at=Date.parse(j.fetchedAt)||0; n=(j.offers||[]).length; } catch {}
    if(!at || !n) continue;
    const h=(Date.now()-at)/36e5;
    const m=(st&&st.markets&&st.markets[c])||null;
    const targets=m?m.targets:0, priced=m?m.refreshed:0, share=targets?priced/targets:0;
    const thin=!m||share<DP_MIN_SHARE;
    if(h<=FRESH_H && !thin) continue;
    const dt=new Date(at).toLocaleDateString('ar-EG-u-nu-latn',{day:'numeric',month:'long',year:'numeric',timeZone:'Africa/Cairo'});
    const cov=targets?`وفي آخر محاولة تجميع تجدّد ${priced} من ${targets} منتجًا (${Math.round(share*100)}%)، `:'';
    rows.push(h>FRESH_H
      ? `<li><b>أمازون ${CUR[c].name}</b>: الأسعار المعروضة بتاريخ ${dt}، أي عمرها ${ageAr(h)}، وهذا خارج الـ${FRESH_H} ساعة التي نعتبرها محدّثة. ${cov}والباقي بتاريخ أقدم. هذه آخر الأسعار المسجلة لدينا وليست سعرًا حاليًا، تحقّق من صفحة المتجر قبل الشراء.</li>`
      : `<li><b>أمازون ${CUR[c].name}</b>: ${cov}والباقي معروض بتاريخ تجميعه المكتوب بجانبه.</li>`);
  }
  if(!rows.length) return '';
  return `<div class="card" id="amz" style="border-inline-start:4px solid #b45309;margin-bottom:14px"><b style="display:block;margin-bottom:6px">حالة أسعار أمازون</b><ul style="margin:0;padding-inline-start:18px;line-height:1.9">${rows.join('')}</ul></div>`;
}
const BAD = /(pre-?order|reservation|حجز مسبق|حافظة|حافظه|واقي|شاشة حماية|جراب|كفر|case|cover|protector|(?<!with )\bcharger\b|renewed|refurbished|used|مجدد|مستعمل|open box|اوبن بوكس)/i;
const BUNDLE = /\+\s*[^+]{2,40}(free|هدية|مجان)/i;
const MIN = { EGP:1500, AED:150, SAR:150, KWD:15 };
// A price only counts as having dropped at 1% or more, in one place for the whole site (owner decision, 8 Dec 2026).
const DROP_MIN_PCT=1;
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
// some stores refuse to serve product images to other sites (hotlink/WAF block); skip their hosts
const IMG_BLOCK=/(?:^|\/\/)(?:[^\/]*\.)?2b\.com\.eg\//i;
const imgOk=u=>!!u&&!IMG_BLOCK.test(u);
// A search-collected Amazon row is a recorded price, not a live read, so it stays 'stale';
// a dp-collected row (dpPrice) is a live read and uses the same 36h/168h rule as every other store.
const stateOf=o=>{ if(o.storeId==='amazon'&&!o.dpPrice) return 'stale'; const h=(Date.now()-new Date(o.fetchedAt||fetchedAt).getTime())/36e5; return h<=36?'fresh':h<=168?'recheck':'stale'; };
const STL={fresh:'',recheck:'يحتاج إعادة تأكيد',stale:''};
const dlbl=o=>'بتاريخ '+new Date(o.fetchedAt||fetchedAt).toLocaleDateString('ar-EG-u-nu-latn',{day:'numeric',month:'long',timeZone:'Africa/Cairo'});
const MKT=o=>o&&o.marketplace?' <span class="mk" title="بائع خارجي على جوميا (ماركت بليس)">بائع خارجي</span>':'';
const MKTT=o=>o&&o.marketplace?' (بائع خارجي)':'';
// best price per store+country per device
for(const d of devices.values()){
  const best=new Map();
  for(const o of d.offers){ const k=o.storeId+o.country+(o.marketplace?'-mp':''); const b=best.get(k); if(!b||o.price<b.price) best.set(k,o); }
  d.best=[...best.values()]; for(const o of d.best) o.state=stateOf(o);
  d.by={}; for(const o of d.best){ (d.by[o.country]=d.by[o.country]||[]).push(o); }
  const rk={fresh:0,recheck:1,stale:2};
  for(const c in d.by) d.by[c].sort((a,b)=>rk[a.state]-rk[b.state]||a.price-b.price);
  d.countries=CORDER.filter(c=>d.by[c]).sort((a,b)=>rk[d.by[a][0].state]-rk[d.by[b][0].state]);
  d.image=(d.best.find(o=>imgOk(o.image)&&o.storeId==='amazon'&&!BUNDLE.test(o.title))||d.best.find(o=>imgOk(o.image)&&!BUNDLE.test(o.title))||{}).image||null;
  const ramEnt=Object.entries(d.rams).sort((a,b)=>b[1]-a[1]);
  d.ram=ramEnt[0]?.[0]||null;
  const mTok=String(d.model.nameEn||'').toLowerCase().split(/[^a-z0-9+]+/).filter(Boolean);
  const mPhrase=mTok.join(' ');
  const SUFFIX=new Set(['i','x','s','c','nfc','plus','pro','max','lite','se','fe','neo','prime']);
  const sameModel=o=>{ if(!mPhrase) return false; const t=String(o.title||'').toLowerCase().replace(/[^a-z0-9.+]+/g,' ').replace(/\s+/g,' ').trim(); const i=t.indexOf(mPhrase); if(i<0) return false; if(i>0&&/[a-z0-9.+]/.test(t[i-1])) return false; const after=t.slice(i+mPhrase.length); if(after&&/[a-z0-9.+]/.test(after[0])) return false; const nxt=(after.trim().split(' ')[0]||''); return !SUFFIX.has(nxt); };
  const altRam={};
  const seenUrl=new Set();
  for(const o of d.offers){ if(!o.url||seenUrl.has(o.url)) continue; seenUrl.add(o.url); if(!sameModel(o)) continue; const r=parseRam(o.title); if(r&&String(r)!==String(d.ram)) altRam[r]=(altRam[r]||0)+1; }
  d.ramAlts=Object.entries(altRam).filter(([,n])=>n>=2).sort((a,b)=>b[1]-a[1]).map(([r])=>r);
}
const modelImg=new Map();
for(const d of devices.values()){ if(imgOk(d.image)&&!modelImg.has(d.model.key)) modelImg.set(d.model.key,d.image); }
for(const d of devices.values()){ if(!imgOk(d.image)) d.image=modelImg.get(d.model.key)||(d.offers.find(o=>imgOk(o.image))||{}).image||null; }
// ---------- demand ----------
const ac=JSON.parse(fs.readFileSync('data/autocomplete.json','utf8'));
const demand=new Map(); const cw={eg:1.0,sa:0.8,ae:0.6};
for(const [gl,qs] of Object.entries(ac)) for(const list of Object.values(qs)) list.forEach((sug,i)=>{ const m=parseModel(sug); if(m){ demand.set(m.key,(demand.get(m.key)||0)+ (12-i)*cw[gl]); } });
for(const d of devices.values()) d.demand=demand.get(d.model.key)||0;
// ---------- history ----------
let hist={}; try{hist=JSON.parse(fs.readFileSync('data/history.json','utf8'));}catch{}
for(const d of devices.values()){
  const h=hist[d.key]=hist[d.key]||{};
  // Each point is [date, price, storeId]: the store that produced the day's price. Added 7 Dec 2026, after
  // 2B's compare-at prices sat in this file with no way to tell which store they came from. Older points
  // carry only [date, price]; the store is unknown for those and must not be guessed.
  // The chart is labelled «أقل سعر يومي», so the day's point is the CHEAPEST live offer, not the freshest
  // one. It used to take d.by[c][0], which ranks freshness first, so a fresh but pricier offer could become
  // the day's point (owner decision, 7 Dec 2026).
  for(const c of d.countries){
    const live=d.by[c].filter(o=>o.state!=='stale'); if(!live.length) continue;
    const arr=h[c]=h[c]||[]; const cheap=live.reduce((a,b)=>b.price<a.price?b:a); const p=cheap.price;
    const last=arr[arr.length-1];
    // A point is only written when it can be compared honestly. If the cheapest offer has switched
    // store since the last point and the price has moved implausibly, the new number is a different
    // offer on the same key, not a price for this phone: that is how this file came to hold a 3,435
    // point beside a 936 point for the same device on 7 Dec 2026 (dp feed reading a third-party
    // "New from" price). The day's point stays what it was rather than recording a false step.
    if(last && last[0]!==today && last[2] && cheap.storeId && last[2]!==cheap.storeId && Math.abs(p-last[1])>last[1]*0.4) continue;
    if(last&&last[0]===today){ last[1]=p; last[2]=cheap.storeId; } else arr.push([today,p,cheap.storeId]);
  }
  d.hist=h;
  // price drop: only a like-for-like move counts — same store on both points, and no gap in the series
  // One definition of a price drop for the whole site: the page, the hub sections, the card badge, the home page
  // and drops.json all read d.drop, so the floor lives here and nowhere else (owner decision, 8 Dec 2026).
  // Below 1% a move is rounding noise on a phone price, and two thresholds for one word is how a reader ends up
  // arguing with the page: the page showed 7 drops while the feed carried 6.
  d.drop=null; for(const c of d.countries){ const arr=(h[c]||[]).filter(pt=>LIVE_STORES.has(pt[2])); if(!arr||arr.length<2) continue;
    const a=arr[arr.length-2], b=arr[arr.length-1];
    if(!a[2]||!b[2]||a[2]!==b[2]) continue;                        // different or unknown store: not a price change
    const days=(Date.parse(b[0])-Date.parse(a[0]))/86400000;
    if(!(days>=0&&days<=2)) continue;                              // a gap in the series is not a drop
    const prev=a[1], cur=b[1]; if(cur<prev*(1-DROP_MIN_PCT/100)){ const pct=Math.round((prev-cur)/prev*100*10)/10; if(!d.drop||pct>d.drop.pct) d.drop={c,prev,cur,pct}; }
    // A rise is the same test the other way: same store on both points, no gap, 1% floor. It exists so
    // the home page can say what went up as well as what went down, from one definition (19 Dec 2026).
    if(cur>prev*(1+DROP_MIN_PCT/100)){ const pct=Math.round((cur-prev)/prev*100*10)/10; if(!d.rise||pct>d.rise.pct) d.rise={c,prev,cur,pct}; } }
}
fs.writeFileSync('data/history.json',JSON.stringify(hist));
// ---------- catalogue devices with no readable price ----------
// The retired dp files still list one device per key, so they seed identity and nothing else: the model,
// the storage, the specs, the fact that the device is in our catalogue. They never seed a price, an old
// price or a "last seen at" figure a reader could take for today's (Main, 8 Dec 2026). These devices keep
// their page at 200 with the name, the specs and the tagged store links, and they stay out of the strip,
// the hub lists, the drops feed and the comparisons, because every one of those reads `list`, which still
// holds only devices with a readable price.
const NO_PRICE=[];
{ const keys=new Set([...Object.keys(AMZ),...Object.keys(hist),...Object.keys(TITLES)]);
  for(const k of keys){ if(devices.has(k)) continue; const t=AMZT[k]||TITLES[k]; if(!t) continue; const m=parseModel(t), st=parseStorage(t); if(!m||!st) continue;
    NO_PRICE.push({key:k,model:m,storage:st,offers:[],best:[],by:{},countries:[],rams:{},net5g:0,sim:{},demand:demand.get(m.key)||0,hist:hist[k]||{},noPrice:true}); } }

// A device page states a price in more than one place: the lead note, the price card, the recorded-prices
// note, the band note, the specs note. The rule is no ad intent chip inside any element whose text talks
// about a price, so every paragraph on a device page carries the skip class rather than the two we
// happened to remember.
const skipPriceNotes = h => h.replace(/<p class="note"/g,'<p class="note google-anno-skip"').replace(/<p><span class="badge"/g,'<p class="google-anno-skip"><span class="badge"');

// ---------- naming ----------
const stLabel = s => s>=1024? `${s/1024} تيرا`: `${s} جيجا`;
const devName = d => `${d.model.nameAr} ${stLabel(d.storage)}`;
const devSlug = d => '/'+slugAr(`سعر ${devName(d)}`)+'/';
const brandOf = d => BRANDS[d.model.brand];
const brandSlug = b => '/'+slugAr(`سعر موبايلات ${b.ar}`)+'/';
const ALL_SLUG = '/'+slugAr('أسعار الموبايلات')+'/';
const list = [...devices.values()].filter(d=>d.countries.length).sort((a,b)=> b.demand-a.demand || a.model.nameEn.localeCompare(b.model.nameEn) || a.storage-b.storage);
for(const d of list){ d.url=devSlug(d); }

// Every device this build publishes, written back into the name map it reads from. The floor above can
// only recreate a URL it has a name for, so a hand-kept list falls behind the catalogue exactly when it
// matters (six devices on 12 Dec 2026). This makes the map complete by construction: a device that has a
// price today is remembered the day it loses its last offer. Entries are merged, never dropped, and every
// name here is the one the page itself renders, so it parses back to the same slug.
{ const map={};
  try{ Object.assign(map,JSON.parse(fs.readFileSync('data/titles.json','utf8'))); }catch{}
  const put=(d)=>{ map[devSlug(d).replace(/^\/|\/$/g,'')]=`${d.model.nameAr} ${stLabel(d.storage)}`; };
  for(const d of list) put(d);
  for(const d of NO_PRICE) put(d);
  fs.writeFileSync('data/titles.json',JSON.stringify(Object.fromEntries(Object.entries(map).sort()),null,1)+'\n');
}
// ---------- retired device pages ----------
// A page that cannot show a price and cannot send the reader to the product is not thin, it is empty: a title,
// a sentence saying we do not know, and a spec table. data/retired-devices.json holds those pages by slug with
// the reason and the date. It is an input the build reads, not a record someone keeps beside an automated
// action: retired-pages.json drifted 47 pages behind in a day that way (20 Dec 2026).
// A slug in the file is not built while the device has no price. If the device gains a price it comes back as a
// normal page, and the build says so on every run, because we stop publishing the page and not the device.
// The file is read strictly. A missing or malformed list would put all 82 pages back on the site with every other
// control green, since nothing else counts them, so that case stops the build instead of passing quietly.
const RETIRED_PATH='data/retired-devices.json';
const RETIRED_DEVICES=new Set();
{
  let raw; try{ raw=fs.readFileSync(RETIRED_PATH,'utf8'); }
  catch(e){ console.error(`Build refused: cannot read ${RETIRED_PATH} (${e.code||e.message}). It is the list of pages we do not publish; without it every one of them comes back.`); process.exit(1); }
  let arr; try{ arr=JSON.parse(raw); }
  catch(e){ console.error(`Build refused: ${RETIRED_PATH} is not valid JSON (${e.message}).`); process.exit(1); }
  if(!Array.isArray(arr)){ console.error(`Build refused: ${RETIRED_PATH} must be a JSON array of slugs or {slug} objects.`); process.exit(1); }
  for(const x of arr){ const u=typeof x==='string'?x:(x&&x.slug); if(u) RETIRED_DEVICES.add(String(u).replace(/^\/|\/$/g,'')); }
}
let RETIRED_SKIPPED=0;
{ const keep=[]; for(const d of NO_PRICE){ const s=decodeURIComponent(devSlug(d)).replace(/^\/|\/$/g,''); if(RETIRED_DEVICES.has(s)){ RETIRED_SKIPPED++; continue; } keep.push(d); }
  NO_PRICE.length=0; NO_PRICE.push(...keep); }
const RETIRED_BACK=list.filter(d=>RETIRED_DEVICES.has(decodeURIComponent(devSlug(d)).replace(/^\/|\/$/g,'')));


const primaryCountry = d => d.countries[0];
const lowest = d => { const c=primaryCountry(d); return {c,o:d.by[c][0]}; };

// ---------- templates ----------
const CSS = '';
const SEARCHJS = `(function(){var i=document.getElementById('q'),r=document.getElementById('sr'),D=null,CC=(document.body.getAttribute('data-cc')||'');function n(s){return String(s).toLowerCase().replace(/[آأإ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[٠-٩]/g,function(d){return '٠١٢٣٤٥٦٧٨٩'.indexOf(d)}).replace(/\\s+/g,' ').trim()}function load(c){if(D)return c();fetch('/search-index.json').then(function(x){return x.json()}).then(function(j){D=j;c()})}i.addEventListener('input',function(){var q=n(i.value);if(q.length<2){r.style.display='none';return}load(function(){var t=q.split(' '),o=[];for(var k=0;k<D.length&&o.length<12;k++){var e=D[k],ok=true;for(var z=0;z<t.length;z++){if(e.k.indexOf(t[z])<0){ok=false;break}}if(ok&&CC&&e.cs&&e.cs.indexOf(CC)<0){ok=false}if(ok)o.push(e)}r.textContent='';if(o.length){o.forEach(function(e){var u=String(e.u||'');if(u.charAt(0)!=='/'||!/^[\\u0621-\\u064Aa-zA-Z0-9%/-]*$/.test(u.slice(1)))return;var a=document.createElement('a');a.href=CC?u+'?c='+CC:u;var s=document.createElement('span');s.textContent=String(e.t||'');var m=document.createElement('small');m.textContent=String((CC&&e.pr&&e.pr[CC])||e.p||'');a.appendChild(s);a.appendChild(m);r.appendChild(a)})}else{var a=document.createElement('a');var s=document.createElement('span');s.textContent=(document.getElementById('sre')||{}).textContent||'';a.appendChild(s);r.appendChild(a)}r.style.display='block'})});document.addEventListener('click',function(e){if(!r.contains(e.target)&&e.target!==i)r.style.display='none'})})();`;
const CALCJS = `(function(){var P=document.getElementById('cal-p');if(!P)return;var C=document.getElementById('cal-c'),M=document.getElementById('cal-m'),R=document.getElementById('cal-r');function f(x){return x.toLocaleString('en-US',{maximumFractionDigits:(Math.round(x*100)%100)?2:0})}function go(){var p=parseFloat(P.value)||0,sym=C.value;function set(id,v){document.getElementById(id).textContent=p>0?f(v)+' '+sym:'\u2014'}set('cal-t4',p/4);set('cal-b12',p/12);var m=parseInt(M.value,10)||1;var r=parseFloat(R.value)||0;var tot=p*(1+(r/100)*(m/12));set('cal-cm',tot/m);set('cal-ct',tot);document.getElementById('cal-mv').textContent=m;document.getElementById('cal-rv').textContent=r}P.addEventListener('input',go);C.addEventListener('change',go);M.addEventListener('input',go);R.addEventListener('input',go);go()})();`;
const XCCJS = `(function(){function g(c){var a=document.querySelectorAll('[data-xcc]');for(var i=0;i<a.length;i++)a[i].style.display=a[i].getAttribute('data-xcc')===c?'':'none'}try{var qp=null;try{qp=new URLSearchParams(location.search).get('c')}catch(x){}var m=qp;if(!m){try{m=localStorage.getItem('mc')}catch(x){}}if(m==='sa'||m==='ae'){g(m);return}if(m==='eg'){return}try{if(sessionStorage.getItem('xgeo')){return}sessionStorage.setItem('xgeo','1')}catch(x){return}fetch('/cdn-cgi/trace').then(function(r){return r.text()}).then(function(t){var l=(t.match(/loc=([A-Z]{2})/)||[])[1];var c={SA:'sa',AE:'ae'}[l];if(c)g(c)}).catch(function(){})}catch(e){}})();`;
const TABSJS = `(function(){function cday(){try{return new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Cairo'})}catch(e){return ''}}function upCards(){var t=cday();var cs=document.querySelectorAll('.best[data-day]');for(var i=0;i<cs.length;i++){var el=cs[i];if(el.getAttribute('data-day')===t){var lab=el.querySelector('.lab');if(lab&&el.getAttribute('data-lab-today'))lab.textContent=el.getAttribute('data-lab-today');var dt=el.querySelector('.dtd');if(dt&&dt.getAttribute('data-today'))dt.textContent=dt.getAttribute('data-today');}}}function pick(c,save,keepH1){if(!c)return;if(save){try{localStorage.setItem('mc',c)}catch(e){}}var h1=keepH1?null:document.querySelector('h1[data-h1-map]');if(h1){try{var hm=JSON.parse(h1.getAttribute('data-h1-map')||'{}');if(hm[c]){h1.textContent=hm[c];document.title=hm[c]+' | معلوماتي موبايلات';}}catch(e){}}[].forEach.call(document.querySelectorAll('.cur a'),function(a){var on=a.getAttribute('data-c')===c;a.classList.toggle('on',on);if(on)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});var top3=document.querySelector('.top3');if(top3){var cards=top3.querySelectorAll('.best[data-cc]');cards.forEach(function(el){el.classList.remove('active-cc');var b=el.querySelector('a');if(b){b.classList.remove('btn-buy');b.classList.add('btn-sec');}});var target=top3.querySelector('.best[data-cc="'+c+'"]');if(target){target.classList.add('active-cc');var tb=target.querySelector('a');if(tb){tb.classList.remove('btn-sec');tb.classList.add('btn-buy');}top3.prepend(target);}}var btns=document.querySelectorAll('.tabs button');if(btns.length){var hasBtn=[].some.call(btns,function(b){return b.dataset.c===c});if(hasBtn){btns.forEach(function(x){x.classList.toggle('on',x.dataset.c===c)});document.querySelectorAll('div[data-c],table[data-c]').forEach(function(p){p.style.display=p.getAttribute('data-c')===c?'':'none'});}}var hs=document.getElementById('histSec');if(hs){var hasChart=!!hs.querySelector('div[data-c="'+c+'"]');hs.style.display=hasChart?'':'none';}var gvb=document.querySelector('.gvb[data-summaries]');if(gvb){try{var sm=JSON.parse(gvb.getAttribute('data-summaries')||'{}');var sT=JSON.parse(gvb.getAttribute('data-summaries-today')||'{}');var dd=JSON.parse(gvb.getAttribute('data-days')||'{}');var sumEl=gvb.querySelector('.gvb-sum');var ss=(dd[c]&&dd[c]===cday()&&sT[c])?sT[c]:sm[c];if(ss){gvb.style.display='';if(sumEl)sumEl.textContent=ss;}}catch(e){}}var gsb=document.querySelector('.gsb[data-gsb]');if(gsb){try{var gm=JSON.parse(gsb.getAttribute('data-gsb')||'{}');var gT=JSON.parse(gsb.getAttribute('data-gsb-today')||'{}');var gd=JSON.parse(gsb.getAttribute('data-days')||'{}');var bm=JSON.parse(gsb.getAttribute('data-buy')||'{}');var gp=gsb.querySelector('.p');var gbuy=gsb.querySelector('.b.buy');var gs=(gd[c]&&gd[c]===cday()&&gT[c])?gT[c]:gm[c];if(gs&&gp)gp.textContent=gs;if(bm[c]&&gbuy){gbuy.href=bm[c].url;gbuy.textContent='شوف '+bm[c].store;}}catch(e){}}}document.querySelectorAll('.tabs button').forEach(function(b){b.onclick=function(){pick(b.dataset.c,true)}});var qp=null;try{qp=new URLSearchParams(location.search).get('c')}catch(e){}var mc=null;try{mc=localStorage.getItem('mc')}catch(e){}var init=qp||mc;if(init&&/^(eg|sa|ae|kw)$/.test(init)){pick(init,!!qp);}var dflt=document.querySelector('.best[data-cc]');if(dflt)pick(dflt.getAttribute('data-cc'),false,true);upCards();})();`;
const GULF=[['اللي لازم تعرفه عن','ما يجب أن تعرفه عن'],['المتاجر اللي بنتابعها','المتاجر التي نتابعها'],['ولو فيه فرق كبير بين متجرين على نفس الموديل، فغالبًا السبب الضمان أو نسخة إقليمية أو سعة مختلفة، مش إنه أرخص.','وإذا كان الفرق كبيرًا بين متجرين على نفس الموديل فالسبب غالبًا الضمان أو نسخة إقليمية أو سعة مختلفة، لا أنه أرخص.'],['ولو أقل سعر جاي من بائع خارجي على جوميا (ماركت بليس)، فالتوصيل والضمان بيبقوا من البائع مش من جوميا نفسها.','وإذا كان أقل سعر من بائع خارجي على جوميا (ماركت بليس)، فالتوصيل والضمان من البائع لا من جوميا نفسها.'],['سعره في منتصف أسعار الموبايلات اللي عندنا لها سعر محدث في','سعره في منتصف أسعار الموبايلات التي لدينا ولها سعر محدّث في'],['ده من أعلى أسعار الموبايلات اللي عندنا لها سعر محدث في','هذا من أعلى أسعار الموبايلات التي لدينا ولها سعر محدّث في'],['ده من أقل أسعار الموبايلات اللي عندنا لها سعر محدث في','هذا من أقل أسعار الموبايلات التي لدينا ولها سعر محدّث في'],['، مرتبين حسب الأكثر بحثاً مش حسب الجودة.','، مرتّبين حسب الأكثر بحثًا لا حسب الجودة.'],['مفيش موبايلات بأسعار مسجلة في','لا توجد موبايلات بأسعار مسجّلة في'],[' في الميزانية أو الماركة دي.',' في هذه الميزانية أو الماركة.'],['العروض هنا مبنية على نزول سعر مسجل عندنا بين آخر تحديثين، مش كلام متاجر.','العروض هنا مبنية على نزول سعر مسجّل عندنا بين آخر تحديثين، لا كلام متاجر.'],['، مش رأي شخصي.','، لا رأي شخصي.'],['الصفحة دي مرجع:','هذه الصفحة مرجع:'],['عشان تحكم على سعر المستعمل.','للحكم على سعر المستعمل.'],['مفيش ترتيب مدفوع ولا تفضيل لمتجر.','لا يوجد ترتيب مدفوع ولا تفضيل لمتجر.'],['إحنا بنتابع أسعار بعضهم وتقدر تقارنها هنا.','نتابع أسعار بعضهم ويمكنك مقارنتها هنا.'],['الحاسبة بتحسب أي سعر تدخله أنت، ومش بتعرض عروض تمويل من عندنا.','الحاسبة تحسب أي سعر تدخله، ولا تعرض عروض تمويل من عندنا.'],['حاليا','حاليًا'],['مفيش نتايج','لا توجد نتائج'],['كام سعر','كم سعر'],['الخط ده أقل سعر يومي للموبايل في','هذا الخط أقل سعر يومي للموبايل في'],['بنسجّل السعر من','نسجّل السعر منذ'],['وأقل سعر لآخر 30 يوم هيظهر لما تكمل الفترة.','وسيظهر أقل سعر لآخر 30 يومًا عند اكتمال الفترة.'],['خلال آخر 30 يوم.','خلال آخر 30 يومًا.'],['سجلنا سعر واحد بس للموبايل ده في','سجّلنا سعرًا واحدًا فقط للموبايل في'],['سجلنا سعرين بس للموبايل ده في','سجّلنا سعرين فقط للموبايل في'],['فمفيش خط اتجاه يتعرض.','فلا يوجد خط اتجاه يُعرض.'],['الأرقام فوق هي اللي عندنا.','الأرقام أعلاه هي ما لدينا.'],['الأسعار اللي عندنا مسجلة من:','الأسعار التي لدينا مسجّلة من:'],['الأسعار اللي في الرسم مسجلة من:','الأسعار في الرسم مسجّلة من:'],['مفيش سعر محدث حاليا','لا يوجد سعر محدّث حاليًا'],['مفيش مصدر مواصفات كاملة للموديل ده لسه.','لا يوجد مصدر مواصفات كامل لهذا الموديل بعد.'],['شوف العرض في','عرض المنتج في'],['شوف على','شاهد في'],['بنسجّل','نسجّل'],['هيظهر هنا بعد ما يتجمع 7 أيام على الأقل','سيظهر هنا بعد اكتمال 7 أيام على الأقل'],['الكلام ده محسوب من الأسعار اللي عندنا، مش رأي.','هذه المعلومات محسوبة من الأسعار المتوفرة لدينا وليست رأيًا.'],['متجر واحد بس بيعرضه','متجر واحد فقط يعرضه'],['سعره أرخص من حوالي','سعره أقل من حوالي'],['مش مؤكد حاليا','غير مؤكد حاليًا'],['مش داخل في أقل سعر','غير داخل في أقل سعر'],['المتجر ده متوقف عن التحديث','هذا المتجر متوقف عن التحديث'],['الألوان ممكن تختلف','قد تختلف الألوان'],['وممكن نكسب عمولة من غير تكلفة عليك','وقد نحصل على عمولة دون أي تكلفة إضافية عليك'],['بدون سعر محدث عندنا، السعر والتوفر عند نون. اللون ممكن يختلف.','لا نملك سعرًا محدّثًا، والسعر والتوفر لدى نون. قد يختلف اللون.'],['الأسعار دي بتاريخ آخر تجميع مسجل ومكتوب تاريخها في الجدول. اتأكد','هذه الأسعار بتاريخ آخر تجميع مسجل وتاريخها مكتوب في الجدول. تأكد'],['مفيش حاليا متجر بنحدث منه الأسعار في','لا يوجد حاليا متجر نحدّث منه الأسعار في'],[' - والتاريخ مكتوب جنب كل سعر. اتأكد',' - والتاريخ مكتوب بجانب كل سعر. تأكد'],['مفيش سعر مسجل لسه','لا يوجد سعر مسجل بعد'],['متاجر تانية بتوفر الموديل (السعر والتوفر عند المتجر):','متاجر أخرى توفر الموديل (السعر والتوفر لدى المتجر):'],['سعات تانية من','سعات أخرى من'],['تانية','أخرى'],['بتتجمع أوتوماتيك من صفحات المتاجر نفسها وبنقراها من جديد لما أقدم سعر عندنا يعدّي ٦ ساعات، والتجميع بيخلص في الفحص اللي بعده خلال ٣ ساعات، وممكن تختلف عن سعر المتجر وقت ما تشتري. اتأكد من السعر النهائي','تُجمع تلقائيًا من صفحات المتاجر نفسها وتُقرأ من جديد عندما يتجاوز عمر أقدم سعر ست ساعات، ويكتمل التجميع في الفحص التالي خلال ثلاث ساعات، وقد تختلف عن سعر المتجر وقت الشراء. تأكد من السعر النهائي'],['بنكسب','نكسب'],['وده مش بيأثر على','وهذا لا يؤثر على'],['بنتابع السعر','نتابع السعر'],['قارن سعر','قارن سعر'],['مفيش سعر محدّث اليوم في','لا يوجد سعر محدّث اليوم في'],['، والرقم اللي فوق آخر سعر سجّلناه بتاريخه.','، والرقم أعلاه آخر سعر سجّلناه بتاريخه.']];
// Two single words cannot go in the table above: it is a blind substring replacement, and «بقى» is an
// everyday Egyptian verb, so a sentence containing it would come out with «الحالي» in the middle and no
// control would see it - the scan would be looking at MSA and finding nothing. These fire only when the
// text node is exactly the word, which is how the discounts table's header cells are emitted (separate
// <th> elements, so the string «كان / بقى / النزول» never exists in the HTML and a phrase key could
// never match - the dead-entry defect this table already had twice).
const GULF_WORD={'بقى':'الحالي','النزول':'الانخفاض'};
// The pair table also has to reach structured data. Google can print a FAQ answer straight out of ld+json, so an
// Egyptian answer there reaches the index even when the reader sees MSA on the page. gulfify used to skip every
// <script> block; it now translates the JSON body of ld+json blocks and still leaves every other script alone.
// The replacements are Arabic-only, so they cannot touch JSON syntax - but the build parses every block after
// the rewrite rather than trusting that (ldScan below).
function gulfify(html){ return html.split(/(<script[\s\S]*?<\/script>|<[^>]+>)/).map(p=>{
  if(p.startsWith('<')){
    const m=/^<script type="application\/ld\+json">([\s\S]*)<\/script>$/.exec(p);
    return m?`<script type="application/ld+json">${GULF.reduce((x,[a,b])=>x.split(a).join(b),m[1])}</script>`:p;
  }
  const t=p.trim();
  if(GULF_WORD[t]) return p.replace(t,GULF_WORD[t]);
  return GULF.reduce((x,[a,b])=>x.split(a).join(b),p);
}).join(''); }
const ALEPH=t=>t.replace(/ايفون/g,'آيفون');
const aleph=h=>h.split(/(<script[\s\S]*?<\/script>|<title>[\s\S]*?<\/title>|<[^>]+>)/).map(t=>/^<title>/.test(t)||/^<meta (?:name|property)="(?:description|og:description|og:title|twitter:description|twitter:title)"/.test(t)||/^<img /.test(t)||/^<button /.test(t)||/^<script type="application\/ld\+json"/.test(t)?ALEPH(t):t.startsWith('<')?t:t.replace(/(^|[^ء-ي])ايفون/g,'$1آيفون')).join('');
// ---------- Gulf pages must not read Egyptian ----------
// A Gulf page is one whose text goes through the GULF table: a device page with no Egypt price, and the hub,
// list and tool pages written for the Gulf. That table only translates what it is given, so a string nobody
// added ships in Egyptian next to MSA and the reader gets a page that changes dialect mid-sentence (2 Jan 2027:
// the chart note did exactly that, and a reader noticed before we did).
// This scan counts every Egyptian form it can see on a page gulfify actually processed - not every page that
// happens to carry a Gulf section, which is a different set and is Egyptian by rule - and prints them.
// Warn-only for now: the count is reported on every build and the exit code is unchanged until the count
// reaches zero, at which point the same scan fails the build.
// What it cannot see: Egyptian that carries no marker at all - word order, idioms, and vocabulary outside the
// list below. A clean report is evidence, not proof.
const EGY_MARK=[
 ['ده',/(?<![\u0621-\u064A])ده(?![\u0621-\u064A])/g],
 ['اللي',/اللي/g],
 ['مش',/(?<![\u0621-\u064A])مش(?![\u0621-\u064A])/g],
 ['مفيش',/مفيش/g],
 ['عشان',/عشان/g],
 ['دلوقتي',/دلوقتي/g],
 ['النهاردة',/النهاردة/g],
 ['كده',/(?<![\u0621-\u064A])كده/g],
 ['برضه',/برضه/g],
 ['بردو',/بردو/g],
 ['جوه',/(?<![\u0621-\u064A])جوه/g],
 ['لسه',/(?<![\u0621-\u064A])لسه/g],
 ['بتاع',/بتاع/],
 ['خالص',/(?<![\u0621-\u064A])خالص(?![\u0621-\u064A])/g],
 ['أوي',/(?<![\u0621-\u064A])(?:أوي|اوي)(?![\u0621-\u064A])/g],
 ['جامد',/جامد/g],
 ['عايز',/(?:عايز|عاوز)/g],
 ['خلاص',/خلاص(?!ة)/g],
 ['زي ما',/زي ما/g],
 ['على طول',/على طول/g],
 ['هينفع',/هينفع/g],
 ['بقى',/(?<![\u0621-\u064A])(?:بقى|بقا)(?![\u0621-\u064A])/g],
 ['حاليا',/حاليا(?!ً)/g],
 ['بـ + فعل',/(?<![\u0621-\u064A])بن(?:تابع|سجّل|سجل|حط|قرا|كتب|عرض|قارن|جيب)/g],
 ['بت + فعل',/(?<![\u0621-\u064A])بت(?:تغير|تبني|عرض|ظهر|قارن|كبر)/g],
 ['بي + فعل',/(?<![\u0621-\u064A])بي(?:عرض|ظهر|قارن|كبر|تبني)/g],
 ['هـ + فعل',/ه(?:يظهر|يبقى|نجيب|تعمل|عمل|نعمل|تشوف|يطلع)/g],
];
const EGY_HITS=[]; const EGY_PAGES=new Set(); const HAMZA_HITS=[];
// Two passes, because the page a reader sees is the served HTML plus what TABSJS writes into it from the
// data-* attributes. Text nodes are one; attribute values are the other, and the GULF table skips them.
const DISPLAY_ATTRS=/^(data-[a-z0-9-]+|alt|title|aria-label|placeholder)$/i;
// Structured data is the surface we hand the index, so it is checked as data and not as text: after the pair
// table has rewritten the strings inside a gulfified page's ld+json, every block must still parse as JSON.
// A pair that broke the JSON would otherwise ship silently, because no reader ever sees that block.
const LD_BAD=[];
const ldScan=(page,html)=>{ for(const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)){ try{ JSON.parse(m[1]); }catch(e){ LD_BAD.push({page,error:String(e.message).slice(0,140)}); } } };
const egyScan=(page,html)=>{
  const noScripts=html.replace(/<script[\s\S]*?<\/script>/g,' ').replace(/<style[\s\S]*?<\/style>/g,' ');
  const t=noScripts.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
  // Third surface: ld+json. Its strings are what the index can print, and until now nothing scanned them - a
  // new Egyptian answer there would have shipped silently because no reader ever sees the block. The scan reads
  // the block as text, which is safe here because ld+json is data with known structure, unlike script code.
  const ld=[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m=>m[1]).join(' ');
  for(const [name,re] of EGY_MARK){ re.lastIndex=0; let m; while((m=re.exec(ld))) EGY_HITS.push({page,name,where:'ld+json',snippet:ld.slice(Math.max(0,m.index-45),m.index+45).trim()}); }
  for(const [name,re] of EGY_MARK){ re.lastIndex=0; let m; while((m=re.exec(t))) EGY_HITS.push({page,name,where:'text',snippet:t.slice(Math.max(0,m.index-45),m.index+45).trim()}); }
  for(const a of noScripts.matchAll(/([a-zA-Z0-9:_-]+)="([^"]*)"/g)){
    const an=a[1], av=a[2];
    if(!DISPLAY_ATTRS.test(an)) continue;
    for(const [name,re] of EGY_MARK){ re.lastIndex=0; let m; while((m=re.exec(av))) EGY_HITS.push({page,name,where:an,snippet:av.slice(Math.max(0,m.index-45),m.index+45).trim()}); }
  }
};
// The iPhone name must carry its hamza wherever a reader can see it: in text, and in the attributes the
// script writes into the page. href and src are excluded on purpose - a URL keeps the bare form, and
// /سعر-ايفون-17e-256-جيجا/ is correct as a path. aleph only reaches text nodes, which is how 80 bare
// forms shipped once already (2 Jan 2027).
const orthoScan=(page,html)=>{
  const noScripts=html.replace(/<script[\s\S]*?<\/script>/g,' ').replace(/<style[\s\S]*?<\/style>/g,' ');
  const t=noScripts.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
  for(let i=t.indexOf('ايفون');i>=0;i=t.indexOf('ايفون',i+1)) HAMZA_HITS.push({page,where:'text',snippet:t.slice(Math.max(0,i-40),i+40).trim()});
  for(const a of noScripts.matchAll(/([a-zA-Z0-9:_-]+)="([^"]*)"/g)){
    const an=a[1], av=a[2];
    if(/^(href|src)$/i.test(an)) continue;
    for(let i=av.indexOf('ايفون');i>=0;i=av.indexOf('ايفون',i+1)) HAMZA_HITS.push({page,where:an,snippet:av.slice(Math.max(0,i-40),i+40).trim()});
  }
};
function layout(o){ let h=layoutRaw(o); h=aleph(h); if(o.gulf){ h=gulfify(h); EGY_PAGES.add(o.canonical); egyScan(o.canonical,h); ldScan(o.canonical,h); } orthoScan(o.canonical,h); return addCrumbLd(h,o.canonical); }
// BreadcrumbList JSON-LD derived from the visible <nav class="cr"> breadcrumb, so it always matches the page. Skipped when the page already carries one.
function addCrumbLd(h,canonical){ if(!canonical||h.indexOf('"@type":"BreadcrumbList"')>=0) return h; const m=h.match(/<nav class="cr">([\s\S]*?)<\/nav>/); if(!m) return h; const items=[]; for(const s of m[1].split('›')){ const a=s.match(/<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/); if(a){ items.push({name:a[2].replace(/<[^>]+>/g,'').trim(),item:a[1]==='/'?BASE+'/':urlOf(a[1])}); } else { const t=s.replace(/<[^>]+>/g,'').trim(); if(t) items.push({name:t,item:canonical}); } } if(items.length<2) return h; const ld={'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:items.map((x,i)=>({'@type':'ListItem',position:i+1,name:x.name,item:x.item}))}; return h.replace('</head>',`<script type="application/ld+json">${JSON.stringify(ld).replace(/</g,'\\u003c')}</script></head>`); }
const shortTitle=t=>{ if(t.length<=70) return t; t=t.replace(' النهاردة','').replace(' اليوم','').replace(' | مقارنة السعر والمواصفات',''); if(t.length<=70) return t; return t.replace(` | ${SITE}`,''); };
const GH='/'+slugAr('ادله الشراء')+'/';
const HDRN={sa:'السعودية',ae:'الامارات',kw:'الكويت'}; const HDRU=c=>c==='eg'?'/':'/'+slugAr(`أسعار الجوالات في ${HDRN[c]}`)+'/'; const HDRS={eg:'ج.م',sa:'ر.س',ae:'د.إ',kw:'د.ك'};
const CALC_URL='/'+slugAr('حاسبة تقسيط الجوالات')+'/';
const FIND_URL='/'+slugAr('رشح لي موبايل')+'/';
const NAVH=`<nav class="tn" aria-label="القائمة"><a href="/${slugAr('أفضل الجوالات')}/">الفئات السعرية</a><a href="/${slugAr('مقارنه الموبايلات')}/">المقارنات</a><a href="${CALC_URL}">التقسيط والشراء</a><a href="${GH}">حسب الاستخدام</a><a class="cta" href="${FIND_URL}">رشّح لي موبايل</a></nav><div class="ctl"><div class="cur" role="group" aria-label="الدولة">${CORDER.filter(c=>c==='eg'||list.some(d=>d.by[c])).map(c=>`<a href="${HDRU(c)}" data-c="${c}">${HDRS[c]}</a>`).join('')}</div><button class="tg" id="tg" type="button" aria-label="تبديل الوضع الفاتح والداكن">◐</button></div>`;
// The Amazon freshness notice used to sit above the H1 on every page. It belongs with the prices,
// not in front of the heading, so it goes in after the price/comparison content and ahead of the
// footer: before the FAQ when the page has one, otherwise right after the comparison tool, and on
// pages with neither, at the end of the body. The block itself is unchanged.
function amzPlaced(body){
  const amz=amzNotice();
  if(!amz) return body;
  const faq=body.indexOf('<h2>أسئلة شائعة');
  if(faq>0) return body.slice(0,faq)+amz+body.slice(faq);
  const cmp=body.indexOf('id="cmpt"');
  if(cmp>0){
    const end=body.indexOf('</section>',cmp);
    if(end>0) return body.slice(0,end+10)+amz+body.slice(end+10);
  }
  return body+amz;
}

function layoutRaw({title,desc,canonical,body,ld=[],js='',noindex=false,bodyClass='',alts=null,cc=''}){
  title=shortTitle(title);
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1982414703735990" crossorigin="anonymous"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.maelumatiiCampaign=function(){try{var q=new URLSearchParams(location.search);var f=function(k){var v=q.get(k);if(!v)return '';v=v.toLowerCase();if(v.length<1||v.length>64)return '';if(!/^[a-z0-9._~-]+$/.test(v))return '';return v};var s=f('utm_source'),m=f('utm_medium'),c=f('utm_campaign');if(!s||!m||!c)return {};return {campaign_source:s,campaign_medium:m,campaign_name:c}}catch(e){return {}}};window.maelumatiiPageLocation=function(){var b=location.origin+location.pathname,c=window.maelumatiiCampaign();return c.campaign_source?b+'?utm_source='+c.campaign_source+'&utm_medium='+c.campaign_medium+'&utm_campaign='+c.campaign_name:b};gtag('set',{page_location:window.maelumatiiPageLocation()});gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'denied'});window.maelumatiiAnalyticsGrant=function(){gtag('consent','update',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'granted'});gtag('js',new Date());gtag('config','G-Q7K73K3F6R',Object.assign({page_location:window.maelumatiiPageLocation()},window.maelumatiiCampaign()));var g=document.createElement('script');g.async=true;g.src='https://www.googletagmanager.com/gtag/js?id=G-Q7K73K3F6R';document.head.appendChild(g);};
(function(){
var K='maelumatii-consent',V='2',ID='G-Q7K73K3F6R';
var L=((document.documentElement.lang||'ar')+'').slice(0,2).toLowerCase();
var T={
ar:{t:'نستخدم Google Analytics على مواقع maelumatii.com. اختيارك هنا يسري على كل مواقع maelumatii.com لمدة سنة، ورابط «إعدادات التحليلات» في التذييل يغيّره أو يسحبه للجميع. لا يُرسل أي شيء قبل موافقتك.',y:'موافق',n:'لا أوافق',link:'إعدادات التحليلات',cur:'اختيارك الحالي: ',none:'لم تختر بعد',g:'موافق',d:'لا أوافق'},
en:{t:'We use Google Analytics across the maelumatii.com sites. Your choice here applies to all of them for a year, and the "Analytics settings" link in the footer changes or withdraws it for all of them. Nothing is sent before you agree.',y:'Agree',n:'No thanks',link:'Analytics settings',cur:'Current choice: ',none:'No choice yet',g:'granted',d:'declined'},
de:{t:'Wir nutzen Google Analytics auf den maelumatii.com-Websites. Ihre Auswahl hier gilt ein Jahr lang für alle diese Websites; über den Link „Analytics-Einstellungen“ in der Fußzeile ändern oder widerrufen Sie sie für alle. Vor Ihrer Zustimmung wird nichts gesendet.',y:'Zustimmen',n:'Ablehnen',link:'Analytics-Einstellungen',cur:'Aktuelle Auswahl: ',none:'Noch keine Auswahl',g:'zugestimmt',d:'abgelehnt'},
es:{t:'Usamos Google Analytics en los sitios de maelumatii.com. Tu elección aquí vale para todos ellos durante un año; el enlace «Ajustes de analíticas» del pie la cambia o la retira para todos. No se envía nada hasta que aceptes.',y:'Aceptar',n:'Rechazar',link:'Ajustes de analíticas',cur:'Elección actual: ',none:'Aún no hay elección',g:'aceptado',d:'rechazado'}
};
var s=T[L]||T.en;
var G='granted'+V;
function cookieVal(){var p=document.cookie.split('; ');for(var i=0;i<p.length;i++){var q=p[i].split('=');if(q[0]===K)return q[1]}return null}
function cookiesWritable(){try{document.cookie='maelumatii-consent-probe=1;path=/;max-age=60;SameSite=Lax';var ok=document.cookie.indexOf('maelumatii-consent-probe=1')!==-1;document.cookie='maelumatii-consent-probe=;path=/;max-age=0;SameSite=Lax';return ok}catch(e){return false}}
var canCookie=cookiesWritable();
/* The choice is versioned. A grant recorded under the earlier one-site notice stored the bare
   value 'granted'; that value is not consent for the wider set of sites, so it is ignored and the
   banner asks again. A refusal stored 'denied' is kept exactly as it was: no banner, tag off.
   Resolution order: when cookies are writable the cookie is the only source of truth, so a missing
   or expired cookie means "no choice" and the banner asks again rather than resurrecting an older
   localStorage answer. localStorage is read only when cookies are blocked. The cookie holds nothing
   but the answer and exists only to remember it, which is the strictly-necessary case ePrivacy
   allows without consent. It covers the analytics tags only; the AdSense tags are not covered. */
function readChoice(){var v;if(canCookie){v=cookieVal()}else{try{v=localStorage.getItem(K)}catch(e){v=null}}return (v===G||v==='denied')?v:null}
function saveChoice(v){try{localStorage.setItem(K,v)}catch(e){}if(canCookie){try{document.cookie=K+'='+v+';domain=.maelumatii.com;path=/;max-age=31536000;SameSite=Lax;Secure'}catch(e){}}}
function clearAnalyticsCookies(){var names=['_ga','_ga_Q7K73K3F6R'],doms=['','domain=.maelumatii.com;','domain='+location.hostname+';'];for(var i=0;i<names.length;i++){for(var j=0;j<doms.length;j++){try{document.cookie=names[i]+'=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/;'+doms[j]}catch(e){}}}}
function apply(v){
if(v===G){
window['ga-disable-'+ID]=false;
if(window.google_tag_manager){gtag('consent','update',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'granted'})}
else if(typeof window.maelumatiiAnalyticsGrant==='function'){window.maelumatiiAnalyticsGrant()}
}else{
window['ga-disable-'+ID]=true;
clearAnalyticsCookies();
}
}
var openPanel=null;
function panel(mode){
var cur=readChoice();
var d=document.createElement('div');
d.setAttribute('role','dialog');d.setAttribute('aria-label',s.t);
d.setAttribute('dir',(L==='ar'||L==='ur')?'rtl':'ltr');
d.style.cssText='position:fixed;left:0;right:0;bottom:0;z-index:2147483000;background:#161616;color:#fff;font:14px/1.5 system-ui,-apple-system,Segoe UI,Tahoma,Arial,sans-serif;padding:12px 16px;display:flex;gap:12px;align-items:center;justify-content:center;flex-wrap:wrap;box-shadow:0 -2px 12px rgba(0,0,0,.28)';
var p=document.createElement('span');p.style.cssText='max-width:640px';
p.textContent=s.t+(mode==='settings'?' '+s.cur+(cur===G?s.g:cur==='denied'?s.d:s.none):'');
var bs='min-width:104px;padding:8px 16px;border-radius:8px;border:1px solid #fff;background:transparent;color:#fff;font:inherit;cursor:pointer';
var b1=document.createElement('button');b1.type='button';b1.style.cssText=bs;b1.textContent=s.y;
var b2=document.createElement('button');b2.type='button';b2.style.cssText=bs;b2.textContent=s.n;
b1.onclick=function(){saveChoice(G);d.remove();apply(G);};
b2.onclick=function(){saveChoice('denied');d.remove();apply('denied');};
d.appendChild(p);d.appendChild(b1);d.appendChild(b2);
document.body.appendChild(d);
return d;
}
function addFooterLink(){
var a=document.createElement('a');
a.href='#';a.textContent=s.link;
a.style.cssText='display:inline-block;margin:8px 0;font-size:12px;opacity:.75;text-decoration:underline;cursor:pointer';
a.onclick=function(e){e.preventDefault();if(!document.querySelector('[role=dialog][data-ga-panel]')){var el=panel('settings');if(el)el.setAttribute('data-ga-panel','1');}};
var f=document.querySelector('footer')||document.body;
if(f!==document.body&&f.lastElementChild){f.insertBefore(a,f.lastElementChild)}else{f.appendChild(a)}
}
function start(){
var cur=readChoice();
if(cur)apply(cur);else{var el=panel('banner');if(el)el.setAttribute('data-ga-panel','1')}
addFooterLink();
}
if(document.body)start();else document.addEventListener('DOMContentLoaded',start);
})();</script><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(desc)}">${canonical?`<link rel="canonical" href="${canonical}">`:''}${alts?alts.map(([h,u])=>`<link rel="alternate" hreflang="${h}" href="${u}">`).join(''):''}<meta name="robots" content="${noindex?'noindex,follow':'index,follow,max-image-preview:large'}"><meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">${canonical?`<meta property="og:url" content="${canonical}">`:''}<meta property="og:locale" content="ar_AR"><meta property="og:site_name" content="${SITE}"><meta property="og:image" content="${BASE}/og-image.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#1d4ed8"><link rel="manifest" href="/manifest.json"><link rel="icon" href="/favicon.ico" sizes="any"><link rel="preload" href="/fonts/cairo-arabic.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="/fonts/tajawal-400-arabic.woff2" as="font" type="font/woff2" crossorigin><style>${FONTCSS}${CSS}${CSS2}${CSS3}</style><noscript><style>.dc.lz{display:flex}</style></noscript><script>${THEMEJS}</script>${ld.map(x=>`<script type="application/ld+json">${JSON.stringify(x).replace(/</g,'\\u003c')}</script>`).join('')}</head><body${bodyClass?` class="${bodyClass}"`:''}${cc?` data-cc="${cc}"`:''}><header class="top"><div class="w"><a class="logo" href="/"><i>📱</i><span><b>معلوماتي</b> موبايلات</span></a><div class="sb"><input id="q" type="search" placeholder="ابحث عن موبايل..." autocomplete="off" aria-label="بحث"><div class="sr" id="sr"></div><span id="sre" hidden>مفيش نتايج</span></div>${NAVH}</div></header><main class="w">${amzPlaced(body)}</main><footer class="w"><div class="card">الأسعار بتتجمع أوتوماتيك من صفحات المتاجر نفسها وبنقراها من جديد لما أقدم سعر عندنا يعدّي ٦ ساعات، والتجميع بيخلص في الفحص اللي بعده خلال ٣ ساعات، وممكن تختلف عن سعر المتجر وقت ما تشتري. اتأكد من السعر النهائي والضمان في صفحة المتجر قبل الشراء. آخر محاولة تجميع: ${fetchedAt.slice(0,16).replace('T',' ')} UTC (وقت المحاولة، وليس عمر كل سعر: تاريخ كل سعر مكتوب بجانبه، والأسعار التي يتجاوز عمرها 36 ساعة معلَّمة).${oldestNote}<br><a href="/${slugAr('طريقة جمع الأسعار')}/">طريقة جمع الأسعار ومصادرها</a> · <a href="/${slugAr('تواصل معنا')}/">تواصل معنا</a> · <a href="/${slugAr('من نحن')}/">من نحن</a> · <a href="/${slugAr('سياسة الخصوصية')}/">سياسة الخصوصية</a> · <a href="/${slugAr('شروط الاستخدام')}/">شروط الاستخدام</a><br><span class="disc">إفصاح: بعض الروابط في الموقع روابط إحالة (أمازون ونون). بصفتنا مشاركين في برنامج أمازون أسوشيتس وبرنامج نون للعمولة بنكسب عمولة من المشتريات المؤهلة، من غير أي تكلفة إضافية عليك. وده مش بيأثر على ترتيب الأسعار.</span><br><a href="/">الرئيسية</a> · <a href="${ALL_SLUG}">كل الموبايلات</a><div class="os" style="margin-top:10px;padding-top:10px;border-top:1px solid #ffffff22"><b>مواقعنا:</b> <a href="https://www.maelumatii.com/">سعر الذهب اليوم</a> · <a href="https://jobs.maelumatii.com/">وظائف الخليج</a> · <a href="https://tools.maelumatii.com/">أدوات الخليج</a> · <a href="https://qahwa.maelumatii.com/">دليل القهوة الخليجي</a> · <a href="https://www.mawaqitak.tech/">مواقيتك</a></div></div></footer><script>${SEARCHJS}${THEMEBODY}${js}if('serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js').catch(function(){});</script></body></html>`;
}
const card = d => { const {c,o}=lowest(d); const b=brandOf(d); return `<a class="dc" href="${d.url}">${d.drop?`<span class="badge">↓ ${d.drop.pct}%</span>`:''}<div class="im">${d.image?`<img src="${esc(d.image)}" alt="${esc('سعر '+devName(d))}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`:badge(d.model.brand,64)}</div><div class="bt"><span class="b-tag">${esc(b.ar)}</span></div><span class="n">${esc(devName(d))}</span><div class="pr-row"><div class="pr-num">${fmt(o.price)} <span>${CUR[c].sym}</span>${REG(o)}</div><div class="pr-store">${CUR[c].flag} ${esc(sName(o))}${MKT(o)}${isToday(o)?'':` · ${dLab(o)}`}</div></div></a>`; };

function chart(arr,c){
  const W=640,H=176,P=34;
  if(arr.length<2) return `<p class="note">بدأنا نتابع السعر اليوم (${fmt(arr[0][1])} ${CUR[c].sym}). الرسم البياني هيظهر بعد تحديث تاني للأسعار.</p>`;
  const vs=arr.map(a=>a[1]); const mn=Math.min(...vs), mx=Math.max(...vs); const span=(mx-mn)||1; const flat=mx===mn;
  const pts=arr.map((a,i)=>[P+i*(W-2*P)/(arr.length-1), flat?H/2:H-P-(a[1]-mn)/span*(H-2*P)]);
  const line=pts.map(p=>p.map(x=>x.toFixed(1)).join(',')).join(' ');
  const area=`${P},${H-P} ${line} ${W-P},${H-P}`;
  const li=vs.indexOf(mn);
  return `<svg class="ch" viewBox="0 0 ${W} ${H}" direction="ltr" role="img" aria-label="تاريخ السعر"><polygon fill="#38bdf81f" points="${area}"/><polyline fill="none" stroke="#38bdf8" stroke-width="2.5" stroke-linejoin="round" points="${line}"/>${pts.map((p,i)=>`<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${i===li?5:3}" fill="#38bdf8"/>`).join('')}<text x="${W-4}" y="18" font-size="21" fill="#94a3b8" text-anchor="end">${fmt(mx)}</text>${flat?'':`<text x="${W-4}" y="${H-6}" font-size="21" fill="#94a3b8" text-anchor="end">${fmt(mn)}</text>`}<text x="4" y="${H-6}" font-size="19" fill="#94a3b8">${dAr(arr[0][0])}</text><text x="${W/2}" y="${H-6}" font-size="19" fill="#94a3b8" text-anchor="middle">${dAr(arr[arr.length-1][0])}</text></svg>`;
}

const dAr=iso=>new Date(iso+'T00:00:00Z').toLocaleDateString('ar-EG-u-nu-latn',{day:'numeric',month:'long',timeZone:'UTC'});
// A history point tagged amazon is a price Amazon's linking terms do not let us show, so it is not charted
// and it is not used to compute a drop. The point stays in data/history.json as the record of what we saw;
// it just cannot appear on a page (8 Dec 2026). A source change must never look like a price move.
// An amazon point is dropped, and the series is cut at the last one, because the points on the far side of
// it came from a source we no longer read. Keeping them would draw a source change as a price move: the
// Saudi iPhone 15 chart read 3,382 ر.س in late November beside today's 4,299 from eXtra, which looks like a
// 27% rise and was really Amazon leaving. The untouched jumia series in Egypt keeps its full history.
// One rule for every price series on the page: only a point whose store we still read counts. The band, the
// history table and the chart all read this, so retiring a source cannot leave a hole in one code path while
// the others are fixed. A point with no store label cannot be cleared of being a retired source's number,
// so it goes with them.
const hp=(d,c)=>(d.hist[c]||[]).filter(pt=>LIVE_STORES.has(pt[2]));
const mktUpdTs=c=>{ let t=0; for(const o of offers){ if(o.country!==c) continue; const x=new Date(o.fetchedAt||0).getTime(); if(x>t) t=x; } return t; };
const mktUpd=c=>{ const t=mktUpdTs(c); return t?new Date(t).toLocaleString('ar-EG-u-nu-latn',{dateStyle:'long',timeStyle:'short',timeZone:'Africa/Cairo'}):upd; };
// A headline "lowest price" is only allowed for a row collected today (Cairo day).
// Anything older is quoted as the last recorded price, with its own date inline.
const DAYK=ts=>new Date(ts||fetchedAt).toLocaleDateString('en-CA',{timeZone:'Africa/Cairo'});
const dISO=o=>DAYK(o.fetchedAt||fetchedAt);
// How many stores we can actually read for this device in this country. «أقل سعر» is a comparison claim, so
// it is only made when there is more than one store to compare; with one store the page says «السعر».
const storesIn=(d,c)=>new Set((d.by[c]||[]).filter(o=>o.price>0&&o.state!=='stale').map(o=>o.storeId)).size;
const multiStore=(d,c)=>storesIn(d,c)>=2;
const isToday=o=>DAYK(o.fetchedAt||fetchedAt)===new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Cairo'});
const dLab=o=>new Date(o.fetchedAt||fetchedAt).toLocaleDateString('ar-EG-u-nu-latn',{day:'numeric',month:'long',timeZone:'Africa/Cairo'});
// a hub price cell never looks current when it is not: the tag the device tables use
const REG=o=>{ if(isToday(o)) return ''; HUB_CELLS++; return ' <span class="note">(مسجل)</span>'; };
let STRIP_PAGES=0, STRIP_OLD=0, HUB_CELLS=0;
// The number in the chart note is the count of recorded readings, not the days elapsed: a phone with a
// reading on 9 of the last 19 days has 9 readings, not "9 days", and «من 14 ديسمبر (9 أيام)» reads as
// nine days ago. The number stays the same; the unit is what changes (Main, 2 Jan 2027).
const readsAr=n=>n===1?'قراءة واحدة مسجّلة':n===2?'قراءتان مسجّلتان':n<=10?`${n} قراءات مسجّلة`:`${n} قراءة مسجّلة`;
function histStat(arr){
  const cut=new Date(today+'T00:00:00Z'); cut.setUTCDate(cut.getUTCDate()-29);
  const cutoff=cut.toISOString().slice(0,10);
  const win=arr.filter(([d])=>d>=cutoff); const use=win.length?win:arr.slice(-1);
  const lo=use.reduce((x,y)=>y[1]<x[1]?y:x), hi=use.reduce((x,y)=>y[1]>x[1]?y:x);
  const first=arr[0][0], last=arr[arr.length-1][0];
  const span=Math.round((Date.parse(last)-Date.parse(first))/864e5)+1;
  return {lo,hi,first,last,span,days:new Set(arr.map(a=>a[0])).size,full30:span>=30};
}
// The sitemap of the previous build, read before the output directory is wiped. A device page that
// existed there and is missing from the new build is a lost page, and a lost page used to be silent:
// no page, no sitemap row, a 404, and nobody noticed for a day (12 Dec 2026). The build now refuses
// to publish a smaller device set than the last one unless the removal is written down.
const PREV_URLS=new Set(); { try{
  const xml=fs.readFileSync(path.join(OUT,'sitemap.xml'),'utf8');
  for(const m of xml.matchAll(/<loc>([^<]+)<\/loc>/g)){
    PREV_URLS.add(decodeURIComponent(m[1].replace(BASE+'/','')).replace(/^\/|\/$/g,''));
  }
}catch{} }
// A retired URL is either a bare slug or an object {slug, reason, at}: the object form exists so a page
// that is retired while it still had Search Console impressions says so where the retirement is recorded
// (19 Dec 2026: 56 no-price pages carried 134 impressions and 4 clicks between them).
const RETIRED=new Set(); { try{ for(const x of JSON.parse(fs.readFileSync('data/retired-pages.json','utf8'))){ const u=typeof x==='string'?x:(x&&x.slug); if(u) RETIRED.add(String(u).replace(/^\/|\/$/g,'')); } }catch{} }
// The page-churn guard refuses to publish when a fixed URL stops being written, unless the URL is retired. A
// page we do not publish is retired by definition, so the two lists are merged here rather than duplicated in
// both files: retired-pages.json stays what the noindex writes, retired-devices.json stays what we chose to stop
// publishing, and the guard reads both.
for(const s of RETIRED_DEVICES) RETIRED.add(s);
fs.rmSync(OUT,{recursive:true,force:true}); fs.mkdirSync(OUT,{recursive:true});
// Manual in-page ad unit removed at the owner's request (2026-12-12).
// Auto ads stay on: the adsbygoogle.js loader in the head is untouched.
const AD_UNIT = '';
// Manual responsive unit (slot 2267043327), the same one the other sites carry. Phone price pages and
// comparison pages: directly under the main price/comparison table (end of its card), plus one before the
// related block. Home: after the hero section. Lists, brand and category pages, pages under 400 words:
// none, so nothing competes with the price card or the store table. Cap 2.
function placeAds(rel, html) {
  const m = html.match(/<main[^>]*>([\s\S]*?)<\/main>/);
  if (!m) return html;
  const main = m[1], st = m.index + m[0].indexOf(main);
  const words = main.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
  // Comparison pages are compact by design (two products, one table, ~360 words): floor 300 there, 400 elsewhere.
  if (words < (/^الفرق-بين/.test(rel) ? 300 : 400)) return html;
  const at = [];
  const cardEnd = (from) => { let i = main.lastIndexOf('<div class="card"', from); if (i < 0) return -1; let d = 0; const re = /<div[\s>]|<\/div>/g; re.lastIndex = i; let x; while ((x = re.exec(main))) { if (x[0] === '</div>') { d--; if (d === 0) return x.index + 6; } else d++; } return -1; };
  if (rel === '') { const i = main.indexOf('</section>'); if (i > 0) at.push(i + 10); }
  else if (!/^سعر-موبايلات/.test(rel) && /^سعر-/.test(rel)) {
    const tables = [...main.matchAll(/<table[\s\S]*?<\/table>/g)];
    if (!tables.length) return html;
    const e = cardEnd(tables[0].index);
    if (e > 0) at.push(e);
    let h = -1;
    const g = main.indexOf('<div class="grid"'); if (g > 0) h = main.lastIndexOf('<h2', g);
    if (h < 0) h = main.indexOf('<h2>أسئلة شائعة');
    if (e > 0 && h > e + 800) at.push(h);
  }
  else if (/^الفرق-بين/.test(rel)) {
    // Comparison pages: never between the specs and the store prices. First unit closes out the prices
    // section (after its last card), second sits before the FAQ block.
    const pi = main.indexOf('<h2 id="prices"');
    if (pi < 0) return html;
    const nextH2 = main.indexOf('<h2', pi + 10);
    const sectEnd = nextH2 > 0 ? nextH2 : main.length;
    const e = cardEnd(sectEnd);
    if (e > 0) at.push(e);
    const h = main.indexOf('<h2>أسئلة شائعة');
    if (h > 0 && h > e + 800) at.push(h);
  }
  if (!at.length) return html;
  let out = main;
  for (const p of at.sort((a, b) => b - a).slice(0, 2)) out = out.slice(0, p) + AD_UNIT + out.slice(p);
  return html.slice(0, st) + out + html.slice(st + main.length);
}
const WRITTEN=new Set();
const write=(p,html)=>{ const isDir=p.endsWith('/'); WRITTEN.add(decodeURIComponent(p).replace(/^\/|\/$/g,'')); const f=path.join(OUT,decodeURIComponent(p)); fs.mkdirSync(isDir?f:path.dirname(f),{recursive:true}); if(isDir&&typeof html==='string')html=placeAds(decodeURIComponent(p).replace(/^\/|\/$/g,''),html); fs.writeFileSync(isDir?path.join(f,'index.html'):f,html); };
const urls=[];

const byBrand={}; for(const d of list) (byBrand[d.model.brand]=byBrand[d.model.brand]||[]).push(d);
// ---------- design v2 ----------
const BCOL={apple:'#111827',samsung:'#1428a0',xiaomi:'#ff6900',oppo:'#1d8f4e',realme:'#e8b100',infinix:'#0a9d6a',honor:'#0a7be2',vivo:'#415fff',oneplus:'#e01a2e',tecno:'#0b5fff',google:'#4285f4'};
const bcol=k=>BCOL[k]||'#0b6e4f';
const badge=(k,sz=36)=>{const b=BRANDS[k]; const t=(b.en||k).slice(0,1).toUpperCase(); return `<span class="bl" style="--c:${bcol(k)};width:${sz}px;height:${sz}px;font-size:${Math.round(sz*0.46)}px" aria-hidden="true">${t}</span>`;};
const CSS2=``;
// The card leads with the price for the reader's market and keeps any other market as a small secondary line.
// Two currencies stacked with no label read as two answers to one question (owner decision, 8 Dec 2026).
const cardV2 = (d,pref) => { const low=lowest(d); const want=typeof pref==='string'?pref:'eg'; const c=d.by[want]?want:(d.by.eg?'eg':low.c); const o=d.by[c][0]; const b=brandOf(d); const bk=d.model.brand;
  const pd=CORDER.map(x=>d.by[x]?`data-${x}="${d.by[x][0].price}"`:'').join(' ');
  const others=d.countries.filter(x=>x!==c&&d.by[x][0].state!=='stale').map(x=>`<span>${CUR[x].flag} ${fmt(d.by[x][0].price)} ${CUR[x].sym} · ${esc(sName(d.by[x][0]))}${REG(d.by[x][0])}${isToday(d.by[x][0])?'':` · ${dLab(d.by[x][0])}`}</span>`).join('');
  return `<a class="dc" href="${d.url}" data-b="${bk}" data-d="${Math.round(d.demand)}" data-r="${d.ram||0}" data-s="${d.storage}" data-5g="${d.net5g?1:0}" ${pd}>${d.drop?`<span class="badge">↓ ${d.drop.pct}%</span>`:''}<div class="im">${d.image?`<img src="${esc(d.image)}" alt="${esc('سعر '+devName(d))}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`:badge(bk,64)}</div><div class="bt"><span class="b-tag">${esc(b.ar)}</span><button type="button" class="cmp-add" data-k="${esc(d.key)}" data-n="${esc(devName(d))}">+ قارن</button></div><span class="n">${esc(devName(d))}</span><div class="sp">${[d.ram?'رام '+d.ram+' جيجا':null,d.net5g?'5G':null].filter(Boolean).map(x=>`<span>${esc(x)}</span>`).join('')}</div>${others?`<div class="cp">${others}</div>`:''}<div class="pr-row"><div class="pr-store">${CUR[c].flag} ${esc(sName(o))}${MKT(o)}${isToday(o)?'':` · ${dLab(o)}`}</div><div class="pr-num">${money(o.price,c)}${REG(o)}${c!==want?`<span class="mkt">${CUR[c].name}</span>`:''}</div></div></a>`; };
const HUB_EAGER=24;
const LAZYJS=`(function(){var g=document.getElementById('fg');if(!g)return;var hid=[].slice.call(g.querySelectorAll('.dc.lz'));if(!hid.length)return;var i=0,CH=36;function more(n){var e=Math.min(i+n,hid.length);for(;i<e;i++)hid[i].classList.remove('lz')}window.__lzAll=function(){more(hid.length)};function near(){return window.innerHeight+window.pageYOffset>=document.documentElement.scrollHeight-1500}function onS(){if(i>=hid.length){window.removeEventListener('scroll',onS);return}if(near())more(CH)}window.addEventListener('scroll',onS,{passive:true});if(near())more(CH)})();`;
const FILTERJS=`(function(){var g=document.getElementById('fg');if(!g)return;var cs=[].slice.call(g.children),C=document.getElementById('fc'),B=document.getElementById('fb'),M=document.getElementById('fm'),RM=document.getElementById('frm'),ST=document.getElementById('fst'),G5=document.getElementById('f5g'),S=document.getElementById('fs'),R=document.getElementById('fr');function run(){var c=C?C.value:'',b=B?B.value:'',m=M?+M.value||0:0,rm=RM?+RM.value||0:0,st=ST?+ST.value||0:0,g5=G5&&G5.checked,s=S?S.value:'',v=[];if((c||b||m||rm||st||g5||s)&&window.__lzAll)window.__lzAll();cs.forEach(function(e){var p=c?+e.getAttribute('data-'+c):Math.min.apply(null,['eg','sa','ae','kw'].map(function(x){return +e.getAttribute('data-'+x)||1e12}));var ok=(!c||p)&&(!b||e.getAttribute('data-b')===b)&&(!m||p<=m)&&(!rm||(+e.getAttribute('data-r')||0)>=rm)&&(!st||(+e.getAttribute('data-s')||0)>=st)&&(!g5||e.getAttribute('data-5g')==='1');if(ok===(e.style.display==='none'))e.style.display=ok?'':'none';if(ok){e._p=p;v.push(e)}});v.sort(function(x,y){return s==='p'?x._p-y._p:s==='d'?y._p-x._p:(+y.getAttribute('data-d'))-(+x.getAttribute('data-d'))});var vis=[],i,ch;for(i=0;i<g.children.length;i++){ch=g.children[i];if(ch.style.display!=='none')vis.push(ch)}var same=vis.length===v.length;if(same){for(i=0;i<v.length;i++){if(vis[i]!==v[i]){same=false;break}}}if(!same)v.forEach(function(e){g.appendChild(e)});if(R)R.textContent=v.length+' موبايل'}[C,B,RM,ST,G5,S].forEach(function(e){if(e)e.onchange=run});if(M)M.oninput=run;var q=location.hash.match(/c=(\\w+)/);if(q&&C){C.value=q[1];run()}})();`;
const filterBar=`<div class="flt"><select id="fc" aria-label="الدولة"><option value="">كل الدول</option>${CORDER.filter(c=>list.some(d=>d.by[c])).map(c=>`<option value="${c}">${CUR[c].name}</option>`).join('')}</select><select id="fb" aria-label="الماركة"><option value="">كل الماركات</option>${Object.keys(byBrand).map(k=>`<option value="${k}">${esc(BRANDS[k].ar)}</option>`).join('')}</select><select id="frm" aria-label="الرام"><option value="">كل الرامات</option><option value="6">رام 6 جيجا+</option><option value="8">رام 8 جيجا+</option><option value="12">رام 12 جيجا+</option></select><select id="fst" aria-label="التخزين"><option value="">كل السعات</option><option value="128">128 جيجا+</option><option value="256">256 جيجا+</option><option value="512">512 جيجا+</option></select><input id="fm" type="number" inputmode="numeric" placeholder="أقصى سعر" aria-label="أقصى سعر"><label style="display:inline-flex;align-items:center;gap:6px;font-size:13.5px;font-weight:700;padding:0 6px;cursor:pointer;white-space:nowrap"><input type="checkbox" id="f5g"> 5G فقط</label><select id="fs" aria-label="الترتيب"><option value="">الأكثر بحثا</option><option value="p">الأرخص أولا</option><option value="d">الأغلى أولا</option></select></div><p class="rs" id="fr">${list.length} موبايل</p>`;

const dedupeSpecs=(base,full)=>{ const preferBase=new Set(['الرام']); const fl=new Set(full.map(r=>r[0])); const out=[]; for(const r of base){ if(fl.has(r[0])&&!preferBase.has(r[0])) continue; if(r[0]==='شبكة الجيل الخامس'&&(fl.has('الشبكة'))) continue; out.push(r); } const seen=new Set(); return out.concat(full).filter(r=>{ const k=r[0]; if(seen.has(k)) return false; seen.add(k); return true; }); };
const FR=(d,c)=>(d.by[c]||[]).filter(o=>o.state==='fresh');
function needBlock(d,nm,b){
  const pts=[];
  const cs=d.countries.filter(c=>FR(d,c).length);
  for(const c of cs){const arr=FR(d,c);const lo=arr[0],hi=arr[arr.length-1];
    const lead=isToday(lo)?`${multiStore(d,c)?'أقل سعر في':'السعر في'} ${CUR[c].name} هو ${fmt(lo.price)} ${CUR[c].sym} من ${esc(sName(lo))}${MKT(lo)}`:`آخر سعر مسجل في ${CUR[c].name}: ${fmt(lo.price)} ${CUR[c].sym} من ${esc(sName(lo))}${MKT(lo)} · ${dLab(lo)}`;
    pts.push(lead+(arr.length>1&&hi.price>lo.price?` وأغلى عرض ${fmt(hi.price)} ${CUR[c].sym} من ${esc(sName(hi))}، بفرق ${Math.round((hi.price-lo.price)/hi.price*100)}%.`:'، ومتجر واحد بس بيعرضه.'));}
  const c0=cs[0];
  if(!c0) pts.push(d.countries.length
    ? 'آخر سعر مسجل للموديل ده بتاريخه في الجدول، ومقارنة سعر لسعر مش ممكنة من غير سعر محدّث.'
    : 'مفيش سعر مسجل لسه للموديل ده في المتاجر اللي بنتابعها، فمبنحسبش مقارنات سعر له.');
  if(c0){const mine=FR(d,c0)[0].price; const same=list.filter(x=>x.model.brand===d.model.brand&&x.key!==d.key&&x.model.key!==d.model.key); const sim=same.filter(x=>FR(x,c0).length&&Math.abs(FR(x,c0)[0].price-mine)/mine<=0.15);
    if(sim.length)pts.push(`موبايلات ${esc(b.ar)} قريبة في السعر (±15%) في ${CUR[c0].name}: ${sim.slice(0,3).map(x=>`<a href="${x.url}">${esc(devName(x))}</a>`).join('، ')}`);
    const all=list.filter(x=>FR(x,c0).length).map(x=>FR(x,c0)[0].price).sort((a,b)=>a-b); const rank=all.filter(p=>p<=mine).length; { const pc=rank/all.length; pts.push(pc<=0.25?`ده من أقل أسعار الموبايلات اللي عندنا لها سعر محدث في ${CUR[c0].name}`:pc>=0.75?`ده من أعلى أسعار الموبايلات اللي عندنا لها سعر محدث في ${CUR[c0].name}`:`سعره في منتصف أسعار الموبايلات اللي عندنا لها سعر محدث في ${CUR[c0].name}`); }}
  const f0=c0?FR(d,c0)[0]:null;
  const faq=c0?[[`كام سعر ${nm}؟`,isToday(f0)?`${multiStore(d,c0)?'أقل سعر':'سعر'} ل${ALEPH(nm)} حاليا ${fmt(f0.price)} ${CUR[c0].sym} في ${CUR[c0].name} من ${sName(f0)}${MKTT(f0)}.`:`آخر سعر مسجل ل${ALEPH(nm)} هو ${fmt(f0.price)} ${CUR[c0].sym} في ${CUR[c0].name} من ${sName(f0)}${MKTT(f0)} · ${dLab(f0)}.`]]:[];
  // The question and answer are rendered on the page and emitted as ld+json from this one array, so the markup
  // describes visible content by construction and there is no second copy to drift. Google stopped showing FAQ
  // rich results on 7 May 2026 and pulled the documentation in June, so the markup earns nothing on its own -
  // the reason to keep it is that the text now exists for a reader, and the block may as well stay accurate.
  const qaHtml=faq.map(([q,a])=>`<h2>${esc(q)}</h2><p>${a}</p>`).join('');
  const advice=`<h2>اللي لازم تعرفه عن ${esc(nm)}</h2><div class="card google-anno-skip"><ul>${pts.map(p=>`<li>${p}</li>`).join('')}</ul><p class="note">الكلام ده محسوب من الأسعار اللي عندنا، مش رأي.</p></div>`+(faq.length?`<script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@type':'FAQPage',mainEntity:faq.map(([q,a])=>({'@type':'Question',name:q,acceptedAnswer:{'@type':'Answer',text:a}}))})}</script>`:'');
  return {advice,qa:qaHtml};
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
  const title=`سعر ${nm.replace(/ايفون/g,'آيفون')} في ${cnames} | ${SITE}`;
  const desc=`سعر ${nm.replace(/ايفون/g,'آيفون')} في ${cnames}: ${isToday(lo)?(multiStore(d,lc)?'أقل سعر':'سعر'):'آخر سعر مسجل'} ${fmt(lo.price)} ${CUR[lc].sym} من ${sName(lo)}${MKTT(lo)}${isToday(lo)?'':' · '+dLab(lo)}. قارن الأسعار بين المتاجر وشوف تاريخ السعر والمواصفات.`;
  const others=list.filter(x=>x.model.key===d.model.key&&x.key!==d.key);
  const rel=list.filter(x=>x.model.brand===d.model.brand&&x.model.key!==d.model.key).slice(0,8);
  const alts3=list.filter(x=>x.model.brand!==d.model.brand&&x.by[lc]&&lo.price>0&&Math.abs(x.by[lc][0].price-lo.price)/lo.price<=0.25).sort((a,b)=>Math.abs(a.by[lc][0].price-lo.price)-Math.abs(b.by[lc][0].price-lo.price)).slice(0,3);
  const firstTab=liveC[0]||d.countries[0];
  const h1Map=Object.fromEntries(d.countries.map(c=>[c,`سعر ${nm.replace(/ايفون/g,'آيفون')} في ${CUR[c].name}`]));
  const best=d.countries.map(c=>{const o=d.by[c][0]; const isFirst=c===firstTab; return `<div class="best${isFirst?' active-cc':''}" data-cc="${c}" data-day="${dISO(o)}" data-lab-today="${esc((multiStore(d,c)?'أقل سعر في ':'السعر في ')+CUR[c].name)}"><div class="l">${CUR[c].flag} <span class="lab">آخر سعر مسجل في ${CUR[c].name}</span></div><div class="pr">${money(o.price,c)}</div><div class="st-nm">من <b>${esc(sName(o))}</b>${MKT(o)}<span class="dtd" data-today=" · اليوم"> · ${dLab(o)}</span></div><a class="${isFirst?'btn-buy':'btn-sec'}" href="${esc(o.url)}" target="_blank" rel="nofollow sponsored noopener">شوف العرض في ${esc(o.store)}</a></div>`;}).join('');
  const stc=d.countries.filter(c=>d.by[c][0].state==='stale'); const stl2=d.countries.flatMap(c=>d.by[c].filter(o=>o.state==='stale').slice(0,1)).map(o=>[o,d.countries.find(c=>d.by[c].includes(o))]); const staleRow=stl2.length?`<p class="note" style="margin:10px 0;font-size:.85em">متاجر تانية بتوفر الموديل (السعر والتوفر عند المتجر): ${stl2.map(([o,c])=>`<a href="${esc(o.url)}" target="_blank" rel="nofollow sponsored noopener">${esc(o.store)} ${CUR[c].name}</a>`).join(' · ')}</p>`:'';
  const noonL=NOON[d.key]; const ext=extBtns(d,lc); const noonBlock=ext.length?`<div class="card" style="margin-top:12px"><b>شوف السعر في متاجر أخرى:</b><div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">${ext.join('')}</div></div>`:'';
  // A market block with no price dated today says so beside the row, because the reader in that market sees one
  // number as their market's price and the other market on the same page being fresh does not help them.
  // Keyed on the Cairo day of the price, the same test that lets the page say «اليوم», not on the 36h fresh window:
  // a price 30 hours old is still "fresh" by stateOf() while its own row already reads بتاريخ أمس.
  // Rendering rule, not a per-store rule: it fires for whichever store went quiet, and stops on its own when a
  // price lands today. It carries data-c so the market tabs hide it with the table it belongs to.
  const STALE_NOTE=c=>`<div class="note" data-c="${c}" style="margin:8px 0 0${c!==firstTab?';display:none':''}">مفيش سعر محدّث اليوم في ${CUR[c].name}، والرقم اللي فوق آخر سعر سجّلناه بتاريخه.</div>`;
  const tbl=c=>`<table data-c="${c}"${c!==firstTab?' style="display:none"':''}><caption style="text-align:right;font-weight:700;padding:4px 0">الأسعار في ${CUR[c].name}</caption><thead><tr><th>المتجر</th><th>السعر</th><th>الرابط</th></tr></thead><tbody>${d.by[c].map((o,i)=>`<tr${i===0&&o.state==='fresh'?' class="lo"':''}${o.state==='stale'?' style="opacity:.82"':''}><td>${esc(sName(o))}${MKT(o)}${/pre-order/i.test(o.url)?' <b class="stl">طلب مسبق</b>':''}${o.state==='recheck'?' <b class="stl">'+STL.recheck+'</b>':''}${o.state==='stale'?' <span class="note">(مسجل)</span>':''}<br><span class="note">بتاريخ ${new Date(o.fetchedAt||fetchedAt).toLocaleDateString('ar-EG-u-nu-latn',{day:'numeric',month:'long',timeZone:'Africa/Cairo'})}</span></td><td class="pv">${money(o.price,c)}${o.state!=='stale'&&o.oldPrice&&o.oldPrice>o.price?` <small class="note"><s>${fmt(o.oldPrice)}</s></small>`:''}</td><td><a href="${esc(o.url)}" target="_blank" rel="nofollow sponsored noopener">افتح</a></td></tr>`).join('')}</tbody></table>${d.by[c].length&&!d.by[c].some(isToday)?STALE_NOTE(c):''}`;
  const HC=d.countries.filter(c=>hp(d,c).length>=2&&(d.by[c]||[])[0].state!=='stale'); const HN=Math.max(0,...HC.map(c=>hp(d,c).length)); const H1=!HC.length&&d.countries.some(c=>hp(d,c).length===1&&d.by[c][0].state!=='stale')?d.countries.find(c=>hp(d,c).length===1&&d.by[c][0].state!=='stale'):null;
  const chs=c=>{const arr=hp(d,c); const st=histStat(arr); const thin=arr.length<3; const srcs=[...new Set(arr.map(pt=>pt[2]).filter(x=>x&&STOREN[x]))].map(x=>STOREN[x]); const srcLine=srcs.length?`<p class="note">${thin?'الأسعار اللي عندنا':'الأسعار اللي في الرسم'} مسجلة من: ${srcs.join('، ')}.</p>`:''; const flat=arr.length>=2&&arr.every(pt=>pt[1]===arr[0][1]); const flatD=st.first===st.last?dAr(st.first):`من ${dAr(st.first)} إلى ${dAr(st.last)}`; const statRow=flat?`<div class="hst"><div class="hs"><span class="hs-l">السعر المسجّل</span><span class="hs-v">${money(arr[0][1],c)}</span><span class="hs-d">${flatD}</span></div></div>`:`<div class="hst"><div class="hs"><span class="hs-l">${st.full30?'أقل سعر خلال 30 يوم':'أقل سعر مسجّل'}</span><span class="hs-v">${money(st.lo[1],c)}</span><span class="hs-d">${dAr(st.lo[0])}</span></div><div class="hs"><span class="hs-l">أعلى سعر</span><span class="hs-v">${money(st.hi[1],c)}</span><span class="hs-d">${dAr(st.hi[0])}</span></div></div>`; const note=st.full30?`الخط ده أقل سعر يومي للموبايل في ${CUR[c].name} من المتاجر اللي بنتابعها خلال آخر 30 يوم.`:`الخط ده أقل سعر يومي للموبايل في ${CUR[c].name} من المتاجر اللي بنتابعها. بنسجّل السعر من ${dAr(st.first)} · ${readsAr(st.days)}، وأقل سعر لآخر 30 يوم هيظهر لما تكمل الفترة.`; return `<div data-c="${c}"${c!==HC[0]?' style="display:none"':''}>${statRow}${thin?`<p class="note">${arr.length===1?`سجلنا سعر واحد بس للموبايل ده في ${CUR[c].name}`:`سجلنا سعرين بس للموبايل ده في ${CUR[c].name}`} من المتاجر اللي بنتابعها، فمفيش خط اتجاه يتعرض. الأرقام فوق هي اللي عندنا.</p>`:`${chart(arr,c)}<p class="note">${note}</p>`}${srcLine}</div>`;};
  const tabs=d.countries.length>1?`<div class="tabs">${d.countries.map(c=>`<button data-c="${c}" class="${c===firstTab?'on':''}">${CUR[c].flag} ${CUR[c].name}</button>`).join('')}</div>`:'';
  const specs=[['الماركة',b.ar+' ('+b.en+')'],['الموديل',d.model.nameEn],['سعة التخزين',stLabel(d.storage)],d.ram?['الرام',d.ram+' جيجا'+(d.ramAlts&&d.ramAlts.length?'، وبيتوفر '+d.ramAlts.join(' أو ')+' في بعض المتاجر':'')]:null,d.net5g?['شبكة الجيل الخامس','5G مدعومة']:null,(d.sim.dual?['الشرائح','شريحتين']:d.sim.esim?['الشرائح','شريحة + eSIM']:null)].filter(Boolean);
  const NS=NSP[d.model.key]; const RR=rayaRows(d.model.key); const FULL=RR.length?RR.concat(specRows(NS).filter(r=>SUPP.includes(r[0]))):specRows(NS); if(RR.length&&NS){NS.sources=NS.sources.filter(x=>!/rayashop/.test(x.url)); NS.sources.unshift({url:RS[d.model.key].source,name:'راية شوب'});} const NSX=NS||(RR.length?{sources:[{url:RS[d.model.key].source,name:'راية شوب'}]}:null); const MISSING=['الشاشة','المعالج','البطارية','الكاميرا الخلفية الرئيسية','الشحن السريع','نظام التشغيل','الوزن','الأبعاد','تاريخ الإصدار'].filter(k=>!FULL.some(r=>r[0]===k));
  const NB=needBlock(d,nm,b); const NEED=NB.advice; const QA=NB.qa;
  const loDate=new Date(lo.fetchedAt||fetchedAt).toLocaleDateString('ar-EG-u-nu-latn',{day:'numeric',month:'long',timeZone:'Africa/Cairo'});
  const frN=d.best.filter(o=>o.state==='fresh').length;
  const ccSummaries={}; const ccToday={}; const gsbMap={}; const gsbToday={}; const days={}; const buyMap={};
  for(const c of d.countries){ const oc=d.by[c][0]; const cfr=d.by[c].filter(x=>x.state==='fresh').length; const tday=isToday(oc);
    // The dated sentence is what the static page carries, always: a date is true whoever reads it.
    // The today sentence rides along in data-summaries-today and a script swaps it in only when the
    // row's Cairo day is the reader's Cairo day (owner decision, 8 Dec 2026).
    ccSummaries[c]=`آخر سعر مسجل في ${CUR[c].name}: ${fmt(oc.price)} ${CUR[c].sym} من ${sName(oc)}${MKTT(oc)} · ${dLab(oc)}.`;
    ccToday[c]=`${multiStore(d,c)?'أقل سعر محدث':'سعر محدث'} ل${ALEPH(nm)} في ${CUR[c].name} هو ${fmt(oc.price)} ${CUR[c].sym} من ${sName(oc)}${MKTT(oc)}${cfr>1?` (${cfr} عروض متاحة للمقارنة)`:''}.`;
    days[c]=dISO(oc);
    if(!tday) STRIP_OLD++;
    gsbMap[c]=`${fmt(oc.price)} ${CUR[c].sym} · ${sName(oc)}${MKTT(oc)} · ${dLab(oc)}`; gsbToday[c]=`${fmt(oc.price)} ${CUR[c].sym} · ${sName(oc)}${MKTT(oc)} · اليوم`; buyMap[c]={url:oc.url,store:oc.store}; }
  if(d.countries.some(c=>!isToday(d.by[c][0]))) STRIP_PAGES++;   // build-time view: which pages carry a recorded, not today's, price
  const GVB=`<div class="gvb" data-summaries="${esc(JSON.stringify(ccSummaries))}" data-summaries-today="${esc(JSON.stringify(ccToday))}" data-days="${esc(JSON.stringify(days))}"><div class="gvb-top"><span class="gvb-label">خلاصة سريعة</span><span class="note">تحديث ${loDate}</span></div><p class="gvb-sum">${esc(ccSummaries[lc])}</p><div class="gvb-actions"><a class="btn-sec" href="#prices">قارن الأسعار في المتاجر</a></div></div>`;
  const GSB=`<div class="gsb" data-gsb="${esc(JSON.stringify(gsbMap))}" data-gsb-today="${esc(JSON.stringify(gsbToday))}" data-days="${esc(JSON.stringify(days))}" data-buy="${esc(JSON.stringify(buyMap))}"><div><div class="n">${esc(nm)}</div><div class="p">${esc(gsbMap[lc])}</div></div><div style="display:flex;gap:6px"><a class="b buy" href="${esc(lo.url)}" target="_blank" rel="nofollow sponsored noopener">شوف ${esc(lo.store)}</a><a class="b" href="#prices">الأسعار</a></div></div>`;
  const freshPrimary=d.best.filter(o=>o.state==='fresh'&&o.currency===CUR[lc].code);
  const curOffers=freshPrimary.length?freshPrimary:(d.by[lc]||d.best.filter(o=>o.state==='fresh'));
  const toOfferLd=o=>({'@type':'Offer',url:o.url,priceCurrency:o.currency,price:o.price,itemCondition:'https://schema.org/NewCondition',seller:{'@type':'Organization',name:o.store+(o.marketplace?' (بائع خارجي)':'')}});
  const offersLd=curOffers.length>=2?{'@type':'AggregateOffer',lowPrice:Math.min(...curOffers.map(o=>o.price)),highPrice:Math.max(...curOffers.map(o=>o.price)),priceCurrency:curOffers[0].currency,offerCount:curOffers.length,offers:curOffers.map(toOfferLd)}:(curOffers.length===1?toOfferLd(curOffers[0]):d.best.map(toOfferLd));
  const ld=[{'@context':'https://schema.org','@type':'Product',name:`${d.model.nameEn} ${d.storage}GB`,description:desc,brand:{'@type':'Brand',name:b.en},...(d.image?{image:d.image}:{}),offers:offersLd},
    {'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',position:1,name:'الرئيسية',item:BASE+'/'},{'@type':'ListItem',position:2,name:`سعر موبايلات ${b.ar}`,item:urlOf(brandSlug(b))},{'@type':'ListItem',position:3,name:nm,item:urlOf(d.url)}]}];
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › <a href="${brandSlug(b)}">سعر موبايلات ${esc(b.ar)}</a> › ${esc(nm)}</nav><div class="dev">${d.image?`<div class="dev-img"><img src="${esc(d.image)}" alt="${esc('سعر '+nm)}" decoding="async" referrerpolicy="no-referrer"></div>`:'<div></div>'}<div><h1 data-h1-map="${esc(JSON.stringify(h1Map))}">سعر ${esc(nm)} في ${cnames}</h1>${GVB}${d.drop?`<p><span class="badge" style="position:static">انخفض ${d.drop.pct}% في ${CUR[d.drop.c].name}: كان ${fmt(d.drop.prev)} وبقى ${fmt(d.drop.cur)} ${CUR[d.drop.c].sym}</span></p>`:''}<div class="top3">${best}</div>${staleRow}${noonBlock}${d.best.some(o=>o.storeId==='amazon')||ext.length?'<p class="note">إفصاح: روابط أمازون ونون روابط إحالة وممكن نكسب عمولة من غير تكلفة عليك.</p>':''}</div></div>${d.countries.length?`<h2 id="prices">الأسعار في المتاجر</h2><div class="card google-anno-skip">${tabs}${d.countries.map(tbl).join('')}<p class="note">السعر المعروض هو أقل سعر لنفس الموديل والسعة في كل متجر، وتأكّد من السعر النهائي في صفحة المتجر. ولو فيه فرق كبير بين متجرين على نفس الموديل، فغالبًا السبب الضمان أو نسخة إقليمية أو سعة مختلفة، مش إنه أرخص. ولو أقل سعر جاي من بائع خارجي على جوميا (ماركت بليس)، فالتوصيل والضمان بيبقوا من البائع مش من جوميا نفسها.</p></div>`:''}${HC.length?`<section id="histSec"${HC.includes(firstTab)?'':' style="display:none"'}><h2>تاريخ السعر</h2><div class="card">${HC.length>1?tabs:''}${HC.map(chs).join('')}</div></section>`:''}${QA}<h2>المواصفات</h2><div class="card google-anno-skip"><table class="sp"><tbody>${dedupeSpecs(specs,FULL).map(([k,v])=>`<tr><td>${k}</td><td>${esc(v)}</td></tr>`).join('')}</tbody></table><p class="note">${NSX&&NSX.sources.length?'مصدر المواصفات: '+NSX.sources.map(x=>`<a href="${esc(affAny(x.url))}" rel="nofollow noopener" target="_blank">${x.name}</a>`).join('، ')+'.':'مفيش مصدر مواصفات كاملة للموديل ده لسه.'}</p></div>${NEED}${others.length?`<h2>سعات تانية من ${esc(d.model.nameAr)}</h2><div class="grid">${others.map(cardV2).join('')}</div>`:''}${alts3.length?`<h2>أقرب 3 بدائل في نفس الفئة السعرية</h2><div class="grid">${alts3.map(cardV2).join('')}</div>`:''}${rel.length?`<h2>موبايلات ${esc(b.ar)} تانية</h2><div class="grid">${rel.map(cardV2).join('')}</div>`:''}${GSB}`;
  const allStale=d.best.every(o=>o.state==='stale'); d.allStale=allStale;
  write(d.url,layout({title,desc,canonical:urlOf(d.url),body:skipPriceNotes(body),ld,js:TABSJS,noindex:false,gulf:!d.countries.includes('eg'),bodyClass:GSB?'has-gsb':''}));
  const lmPool=allStale?d.best:d.offers.filter(o=>o.state==='fresh'||o.state==='recheck');
  const lmTs=Math.max(...lmPool.map(o=>new Date(o.fetchedAt||fetchedAt).getTime()).filter(Number.isFinite));
  urls.push({u:d.url,p:allStale?0.7:0.8,lm:new Date(Number.isFinite(lmTs)?lmTs:Date.now()).toISOString().replace(/\.\d+Z$/,'+00:00')});
}
// ---------- pages for catalogue devices we have no price for ----------
// A device in the catalogue without a readable price keeps its page. It shows its name, its specs, the
// tagged Amazon and noon links, and the prices we recorded before, each with its own date and labelled as
// recorded. It never shows a number as a current price, and it is not in `list`, so no cheapest claim
// anywhere on the site can pick it up.
const NOINDEX_NOW=new Set();
// ---------- two strikes before a page is retired ----------
// A page was retired on one pass with no price, so a single bad read could take a page out of the sitemap
// and put noindex on it (26 Dec 2026: one Jumia pass came back 12% short, every brand facet one page
// shorter, and 20 device pages were retired the same morning). One short read is not evidence the phone
// is gone, so the first pass with no price only records the absence and the page stays as it was; the
// second consecutive collection with still no price is what retires it.
// The strike is keyed on the collection timestamp, not on the build: a push run rebuilds the same data
// and must not count as a second pass, and rebuilding must reproduce the same verdict.
const ABSENCE_PATH='data/absence.json';
const ABSENCE=new Map();
try{ for(const [k,v] of Object.entries(JSON.parse(fs.readFileSync(ABSENCE_PATH,'utf8')))) if(v&&typeof v==='object') ABSENCE.set(k,v); }catch{}
// First run of this rule: the pages the record already carries as retired had at least one pass without a
// price, so they start on one strike rather than being un-retired for a pass by a rule that did not exist
// when they went out. `at` is deliberately not the current collection, so this build counts as their second.
if(!ABSENCE.size){
  try{ for(const x of JSON.parse(fs.readFileSync('data/retired-pages.json','utf8'))){
    const s0=typeof x==='string'?x:(x&&x.slug); if(!s0) continue;
    if(!/^no price today/.test(String((x&&x.reason)||'no price today'))) continue;
    ABSENCE.set(String(s0).replace(/^\/|\/$/g,''),{at:'seeded',passes:1});
  } }catch{}
}
// A second strike only counts when the previous one is at least three hours older (Main, 31 Dec 2026).
// What the rule is trying to measure is whether the disappearance persisted, and two passes thirteen
// minutes apart say nothing about that however they were fired. So the separation is the condition, not
// the trigger: a dispatch is a pass like any other, and branching on what started the run would let the
// counter advance on a pass three hours later just because a person pressed a button.
// Closer than the window, the pass is recorded (lastPassAt) and the counter does not move; the anchor
// `at` stays on the last strike, so a device missing at T, again at T+20m and again at T+3h05 reaches
// its second strike at T+3h05 rather than being postponed by the pass in between. Restoration is
// untouched and still one pass: slow to remove, fast to restore.
const STRIKE_GAP_MS=(+process.env.STRIKE_GAP_HOURS||3)*36e5;
const strikeFor=slug=>{
  const prev=ABSENCE.get(slug);
  if(!prev){ ABSENCE.set(slug,{at:fetchedAt,passes:1,lastPassAt:fetchedAt}); return 1; }
  // Same collection: same verdict, no new strike, so a rebuild reproduces it exactly.
  if(prev.at===fetchedAt||prev.lastPassAt===fetchedAt) return prev.passes||1;
  const prevMs=Date.parse(prev.at), nowMs=Date.parse(fetchedAt);
  // A seeded entry carries 'seeded' instead of a time: those pages were already retired when this rule
  // arrived, so they keep the strike they came with rather than being un-retired by a clock they never had.
  const farEnough=!isFinite(prevMs)||!isFinite(nowMs)||(nowMs-prevMs)>=STRIKE_GAP_MS;
  if(!farEnough){
    ABSENCE.set(slug,{...prev,lastPassAt:fetchedAt});
    return prev.passes||1;
  }
  const passes=(prev.passes||1)+1;
  ABSENCE.set(slug,{at:fetchedAt,passes,lastPassAt:fetchedAt});
  return passes;
};
for(const d of NO_PRICE){
  d.url=devSlug(d); const b=brandOf(d); const nm=devName(d);
  const NS=NSP[d.model.key]; const RR=rayaRows(d.model.key); const FULL=RR.length?RR.concat(specRows(NS).filter(r=>SUPP.includes(r[0]))):specRows(NS); if(RR.length&&NS){NS.sources=NS.sources.filter(x=>!/rayashop/.test(x.url)); NS.sources.unshift({url:RS[d.model.key].source,name:'راية شوب'});} const NSX=NS||(RR.length?{sources:[{url:RS[d.model.key].source,name:'راية شوب'}]}:null);
  const specs=[['الماركة',b.ar+' ('+b.en+')'],['الموديل',d.model.nameEn],['سعة التخزين',stLabel(d.storage)]];
  const hRows=[];
  // Only a point whose store is one we still read goes on this chart. A point from Amazon or 2B is a price
  // we are not allowed to show, and a point from before 7 Dec 2026 carries no store at all, so it cannot be
  // cleared of either. Showing one would be the retired source's prices wearing a "recorded" label. Amazon's linking terms forbid us
  // showing their prices and 2B's stored numbers were compare-at prices, so a point from either is a price
  // we are not allowed to show wearing a "recorded" label. If that leaves nothing, the page has no chart.
  for(const c of CORDER){ const arr=hp(d,c).slice(-8).reverse(); if(!arr.length) continue;
    hRows.push(`<h3>${CUR[c].flag} ${CUR[c].name}</h3><table><thead><tr><th>التاريخ</th><th>سعر مسجل</th><th>المتجر</th></tr></thead><tbody>${arr.map(pt=>`<tr><td>${new Date(pt[0]+'T12:00:00Z').toLocaleDateString('ar-EG-u-nu-latn',{day:'numeric',month:'long',year:'numeric',timeZone:'Africa/Cairo'})}</td><td class="pv">${money(pt[1],c)}</td><td>${pt[2]?(STOREN[pt[2]]||''):''}</td></tr>`).join('')}</tbody></table>`); }
  // One market's links, not four: a market where we actually read prices for this phone, else the site's own market.
  // The row a reader lands on: a country where we read prices for this phone. When there is none, the country of
  // the most recent recorded price, so a phone we only ever saw in the UAE opens on the UAE row instead of an
  // Egyptian one carrying an amazon.eg search link (91 pages did this, 88 of them not Egyptian devices). Egypt is
  // the last fallback and now only covers a device with no recorded price anywhere.
  const liveMarket=CORDER.find(c=>(d.hist[c]||[]).some(pt=>LIVE_STORES.has(pt[2])));
  const lastSeen=(()=>{ let best=null; for(const c of Object.keys(d.hist||{})) for(const pt of d.hist[c]) if(!best||pt[0]>best[0]) best=[pt[0],c]; return best?best[1]:null; })();
  const ownMarket=liveMarket||lastSeen||'eg';
  // The one store that lists this phone while none we price does. Said in the page rather than left to the button,
  // because a reader told "no price" and then handed a link deserves to know the link is the whole answer.
  const amzProd=(AMZ[d.key]&&AMZ[d.key][ownMarket]&&AMZ[d.key][ownMarket].url)||null;
  // A reader who is told we have no price has learned nothing. If we ever read a price for this phone from a store
  // we still publish, that number belongs in the sentence, with its store and its date: it is the difference
  // between "we do not know" and "we knew this, on this day, from this store". Only a live store qualifies - a
  // point from Amazon or 2B is a price we may not show, and printing it as a recorded price would launder it.
  const lastLive=(()=>{ let best=null; for(const c of CORDER){ for(const pt of (d.hist[c]||[])){ if(!LIVE_STORES.has(pt[2])) continue; if(!best||pt[0]>best[0]) best=[pt[0],pt[1],pt[2],c]; } } return best; })();
  // A reader in the Gulf should not land on Jumia. Same country memory the switcher uses: a stored choice first,
  // then Cloudflare's country. Everyone else sees the one market we read prices for, as before.
  const extRows=['eg','sa','ae'].map(c=>{ const bb=extBtns(d,c); return bb.length?`<div class="btns" data-xcc="${c}"${c!==ownMarket?' style="display:none"':''}>${bb.join('')}</div>`:''; }).join('');
  const ext=extRows?[extRows]:[];
  // A brand hub is built for every brand that has a priced device. A no-price device is not in that list, so its
  // crumb used to point at a hub that does not exist (OnePlus and Pixel: 18 dead breadcrumbs on 77a9334).
  const brandHub=!!byBrand[d.model.brand];
  const crumb=brandHub?`<a href="${brandSlug(b)}">سعر موبايلات ${esc(b.ar)}</a>`:`<a href="${ALL_SLUG}">أسعار الموبايلات</a>`;
  const ld=[{'@context':'https://schema.org','@type':'Product',name:`${d.model.nameEn} ${d.storage}GB`,brand:{'@type':'Brand',name:b.en}},
    {'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',position:1,name:'الرئيسية',item:BASE+'/'},{'@type':'ListItem',position:2,name:`سعر موبايلات ${b.ar}`,item:urlOf(brandHub?brandSlug(b):ALL_SLUG)},{'@type':'ListItem',position:3,name:nm,item:urlOf(d.url)}]}];
  // A shopper who lands on a phone we cannot price should leave with a phone we can: same brand first, then the
  // phones people search for most (owner decision, 8 Dec 2026).
  // One card per model: three storage sizes of the same phone is not three alternatives.
  const topModels=arr=>{ const seen=new Set(), out=[]; for(const x of arr){ if(seen.has(x.model.key)) continue; seen.add(x.model.key); out.push(x); if(out.length===3) break; } return out; };
  const byDemand=arr=>arr.slice().sort((a,b)=>b.demand-a.demand);
  const sameBrand=byDemand(list.filter(x=>x.model.brand===d.model.brand));
  const altBrandSt=topModels(sameBrand.filter(x=>String(x.storage)===String(d.storage)));
  // A shopper who searched a phone we cannot price wants a phone at a similar price, not a famous one. The last
  // price we recorded for this phone is the only signal we have for the band it sits in. It picks which phones to
  // show and is never printed and never named as a price: a store whose price we may not show cannot leak one
  // through a selection either, so the note says the band is estimated and stays silent about the number.
  const band=(()=>{ let best=null;
    for(const c of CORDER){ const arr=d.hist[c]||[]; if(!arr.length) continue;
      // Only a store we still read may place a phone in a band. A retired source (Amazon, 2B) still holds points in
      // history and they are older and wider than the market: a band built on one picks the wrong neighbours.
      // No live point means no band, and the page falls back to brand, storage and then demand.
      const live=arr.filter(pt=>LIVE_STORES.has(pt[2])); if(!live.length) continue; const pt=live[live.length-1];
      const cand=list.filter(x=>x.by[c]&&x.by[c][0].price>=pt[1]*0.65&&x.by[c][0].price<=pt[1]*1.35);
      if(!cand.length) continue;
      const score=cand.length+1000;
      if(!best||score>best.score) best={c,price:pt[1],score,cand:cand.slice().sort((a,b)=>Math.abs(a.by[c][0].price-pt[1])-Math.abs(b.by[c][0].price-pt[1]))};
    } return best; })();
  const altBand=band?topModels(band.cand):[];
  const altSame=altBand.length?altBand:(altBrandSt.length?altBrandSt:topModels(sameBrand));
  // Last resort: popularity alone mixed a 128GB budget phone in with two flagships. Same storage first keeps the
  // three phones in one class even when we have no price to place them by.
  const popSt=topModels(byDemand(list.filter(x=>String(x.storage)===String(d.storage))));
  const altAny=altSame.length?altSame:(popSt.length>=2?popSt:topModels(byDemand(list)));
  const altTitle=altBand.length?'موبايلات في نفس فئة السعر تقريباً بنعرف سعرها'
    :((altBrandSt.length||topModels(sameBrand).length)?`موبايلات تانية من ${esc(b.ar)} بنعرف سعرها`:'موبايلات عليها طلب بنعرف سعرها');
  const altNote=altBand.length?'<p class="note">الفئة السعرية محسوبة تقريبياً على آخر سعر سجلناه للموبايل ده، مش على سعر متاح دلوقتي.</p>':'';
  // One band block per market we have a price for, so a reader on ?c=sa gets Saudi cards instead of a Saudi
  // heading over Egyptian numbers. The switcher in the page header shows one of them; the default is the market
  // this phone's own price comes from. A market with fewer than three phones in the band gets no block.
  const bandParts=CORDER.map(c=>{ const arr=d.hist[c]||[]; if(!arr.length) return null;
    const live=arr.filter(pt=>LIVE_STORES.has(pt[2])); if(!live.length) return null; const pt=live[live.length-1];
    const cand=list.filter(x=>x.by[c]&&x.by[c][0].price>=pt[1]*0.65&&x.by[c][0].price<=pt[1]*1.35)
      .sort((a,b)=>Math.abs(a.by[c][0].price-pt[1])-Math.abs(b.by[c][0].price-pt[1]));
    const top3=topModels(cand);
    // Three fills a row; the reader's own market gets the block with two rather than sending them to another country.
    if(top3.length<3&&!(c===ownMarket&&top3.length>=2)) return null;
    return {c,cards:top3}; }).filter(Boolean);
  const bandDef=bandParts.some(x=>x.c===ownMarket)?ownMarket:(bandParts[0]?bandParts[0].c:null);
  const bandGrids=bandParts.map(x=>`<div class="grid" data-xcc="${x.c}"${x.c!==bandDef?' style="display:none"':''}>${x.cards.map(y=>cardV2(y,x.c)).join('')}</div>`).join('');
  const altBlock=bandGrids
    ? `<h2>موبايلات في نفس فئة السعر تقريباً بنعرف سعرها</h2><p class="note">الفئة السعرية محسوبة تقريبياً على آخر سعر سجلناه للموبايل ده، مش على سعر متاح دلوقتي.</p>${bandGrids}`
    : `<h2>${altTitle}</h2>${altNote}<div class="grid">${altAny.map(x=>cardV2(x,ownMarket)).join('')}</div>`;
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › ${crumb} › ${esc(nm)}</nav><div class="dev"><div>${d.image?`<div class="dev-img"><img src="${esc(d.image)}" alt="${esc(nm)}" loading="lazy" decoding="async" referrerpolicy="no-referrer"></div>`:''}</div><div><h1>سعر ${esc(nm)}</h1><p class="note google-anno-skip" style="font-size:1em"><b>مفيش سعر محدّث عندنا للموبايل ده دلوقتي.</b> ${lastLive?`آخر سعر سجّلناه ${fmt(lastLive[1])} ${CUR[lastLive[3]].sym} من ${STOREN[lastLive[2]]||lastLive[2]} في ${dAr(lastLive[0])}، ومفيش متجر بنقرأه بيعرضه بسعر النهارده.`:'مفيش متجر بنقرأه بيعرضه بسعر النهارده، فمش بنحط رقم.'} ${amzProd?`بس أمازون ${CUR[ownMarket].name} بيعرضه، وتقدر توصله من الرابط تحت. `:''}${hRows.length?'تحت المواصفات، وأسعار سجّلناها قبل كده وكل واحدة بتاريخها، وروابط المتاجر.':'تحت المواصفات وروابط المتاجر.'}</p>${ext.length?ext.join(''):''}</div></div>${altBlock}${hRows.length?`<h2>أسعار مسجلة</h2><div class="card google-anno-skip"><p class="note">دي أسعار سجّلناها من صفحات المتاجر في التواريخ المكتوبة جنبها. مش سعر النهارده، ومش أقل سعر في السوق دلوقتي. اتأكد من المتجر قبل أي قرار.</p>${hRows.join('')}</div>`:''}<h2>المواصفات</h2><div class="card google-anno-skip"><table class="sp"><tbody>${dedupeSpecs(specs,FULL).map(([k,v])=>`<tr><td>${k}</td><td>${esc(v)}</td></tr>`).join('')}</tbody></table><p class="note">${NSX&&NSX.sources.length?'مصدر المواصفات: '+NSX.sources.map(x=>`<a href="${esc(affAny(x.url))}" rel="nofollow noopener" target="_blank">${x.name}</a>`).join('، ')+'.':'مفيش مصدر مواصفات كاملة للموديل ده لسه.'}</p></div>`;
  // A page we cannot put a price on is not offered to search. It stays live (200) because the URL may be
  // linked from outside and because it turns back into a price page by itself the moment a store lists the
  // phone again, but it is noindex,follow and it is not in the sitemap: a page that exists only to be found
  // and then has no price to show is the thin result Google already refuses (owner decision, 19 Dec 2026).
  const devSlugNow=decodeURIComponent(d.url).replace(/^\/|\/$/g,'');
  const strikes=strikeFor(devSlugNow);
  const pageTitle=`سعر ${nm.replace(/ايفون/g,'آيفون')} — المواصفات والأسعار المسجلة | ${SITE}`;
  const pageDesc=`سعر ${nm} عندنا مسجل بتاريخه ومش محدّث دلوقتي. المواصفات وروابط المتاجر.`;
  if(strikes>=2){
    NOINDEX_NOW.add(devSlugNow);
    write(d.url,layout({title:pageTitle,desc:pageDesc,canonical:urlOf(d.url),body:skipPriceNotes(body),ld,js:XCCJS,noindex:true,gulf:false}));
  }else{
    // First pass with no price for this device: the absence is on record and the page keeps the place it
    // had. It still shows no number as a current price; it just is not retired on one read.
    write(d.url,layout({title:pageTitle,desc:pageDesc,canonical:urlOf(d.url),body:skipPriceNotes(body),ld,js:XCCJS,noindex:false,gulf:false}));
    urls.push({u:d.url,p:0.5,lm:new Date(fetchedAt).toISOString().replace(/\.\d+Z$/,'+00:00')});
  }
}
// A device that has a price again leaves the absence record in the same step that gives it the price back,
// so the next absence starts again at one strike rather than retiring the page on a single bad read.
{
  const stillAbsent=new Set(NO_PRICE.map(d=>decodeURIComponent(d.url).replace(/^\/|\/$/g,'')));
  let changed=false;
  for(const k of [...ABSENCE.keys()]) if(!stillAbsent.has(k)){ ABSENCE.delete(k); changed=true; }
  const out={}; for(const k of [...ABSENCE.keys()].sort()) out[k]=ABSENCE.get(k);
  const next=JSON.stringify(out,null,1)+'\n';
  let same=false; try{ same=fs.readFileSync(ABSENCE_PATH,'utf8')===next; }catch{}
  if(!same) fs.writeFileSync(ABSENCE_PATH,next);
  const retiredNow=[...ABSENCE.values()].filter(v=>(v.passes||1)>=2).length;
  // How many are waiting on the three-hour window rather than on another pass: an absence seen again
  // inside the window, so the counter did not move. Printed so the hold is visible instead of looking
  // like a page that failed to retire.
  // Held = the last pass that saw this absence is newer than the last strike, so the counter did not
  // move. Counted for every entry whatever its pass count: a device already on its second strike can be
  // held again, and counting only first strikes printed "1 held" on the night 120 were held (1 Jan 2027).
  const heldNow=[...ABSENCE.values()].filter(v=>v.lastPassAt&&v.at&&v.lastPassAt!==v.at&&((Date.parse(v.lastPassAt)||0)>(Date.parse(v.at)||0))).length;
  // Printed on every run, including the zeros: a count that only appears when it is interesting is a count nobody
// can tell apart from a build that never looked.
console.log(`retired-devices: ${RETIRED_DEVICES.size} entries, ${RETIRED_SKIPPED} page(s) skipped, ${RETIRED_BACK.length} back with a price`);
for(const d of RETIRED_BACK) console.log('  back with a price, so its page is built again: '+decodeURIComponent(devSlug(d)).replace(/^\/|\/$/g,''));
{ const unmatched=RETIRED_DEVICES.size-RETIRED_SKIPPED-RETIRED_BACK.length; if(unmatched>0) console.log(`  ${unmatched} entr${unmatched===1?'y':'ies'} in the list match no device in this build`); }
console.log('absence.json: '+ABSENCE.size+' devices with a pass and no price, '+retiredNow+' of them on their second strike, '+heldNow+' held inside the three-hour window');
}
// ---------- the sweep keeps its own record ----------
// data/retired-pages.json used to be maintained by hand next to a build that noindexed pages automatically,
// and it drifted 47 pages behind in a day (20 Dec 2026): the file said 58 while the site had 105 pages
// noindexed for want of a price. A record kept by hand beside an automated action always drifts, so the same
// step that applies the noindex now writes the entry, and the step that gives a page its price back removes it.
// The file is therefore exactly the set of pages this build noindexed for no price, plus any entry written by
// hand for a page retired for another reason (a deleted page, a page replaced), which is left untouched.
{
  const AUTO=/^no price today/;
  const prevBy=new Map();
  try{ for(const x of JSON.parse(fs.readFileSync('data/retired-pages.json','utf8'))){ const s0=typeof x==='string'?x:(x&&x.slug); if(s0) prevBy.set(String(s0).replace(/^\/|\/$/g,''),x); } }catch{}
  const today=new Date();
  const dEn=today.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'Africa/Cairo'});
  const atISO=today.toLocaleDateString('en-CA',{timeZone:'Africa/Cairo'});
  const out=[];
  for(const slug of [...NOINDEX_NOW].sort()){
    const old=prevBy.get(slug); const o=(old&&typeof old==='object')?old:null;
    const e={slug, reason:(o&&AUTO.test(o.reason||''))?o.reason:`no price today: noindexed ${dEn}, page stays live`};
    // An impression count we once measured stays with the page; one we never measured is left out rather
    // than written as a zero that would read like a measurement.
    if(o&&typeof o.impr==='number') e.impr=o.impr;
    if(o&&typeof o.clicks==='number') e.clicks=o.clicks;
    e.at=(o&&o.at)?o.at:atISO;
    out.push(e);
  }
  for(const [slug,x] of prevBy){
    if(NOINDEX_NOW.has(slug)) continue;
    const o=(typeof x==='object'&&x)?x:{slug,reason:'retired',at:atISO};
    if(AUTO.test(o.reason||'')) continue;   // the page has a price again: the entry goes with the noindex
    out.push(o);                             // written by hand for another reason: leave it alone
  }
  out.sort((a,b)=>String(a.slug).localeCompare(String(b.slug)));
  // Same shape the file already had: one entry per brace group, one field per line, no indent. Written out
  // field by field rather than through JSON.stringify so a diff shows the entries that changed and nothing else.
  const fmtEntry=e=>'{\n'+Object.keys(e).map(k=>`"${k}": ${JSON.stringify(e[k])}`).join(',\n')+'\n}';
  const next='[\n'+out.map(fmtEntry).join(',\n')+'\n]\n';
  let same=false; try{ same=fs.readFileSync('data/retired-pages.json','utf8')===next; }catch{}
  if(!same) fs.writeFileSync('data/retired-pages.json',next);
  RETIRED.clear(); for(const e of out) RETIRED.add(String(e.slug).replace(/^\/|\/$/g,''));
  console.log('retired-pages.json: '+out.length+' entries, '+NOINDEX_NOW.size+' noindexed for no price this build');
}
const STAT={}; for(const o of [...devices.values()].flatMap(d=>d.offers)){ const k=o.storeId+'_'+o.country; const e=STAT[k]=STAT[k]||{store:o.store,c:o.country,last:'',n:0}; if(o.fetchedAt>e.last) e.last=o.fetchedAt; e.n++; }
const statRows=Object.values(STAT).map(e=>`<tr><td>${esc(e.store)}</td><td>${CUR[e.c].name}</td><td>${new Date(e.last).toLocaleDateString('ar-EG-u-nu-latn',{day:'numeric',month:'long',year:'numeric',timeZone:'Africa/Cairo'})}</td><td>${e.n}</td><td>${e.store==='أمازون'?'محفوظ':'بيتحدث'}</td></tr>`).join('');
const EMAILJS=`document.querySelectorAll('.em').forEach(function(e){var a=e.getAttribute('data-u')+String.fromCharCode(64)+e.getAttribute('data-d');e.innerHTML='<a href="mailto:'+a+'">'+a+'</a>'});`;
const emailSpan='<span class="em" data-u="zza570310" data-d="gmail.com">zza570310 [at] gmail [dot] com</span>';
// ---------- methodology page ----------
{ const u='/'+slugAr('طريقة جمع الأسعار')+'/';
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › طريقة جمع الأسعار</nav><h1>طريقة جمع الأسعار ومصادرها</h1><div class="card"><h2>من فين بنجيب الأسعار؟</h2><p>بنقرا السعر المعروض في صفحات المتاجر نفسها. المتاجر اللي بنحدّث أسعارها أوتوماتيك حاليا: جوميا وراية شوب (مصر)، وإكسترا والمنيع (السعودية)، وآبل (الإمارات). أمازون ونون بيظهروا كروابط بس من غير سعر: أمازون مش بتسمح بعرض سعرها على موقعنا من غير واجهة رسمية أو بيانات من الـAPI بتاعهم، ونون مش بنقدر نقرا صفحاتها من السيرفر فمبنعرضش سعرها. بنلتزم بملف robots.txt لكل متجر، وبنطلب الصفحات ببطء وبتعريف واضح، ومبنتخطاش أي حماية.</p><h2>كل قد إيه بنحدّث؟</h2><p>بنقرا المتاجر من جديد لما أقدم سعر عندنا يعدّي 6 ساعات، والتجميع بيخلص في الفحص اللي بعده خلال 3 ساعات. السعر اللي عمره أقل من 36 ساعة بيتحسب محدّث. من 36 ساعة لـ7 أيام بنكتب عليه "يحتاج إعادة تأكيد". أكتر من 7 أيام مبنعتبروش سعر حالي ومبندخلوش في حساب أقل سعر، وبنفضل كاتبين تاريخ آخر تجميع جنبه.</p><h2>آخر تحديث ناجح لكل متجر</h2><table><thead><tr><th>المتجر</th><th>الدولة</th><th>آخر تحديث ناجح</th><th>عدد العروض</th><th>الحالة</th></tr></thead><tbody>${statRows}</tbody></table><h2>إيه حدود التغطية؟</h2><p>"أقل سعر" معناها أقل سعر بين المتاجر اللي بنتابعها بس، مش كل المتاجر. التغطية في الخليج لسه أضيق من مصر: السعودية فيها إكسترا والمنيع، والإمارات فيها آبل، والكويت مفيهاش متجر بنحدّثه. الصفحة اللي ملهاش سعر محدّث بتتعرض من غير سعر، ولو السعر جاي من متجر واحد بنكتب اسم المتجر جنبه.</p><h2>المواصفات</h2><p>بتتجمع من صفحات المنتجات في المتاجر، وتحت كل جدول مواصفات رابط المصدر. أي خانة مفيش مصدر ليها بنخفيها بدل ما نخمّن.</p><h2>الروابط والعمولة</h2><p>بعض الروابط (أمازون ونون) روابط إحالة، بنكسب منها عمولة من غير أي تكلفة عليك، وده مبيأثرش على ترتيب الأسعار.</p><h2>لو لقيت سعر غلط</h2><p>السعر النهائي والتوفر والضمان بتتأكد منهم في صفحة المتجر قبل الشراء. لو لقيت سعر أو معلومة غلط ابعتلنا على ${emailSpan} وهنصلحها. <a href="/${slugAr('تواصل معنا')}/">صفحة التواصل</a>.</p></div>`;
  write(u,layout({title:`طريقة جمع الأسعار ومصادرها | ${SITE}`,desc:'إزاي بنجمع أسعار الموبايلات، من أي متاجر، كل قد إيه بنحدّث، وإيه حدود التغطية.',canonical:urlOf(u),body,js:EMAILJS}));
  urls.push({u,p:0.4}); }
{ const u='/'+slugAr('تواصل معنا')+'/';
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › تواصل معنا</nav><h1>تواصل معنا</h1><div class="card"><p>لو لقيت سعر أو معلومة غلط، أو عايز تضيف متجر، أو عندك ملاحظة على الموقع، ابعتلنا على الإيميل ده:</p><p><b>${emailSpan}</b></p><p>اكتب رابط الصفحة واللي عايز تصححه. وللتفاصيل عن مصادر الأسعار شوف <a href="/${slugAr('طريقة جمع الأسعار')}/">طريقة جمع الأسعار</a>.</p></div>`;
  write(u,layout({title:`تواصل معنا | ${SITE}`,desc:'تواصل معنا لتصحيح سعر أو معلومة أو اقتراح متجر جديد.',canonical:urlOf(u),body,js:EMAILJS}));
  urls.push({u,p:0.3}); }
// ---------- privacy, about, 404 ----------
{ const u='/'+slugAr('سياسة الخصوصية')+'/';
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › سياسة الخصوصية والكوكيز</nav><h1>سياسة الخصوصية والكوكيز</h1><p class="note">آخر تحديث: 19 ديسمبر 2026</p><div class="card"><h2>الخلاصة</h2><p>الموقع ده مفيهوش حسابات ولا تسجيل دخول، ومبنطلبش منك أي بيانات شخصية علشان تتصفح الأسعار. الموقع بيعرض إعلانات عن طريق Google AdSense. وأداة التحليل الوحيدة على الموقع هي Google Analytics، وبتشتغل بعد موافقتك بس، وتقدر تسحبها من «إعدادات التحليلات» في التذييل.</p><h2>إيه اللي بيتخزن عندك؟</h2><p>الموقع نفسه مبيضعش كوكيز غير كوكيز واحد بيحفظ اختيارك في إعدادات التحليلات. وفي متصفحك بيسجل كام حاجة بتخلي الصفحة تفتكر اختيارك: البلد اللي اخترته، والوضع الليلي، وآخر مقارنة عملتها، واختيار التحليلات. مفيش حاجة من دي بتتبعت لأي سيرفر. البحث والفلاتر بتشتغل جوه صفحتك ومبتتبعتش لأي سيرفر.</p><h2>الاستضافة</h2><p>الموقع متاح على خدمة Cloudflare Pages. أي خدمة استضافة بتسجل بيانات تقنية عادية زي عنوان الـIP ونوع المتصفح والصفحة المطلوبة، لأغراض الأمان وتشغيل الموقع. بنطبق في ده سياسة Cloudflare.</p><h2>صور المنتجات</h2><p>صور الموبايلات بتتحمل مباشرة من سيرفرات المتاجر (زي جوميا وأمازون). وده معناه إن المتجر ممكن يشوف عنوان الـIP بتاعك وقت تحميل الصورة.</p><h2>روابط المتاجر والعمولة</h2><p>بعض الروابط (أمازون ونون) روابط إحالة. لما تدوس عليها وتروح للمتجر، المتجر بيتحكم في الكوكيز والبيانات اللي بيجمعها وفق سياسته، ومعلوماتي مش بتشوفها. الإحالة ممكن تجيبلنا عمولة من غير تكلفة عليك، وده مش بيأثر على ترتيب الأسعار.</p><h2>أطراف ثالثة والإعلانات</h2><p>الموقع بيعرض إعلانات من جوجل عن طريق Google AdSense (معرّف الناشر ca-pub-1982414703735990). جوجل هي اللي بتختار الإعلانات وبتقرا كوكيز الإعلانات على الدومين ده، وإحنا مش بنشوف بياناتك الشخصية. اختيارك في «إعدادات التحليلات» بيتبعت لجوجل كإشارة موافقة على الإعلانات كمان: بنبعت إن التخزين الإعلاني وبيانات المستخدم والتخصيص مرفوضين افتراضيًا، والموافقة على التحليلات مش بتغيّر ده. رفض التحليلات مش بيوقف الإعلانات: الإعلانات بتظهر برضه، وجوجل هي اللي بتقرر أنهي إعلان يظهر، وبتضع كوكيز الإعلانات بتاعتها (زي __gads و__gpi) حتى لو اخترت «لا أوافق». مفيش عندنا مفتاح في الموقع يوقف الإعلانات، والطريقة الوحيدة إنك تمنعها تمامًا هي مانع إعلانات أو متصفح بيمنعها. وأداة التحليل الوحيدة على الموقع هي Google Analytics، وبتشتغل بعد موافقتك بس: مفيش أي وسم تحليلات ولا أي بيانات بتتبعت لجوجل قبلها. عند الموافقة بيتبعت عنوان الصفحة مع معاملات الحملة (utm_source وutm_medium وutm_campaign) لو وصلت من رابط بيحملها، وباقي حقول الاستعلام بتتشال من العنوان. لو ضفنا جهات إعلانية تانية في المستقبل، هنحدّث الصفحة دي بأسمائها والكوكيز اللي بتستخدمها وطريقة رفضها قبل التفعيل.</p><h2>مصدر الأسعار</h2><p>الأسعار والمواصفات بتتجمع من صفحات المتاجر العامة، وده بيانات عن المنتجات مش عن المستخدمين.</p><h2>تواصل</h2><p>لأي سؤال عن الخصوصية: <a href="/${slugAr('تواصل معنا')}/">تواصل معنا</a>.</p></div>`;
  write(u,layout({title:`سياسة الخصوصية والكوكيز | ${SITE}`,desc:'سياسة الخصوصية والكوكيز في معلوماتي موبايلات: إيه البيانات اللي بتتجمع، والاستضافة، وروابط المتاجر.',canonical:urlOf(u),body}));
  urls.push({u,p:0.2}); }
{ const u='/'+slugAr('من نحن')+'/';
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › من نحن</nav><h1>عن معلوماتي موبايلات</h1><div class="card"><p>معلوماتي موبايلات موقع بيجمع أسعار الموبايلات من المتاجر وبيقارنها، علشان تعرف أقل سعر بين المتاجر اللي بنتابعها قبل ما تشتري. الموقع جزء من مواقع معلوماتي.</p><p>الأسعار بتتقرا أوتوماتيك من صفحات المتاجر نفسها، وبنقراها من جديد لما أقدم سعر عندنا يعدّي 6 ساعات، والتجميع بيخلص في الفحص اللي بعده خلال 3 ساعات، وبنكتب تاريخ آخر تجميع على كل سعر.</p><p>التغطية دلوقتي: مصر (جوميا وراية شوب)، والسعودية (إكسترا والمنيع)، والإمارات (آبل)، وكلها بتحديث آلي. أمازون ونون بيظهروا كروابط إحالة بس من غير سعر، وأسعار الخليج تغطيتها أضيق من مصر. التفاصيل في <a href="/${slugAr('طريقة جمع الأسعار')}/">طريقة جمع الأسعار</a>.</p><p>الموقع بيكسب عمولة من بعض روابط المتاجر (أمازون ونون) من غير تكلفة عليك، وده مش بيأثر على ترتيب الأسعار. لتصحيح أي معلومة: <a href="/${slugAr('تواصل معنا')}/">تواصل معنا</a>.</p></div>`;
  write(u,layout({title:`من نحن | ${SITE}`,desc:'تعرف على معلوماتي موبايلات: موقع مقارنة أسعار الموبايلات من المتاجر، وإزاي بنجمع الأسعار.',canonical:urlOf(u),body}));
  urls.push({u,p:0.2}); }
{ const u='/'+slugAr('شروط الاستخدام')+'/';
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › شروط الاستخدام</nav><h1>شروط الاستخدام</h1><p class="note">آخر تحديث: 1 ديسمبر 2026</p><div class="card"><h2>طبيعة الموقع</h2><p>معلوماتي موبايلات موقع لمقارنة أسعار الموبايلات ومواصفاتها من المتاجر. المعلومات المعروضة للاسترشاد قبل الشراء، ومش عرض بيع ولا فاتورة منا؛ إحنا منبيعش أي منتجات.</p><h2>الأسعار والمعلومات</h2><p>الأسعار بتتجمع أوتوماتيك من صفحات المتاجر وممكن تتغير في أي وقت. السعر النهائي والتوفر والضمان والشحن بيتأكدوا في صفحة المتجر قبل الشراء، وأي عملية شراء بتتم بينك وبين المتجر مباشرة وإحنا مش طرف فيها. بنحاول ندقق في البيانات، لكن منضمنش خلو الموقع من الأخطاء أو انقطاعه، واستخدامك للموقع على مسؤوليتك.</p><h2>روابط المتاجر والعمولة</h2><p>بعض الروابط (أمازون ونون) روابط إحالة، بنكسب منها عمولة من غير أي تكلفة عليك، وده مبيأثرش على ترتيب الأسعار.</p><h2>الملكية الفكرية</h2><p>تصميم الموقع ومحتواه ملك لمعلوماتي. أسماء الماركات والموبايلات والشعارات ملك لأصحابها، وبنستخدمها للتعريف بالمنتجات بس.</p><h2>تعديل الشروط</h2><p>ممكن نحدّث الشروط دي من وقت للتاني، وتاريخ آخر تحديث مكتوب فوق الصفحة.</p><h2>تواصل</h2><p>لأي سؤال عن الشروط دي: <a href="/${slugAr('تواصل معنا')}/">تواصل معنا</a>.</p></div>`;
  write(u,layout({title:`شروط الاستخدام | ${SITE}`,desc:'شروط استخدام معلوماتي موبايلات: طبيعة الموقع، حدود الأسعار المعروضة، روابط العمولة، والملكية الفكرية.',canonical:urlOf(u),body}));
  urls.push({u,p:0.2}); }
// English-path aliases: the audited /about /contact /terms /privacy URLs redirect to the canonical Arabic pages.
for(const [en,ar,label] of [['about','من نحن','من نحن'],['contact','تواصل معنا','تواصل معنا'],['privacy','سياسة الخصوصية','سياسة الخصوصية والكوكيز'],['terms','شروط الاستخدام','شروط الاستخدام']]){ const t=urlOf('/'+slugAr(ar)+'/'); write('/'+en+'/',`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,follow"><link rel="canonical" href="${t}"><meta http-equiv="refresh" content="0;url=${t}"><title>تحويل: ${label} | ${SITE}</title></head><body style="font-family:sans-serif;text-align:center;padding:40px"><p><a href="${t}">${label}</a></p></body></html>`); }
{ const body=`<h1>الصفحة دي مش موجودة (404)</h1><div class="card"><p>الرابط اللي دخلت عليه مش موجود أو اتغير. جرّب البحث فوق، أو ارجع للرئيسية أو شوف <a href="${ALL_SLUG}">كل الموبايلات</a>.</p><p><a href="/">الرئيسية</a></p></div>`;
  fs.writeFileSync(path.join(OUT,'404.html'),layout({title:`الصفحة غير موجودة | ${SITE}`,desc:'الصفحة غير موجودة.',body,noindex:true})); }
// ---------- brand pages ----------
const BSYN={apple:'ايفون',samsung:'جالكسي',xiaomi:'ريدمي وبوكو',oppo:'اوبو',realme:'ريلمي',infinix:'انفنكس',honor:'هونر',vivo:'فيفو',tecno:'تيكنو',oneplus:'ون بلس',google:'جوجل بكسل'};
const d8=o=>new Date(o.fetchedAt).toLocaleDateString('ar-EG-u-nu-latn',{day:'numeric',month:'long',year:'numeric',timeZone:'Africa/Cairo'});
const tblStale=(rows,c)=>`<table><thead><tr><th>الموبايل</th><th>السعر المسجل</th><th>المتجر</th><th>آخر تجميع</th></tr></thead><tbody>${rows.map(([d,o])=>`<tr><td><a href="${d.url}${c!=='eg'?'?c='+c:''}">${esc(devName(d))}</a></td><td>${money(o.price,c)}</td><td><a href="${esc(o.url)}" rel="nofollow noopener sponsored" target="_blank">${esc(sName(o))}</a></td><td class="note">${esc(d8(o))}</td></tr>`).join('')}</tbody></table>`;
for(const [bk,ds] of Object.entries(byBrand)){
  const b=BRANDS[bk]; const u=brandSlug(b); const syn=BSYN[bk]||b.ar;
  const cs=CORDER.filter(c=>ds.some(d=>d.by[c]));
  const egFresh=ds.filter(d=>d.by.eg&&d.by.eg[0].state==='fresh');
  const gulfSecs=[];
  for(const c of ['sa','ae','kw']){
    const rows=ds.filter(d=>d.by[c]).map(d=>[d,d.by[c][0]]);
    if(!rows.length) continue;
    const fresh=rows.filter(([d,o])=>o.state==='fresh');
    if(fresh.length) gulfSecs.push(`<div class="sec"><h2>أسعار ${esc(b.ar)} في ${CUR[c].name}</h2></div><div class="grid">${fresh.map(([d])=>cardV2(d,c)).join('')}</div>`);
    const stale=rows.filter(([d,o])=>o.state!=='fresh');
    if(stale.length) gulfSecs.push(`<div class="sec"><h2>أسعار ${esc(b.ar)} في ${CUR[c].name}</h2></div><p class="note">الأسعار دي بتاريخ آخر تجميع مسجل ومكتوب تاريخها في الجدول. اتأكد من السعر الحالي في صفحة المتجر.</p>${tblStale(stale,c)}`);
  }
  const old=ds.filter(d=>!egFresh.includes(d)&&!['sa','ae','kw'].some(c=>d.by[c]));
  const bFilter=`<div class="flt"><select id="fc" aria-label="الدولة"><option value="">كل الدول</option>${cs.map(c=>`<option value="${c}">${CUR[c].name}</option>`).join('')}</select><select id="frm" aria-label="الرام"><option value="">كل الرامات</option><option value="6">رام 6 جيجا+</option><option value="8">رام 8 جيجا+</option><option value="12">رام 12 جيجا+</option></select><select id="fst" aria-label="التخزين"><option value="">كل السعات</option><option value="128">128 جيجا+</option><option value="256">256 جيجا+</option><option value="512">512 جيجا+</option></select><input id="fm" type="number" inputmode="numeric" placeholder="أقصى سعر" aria-label="أقصى سعر"><label style="display:inline-flex;align-items:center;gap:6px;font-size:13.5px;font-weight:700;padding:0 6px;cursor:pointer;white-space:nowrap"><input type="checkbox" id="f5g"> 5G فقط</label><select id="fs" aria-label="الترتيب"><option value="">الأكثر بحثا</option><option value="p">الأرخص أولا</option><option value="d">الأغلى أولا</option></select></div><p class="rs" id="fr">${cs.length} موبايل</p>`;
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › أسعار موبايلات ${esc(b.ar)}</nav><h1>أسعار موبايلات ${esc(b.ar)} (${esc(syn)})</h1><p class="note">${ds.length} موبايل ${esc(b.ar)}. أسعار جوميا وراية بتتحدث أوتوماتيك، وأسعار أمازون والخليج معروضة بتاريخ آخر تجميع. مرتبين حسب الأكثر بحثا.</p>${egFresh.length?`<div class="sec"><h2>أسعار ${esc(b.ar)} في مصر</h2></div>${bFilter}<div class="grid" id="fg">${egFresh.map(cardV2).join('')}</div>`:''}${gulfSecs.join('')}${old.length?`<div class="sec"><h2>موديلات ${esc(b.ar)} الأقدم</h2></div><div class="grid">${old.map(cardV2).join('')}</div>`:''}`;
  write(u,layout({title:`أسعار موبايلات ${b.ar} في ${cs.map(c=>CUR[c].name).join(' و')} | كل الموديلات | ${SITE}`,desc:`أسعار موبايلات ${b.ar} (${syn}): ${ds.slice(0,3).map(devName).join('، ')} وغيرها. قارن الأسعار بين المتاجر واشتري بأقل سعر.`,canonical:urlOf(u),body,js:egFresh.length?FILTERJS:''}));
  urls.push({u,p:0.7});
}
// ---------- all index ----------
{
  const hubCards=list.map((d,i)=>i<HUB_EAGER?cardV2(d):cardV2(d).replace('<a class="dc"','<a class="dc lz"')).join('');
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › أسعار الموبايلات</nav><h1>أسعار الموبايلات في مصر</h1><p class="note">${list.length} موبايل. مرتبين حسب الأكثر بحثا على جوجل.</p><div class="chips" id="specfilters"><!--FILTERCHIPS--></div><div class="chips">${Object.keys(byBrand).map(k=>`<a href="${brandSlug(BRANDS[k])}">${esc(BRANDS[k].ar)}</a>`).join('')}</div>${filterBar}<div class="grid" id="fg">${hubCards}</div>`;
  write(ALL_SLUG,layout({title:`أسعار الموبايلات في مصر | ايفون وسامسونج وشاومي | ${SITE}`,desc:`أسعار الموبايلات في مصر محدثة أوتوماتيك: ايفون، سامسونج، شاومي، اوبو، ريلمي وانفنكس. قارن الأسعار بين المتاجر.`,canonical:urlOf(ALL_SLUG),body,js:LAZYJS+FILTERJS}));
  urls.push({u:ALL_SLUG,p:0.9});
}
// ---------- content pages (all numbers from collected prices) ----------
const upd = new Date(fetchedAt).toLocaleString('ar-EG-u-nu-latn',{dateStyle:'long',timeStyle:'short',timeZone:'Africa/Cairo'});
const specLine = d => [stLabel(d.storage), d.ram?`رام ${d.ram} جيجا`:null, d.net5g?'5G':null].filter(Boolean).join(' · ');
const faqLd = qa => ({'@context':'https://schema.org','@type':'FAQPage',mainEntity:qa.map(([q,a])=>({'@type':'Question',name:q,acceptedAnswer:{'@type':'Answer',text:a}}))});
const rowFor = (d,c) => { const o=d.by[c][0]; return `<tr><td class="md"><a href="${d.url}${c!=='eg'?'?c='+c:''}">${esc(devName(d))}</a><br><span class="note">${esc(specLine(d))}</span></td><td class="pv">${money(o.price,c)}${REG(o)}</td><td class="dt">${o.state==='fresh'?(isToday(o)?'اليوم':dLab(o)):'لا سعر حديث'}</td><td><a href="${esc(o.url)}" rel="nofollow noopener sponsored" target="_blank">${esc(sName(o))}</a></td></tr>`; };
const tblFor = (ds,c) => { const multi=ds.some(d=>multiStore(d,c)); return `<table><thead><tr><th>الموبايل</th><th>${multi?'أقل سعر':'السعر'}</th><th>تاريخ السعر</th><th>المتجر</th></tr></thead><tbody>${ds.map(d=>rowFor(d,c)).join('')}</tbody></table>`; };
const cityName = {eg:'مصر',ae:'الإمارات',sa:'السعودية',kw:'الكويت'};
const unitWord = {eg:'جنيه',ae:'درهم',sa:'ريال',kw:'دينار'};
const BANDS = {eg:[5000,8000,10000,15000,20000,30000],ae:[500,1000,1500,2000,3000],sa:[500,1000,1500,2000,3000],kw:[50,100,150,200,300]};
const contentLinks=[];
const budgetByC={eg:[],sa:[],ae:[],kw:[]};
// Which budget pages this build will actually create. The loop below and every link to those pages read this one set,
// so a chip can never point at a page that was skipped for having fewer than 4 devices.
const BUDGET_OK=new Set();
for(const c of CORDER) for(const X of (BANDS[c]||[])){ const k=(d)=>d.by[c]&&d.by[c][0].price<=X&&(c==='eg'?d.by[c][0].state==='fresh':true); if(list.filter(k).length>=4) BUDGET_OK.add(c+':'+X); }
// best under X
for(const c of CORDER){ for(const X of (BANDS[c]||[])){
  const ok=(d)=>d.by[c]&&d.by[c][0].price<=X&&(c==='eg'?d.by[c][0].state==='fresh':true);
  const ds=list.filter(ok).sort((a,b)=>b.demand-a.demand||a.by[c][0].price-b.by[c][0].price).slice(0,15);
  if(!BUDGET_OK.has(c+':'+X)) continue;
  // The answer names the cheapest device inside this band's own window, not the global cheapest: a reader who
  // opened "under 8,000" told us their ceiling, and a 2,300-pound phone answers a question they did not ask.
  // Windows are lower-exclusive and upper-inclusive, so a device priced exactly on a boundary lands in the
  // higher band only and never answers two adjacent pages.
  const bi=(BANDS[c]||[]).indexOf(X);
  const lo=bi>0?BANDS[c][bi-1]:0;
  const inBand=(d)=>d.by[c]&&d.by[c][0].price>lo&&d.by[c][0].price<=X&&(c==='eg'?d.by[c][0].state==='fresh':true);
  const bandDs=list.filter(inBand).sort((a,b)=>a.by[c][0].price-b.by[c][0].price);
  const cheapest=bandDs[0];
  const u='/'+slugAr(`أفضل موبايل تحت ${X} ${unitWord[c]}`+(c==='eg'?'':' في '+cityName[c]))+'/';
  const h1=`أفضل موبايل تحت ${X.toLocaleString('en-US')} ${unitWord[c]} في ${cityName[c]}`;
  const noteText=c==='eg'?`آخر تحديث للأسعار: ${esc(upd)}. الموبايلات هنا كلها سعرها ${X.toLocaleString('en-US')} ${unitWord[c]} أو أقل في ${cityName[c]} حسب المتاجر اللي بنتابعها، ومترتبة حسب الأكثر بحثاً على جوجل، مش حسب الجودة. الأسعار بتتغير، افتح رابط المتجر وتأكد قبل الشراء.`:`الهواتف التالية بأسعار ${X.toLocaleString('en-US')} ${unitWord[c]} أو أقل في ${cityName[c]} وفق الأسعار المسجلة لدينا من المتاجر بتواريخ تجميعها، ومرتبة حسب الأكثر بحثاً على جوجل. افتح رابط المتجر للتحقق من السعر النهائي والتوفر الآن.`;
  // The heading is the question itself and the answer sits under it: one array feeds the page and the
  // ld+json, so the markup only ever describes text a reader can see.
  const rng=lo>0?`بين ${lo.toLocaleString('en-US')} و ${X.toLocaleString('en-US')} ${unitWord[c]}`:`تحت ${X.toLocaleString('en-US')} ${unitWord[c]}`;
  const bq=c==='eg'?`ايه أرخص موبايل ${lo>0?`سعره ${rng}`:`${rng}`} في ${cityName[c]}؟`:`ما أرخص موبايل ${lo>0?`سعره ${rng}`:`${rng}`} في ${cityName[c]}؟`;
  const ba=cheapest
    ? `أرخص واحد سعره ${rng} هو ${devName(cheapest)} بسعر ${fmt(cheapest.by[c][0].price)} ${CUR[c].sym} من ${cheapest.by[c][0].store}.`
    : (c==='eg'
      ? `مفيش موبايل عندنا بسعر مسجل في الفئة دي (${rng}) دلوقتي.`
      : `لا يوجد موبايل لدينا بسعر مسجّل في هذه الفئة (${rng}) حاليًا.`);
  const faq=[[bq,ba]];
  const cUrl=c==='eg'?'/':'/'+slugAr(`أسعار الجوالات في ${cityName[c]}`)+'/';
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › <a href="${cUrl}">${cityName[c]}</a> › ${esc(h1)}</nav><h1>${esc(h1)}</h1><p class="note">${noteText}</p><div class="card">${tblFor(ds,c)}</div><h2>${esc(faq[0][0])}</h2><p>${esc(faq[0][1])}</p><h2>فئات سعر تانية</h2><div class="chips">${BANDS[c].filter(x=>x!==X&&BUDGET_OK.has(c+':'+x)).map(x=>`<a href="/${slugAr(`أفضل موبايل تحت ${x} ${unitWord[c]}`+(c==='eg'?'':' في '+cityName[c]))}/">تحت ${x.toLocaleString('en-US')} ${unitWord[c]}</a>`).join('')}</div>`;
  write(u,layout({title:`${h1} | ${SITE}`,desc:`${h1}: ${ds.slice(0,3).map(devName).join('، ')} وغيرهم، بأسعار المتاجر المسجلة.`,canonical:urlOf(u),body,ld:[faqLd(faq)],gulf:c!=='eg'}));
  urls.push({u,p:0.8}); contentLinks.push({u,t:h1}); budgetByC[c].push({u,t:`تحت ${X.toLocaleString('en-US')} ${unitWord[c]}`});
}}
// spec filters: storage and 5G, one indexable page per filter per country, never below the minimum
const FILTER_MIN = 12;
const SPEC_FILTERS = [
  { k: 'sto128', test: d => d.storage >= 128, name: 'ذاكرة 128 جيجا أو أكثر' },
  { k: 'sto256', test: d => d.storage >= 256, name: 'ذاكرة 256 جيجا أو أكثر' },
  { k: 'sto512', test: d => d.storage >= 512, name: 'ذاكرة 512 جيجا أو أكثر' },
  { k: '5g', test: d => !!d.net5g, name: 'موبايلات 5G' },
];
const filterByC = { eg: [], sa: [] };
for (const c of ['eg', 'sa']) {
  for (const f of SPEC_FILTERS) {
    const ds = list.filter(d => d.by[c] && d.by[c][0].state === 'fresh' && f.test(d))
      .sort((a, b) => b.demand - a.demand || a.by[c][0].price - b.by[c][0].price).slice(0, 60);
    if (ds.length < FILTER_MIN) continue;
    const where = c === 'eg' ? 'مصر' : 'السعودية';
    const h1 = `${f.name} في ${where}`;
    const u = '/' + slugAr(`${f.name} في ${where}`) + '/';
    const cheapest = ds.slice().sort((a, b) => a.by[c][0].price - b.by[c][0].price)[0];
    // One question, the price one: the count is already the sentence under the h1, and the list is ordered
    // by demand rather than price, so "the cheapest one in the list" would be wrong - it is the cheapest of
    // the matching set. The same array feeds the visible block and the ld+json.
    const faq = [[
      `${c === 'eg' ? 'ايه' : 'ما'} أرخص موبايل ${f.name.replace('موبايلات ', '')} في ${where}؟`,
      `أرخص واحد بينهم ${devName(cheapest)} بسعر ${fmt(cheapest.by[c][0].price)} ${CUR[c].sym} من ${cheapest.by[c][0].store}.`,
    ]];
    const otherFilters = SPEC_FILTERS.filter(x => x.k !== f.k && filterByC[c].length && false).map(x => x.name);
    const bandLinks = (BANDS[c] || []).filter(X => BUDGET_OK.has(c + ':' + X))
      .map(X => `<a href="/${slugAr(`أفضل موبايل تحت ${X} ${unitWord[c]}` + (c === 'eg' ? '' : ' في ' + cityName[c]))}/">تحت ${X.toLocaleString('en-US')} ${unitWord[c]}</a>`).join('');
    const body = `<nav class="cr"><a href="/">الرئيسية</a> › <a href="/${c === 'eg' ? '' : slugAr('أسعار الجوالات في ' + cityName[c]) + '/'}">${cityName[c]}</a> › ${esc(h1)}</nav>
<h1>${esc(h1)}</h1>
<p class="note">آخر تحديث للأسعار: ${esc(upd)}. ${ds.length} موبايل مطابق، مرتبين حسب الأكثر بحثاً مش حسب الجودة. الأسعار من المتاجر اللي بنتابعها وبتتغير.</p>
<div class="card">${tblFor(ds, c)}</div>
<h2>${esc(faq[0][0])}</h2>
<p>${esc(faq[0][1])}</p>
<h2>فلاتر وفئات قريبة</h2>
<div class="chips">${filterByC[c].filter(x => x.u !== u).map(x => `<a href="${x.u}">${esc(x.t)}</a>`).join('')}${bandLinks}</div>`;
    write(u, layout({
      title: `${h1} — ${ds.length} موبايل بأسعار المتاجر | ${SITE}`,
      desc: `${h1}: ${ds.slice(0, 3).map(devName).join('، ')} وغيرهم، بأسعار المتاجر المسجلة ومحدثة ${upd}.`,
      canonical: urlOf(u), body, ld: [faqLd(faq)], gulf: c !== 'eg',
    }));
    urls.push({ u, p: 0.8 });
    contentLinks.push({ u, t: h1 });
    filterByC[c].push({ u, t: f.name });
  }
}

// link the filter pages and the price bands from the listing UI, crawlable rather than only in the filter bar
{
  const chip = (u, t) => `<a href="${u}">${esc(t)}</a>`;
  const parts = [];
  for (const c of ['eg', 'sa']) {
    const fs = filterByC[c].map(x => chip(x.u, x.t + (c === 'eg' ? ' في مصر' : ' في السعودية')));
    const bs = (BANDS[c] || []).filter(X => BUDGET_OK.has(c + ':' + X))
      .map(X => chip('/' + slugAr(`أفضل موبايل تحت ${X} ${unitWord[c]}` + (c === 'eg' ? '' : ' في ' + cityName[c])) + '/',
        `تحت ${X.toLocaleString('en-US')} ${unitWord[c]} في ${cityName[c]}`));
    parts.push(...fs, ...bs);
  }
  const html = parts.join('');
  const f = path.join(OUT, decodeURIComponent(ALL_SLUG), 'index.html');
  if (fs.existsSync(f)) {
    const cur = fs.readFileSync(f, 'utf8');
    if (cur.includes('<!--FILTERCHIPS-->')) fs.writeFileSync(f, cur.replace('<!--FILTERCHIPS-->', html));
  }
}

// cheapest per brand
for(const [bk,ds0] of Object.entries(byBrand)){
  const b=BRANDS[bk]; const secs=[];
  for(const c of CORDER){ const ds=ds0.filter(d=>d.by[c]&&d.by[c][0].state==="fresh").sort((a,b)=>a.by[c][0].price-b.by[c][0].price).slice(0,10); if(ds.length>=3) secs.push([c,ds]); }
  if(!secs.length) continue;
  const u='/'+slugAr(`أرخص ${b.ar} النهاردة`)+'/'; const h1=`أرخص ${b.ar}`;
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › ${esc(h1)}</nav><h1>${esc(h1)} في ${secs.map(s=>cityName[s[0]]).join(' و')}</h1><p class="note">آخر تحديث للأسعار: ${esc(upd)}. أرخص موديلات ${esc(b.ar)} حسب أقل سعر لكل موبايل في المتاجر اللي بنتابعها. السعر ممكن يختلف حسب اللون والضمان.</p>${secs.map(([c,ds])=>`<h2>أرخص ${esc(b.ar)} في ${cityName[c]}</h2><div class="card">${tblFor(ds,c)}</div>`).join('')}<p><a href="${brandSlug(b)}">كل موبايلات ${esc(b.ar)}</a></p>`;
  write(u,layout({title:`${h1} | أسعار ${b.ar} في ${secs.map(s=>cityName[s[0]]).join(' و')} | ${SITE}`,desc:`${h1}: ${secs[0][1].slice(0,3).map(devName).join('، ')} بأقل سعر في ${cityName[secs[0][0]]}، محدث ${upd}.`,canonical:urlOf(u),body,gulf:secs.every(x=>x[0]!=='eg')}));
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
const storeTbl=(d,cc)=>cc.map(c=>`<div class="sc"><b>${CUR[c].flag} ${CUR[c].name}</b>${d.by[c].map((o,i)=>`<a class="so${i===0?' lo':''}" href="${esc(o.url)}" rel="nofollow noopener sponsored" target="_blank"><span>${esc(sName(o))}${MKT(o)}</span><b>${fmt(o.price)} ${CUR[c].sym}</b></a>`).join('')}</div>`).join('');
{
  const models=[]; for(const d of list){ if(!models.find(m=>m.key===d.model.key)) models.push({key:d.model.key,model:d.model,demand:d.demand}); }
  const top=models.sort((a,b)=>b.demand-a.demand).slice(0,12);
  const seenP=new Set(), cand=[];
  const addC=(A,B)=>{ const k=[A.key,B.key].sort().join('|'); if(A.key!==B.key&&!seenP.has(k)){ seenP.add(k); cand.push([A,B]); } };
  const byBr={}; for(const m of models) (byBr[m.model.brand]=byBr[m.model.brand]||[]).push(m);
  for(const br of Object.keys(byBr)){ const ms=byBr[br].sort((a,b)=>b.demand-a.demand).slice(0,4); for(let i=0;i<ms.length;i++) for(let j=i+1;j<ms.length;j++) addC(ms[i],ms[j]); }
  for(let i=0;i<top.length;i++) for(let j=i+1;j<top.length;j++) if(top[i].model.brand===top[j].model.brand) addC(top[i],top[j]);
  // Add cross-brand pairs whose prices match within 25%
  const modRep={}; for(const d of list){ if(!modRep[d.model.key]) modRep[d.model.key]=d; }
  const pop20=models.sort((a,b)=>b.demand-a.demand).slice(0,22);
  for(let i=0;i<pop20.length;i++) for(let j=i+1;j<pop20.length;j++){
    const A=pop20[i], B=pop20[j]; if(A.model.brand===B.model.brand) continue;
    const da=modRep[A.key], db=modRep[B.key]; if(!da||!db) continue;
    const cc=CORDER.find(c=>da.by[c]&&db.by[c]); if(!cc) continue;
    const pa=da.by[cc][0].price, pb=db.by[cc][0].price;
    if(Math.abs(pa-pb)/Math.max(pa,pb)<=0.25) addC(A,B);
  }
  const cmpPages=[]; let n=0;
  for(const [A,B] of cand){ if(n>=95) break; let pick=null;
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
    faq.push([`ايه الفرق في السعر بين ${nA} و ${nB}؟`,`حسب أسعار المتاجر اللي بنتابعها (${upd})، ${nA} ${stLabel(da.storage)} بـ ${fmt(pa)} ${CUR[c0].sym} و${ALEPH(nB)} ${stLabel(db.storage)} بـ ${fmt(pb)} ${CUR[c0].sym} في ${cityName[c0]}. ${cheaper} أرخص بفرق ${fmt(diff)} ${CUR[c0].sym}.`]);
    faq.push([`أيهما أرخص ${nA} ولا ${nB}؟`,`${cheaper} هو الأرخص في ${cityName[c0]} حسب آخر تحديث.`]);
    const bt=verdict.find(v=>v[0]==='أكبر بطارية حسب المواصفات'); if(bt) faq.push([`أيهما بطارية أكبر ${nA} ولا ${nB}؟`,`حسب مواصفات المتاجر: ${bt[1]}.`]);
    const metric=(d,sp,k)=>{if(k==='ram')return nRam(d,sp)?nRam(d,sp)+' جيجا':null;if(k==='screen')return nIn(sp.screen)?nIn(sp.screen)+' بوصة':null;if(k==='battery')return nMah(sp.battery)?fmt(nMah(sp.battery))+' مللي أمبير':null;if(k==='weight')return nG(sp.weight)?nG(sp.weight)+' جرام':null;if(['os','dims','sim','network','charging'].includes(k))return null;return sp[k]||null;};
    const cells=SL.filter(([k])=>sa[k]||sb[k]||k==='ram').map(([k,l])=>[l,metric(da,sa,k),metric(db,sb,k)]);
    const pairedRows=cells.filter(r=>r[1]&&r[2]).length; const thin=pairedRows<3;
    const specRows=cells.filter(r=>r[1]&&r[2]).map(([l,va,vb])=>`<tr><td>${l}</td><td>${esc(va)}</td><td>${esc(vb)}</td></tr>`).join('');
    const srcs=[SPECS[A.key],SPECS[B.key]].filter(Boolean).map(x=>x.source);
    const cmpExt=[[da,nA],[db,nB]].map(([dd,nm])=>{ const bb=extBtns(dd); return bb.length?`<div style="margin:4px 0"><b>${esc(nm)}:</b> <span style="display:inline-flex;gap:8px;flex-wrap:wrap">${bb.join('')}</span></div>`:''; }).join('');
    const head=`<div class="vs"><div class="vd">${imgOf(da)}<h2>${esc(nA)}</h2><p>${stLabel(da.storage)} · من ${fmt(pa)} ${CUR[c0].sym}</p><a class="btn" href="${da.url}">كل الأسعار</a></div><div class="vsb">VS</div><div class="vd">${imgOf(db)}<h2>${esc(nB)}</h2><p>${stLabel(db.storage)} · من ${fmt(pb)} ${CUR[c0].sym}</p><a class="btn" href="${db.url}">كل الأسعار</a></div></div>`;
    const body=`<nav class="cr"><a href="/">الرئيسية</a> › ${esc(h1)}</nav><h1>${esc(h1)}: السعر والمواصفات</h1><p class="note">المقارنة على نفس السعة (${stLabel(da.storage)}). الأسعار هي أقل سعر في كل متجر، آخر تحديث ${esc(upd)}. كل الأرقام من المتاجر نفسها، ومفيش حكم على الجودة غير اللي الأرقام بتثبته.</p>${head}<h2>الخلاصة حسب الأرقام</h2><div class="gvb"><div class="gvb-top"><span class="gvb-label">خلاصة بالأرقام</span><span class="note">آخر تحديث للأسعار ${esc(upd)}</span></div><table><tbody>${verdict.map(v=>`<tr><td>${esc(v[0])}</td><td>${esc(v[1])}</td></tr>`).join('')}</tbody></table><p class="note">الخلاصة بتتحسب من الأسعار والمواصفات المنشورة في المتاجر. مفيش ترتيب للألعاب أو الكاميرا لأن مفيش رقم موثوق يقارن بيهم.</p></div><div class="pc"><div class="card"><h3>مميزات ${esc(nA)} حسب الأرقام</h3><ul>${pros.A.map(x=>`<li>${esc(x)}</li>`).join('')||'<li>مفيش ميزة رقمية واضحة في البيانات المتاحة</li>'}</ul></div><div class="card"><h3>مميزات ${esc(nB)} حسب الأرقام</h3><ul>${pros.B.map(x=>`<li>${esc(x)}</li>`).join('')||'<li>مفيش ميزة رقمية واضحة في البيانات المتاحة</li>'}</ul></div></div><h2>جدول المواصفات</h2><div class="card"><table class="cmpt"><thead><tr><th>البند</th><th>${esc(nA)}</th><th>${esc(nB)}</th></tr></thead><tbody><tr><td>السعة</td><td>${stLabel(da.storage)}</td><td>${stLabel(db.storage)}</td></tr>${specRows}${da.net5g&&db.net5g?'<tr><td>5G</td><td>مدعومة</td><td>مدعومة</td></tr>':''}</tbody></table><p class="note">المواصفات مأخوذة من صفحات المنتج في المتاجر${srcs.length?` (${srcs.map((s,k)=>`<a href="${esc(affAny(s))}" rel="nofollow noopener" target="_blank">مصدر ${k+1}</a>`).join('، ')})`:''} وممكن تختلف حسب النسخة. نعرض فقط المواصفات المتوفرة للجهازين؛ بيانات نظام التشغيل غير المتحققة لا تُعرض.</p></div><h2 id="prices">السعر في كل متجر</h2><div class="pc"><div class="card"><h3>${esc(nA)} ${stLabel(da.storage)}</h3>${storeTbl(da,cc)}</div><div class="card"><h3>${esc(nB)} ${stLabel(db.storage)}</h3>${storeTbl(db,cc)}</div></div>${cmpExt?`<h2>شوف السعر بنفسك</h2><div class="card"><p class="note">إفصاح: روابط أمازون ونون روابط إحالة وممكن نكسب عمولة من غير تكلفة عليك. مش بنقرا أسعارهم حاليا.</p>${cmpExt}</div>`:''}<h2>أسئلة شائعة</h2><div class="card">${faq.map(([q,a])=>`<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}</div><div class="gsb"><div><div class="n">${esc(nA)} × ${esc(nB)}</div><div class="p">الأرخص في ${cityName[c0]}: ${esc(cheaper)} · فرق ${fmt(diff)} ${CUR[c0].sym}</div></div><a class="b" href="#prices">شوف الأسعار</a></div>`;
    write(u,layout({title:`${h1} | مقارنة السعر والمواصفات | ${SITE}`,desc:`${h1}: مقارنة السعر في ${cc.map(c=>cityName[c]).join(' و')} والمواصفات من المتاجر وصور الجهازين، محدثة ${upd}.`,canonical:urlOf(u),body,ld:[faqLd(faq)],bodyClass:'has-gsb',noindex:thin}));
    if(!thin){urls.push({u,p:0.7}); contentLinks.push({u,t:h1}); cmpPages.push({u,t:h1,brand:A.model.brand,cross:A.model.brand!==B.model.brand});}
  }
  {
    const HUB='/'+slugAr('مقارنه الموبايلات')+'/';
    const crossList=cmpPages.filter(x=>x.cross);
    const bg={}; for(const x of cmpPages) if(!x.cross) (bg[x.brand]=bg[x.brand]||[]).push(x);
    const crossSec=crossList.length?`<div class="sec"><h2>مقارنات بين ماركات مختلفة</h2></div><div class="chips">${crossList.map(x=>`<a href="${x.u}">${esc(x.t)}</a>`).join('')}</div>`:'';
    const secs=crossSec+Object.keys(bg).sort((a,b)=>bg[b].length-bg[a].length).map(br=>`<div class="sec"><h2>مقارنة موبايلات ${esc(BRANDS[br]?BRANDS[br].ar:br)}</h2></div><div class="chips">${bg[br].map(x=>`<a href="${x.u}">${esc(x.t)}</a>`).join('')}</div>`).join('');
    const body=`<nav class="cr"><a href="/">الرئيسية</a> › مقارنة الموبايلات</nav><h1>مقارنة الموبايلات بالسعر والمواصفات</h1><p class="note">قارن بين موبايلين من نفس السعة: السعر من المتاجر اللي بنتابعها (بتتقرا من جديد لما أقدم سعر عندنا يعدّي ٦ ساعات، والتجميع بيخلص في الفحص اللي بعده خلال ٣ ساعات) والمواصفات من صفحات المنتج في المتاجر نفسها. مفيش آراء أو تقييمات مدفوعة، الأرقام بس. آخر تحديث: ${esc(upd)}.</p>${compareTool('eg',1)}${secs}<div class="card"><p>مش لاقي المقارنة اللي بتدور عليها؟ شوف <a href="${ALL_SLUG}">كل الموبايلات</a> أو <a href="/${slugAr('أفضل الجوالات')}/">أفضل الجوالات</a></p></div>`;
    write(HUB,layout({title:`مقارنة الموبايلات: قارن بين موبايلين بالسعر والمواصفات | ${SITE}`,desc:`قارن بين الموبايلات من نفس السعة بالسعر المحدث والمواصفات من المتاجر: ${cmpPages.length} مقارنة بين أشهر الموبايلات في مصر.`,canonical:urlOf(HUB),body,ld:[],js:CMPJS}));
    urls.push({u:HUB,p:0.8}); contentLinks.push({u:HUB,t:'مقارنة الموبايلات'});
    globalThis.__cmpPages=cmpPages; globalThis.__cmpHub=HUB;
  }
}
// price drops
{
  const ds=list.filter(d=>d.drop).sort((a,b)=>b.drop.pct-a.drop.pct).slice(0,30); const u='/'+slugAr('تخفيضات أسعار الموبايلات')+'/'; const h1='موبايلات نزل سعرها';
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › ${esc(h1)}</nav><h1>${esc(h1)}: أكبر تخفيضات الأسعار</h1><p class="note">المقارنة بين آخر سعرين سجلناهم لكل موبايل. آخر تحديث ${esc(upd)}.</p>${ds.length?`<div class="card"><table><thead><tr><th>الموبايل</th><th>كان</th><th>بقى</th><th>النزول</th></tr></thead><tbody>${ds.map(d=>`<tr><td><a href="${d.url}">${esc(devName(d))}</a> <span class="note">${cityName[d.drop.c]}</span></td><td>${fmt(d.drop.prev)} ${CUR[d.drop.c].sym}</td><td>${fmt(d.drop.cur)} ${CUR[d.drop.c].sym}</td><td>${d.drop.pct}%</td></tr>`).join('')}</tbody></table></div>`:'<p>لسه مفيش تخفيضات مسجلة. بنقرا الأسعار من جديد لما أقدم سعر عندنا يعدّي ٦ ساعات، وأي موبايل سعره ينزل هيظهر هنا.</p>'}`;
  write(u,layout({title:`${h1} | آخر تخفيضات مسجلة | ${SITE}`,desc:`أكبر تخفيضات أسعار الموبايلات في مصر حسب أسعار المتاجر، محدثة ${upd}.`,canonical:urlOf(u),body,noindex:!ds.length}));
  if(ds.length) urls.push({u,p:0.8}); contentLinks.push({u,t:h1,hide:!ds.length});
}
// ---------- country parity helpers ----------
const countryUrl=c=>c==='eg'?'/':'/'+slugAr(`أسعار الجوالات في ${cityName[c]}`)+'/';
// A country switcher may only offer a country we actually built a hub for. Kuwait has no readable store, so
// its hub is skipped and its chip pointed at a 404 on every page (owner decision, 8 Dec 2026).
const COUNTRY_OK=c=>c==='eg'||list.some(d=>d.by[c]);
const cStores=c=>[...new Set(list.flatMap(d=>(d.by[c]||[]).map(o=>o.store)))];
const cSub=c=>{const a=cStores(c);return a.length?esc(a.slice(0,2).join(' و')):'أسعار مسجلة'}; 
const CHIP_SUB={eg:'تحديث آلي',sa:cSub('sa'),ae:cSub('ae'),kw:cSub('kw')};
const CHIP_N={eg:'موبايلات مصر',sa:'موبايلات السعودية',ae:'موبايلات الإمارات',kw:'جوالات الكويت'};
const countryChips=active=>`<div class="cc">${CORDER.filter(COUNTRY_OK).map(c=>`<a href="${countryUrl(c)}"${c===active?' aria-current="page"':''} onclick="try{localStorage.setItem('mc','${c}')}catch(x){}">${CUR[c].flag} ${CHIP_N[c]}<small>${CHIP_SUB[c]}</small></a>`).join('')}</div>`;
const cardC=(d,c)=>{ const o=d.by[c][0]; const b=brandOf(d); const bk=d.model.brand;
  const pd=CORDER.map(x=>d.by[x]?`data-${x}="${d.by[x][0].price}"`:'').join(' ');
  return `<a class="dc" href="${d.url}?c=${c}" data-b="${bk}" data-d="${Math.round(d.demand)}" data-r="${d.ram||0}" data-s="${d.storage}" data-5g="${d.net5g?1:0}" ${pd}>${d.drop&&d.drop.c===c?`<span class="badge">↓ ${d.drop.pct}%</span>`:''}<div class="im">${d.image?`<img src="${esc(d.image)}" alt="${esc('سعر '+devName(d))}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`:badge(bk,64)}</div><div class="bt"><span class="b-tag">${esc(b.ar)}</span><button type="button" class="cmp-add" data-k="${esc(d.key)}" data-n="${esc(devName(d))}">+ قارن</button></div><span class="n">${esc(devName(d))}</span><div class="sp">${[d.ram?'رام '+d.ram+' جيجا':null,d.net5g?'5G':null].filter(Boolean).map(x=>`<span>${esc(x)}</span>`).join('')}</div><div class="pr-row"><div class="pr-num">${fmt(o.price)} <span>${CUR[c].sym}</span>${REG(o)}</div><div class="pr-store">${CUR[c].flag} ${esc(sName(o))}${MKT(o)}${isToday(o)?'':` · ${dLab(o)}`}</div></div></a>`; };
const HB={eg:[5000,10000,20000,30000],sa:[500,1000,1500,2000],ae:[500,1000,1500,2000],kw:[50,100,150,200]};
function compareTool(cc,pref){ const q=(globalThis.__cmpQuick||[]).slice(0,4); return `<section class="cmpt" id="cmpt" data-cc="${cc}"${pref?' data-pref="1"':''}><span class="tag">أداة حسم القرار</span><h2>أداة المقارنة</h2><p>اختر جوالين من القائمة وشوف الفرق في السعر والمواصفات من بيانات المتاجر الحقيقية.</p><div class="qk">${q.map(x=>`<button type="button" data-a="${esc(x.a)}" data-b="${esc(x.b)}">${esc(x.t)}</button>`).join('')}</div><div class="sel" style="grid-template-columns:1fr;margin-bottom:0"><label>الدولة (العملة تتبعها)<select id="ccs" aria-label="الدولة"><option value="eg">مصر (ج.م)</option><option value="sa">السعودية (ر.س)</option><option value="ae">الإمارات (د.إ)</option></select></label></div><div id="cnote" role="status"></div><div class="sel"><label>الجوال الأول<select id="ca" aria-label="الجوال الأول"></select></label><span class="xvs" aria-hidden="true">ضد</span><label>الجوال الثاني<select id="cb" aria-label="الجوال الثاني"></select></label></div><div id="cout" aria-live="polite"></div></section>`; }
const covStats=c=>{ const dsc=list.filter(d=>d.by[c]); const off=dsc.flatMap(d=>d.by[c]); const fr=dsc.filter(d=>d.by[c][0].state==='fresh').length; const fs=[...new Set(off.filter(o=>o.state==='fresh').map(o=>o.store))]; return {n:dsc.length,fr,stores:fs.length,thin:fr<dsc.length*0.5||fs.length<2}; };
function heroHtml(c,sub,brandKeys,nStores,h1Tail,updTs){ const [a,b,m,e]=HB[c]; const sym=CUR[c].sym; const L=n=>n.toLocaleString('en-US');
  const buds=[['','الكل',0],[`0,${a}`,`تحت ${L(a)} ${sym}`],[`0,${b}`,`تحت ${L(b)} ${sym}`],[`${b},${m}`,`${L(b)}-${L(m)} ${sym}`],[`0,${e}`,`تحت ${L(e)} ${sym}`],[`${e},1e12`,'الفئة الرائدة','fl']];
  return `<section class="hero2 cx"><span class="pill">أسعار حقيقية من المتاجر · ${(()=>{const t=Number.isFinite(updTs)?updTs:mktUpdTs(c);const d=Number.isFinite(updTs)?new Date(updTs).toLocaleString('ar-EG-u-nu-latn',{dateStyle:'long',timeStyle:'short',timeZone:'Africa/Cairo'}):mktUpd(c);return (t&&Date.now()-t>36*36e5?'آخر تجميع':'تحديث')+' '+esc(d);})()}</span><h1>${h1Tail||`أسعار الموبايلات في <span class="gt">${cityName[c]}</span>`}</h1><p>${sub}</p>${countryChips(c)}<div class="fr"><span>الميزانية:</span>${buds.map(([v,t,f],i)=>`<button type="button" data-bud="${v}" aria-pressed="${i===0}" class="${i===0?'on ':''}${f==='fl'?'fl':''}">${t}</button>`).join('')}</div><div class="fr"><span>الماركة:</span><button type="button" data-br="" class="on" aria-pressed="true">كل الماركات</button>${brandKeys.slice(0,7).map(k=>`<button type="button" data-br="${k}" aria-pressed="false">${esc(BRANDS[k].ar)}</button>`).join('')}</div><div class="fr"><span>المواصفات والترتيب:</span><button type="button" data-ram="" class="on" aria-pressed="true">كل الرامات</button><button type="button" data-ram="8" aria-pressed="false">8GB+</button><button type="button" data-ram="12" aria-pressed="false">12GB+</button><button type="button" data-sto="" class="on" aria-pressed="true">كل السعات</button><button type="button" data-sto="256" aria-pressed="false">256GB+</button><button type="button" data-sto="512" aria-pressed="false">512GB+</button><button type="button" data-f5g="1" aria-pressed="false">5G فقط</button><button type="button" data-srt="" class="on" aria-pressed="true">الأكثر بحثاً</button><button type="button" data-srt="p" aria-pressed="false">الأرخص</button><button type="button" data-srt="d" aria-pressed="false">الأغلى</button></div></section>`; }
const hgGrid=c=>`<div class="grid" id="hg">${list.filter(d=>d.by[c]).slice(0,60).map(d=>cardC(d,c)).join('')}</div><p class="note" id="hem" style="display:none" role="status">مفيش موبايلات بأسعار مسجلة في ${cityName[c]} في الميزانية أو الماركة دي. جرب فئة تانية.</p>`;
const GEOJS=`(function(){try{var H=${JSON.stringify(Object.fromEntries(['sa','ae','kw'].filter(COUNTRY_OK).map(c=>[c,countryUrl(c)])))};var m=null;try{m=localStorage.getItem('mc')}catch(x){}if(m){if(H[m]){location.replace(H[m]);return}if(m==='eg'){return}}try{if(sessionStorage.getItem('geo')){return}sessionStorage.setItem('geo','1')}catch(x){return}fetch('/cdn-cgi/trace').then(function(r){return r.text()}).then(function(t){var g=(t.match(/loc=([A-Z]{2})/)||[])[1];var c={SA:'sa',AE:'ae',KW:'kw'}[g];if(c){location.replace(H[c])}}).catch(function(){})}catch(e){}})();`;
const ALTS=[['ar-eg',BASE+'/'],...['sa','ae','kw'].filter(COUNTRY_OK).map(c=>['ar-'+c,urlOf(countryUrl(c))]),['x-default',BASE+'/']];
// ---------- Gulf country hubs ----------
const freshOf=(d,c)=>d.by[c]&&d.by[c][0].state==='fresh';
for(const c of ['sa','ae']){
  const ds=list.filter(d=>d.by[c]).sort((a,b)=>b.demand-a.demand);
  if(!ds.length) continue;
  const fr=ds.filter(d=>freshOf(d,c));
  const st=ds.filter(d=>!freshOf(d,c));
  const u=countryUrl(c); const h1=`أسعار الموبايلات في ${cityName[c]}`;
  const stores=[...new Set(ds.flatMap(d=>d.by[c].map(o=>o.store)))];
  const cbrands=[...new Set(ds.map(d=>d.model.brand))];
  const cdrops=ds.filter(d=>d.drop&&d.drop.c===c).sort((a,b)=>b.drop.pct-a.drop.pct).slice(0,8);
  const top=fr.concat(st).slice(0,24);
  const offersC=ds.flatMap(d=>d.by[c]);
  const frStores=[...new Set(offersC.filter(o=>o.state==='fresh').map(o=>o.store))];
  const dtStores=[...new Set(offersC.filter(o=>o.state!=='fresh').map(o=>o.store))];
  const storeList=a=>a.map(x=>esc(x)).join(' و');
  const allStores=[...new Set([...frStores,...dtStores])];
  const covLine=(frStores.length&&dtStores.length)
    ?`${storeList(frStores)} بأسعار محدثة، و${storeList(dtStores)} بأسعار مسجلة بتاريخ تجميعها`
    :frStores.length?`${storeList(frStores)} بأسعار محدثة`
    :`${storeList(dtStores)} بأسعار مسجلة بتاريخ تجميعها`;
  const thin=covStats(c).thin;
  const other=c==='sa'?'زي مصر':'زي مصر والسعودية';
  const heroSub=`الأسعار في ${cityName[c]} عندنا من المتاجر اللي بنتابعها: ${allStores.map(x=>esc(x)).join(' · ')}. كل سعر مكتوب جنبه تاريخ تجميعه.`;
  const thinLine=!thin?'':(fr.length===0
    ?`التغطية هنا لسه محدودة: مفيش أقل سعر محدث لحد الآن، وكل الأسعار المعروضة مسجلة بتاريخ تجميعها المكتوب جنبها. `
    :`التغطية هنا لسه محدودة: من أصل ${ds.length} موبايل عندنا في ${cityName[c]}، ${fr.length} موبايل بس أقل سعر معروض ليهم جاي من تجميع اليوم، والباقي أقل سعر عندهم مسجل بتاريخه. `);
  const covNote=`<p class="note" id="cov">الأسعار في ${cityName[c]} من ${covLine}. ${thinLine}${thin?`الأرقام دي مش مقارنة كاملة ${other}، وسعر متجر واحد مش معناه إنه سعر السوق. `:''}افتح صفحة المتجر لتأكيد السعر النهائي والتوفر قبل الشراء.</p>`;
  const note=fr.length?`${fr.length} موبايل بأسعار محدثة الآن من المتاجر في ${cityName[c]}، والباقي بأسعار مسجلة مكتوب بجانبها تاريخ تجميعها. آخر تحديث: ${upd}.`:`الأسعار المعروضة مسجلة بتاريخ آخر تجميع${st.length?` (${esc(d8(st[0].by[c][0]))})`:''}، والتاريخ مكتوب بجانب كل سعر. تأكد من السعر الحالي والتوفر في صفحة المتجر قبل الشراء.`;
  const gfaq=[
    ['هل الأسعار في هذه الصفحة محدثة؟', fr.length?`نعم، ${fr.length} موبايل بأسعار محدثة الآن من متاجر نتابعها في ${cityName[c]} (آخر تحديث ${upd})، وباقي الأسعار مسجلة بتاريخ تجميعها المكتوب بجانب كل سعر.`:`الأسعار هنا بتاريخ آخر تجميع مسجل لدينا، والتاريخ مكتوب بجانب كل سعر. تأكد من السعر الحالي والتوفر في صفحة المتجر قبل الشراء.`],
    ['كيف أتأكد أن الجوال بضمان الوكيل ونسخة الشرق الأوسط؟','راجع وصف المنتج في المتجر: ابحث عن عبارة «نسخة الشرق الأوسط» وضمان الوكيل الرسمي (لآيفون في السعودية مثلا حاسبات العرب أو المتاجر المعتمدة)، وتأكد أن البائع هو المتجر نفسه أو بائع معتمد. رقم موديل نسخة الخليج ينتهي غالبا برمز مثل AE/A أو AH/A.'],
    ['كيف أختار متجر شراء الجوال؟','قارن السعر النهائي لنفس الموديل والسعة، وراجع اسم البائع وسياسة الإرجاع والضمان ورسوم الشحن وشروط الدفع في صفحة المتجر. لا نفترض توفر تقسيط أو ضمان معين لدى أي متجر.']].concat((c==='sa'||c==='ae')?[['هل تختلف أسعار الجوالات بين السعودية والإمارات؟','نعم أحيانا، ومن أسباب الفرق ضريبة القيمة المضافة: 15% في السعودية و5% في الإمارات، إضافة إلى اختلاف العروض والشحن. السعر النهائي يؤكد في صفحة المتجر في كل دولة.']]:[]);
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › ${esc(h1)}</nav>${heroHtml(c,heroSub,cbrands,stores.length)}${covNote}<div class="sec"><h2>الماركات في ${cityName[c]}</h2></div><div class="brands">${cbrands.map(k=>`<a href="${brandSlug(BRANDS[k])}" style="--c:${bcol(k)}"><span>${esc(BRANDS[k].ar)}</span></a>`).join('')}</div>${cdrops.length?`<div class="sec"><h2>أسعار انخفضت في ${cityName[c]}</h2><a href="/${slugAr('تخفيضات أسعار الموبايلات')}/">كل التخفيضات</a></div><div class="grid">${cdrops.map(d=>cardC(d,c)).join('')}</div>`:''}<div class="sec"><h2>الأكثر بحثا في ${cityName[c]}</h2><span class="note" id="hrs"></span></div>${hgGrid(c)}${compareTool(c)}${(globalThis.__cmpPages||[]).length?`<div class="sec"><h2>قارن بين موبايلين</h2><a href="${globalThis.__cmpHub}">كل المقارنات</a></div><div class="chips">${(globalThis.__cmpPages||[]).slice(0,8).map(x=>`<a href="${x.u}">${esc(x.t)}</a>`).join('')}</div>`:''}<div class="sec"><h2>فئات الميزانية وأدلة ${cityName[c]}</h2></div><div class="chips">${budgetByC[c].map(b=>`<a href="${b.u}">${esc(b.t)}</a>`).join('')}<a href="${FIND_URL}">رشّح لي موبايل</a><a href="/${slugAr('حاسبة تقسيط الجوالات')}/">حاسبة تقسيط الجوالات</a><a href="/${slugAr('أرخص جوال')}/">أرخص الجوالات</a><a href="/${slugAr('عروض الجوالات')}/">عروض الجوالات</a><a href="https://tools.maelumatii.com/calc/vat/">حاسبة ضريبة القيمة المضافة</a><a href="https://tools.maelumatii.com/convert/sar-to-egp/">محوّل العملات (${CUR[c].code})</a><a href="/${slugAr('طريقة جمع الأسعار')}/">كيف نجمع الأسعار</a></div><h2>أسئلة شائعة عن الأسعار في ${cityName[c]}</h2><div class="card">${gfaq.map(([q,a])=>`<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}</div>`;
  write(u,layout({title:`${h1} | قارن بين المتاجر | ${SITE}`,ld:[faqLd(gfaq)],desc:`${h1}: قارن أسعار الموبايلات والجوالات بين المتاجر في ${cityName[c]}. ${fr.length?`${fr.length} موبايل بأسعار محدثة الآن، و`:''}كل سعر مكتوب بجانبه تاريخ تجميعه.`,canonical:urlOf(u),body,gulf:true,cc:c,alts:ALTS,js:HEROJS+CMPJS}));
  urls.push({u,p:0.8}); contentLinks.push({u,t:h1});
}
// ---------- generic Gulf hubs ----------
{ const u='/'+slugAr('أسعار الجوالات')+'/'; const h1='أسعار الجوالات';
  const cdesc=c=>{ const dsc=list.filter(d=>d.by[c]); if(!dsc.length) return 'مفيش أسعار مسجلة لسه.'; const off=dsc.flatMap(d=>d.by[c]); const f=dsc.filter(d=>freshOf(d,c)).length; const fs=[...new Set(off.filter(o=>o.state==='fresh').map(o=>o.store))]; const dts=[...new Set(off.filter(o=>o.state!=='fresh').map(o=>o.store))]; const j=a=>a.map(x=>esc(x)).join(' و'); return [f?`${f} موبايل بأسعار محدثة من ${j(fs)}`:'',dts.length?`وأسعار مسجلة بتاريخ تجميعها من ${j(dts)}`:''].filter(Boolean).join('، ')+'.'; };
  const ccards=[['eg','مصر','أسعار محدثة أوتوماتيك من جوميا وراية شوب، وأمازون ونون روابط إحالة بدون سعر.',ALL_SLUG],['sa','السعودية',cdesc('sa'),'/'+slugAr('أسعار الجوالات في السعودية')+'/'],['ae','الإمارات',cdesc('ae'),'/'+slugAr('أسعار الجوالات في الامارات')+'/'],['kw','الكويت',cdesc('kw'),'/'+slugAr('أسعار الجوالات في الكويت')+'/']].filter(([c])=>COUNTRY_OK(c));
  const top=list.filter(d=>lowest(d).o.state==='fresh').slice(0,12);
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › ${h1}</nav><h1>${h1}</h1><p class="note">قارن أسعار الجوالات بين المتاجر حسب الدولة. آخر تحديث: ${esc(upd)}.</p><div class="cc2">${ccards.map(([c,n,t,uu])=>`<a href="${uu}"><b>${n}</b><p>${t}</p></a>`).join('')}</div><div class="sec"><h2>الأكثر بحثا</h2></div><div class="grid">${top.map(cardV2).join('')}</div><div class="sec"><h2>حسب الماركة</h2></div><div class="brands">${Object.keys(byBrand).map(k=>`<a href="${brandSlug(BRANDS[k])}" style="--c:${bcol(k)}"><span>${esc(BRANDS[k].ar)}</span></a>`).join('')}</div>`;
  write(u,layout({title:`${h1} | قارن بين المتاجر | ${SITE}`,desc:`${h1} في مصر والسعودية والإمارات والكويت: قارن بين المتاجر واعرف أقل سعر، محدث ${upd}.`,canonical:urlOf(u),body,gulf:true}));
  urls.push({u,p:0.9}); contentLinks.push({u,t:h1}); }
{ const u='/'+slugAr('عروض الجوالات')+'/'; const h1='عروض الجوالات';
  const drops=list.filter(d=>d.drop&&lowest(d).o.state==='fresh').sort((a,b)=>b.drop.pct-a.drop.pct).slice(0,20);
  const cheap=list.filter(d=>freshOf(d,'eg')).sort((a,b)=>a.by.eg[0].price-b.by.eg[0].price).slice(0,10);
  const dRows=drops.map(d=>{const o=d.by[d.drop.c][0]; return `<tr><td><a href="${d.url}">${esc(devName(d))}</a></td><td><s>${fmt(d.drop.prev)}</s></td><td><b>${fmt(d.drop.cur)} ${CUR[d.drop.c].sym}</b></td><td>↓ ${d.drop.pct}%</td><td><a href="${esc(o.url)}" rel="nofollow noopener sponsored" target="_blank">${esc(sName(o))}</a></td></tr>`;}).join('');
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › ${h1}</nav><h1>${h1}</h1><p class="note">العروض هنا مبنية على نزول سعر مسجل عندنا بين آخر تحديثين، مش كلام متاجر. آخر تحديث: ${esc(upd)}.</p>${drops.length?`<div class="sec"><h2>أسعار انخفضت</h2></div><table><thead><tr><th>الموبايل</th><th>كان</th><th>بقى</th><th>النزول</th><th>المتجر</th></tr></thead><tbody>${dRows}</tbody></table>`:'<div class="card"><p>مفيش نزول أسعار مسجل في آخر تحديثين. الصفحة بتتحدث مع كل تحديث للأسعار.</p></div>'}<div class="sec"><h2>أرخص جوالات حاليا في مصر</h2></div>${tblFor(cheap,'eg')}<div class="card"><p>شوف كمان: <a href="/${slugAr('أرخص جوال')}/">أرخص الجوالات</a> · <a href="/${slugAr('تخفيضات أسعار الموبايلات')}/">تخفيضات أسعار الموبايلات</a></p></div>`;
  write(u,layout({title:`${h1} وتخفيضات الأسعار | ${SITE}`,desc:`${h1}: جوالات نزل سعرها فعلا حسب سجلات الأسعار عندنا، محدثة ${upd}.`,canonical:urlOf(u),body,gulf:true}));
  urls.push({u,p:0.8}); contentLinks.push({u,t:h1}); }
{ const u='/'+slugAr('أرخص جوال')+'/'; const h1='أرخص الجوالات';
  const eg=list.filter(d=>freshOf(d,'eg')).sort((a,b)=>a.by.eg[0].price-b.by.eg[0].price).slice(0,15);
  const kw=list.filter(d=>freshOf(d,'kw')).sort((a,b)=>a.by.kw[0].price-b.by.kw[0].price).slice(0,10);
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › ${h1}</nav><h1>${h1}</h1><p class="note">أرخص الجوالات حسب أقل سعر محدث في المتاجر اللي بنتابعها. آخر تحديث: ${esc(upd)}.</p><div class="sec"><h2>أرخص الجوالات في مصر</h2></div>${tblFor(eg,'eg')}${kw.length?`<div class="sec"><h2>أرخص الجوالات في الكويت</h2></div>${tblFor(kw,'kw')}`:''}<div class="card"><p>للسعودية والإمارات الأسعار مسجلة بتاريخ آخر تجميع: <a href="/${slugAr('أسعار الجوالات في السعودية')}/">أسعار الجوالات في السعودية</a> · <a href="/${slugAr('أسعار الجوالات في الامارات')}/">أسعار الجوالات في الإمارات</a></p></div>`;
  write(u,layout({title:`${h1} | أقل الأسعار المحدثة | ${SITE}`,desc:`${h1}: أقل أسعار الموبايلات المحدثة من المتاجر في مصر${kw.length?' والكويت':''}، محدثة ${upd}.`,canonical:urlOf(u),body,gulf:true}));
  urls.push({u,p:0.8}); contentLinks.push({u,t:h1}); }
{ const u='/'+slugAr('أفضل الجوالات')+'/'; const h1='أفضل الجوالات';
  const top=list.filter(d=>freshOf(d,'eg')).slice(0,12);
  const bands=[[8000,'أقل من 8,000 جنيه'],[15000,'أقل من 15,000 جنيه'],[30000,'أقل من 30,000 جنيه']].map(([X,t])=>{ const ds=list.filter(d=>freshOf(d,'eg')&&d.by.eg[0].price<=X).sort((a,b)=>b.demand-a.demand).slice(0,5); return ds.length>=3?`<div class="sec"><h2>${t}</h2></div>${tblFor(ds,'eg')}`:''; }).join('');
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › ${h1}</nav><h1>${h1}</h1><p class="note">الترتيب مبني على بحث الناس عن الموديلات على جوجل وأسعار المتاجر اللي بنتابعها، مش رأي شخصي. آخر تحديث: ${esc(upd)}.</p><div class="sec"><h2>الأكثر بحثا بأسعار محدثة</h2></div><div class="grid">${top.map(cardV2).join('')}</div>${bands}<div class="card"><p>لو بتدور على أرخص حاجة: <a href="/${slugAr('أرخص جوال')}/">أرخص الجوالات</a>. ولو محتاج مقارنة بين موديلين، شوف <a href="/">الرئيسية</a> وقسم المقارنات.</p></div>`;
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
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › فين تشتري جوال</nav><h1>${h1}</h1><p class="note">دليل محايد يساعدك تختار. مفيش ترتيب مدفوع ولا تفضيل لمتجر.</p><div class="cc2"><div class="card"><b>من محل جوالات</b><p>تشوف الجهاز وتجربه بإيدك قبل الدفع، وتستلمه في الحال. اسأل عن الضمان المحلي الرسمي والفاتورة، وقارن سعر المحل بالأسعار الأونلاين قبل ما تدفع.</p></div><div class="card"><b>من متجر أونلاين</b><p>تقارن الأسعار بسهولة وغالبا فيه إرجاع خلال مدة معينة. راجع سياسة الإرجاع والضمان واسم البائع، واتأكد من السعر النهائي شامل الشحن في صفحة المتجر.</p></div></div><div class="card"><h2>نصايح عامة</h2><ul><li>قارن سعر نفس الموديل ونفس السعة في أكثر من متجر - فرق السعر بين متجرين بيوصل لمبالغ كبيرة أحيانا.</li><li>السعر النهائي والتوفر والضمان بتتأكد منهم في صفحة المتجر قبل الشراء.</li><li>من المتاجر الأونلاين المعروفة في المنطقة: جوميا وأمازون ونون وراية. إحنا بنتابع أسعار بعضهم وتقدر تقارنها هنا.</li></ul><p>إزاي بنجمع الأسعار ومنين: <a href="/${slugAr('طريقة جمع الأسعار')}/">طريقة جمع الأسعار ومصادرها</a>. أسعار محدثة: <a href="${ALL_SLUG}">أسعار الموبايلات في مصر</a> · <a href="/${slugAr('أسعار الجوالات')}/">أسعار الجوالات</a></p></div>`;
  write(u,layout({title:`تشتري جوال منين؟ محل ولا أونلاين | ${SITE}`,desc:'دليل محايد: الشراء من محل جوالات ولا من متجر أونلاين، ونصايح المقارنة والضمان والإرجاع.',canonical:urlOf(u),body,gulf:true}));
  urls.push({u,p:0.5}); contentLinks.push({u,t:'فين تشتري جوال'}); }
// ---------- installment calculator (Gulf tool, pure math) ----------
{ const u='/'+slugAr('حاسبة تقسيط الجوالات')+'/'; const h1='حاسبة تقسيط الجوالات';
  const faq=[
    ['هل تقسيط تابي وتمارا بدون فوائد فعلا؟','الحاسبة لا تتحقق من عروض تابي أو تمارا. قسمة السعر على 4 مثال حسابي فقط؛ راجع الرسوم والشروط والموافقة في صفحة الدفع.'],
    ['ما الفرق بين تقسيط البنوك وشركات التمويل؟','بعض البنوك توفر تقسيطا على البطاقات الائتمانية بدون فوائد لمدد محددة (مثل 6 أو 12 شهرا) عند متاجر معينة، بينما شركات التمويل وبعض المتاجر قد تضيف هامش ربح على الخطط الأطول. استخدم الخطة المخصصة في الحاسبة وأدخل النسبة المعلنة لدى المتجر لتعرف الإجمالي التقريبي.'],
    ['هل تتوفر خدمات التقسيط في كل دول الخليج؟','لا نؤكد توفر خدمة تمويل في دولة أو متجر معين. تحقق من وسائل الدفع والشروط في صفحة المتجر.'],
    ['هل الأسعار داخل الحاسبة أسعار حقيقية؟','لا، الحاسبة تحسب أي سعر تدخله أنت ولا تعرض أسعارا من عندنا. الأسعار التي نعرضها في صفحات الجوالات مسجلة بتاريخ آخر تجميع ومكتوب تاريخها بجانب كل سعر، والسعر النهائي يؤكد في صفحة المتجر.']];
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › ${h1}</nav><h1>${h1}: تابي وتمارا والبنوك</h1><div class="calx"><div><span class="pill2">حاسبة التقسيط</span><h2>احسب قسط جوالك</h2><p class="note" style="color:#cbd5e1">اختر جوالا من القائمة أو أدخل سعرا لحساب مثال تقريبي. الحساب لا يشمل رسوما غير مدخلة.</p><div class="ctl2"><label>الدولة<select id="cal-c"><option value="sa">السعودية (ر.س)</option><option value="ae">الإمارات (د.إ)</option><option value="kw">الكويت (د.ك)</option><option value="eg">مصر (ج.م)</option></select></label><label>اختر جوالاً سريعاً (اختياري)<select id="cal-ph"><option value="">— اختر جوالاً من القائمة —</option></select></label><label>سعر الجوال: <b id="cal-pv"></b><input id="cal-s" type="range" min="100" max="10000" step="50" value="3000" aria-label="سعر الجوال"></label><input id="cal-p" type="number" min="0" step="any" value="3000" inputmode="numeric" aria-label="سعر الجوال بالرقم"></div></div><div class="plans"><div class="plan"><div class="pt"><b>4 دفعات</b><span>إن وفّر المتجر الخدمة</span></div><h3>تابي / تمارا</h3><p class="sm">دفعة أولى + 3 دفعات شهرية حسب شروط المتجر.</p><div class="big" id="cal-t4">—</div><p class="sm">كل دفعة (قسمة السعر على 4)</p><a class="go" id="cal-l" href="${ALL_SLUG}">قارن أسعار المتاجر ←</a></div><div class="plan"><div class="pt"><b>12 شهراً</b><span>إن وفّر المتجر أو البنك</span></div><h3>تقسيط البنوك</h3><p class="sm">مثال حسابي: قسمة السعر على 12، بافتراض عدم وجود فوائد أو رسوم. ليس عرضا من بنك.</p><div class="big" id="cal-b12">—</div><p class="sm">قسط شهري لمدة سنة</p></div><div class="plan"><div class="pt"><b>خطة مخصصة</b><span>أدخل شروط المتجر</span></div><h3>تمويل بهامش ربح</h3><p class="sm">عدد الشهور: <b id="cal-mv">24</b> · هامش ربح سنوي: <b id="cal-rv">0</b>%</p><input id="cal-m" type="range" min="3" max="36" step="1" value="24" aria-label="عدد الشهور"><input id="cal-r" type="range" min="0" max="30" step="0.5" value="0" aria-label="هامش الربح السنوي"><div class="big" id="cal-cm">—</div><p class="sm">قسط شهري · الإجمالي التقريبي: <b id="cal-ct">—</b></p></div></div></div><div class="card"><p class="note">الحاسبة بتحسب أي سعر تدخله أنت، ومش بتعرض عروض تمويل من عندنا. الشروط النهائية (الموافقة، الرسوم، هامش الربح) بتختلف حسب المتجر وشركة التمويل، فتأكد منها في صفحة المتجر قبل الشراء. لأسعار الجوالات: ${[['sa','السعودية'],['ae','الإمارات'],['kw','الكويت']].filter(([c])=>COUNTRY_OK(c)).map(([c,nm2])=>`<a href="${HDRU(c)}">${nm2}</a>`).join(' · ')}</p></div>
  <h2>أسئلة شائعة عن تقسيط الجوالات</h2><div class="card">${faq.map(([q,a])=>`<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}</div>`;
  write(u,layout({title:`حاسبة تقسيط الجوالات: قسط تابي وتمارا والبنوك | ${SITE}`,desc:'أمثلة حسابية لقسمة سعر الجوال على 4 أو 12 دفعة وخطة مخصصة. ليست عروض تمويل؛ تحقق من الرسوم والشروط لدى المتجر.',canonical:urlOf(u),body,ld:[faqLd(faq)],js:CALC2JS,gulf:true}));
  urls.push({u,p:0.7}); contentLinks.push({u,t:'حاسبة التقسيط'}); }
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
        var specs=[];
        if(d.ram) specs.push('رام '+d.ram+' جيجا');
        if(d.st) specs.push(d.st);
        if(d.mah) specs.push(d.mah+' mAh');
        if(d.n5) specs.push('5G');
        var sp=document.createElement('div'); sp.className='sp'; sp.innerHTML=specs.map(function(x){return '<span>'+x+'</span>';}).join(''); a.appendChild(sp);
        var prRow=document.createElement('div'); prRow.className='pr-row';
        var pr=document.createElement('div'); pr.className='pr-num'; pr.textContent=d.p[cc].l; prRow.appendChild(pr);
        a.appendChild(prRow);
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
    ['هل الأسعار تشمل متاجر مصر والخليج؟','نعم، يمكنك التبديل بين مصر والسعودية والإمارات بعملة كل دولة، مع توضيح تاريخ وحالة تحديث كل سعر.']];
  const body=`<nav class="cr"><a href="/">الرئيسية</a> › رشّح لي موبايل</nav><h1>${h1}</h1><p class="note">اختر الدولة والميزانية والأولوية (بطارية، ألعاب، 5G، مساحة، أو أفضل قيمة)، وسيرشّح لك الموقع أفضل 6 هواتف متوفرة فعلياً ببيانات المتاجر.</p><div class="pf-box"><div class="pf-grid"><label>الدولة<select id="pf-c"><option value="eg">مصر (ج.م)</option><option value="sa">السعودية (ر.س)</option><option value="ae">الإمارات (د.إ)</option></select></label><label>أولوية الاستخدام<select id="pf-p"><option value="balanced">أفضل توازن شامل</option><option value="battery">أقوى بطارية</option><option value="gaming">أداء وألعاب (رام ومعالج)</option><option value="5g">دعم شبكات 5G</option><option value="storage">أكبر سعة تخزين</option><option value="budget">الأرخص سعراً</option></select></label><label>الماركة (اختياري)<select id="pf-br"><option value="">كل الماركات</option></select></label><label>الحد الأقصى للميزانية<div style="display:flex;gap:10px;align-items:center"><input id="pf-b" type="range" min="4000" max="120000" step="1000" value="20000" style="flex:1"><input id="pf-bn" type="number" min="30" step="10" value="20000" inputmode="numeric" aria-label="الميزانية بالرقم" style="width:120px"></div></label></div></div><p class="note" id="pf-st" role="status">جارٍ تحميل بيانات الموبايلات...</p><div class="grid" id="pf-out"></div><h2>أسئلة شائعة</h2><div class="card">${faq.map(([q,a])=>`<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}</div>`;
  const appLd={'@context':'https://schema.org','@type':'WebApplication',name:h1,url:urlOf(u),applicationCategory:'UtilitiesApplication',operatingSystem:'Any',inLanguage:'ar',offers:{'@type':'Offer',price:'0',priceCurrency:'USD'}};
  write(u,layout({title:`${h1} | ${SITE}`,desc:'أداة ذكية لترشيح أفضل موبايل حسب ميزانيتك في مصر والسعودية والإمارات بناءً على أسعار المتاجر الفعلية.',canonical:urlOf(u),body,ld:[appLd,faqLd(faq)],js:FINDERJS,gulf:true}));
  urls.push({u,p:0.8}); contentLinks.push({u,t:'رشّح لي موبايل (أداة اختيار الهاتف)'}); }

// ---------- Gaming & Camera high-intent SEO pages ----------
{
  const gmUrl='/'+slugAr('أفضل موبايلات للالعاب ببجي')+'/';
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
  const cmUrl='/'+slugAr('أفضل موبايلات للكاميرا والتصوير')+'/';
  const cmList=list.filter(d=>sp_of(d).camera).sort((a,b)=>b.demand-a.demand).slice(0,15);
  if(cmList.length>=4){
    const h1='أفضل موبايلات للكاميرا والتصوير في مصر والخليج';
    const rows=cmList.map(d=>{const lc=d.countries[0]; const o=d.by[lc][0]; return `<tr><td><a href="${d.url}${lc!=='eg'?'?c='+lc:''}">${esc(devName(d))}</a><br><span class="note">${esc(sp_of(d).camera||'')}</span></td><td>${fmt(o.price)} ${CUR[lc].sym}</td><td><a href="${esc(o.url)}" rel="nofollow noopener sponsored" target="_blank">${esc(sName(o))}</a></td></tr>`;}).join('');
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
  // ---- what this site is, what it holds right now, and what moved ----
  // Every number below is computed from this build's own data. A count that cannot be computed is
  // left out rather than rounded or guessed, and the date on each figure is the date it was read.
  // Nothing read since Cairo midnight is NOT zero stores: it is the last successful read, and the page
  // says so with that read's own date instead of printing a zero (19 Dec 2026 - a push at 2am, or any
  // build before the day's first collection, would otherwise have claimed "we follow 0 stores").
  const dayKey=o=>new Date(o.fetchedAt||fetchedAt).toLocaleDateString('en-CA',{timeZone:'Africa/Cairo'});
  const todayKey=new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Cairo'});
  const readable=[];
  for(const d of list) for(const c of d.countries){ const o=d.by[c][0]; if(o.state==='fresh') readable.push({d,c,o,day:dayKey(o)}); }
  const todayRows=readable.filter(x=>x.day===todayKey);
  const isLive=todayRows.length>0;
  const countedDay=isLive?todayKey:(readable.map(x=>x.day).sort().slice(-1)[0]||null);
  const counted=countedDay?readable.filter(x=>x.day===countedDay):[];
  const dayAr=countedDay?new Date(countedDay+'T12:00:00Z').toLocaleDateString('ar-EG-u-nu-latn',{dateStyle:'long',timeZone:'Africa/Cairo'}):'';
  const dayEn=countedDay?new Date(countedDay+'T12:00:00Z').toLocaleDateString('en-GB',{dateStyle:'long',timeZone:'Africa/Cairo'}):'';
  const nDevices=list.length, nRows=counted.length;
  const liveStoreNames=[...new Set(counted.map(x=>x.o.store))];
  const perM={}; for(const c of ['eg','sa','ae']) perM[c]=counted.filter(x=>x.c===c).length;
  const lastTs=Math.max(...counted.map(x=>Date.parse(x.o.fetchedAt||fetchedAt)).filter(Number.isFinite));
  // One read time for the whole page: the newest price read it counts. The hero pill and the stamp
  // under the counts both render this same figure, so they cannot show two different times.
  const homeTs=Number.isFinite(lastTs)?lastTs:(mktUpdTs('eg')||undefined);
  const lastAr=homeTs?new Date(homeTs).toLocaleString('ar-EG-u-nu-latn',{dateStyle:'long',timeStyle:'short',timeZone:'Africa/Cairo'}):upd;
  // Labels name the day the figures come from. "Today" only when they really are today's.
  const rowsLabel=isLive?'سعر مقروء اليوم':(countedDay?`سعر مقروء في آخر قراءة يوم ${dayAr}`:'سعر مقروء');
  const storeLabel=isLive?'متجر بنقرأ منه اليوم':'متجر بنقرأ منه في آخر قراءة';
  const marketLabel=isLive?'مصر / الخليج (سعر اليوم)':'مصر / الخليج (آخر قراءة)';
  const moversH=isLive?'أسعار اتحركت اليوم':'أسعار اتحركت في آخر قراءة';
  const introWhen=isLive||!dayAr?'':` (آخر قراءة كانت يوم ${dayAr})`;
  const introWhenEn=isLive||!dayEn?'':` Nothing has been read from the stores since midnight Cairo time, so these figures come from the last successful read on ${dayEn}.`;
  const readNote=isLive||!dayAr
    ?`آخر قراءة للأسعار: ${lastAr} بتوقيت القاهرة. السطر ده معناه إن الأرقام اللي فوق اتقرأت من صفحات المتاجر في الوقت ده، وأي سعر أقدم من اليوم مكتوب تاريخه جنبه في مكانه.`
    :`آخر قراءة للأسعار: ${lastAr} بتوقيت القاهرة. لسه مفيش قراءة جديدة من المتاجر من نص الليل بتوقيت القاهرة، فالأرقام اللي فوق من آخر قراءة ناجحة يوم ${dayAr} وبتقول تاريخها، مش أصفار. وأي سعر أقدم من كده مكتوب تاريخه جنبه في مكانه.`;
  const dropTop=list.filter(d=>d.drop).sort((a,b)=>b.drop.pct-a.drop.pct).slice(0,5);
  const riseTop=list.filter(d=>d.rise).sort((a,b)=>b.rise.pct-a.rise.pct).slice(0,5);
  const mvTable=(rows,kind)=>{
    if(!rows.length) return `<p class="note">مفيش ${kind==='drop'?'انخفاض':'ارتفاع'} بنسبة 1% أو أكتر من آخر قراءة.</p>`;
    return `<table><thead><tr><th>الموبايل</th><th>السعر</th><th>التغيير</th></tr></thead><tbody>${rows.map(d=>{const m=kind==='drop'?d.drop:d.rise;
      return `<tr><td><a href="${d.url}${m.c!=='eg'?'?c='+m.c:''}">${esc(devName(d))}</a><br><span class="note">${esc(CUR[m.c].name)} · ${esc(sName(d.by[m.c][0]))}</span></td><td class="pv">${fmt(m.cur)} ${CUR[m.c].sym}<br><span class="note">كان ${fmt(m.prev)}</span></td><td>${kind==='drop'?'−':'+'}${m.pct}%</td></tr>`;}).join('')}</tbody></table>`;
  };
  const statCell=(n,l)=>`<div style="flex:1 1 44%;min-width:150px;background:#f8fafc;border:1px solid var(--line);border-radius:14px;padding:12px 14px"><div style="font-size:24px;font-weight:900;color:var(--ink)">${n}</div><div class="note" style="margin:2px 0 0">${l}</div></div>`;
  const hubLinks=[['/','مصر'],[countryUrl('sa'),'السعودية'],[countryUrl('ae'),'الإمارات'],['/'+slugAr('ارخص جوال'),'أرخص جوال'],['/'+slugAr('افضل الجوالات'),'أفضل الجوالات'],[ALL_SLUG,'كل الأسعار'],[GH,'أدلة الشراء'],[(globalThis.__cmpHub||''),'المقارنات']].filter(x=>x[0]);
  const homeIntro=`<p style="font-size:16px;line-height:1.9;margin:6px 0 4px">معلوماتي موبايلات بيجمع أسعار الموبايلات من صفحات المتاجر نفسها وبيعرضها جنب بعض، عشان تشوف الفرق قبل ما تشتري. بنتابع ${liveStoreNames.length} متجر في مصر والسعودية والإمارات${introWhen}، وكل سعر جنبه تاريخ آخر مرة اتقرأ فيها من صفحة المتجر ولينك لصفحة المنتج. الصفحات بتتبني من جديد مع كل تجميع، والتجميع بيشتغل لما أقدم سعر عندنا يعدّي ٦ ساعات.</p>
<p class="note" dir="ltr" style="text-align:left;line-height:1.7">In English: Maelumatii Mobiles collects phone prices from the retailers' own product pages and puts them side by side so the difference is visible before you buy. We follow ${liveStoreNames.length} stores across Egypt, Saudi Arabia and the UAE; every price carries the date it was last read from the store and a link to the product page.${introWhenEn} Pages are rebuilt on every collection run, and the stores are re-read whenever the oldest price we publish is more than six hours old.</p>
<div class="card" style="margin:14px 0"><div style="display:flex;flex-wrap:wrap;gap:10px">
${statCell(nDevices,'موبايل بنتابعهم')}${statCell(nRows,rowsLabel)}${statCell(liveStoreNames.length,storeLabel)}${statCell(`${perM.eg} / ${perM.sa+perM.ae}`,marketLabel)}
</div><p class="note" style="margin:12px 0 0">${readNote}</p></div>
<div class="sec"><h2>تصفح حسب السوق أو الفئة</h2></div>
<div class="chips">${hubLinks.map(([u,t])=>`<a href="${u}">${esc(t)}</a>`).join('')}</div>`;
  const frs=d=>lowest(d).o.state==='fresh'; const top=list.filter(frs).slice(0,24); const drops=list.filter(d=>d.drop&&frs(d)).sort((a,b)=>b.drop.pct-a.drop.pct).slice(0,8);
  const stores=new Set(list.flatMap(d=>d.best.map(o=>o.storeId))).size;
  const nst=[...new Set(list.flatMap(d=>(d.by.eg||[]).filter(o=>o.state==='fresh').map(o=>o.store)))]; const ncs=[...new Set(list.flatMap(d=>d.countries.filter(c=>d.by[c][0].state!=='stale')))];
  const body=`${heroHtml('eg','قارن سعر أي موبايل بين أشهر المتاجر في مصر واعرف أقل سعر متاح الآن.',Object.keys(byBrand),nst.length,'أسعار الموبايلات في <span class="gt">مصر</span> <span style="white-space:nowrap">اليوم - ومقارنة بين المتاجر</span>',homeTs)}${homeIntro}<div class="sec"><h2>${moversH}</h2></div><div class="card"><h3 style="margin:0 0 6px;font-size:16px">أكبر انخفاضات</h3>${mvTable(dropTop,'drop')}<h3 style="margin:18px 0 6px;font-size:16px">أكبر ارتفاعات</h3>${mvTable(riseTop,'rise')}<p class="note" style="margin:12px 0 0">التغيير محسوب من سجل أسعارنا، وبيتحسب بس لما نفس المتجر يكون هو اللي قرأناه في القراءتين، والفرق 1% أو أكتر. مقارنة بأسعار مختلفة من متاجر مختلفة مش تغيير سعر.</p></div><div class="sec"><h2>الماركات</h2></div><div class="brands">${Object.keys(byBrand).map(k=>`<a href="${brandSlug(BRANDS[k])}" style="--c:${bcol(k)}"><span>${esc(BRANDS[k].ar)}</span></a>`).join('')}</div>${drops.length?`<div class="sec"><h2>أسعار انخفضت</h2><a href="/${slugAr('تخفيضات أسعار الموبايلات')}/">الكل</a></div><div class="grid">${drops.map(cardV2).join('')}</div>`:''}<div class="sec"><h2>الأكثر بحثا</h2><span class="note" id="hrs"></span></div>${hgGrid('eg')}${compareTool('eg',1)}${(globalThis.__cmpPages||[]).length?`<div class="sec"><h2>مقارنات شائعة</h2><a href="${globalThis.__cmpHub}">كل المقارنات</a></div><div class="chips">${(globalThis.__cmpPages||[]).slice(0,8).map(x=>`<a href="${x.u}">${esc(x.t)}</a>`).join('')}</div>`:''}<div class="sec"><h2>أدلة الشراء</h2></div><div class="chips">${contentLinks.filter(x=>!x.hide).map(x=>`<a href="${x.u}">${esc(x.t)}</a>`).join('')}</div><div class="sec"><h2>المتاجر التي نتابعها</h2></div><div class="sts">${nst.map(s=>`<span>${esc(s)}</span>`).join('')}</div><p class="note" id="twob">متجر 2B مش مقروء دلوقتي، فمش بنقارن بيه. هنرجعه أول ما نقرأ سعره الحقيقي من صفحة المتجر.</p><div class="trust"><div><b>أسعار من المتاجر مباشرة</b>كل سعر ليه رابط لصفحة المنتج في المتجر نفسه.</div><div><b>تحديث مستمر</b>تحديث تلقائي ومراقبة لتغييرات الأسعار في المتاجر المعتمدة.</div><div><b>بدون تقييمات مدفوعة</b>الترتيب حسب البحث على جوجل، مش حسب الإعلانات.</div><div><b>مقارنة شاملة</b>قارن مصر والسعودية والإمارات من صفحة واحدة.</div></div>`;
  const ld=[{'@context':'https://schema.org','@type':'WebSite',name:SITE,url:BASE+'/',inLanguage:'ar',potentialAction:{'@type':'SearchAction',target:BASE+'/?q={q}','query-input':'required name=q'}},{'@context':'https://schema.org','@type':'Organization',name:'معلوماتي',url:'https://www.maelumatii.com/',sameAs:['https://www.maelumatii.com/','https://jobs.maelumatii.com/','https://tools.maelumatii.com/','https://qahwa.maelumatii.com/','https://www.mawaqitak.tech/',BASE+'/']},{'@context':'https://schema.org','@type':'ItemList',name:'موبايلات بأسعار محدثة في مصر',numberOfItems:top.length,itemListElement:top.map((d,i)=>({'@type':'ListItem',position:i+1,url:urlOf(d.url),name:devName(d)}))}];
  write('/',layout({title:`أسعار الموبايلات في مصر اليوم: مقارنة بين المتاجر | ${SITE}`,desc:`أسعار الموبايلات في مصر محدثة أوتوماتيك: قارن سعر ايفون وسامسونج وشاومي بين المتاجر في مصر، واعرف أقل سعر.`,canonical:BASE+'/',body,ld,js:GEOJS+HEROJS+CMPJS,cc:'eg',alts:ALTS}));
  urls.push({u:'/',p:1.0});
}
// ---------- search index, sitemap, robots, headers ----------
const sidx=list.map(d=>{const {c,o}=lowest(d); const pr={}; for(const x of d.countries){const ox=d.by[x][0]; pr[x]=`${fmt(ox.price)} ${CUR[x].sym}`;} return {t:devName(d),u:d.url,p:`${fmt(o.price)} ${CUR[c].sym}`,cs:d.countries,pr,k:(arClean(devName(d)).toLowerCase()+' '+d.model.nameEn.toLowerCase()+' '+d.storage+' '+BRANDS[d.model.brand].en.toLowerCase()+' '+BRANDS[d.model.brand].ar+' سعر').replace(/\s+/g,' ')};});
for(const d of NO_PRICE) sidx.push({t:devName(d),u:d.url,k:(arClean(devName(d)).toLowerCase()+' '+d.model.nameEn.toLowerCase()+' '+d.storage+' '+BRANDS[d.model.brand].en.toLowerCase()+' '+BRANDS[d.model.brand].ar+' سعر').replace(/\s+/g,' ')});
fs.writeFileSync(path.join(OUT,'search-index.json'),JSON.stringify(sidx));
{
  const dropsFeed = list.filter(d => d.drop).sort((a, b) => b.drop.pct - a.drop.pct).slice(0, 20).map(d => ({
    name: devName(d).replace(/ايفون/g, 'آيفون'),
    pct: d.drop.pct,
    prev: fmt(d.drop.prev),
    cur: fmt(d.drop.cur),
    sym: CUR[d.drop.c].sym,
    country: CUR[d.drop.c].name,
    url: urlOf(d.url) + (d.drop.c !== 'eg' ? '?c=' + d.drop.c : ''),
  }));
  fs.writeFileSync(path.join(OUT, 'drops.json'), JSON.stringify({ updatedAt: fetchedAt, drops: dropsFeed }, null, 1));
  const xEsc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const rssEntries = [];
  for (const dr of dropsFeed) {
    rssEntries.push({
      title: `تخفيض ${dr.pct}%: ${dr.name} في ${dr.country} (${dr.cur} ${dr.sym})`,
      link: dr.url,
      desc: `انخفض سعر ${dr.name} في ${dr.country} من ${dr.prev} إلى ${dr.cur} ${dr.sym} (تخفيض ${dr.pct}%).`,
      pubDate: new Date(fetchedAt).toUTCString(),
    });
  }
  for (const d of list.filter(x => isToday(lowest(x).o)).slice(0, 20)) {
    const { c, o } = lowest(d);
    rssEntries.push({
      title: `سعر ${devName(d).replace(/ايفون/g, 'آيفون')} اليوم: ${fmt(o.price)} ${CUR[c].sym} (${CUR[c].name})`,
      link: urlOf(d.url),
      desc: `أقل سعر مسجل اليوم لـ${devName(d)} في ${CUR[c].name} هو ${fmt(o.price)} ${CUR[c].sym} من ${sName(o)}.`,
      pubDate: new Date(o.fetchedAt || fetchedAt).toUTCString(),
    });
  }
  fs.writeFileSync(path.join(OUT, 'feed.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n<channel>\n<title>${xEsc(SITE)} — أحدث أسعار وتخفيضات الموبايلات في مصر والخليج</title>\n<link>${BASE}/</link>\n<atom:link href="${BASE}/feed.xml" rel="self" type="application/rss+xml"/>\n<description>متابعة يومية لأحدث أسعار الموبايلات وأكبر تخفيضات المتاجر في مصر والسعودية والإمارات.</description>\n<language>ar</language>\n<lastBuildDate>${new Date(fetchedAt).toUTCString()}</lastBuildDate>\n${rssEntries.map(it => `<item><title>${xEsc(it.title)}</title><link>${xEsc(it.link)}</link><guid isPermaLink="true">${xEsc(it.link)}</guid><pubDate>${it.pubDate}</pubDate><description>${xEsc(it.desc)}</description></item>`).join('\n')}\n</channel>\n</rss>\n`);
}
{ const t=x=>x?String(x).slice(0,90):undefined; const cdat=list.map(d=>{const s=sp_of(d); const p={}; for(const c of d.countries){const o=d.by[c][0]; p[c]={v:Math.round(o.price),l:`${fmt(o.price)} ${CUR[c].sym}`,d:dlbl(o),f:o.state==='fresh'};} return {k:d.key,n:devName(d).replace(/ايفون/g,'آيفون'),u:d.url,im:d.image||'',b:BRANDS[d.model.brand].ar,st:stLabel(d.storage),sto:d.storage,ram:nRam(d,s)||0,n5:d.net5g?1:0,mah:nMah(s.battery)||0,p,s:{screen:nIn(s.screen)?nIn(s.screen)+' بوصة':undefined,chip:t(s.chip),camera:t(s.camera),front:t(s.front),battery:nMah(s.battery)?nMah(s.battery).toLocaleString('en-US')+' مللي أمبير':undefined,charging:t(s.charging),os:t(s.os),weight:nG(s.weight)?nG(s.weight)+' جرام':undefined}};}); fs.writeFileSync(path.join(OUT,'compare-data.json'),JSON.stringify(cdat)); }
// ---------- a page that disappears ----------
// Two classes of URL behave differently when the build stops writing them.
//   Fixed: a device page, a brand hub, a static page. If one of these goes, a reader and Google both
//   had something and now do not. The build refuses to publish.
//   Generated: a comparison page, a list or band page. These are permutations of today's inventory;
//   when the pair or the band stops qualifying the page should retire. Forcing a retired-pages entry
//   after every merge would turn this guard into noise. They are logged and the deploy continues.
// The log is data/page-churn.jsonl, one JSON object per event, read by the review loop: a bad week is
// a comparison or list class collapsing toward zero, which is a collector failing rather than pages
// retiring. A retired URL that carried Search Console impressions should be added to
// data/retired-pages.json explicitly rather than dropped.
{ const now=new Set([...WRITTEN]);
  const lost=[...PREV_URLS].filter(u=>!now.has(u)&&!RETIRED.has(u)).sort();
  const cls=u=>/^سعر-موبايلات-/.test(u)?'brand'
    :/^سعر-/.test(u)?'device'
    :/^الفرق-بين-/.test(u)?'comparison'
    :/^(افضل|ارخص|مقارنه|اقل|الاكثر|تخفيضات)/.test(u)?'list'
    :'other';
  const why=u=>{
    const k=cls(u);
    if(k==='brand') return 'brand hub: no device with a readable price left for that brand';
    if(k==='device'){
      const name=u.replace(/^سعر-/,'').replace(/-/g,' ');
      const m=parseModel(name), st=parseStorage(name);
      if(!m||!st) return 'name: the URL does not parse back to a model, so nothing could seed the page';
      if(NO_PRICE.some(d=>d.key===`${m.key}-${st}`)) return 'price: no readable offer in any market, and the no-price page was not built either';
      return 'lookup: the device is neither priced nor in the no-price set (no dp title, no data/titles.json entry)';
    }
    if(k==='comparison') return 'comparison: the pair no longer has two priced devices, or the page fell under the thin threshold';
    if(k==='list') return 'list: the band or category it was built from came back empty';
    return 'other: no page was written for this URL';
  };
  const generated=lost.filter(u=>['comparison','list'].includes(cls(u)));
  const fixed=lost.filter(u=>!['comparison','list'].includes(cls(u)));
  if(generated.length){
    const at=new Date().toISOString();
    fs.appendFileSync('data/page-churn.jsonl',generated.map(u=>JSON.stringify({at,url:'/'+u+'/',class:cls(u),reason:why(u)})).join('\n')+'\n');
    console.warn('\nRetired without failing the build: '+generated.length+' generated page(s). Logged to data/page-churn.jsonl.');
    for(const u of generated) console.warn('  /'+u+'/  ->  '+why(u));
  }
  if(fixed.length){
    console.error('\nBuild refused: '+fixed.length+' page(s) in the previous sitemap are missing from this build.');
    for(const u of fixed) console.error('  /'+u+'/  ->  '+why(u));
    console.error('Fix the cause, or add the slug to data/retired-pages.json if the page is meant to go.');
    process.exit(1);
  } }
fs.writeFileSync(path.join(OUT,'sitemap.xml'),`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(x=>`<url><loc>${urlOf(x.u)}</loc><lastmod>${x.lm&&x.lm!=='Invalid Date'&&/^\d{4}/.test(x.lm)?x.lm:new Date(fetchedAt).toISOString().slice(0,10)}</lastmod><priority>${x.p}</priority></url>`).join('')}</urlset>`);
fs.writeFileSync(path.join(OUT,'robots.txt'),`User-agent: *\nAllow: /\nSitemap: ${BASE}/sitemap.xml\n`);
fs.writeFileSync(path.join(OUT,'llms.txt'),`# ${SITE} (${BASE}/)\n\n> Phone prices, price history, specs and side-by-side comparisons across Egypt (EGP), Saudi Arabia (SAR) and UAE (AED), updated automatically from store product pages with explicit collection dates.\n\n## Main sections\n- [Egypt mobile prices](${BASE}/)\n- [Saudi mobile prices](${BASE}${countryUrl('sa')})\n- [UAE mobile prices](${BASE}${countryUrl('ae')})\n- [Phone Finder](${BASE}${FIND_URL})\n- [Installment calculator](${BASE}${CALC_URL})\n- [Gaming & PUBG phones](${BASE}/${slugAr('أفضل موبايلات للالعاب ببجي')}/)\n- [Camera phones](${BASE}/${slugAr('أفضل موبايلات للكاميرا والتصوير')}/)\n- [Methodology & sources](${BASE}/${slugAr('طريقة جمع الأسعار')}/)\n`);
if(fs.existsSync('assets/fonts')) fs.cpSync('assets/fonts',path.join(OUT,'fonts'),{recursive:true});
if(fs.existsSync('favicon.ico')) fs.copyFileSync('favicon.ico',path.join(OUT,'favicon.ico'));
if(fs.existsSync('og-image.png')) fs.copyFileSync('og-image.png',path.join(OUT,'og-image.png'));
// HTML is no-store on purpose. Pages change every few hours, and on 15 Dec a reader was served a
// cached 28 November copy that still carried a retired store's price. A page must never be stored
// by us, by an intermediary, or by a browser, so a retired store cannot appear on a live page.
// The two rules below are more specific and keep their own values: the search index stays at an
// hour and the fonts stay immutable for a year, since neither can carry a price.
fs.writeFileSync(path.join(OUT,'_headers'),`/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: SAMEORIGIN\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n  Strict-Transport-Security: max-age=15552000\n  Cache-Control: no-store\n/search-index.json\n  ! Cache-Control\n  Cache-Control: public, max-age=3600\n/fonts/*\n  ! Cache-Control\n  Cache-Control: public, max-age=31536000, immutable\n/*.png\n  ! Cache-Control\n  Cache-Control: public, max-age=86400\n/*.ico\n  ! Cache-Control\n  Cache-Control: public, max-age=86400\n`);
fs.writeFileSync(path.join(OUT,'ads.txt'),'google.com, pub-1982414703735990, DIRECT, f08c47fec0942fa0\n');
fs.writeFileSync(path.join(OUT,'e4a9f2c8b1d047e6a3c58f12d9e7b401.txt'),'e4a9f2c8b1d047e6a3c58f12d9e7b401\n');
fs.writeFileSync(path.join(OUT,'manifest.json'),JSON.stringify({name:'معلوماتي موبايلات',short_name:'موبايلات',description:'أسعار ومواصفات الموبايلات في مصر والسعودية والإمارات',start_url:'/',display:'standalone',dir:'rtl',lang:'ar',background_color:'#f4f6fb',theme_color:'#1d4ed8',icons:[{src:'/og-image.png',sizes:'1200x630',type:'image/png'},{src:'/favicon.ico',sizes:'any',type:'image/x-icon'}]},null,2));
fs.writeFileSync(path.join(OUT,'sw.js'),`const C='mob-v1';self.addEventListener('install',e=>self.skipWaiting());self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;e.respondWith(fetch(e.request).then(r=>{if(r.ok){const cl=r.clone();caches.open(C).then(c=>c.put(e.request,cl));}return r;}).catch(()=>caches.match(e.request)));});`);
// 2B was the only store for these devices, so their pages no longer exist. A URL that may already be
// indexed should not become a dead end: 301 each one to its brand hub (owner decision, 7 Dec 2026).
const GONE_2B=[
  ['/سعر-انفنكس-جي-تي-50-برو-256-جيجا/', brandSlug(BRANDS.infinix)],
  ['/سعر-انفنكس-جي-تي-50-برو-512-جيجا/', brandSlug(BRANDS.infinix)],
  ['/سعر-سامسونج-s26-الترا-1-تيرا/', brandSlug(BRANDS.samsung)],
  ['/سعر-سامسونج-زد-فولد-8-256-جيجا/', brandSlug(BRANDS.samsung)],
  ['/سعر-سامسونج-زد-فولد-8-512-جيجا/', brandSlug(BRANDS.samsung)],
  ['/سعر-سامسونج-زد-فولد-8-الترا-1-تيرا/', brandSlug(BRANDS.samsung)],
  ['/سعر-سامسونج-زد-فولد-8-الترا-256-جيجا/', brandSlug(BRANDS.samsung)],
  ['/سعر-هونر-magic-8-برو-1-تيرا/', brandSlug(BRANDS.honor)],
  ['/سعر-هونر-magic-8-برو-512-جيجا/', brandSlug(BRANDS.honor)],
  ['/الفرق-بين-فيفو-v80-و-فيفو-x300-الترا/', brandSlug(BRANDS.vivo)],
];
// A redirect for a page this build just wrote is a lie to a crawler: the sitemap advertises the URL and the
// host answers 301 to somewhere else (20 Dec 2026: three Samsung Z Fold 8 pages came back and the hand-kept
// list kept redirecting them). The list is filtered by what the build actually wrote, so it cannot happen
// again with a different slug, and the build refuses to publish a sitemap that redirects.
const goneSlug=x=>decodeURIComponent(x).replace(/^\/|\/$/g,'');
const GONE_KEPT=GONE_2B.filter(([from])=>!WRITTEN.has(goneSlug(from)));
const GONE_DROPPED=GONE_2B.filter(([from])=>WRITTEN.has(goneSlug(from)));
if(GONE_DROPPED.length) console.log('redirects dropped for pages this build generated: '+GONE_DROPPED.map(([f])=>goneSlug(f)).join(' · '));
{ const src=new Set(GONE_KEPT.map(([from])=>goneSlug(from)));
  const bad=urls.filter(x=>src.has(goneSlug(x.u))).map(x=>x.u);
  const missing=urls.filter(x=>!WRITTEN.has(goneSlug(x.u))).map(x=>x.u);
  if(bad.length||missing.length){
    console.error('\nBuild refused: the sitemap does not describe the built site.');
    if(bad.length){ console.error('  '+bad.length+' URL(s) listed in the sitemap are also redirect sources:'); for(const u of bad) console.error('    '+u); }
    if(missing.length){ console.error('  '+missing.length+' URL(s) listed in the sitemap have no page in this build:'); for(const u of missing) console.error('    '+u); }
    process.exit(1);
  } }
const GONE_RULES=GONE_KEPT.map(([from,to])=>`${encodeURI(from)} ${encodeURI(to)} 301`).join('\n');
fs.writeFileSync(path.join(OUT,'_redirects'),`https://mobiles-maelumatii.pages.dev/* https://mobiles.maelumatii.com/:splat 301!\n${GONE_RULES}\n`);
fs.writeFileSync(path.join(OUT,'bot.html'),`<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>MaelumatiiBot</title><body style="font-family:sans-serif;max-width:600px;margin:40px auto"><h1>MaelumatiiBot</h1><p>زاحف أسعار موبايلات بيقرأ صفحات المنتجات العامة بس، بيحترم robots.txt وبيسيب فاصل 3 ثواني على الأقل بين الطلبات لكل موقع، وبيتشغل كام مرة في اليوم بالكتير.</p></body></html>`);
// Hard failure. The count was zero on the build that added the translations, the attribute pass and the
// orthography assertion, so any number here is a regression rather than a work list.
{
  const byPage=new Map(); for(const h of EGY_HITS) byPage.set(h.page,(byPage.get(h.page)||0)+1);
  const byMark={}; for(const h of EGY_HITS) byMark[h.name]=(byMark[h.name]||0)+1;
  const uniq=[...new Set(EGY_HITS.map(h=>h.snippet))];
  console.log(`gulf dialect (hard failure): ${EGY_HITS.length} Egyptian marker hit(s) on ${byPage.size} of ${EGY_PAGES.size} gulfified page(s), ${uniq.length} distinct string(s)`);
  const byWhere={}; for(const h of EGY_HITS){ const k=h.where==='text'?'text':h.where==='ld+json'?'ld+json':'attributes'; byWhere[k]=(byWhere[k]||0)+1; }
  console.log('  by surface: text '+(byWhere.text||0)+' · attributes '+(byWhere.attributes||0)+' · ld+json '+(byWhere['ld+json']||0));
  console.log('  by marker: '+Object.entries(byMark).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`${k} ${v}`).join(' · '));
  for(const u of uniq.slice(0,10)) console.log('  · '+u);
  if(uniq.length>10) console.log(`  ... and ${uniq.length-10} more distinct strings`);
  const hPages=new Set(HAMZA_HITS.map(h=>h.page));
  console.log(`iphone name (hard failure): ${HAMZA_HITS.length} bare «ايفون» in visible text or displayed attributes on ${hPages.size} page(s)`);
  for(const h of HAMZA_HITS.slice(0,10)) console.log(`  · ${h.where}: ${h.snippet}`);
  console.log(`ld+json (hard failure): ${LD_BAD.length} block(s) that stop parsing as JSON after the Gulf pair table on gulfified pages`);
  for(const b of LD_BAD.slice(0,5)) console.log(`  · ${b.page}: ${b.error}`);
  if(EGY_HITS.length||HAMZA_HITS.length||LD_BAD.length){
    console.error(`Build refused: ${EGY_HITS.length} Egyptian marker hit(s) on gulfified pages, ${HAMZA_HITS.length} bare «ايفون» in visible text or displayed attributes, ${LD_BAD.length} unparseable ld+json block(s).`);
    console.error('  A Gulf page that reads Egyptian, or a name without its hamza, is not publishable: fix the string or add it to the GULF table.');
    process.exit(1);
  }
}
const summary={devices:list.length,noPriceDevices:NO_PRICE.length,pages:urls.length,brands:Object.keys(byBrand).length,skippedOffers:skipped,offers:offers.length,byCountry:{},byStore:{}};
for(const c of ['eg','sa','ae','kw']){ const s=covStats(c); if(!s.n) continue; console.log(`h1 ${c}: ${s.thin?'بدون اليوم':'مع اليوم'} (${s.fr}/${s.n} بأسعار اليوم، ${s.stores} متجر)`); }
console.log(`strip: ${STRIP_PAGES} product pages show at least one recorded (not today's) price, ${STRIP_OLD} country blocks. The static page always carries the recorded wording; the script upgrades a block to أقل سعر / اليوم only when its row was collected on the reader's Cairo day.`);
console.log(`hub: ${HUB_CELLS} hub price cells tagged (مسجل) because the row was not collected today`);
for(const d of list){ for(const o of d.best){ summary.byCountry[o.country]=(summary.byCountry[o.country]||0)+1; summary.byStore[o.storeId+'_'+o.country]=(summary.byStore[o.storeId+'_'+o.country]||0)+1; } }
fs.writeFileSync('data/summary.json',JSON.stringify(summary,null,1));
console.log(JSON.stringify(summary,null,1)); console.log(list.slice(0,10).map(d=>devName(d)+' '+d.demand.toFixed(0)+' '+d.countries).join('\n'));
