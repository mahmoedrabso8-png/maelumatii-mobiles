import fs from 'fs';
import { politeGet, BOT_UA } from './lib/http.mjs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const pexec=promisify(execFile);
const unesc=s=>s.replace(/&quot;/g,'"').replace(/&amp;/g,'&').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>');
const num=s=>parseFloat(String(s).replace(/,/g,''));
const offers=[]; const report={stores:{}};
// Brand facets that answered 404 on page 1 twice. A brand leaving a retailer is a normal event, so it
// must not stop the pass: that brand is skipped and everything else publishes. What it must not do is
// vanish quietly - the entry keeps the first pass it was seen and how many passes it has repeated, so a
// first occurrence reads as news and a fifth reads as a decision that is waiting. The file travels with
// the data and gate.mjs prints it in the run verdict (Main, 31 Dec 2026).
const GAPS_FILE='data/facet-gaps.json';
const stamp=iso=>String(iso||'').replace('T',' ').replace(/\.\d+Z$/,'Z');
const loadGaps=()=>{ try{ return JSON.parse(fs.readFileSync(GAPS_FILE,'utf8'))||{}; }catch{ return {}; } };
const saveGaps=g=>{ try{ fs.mkdirSync('data',{recursive:true}); fs.writeFileSync(GAPS_FILE,JSON.stringify(g,null,1)+'\n'); }catch(e){ console.log(`facet gaps: could not write ${GAPS_FILE} (${e.code||e.message}) - the pass itself is unaffected`); } };
const stat=(k,o)=>report.stores[k]=Object.assign(report.stores[k]||{pages:0,ok:0,offers:0,errors:[]},o);
const CAP = +process.env.CAP_PAGES || 1;

// oneplus, google and motorola were removed on 31 Dec 2026, checked rather than assumed: Jumia Egypt's
// /mobile-phones/ facet for each answers 404 with its own "No results found!" page, and the brand pages
// that do exist carry no handsets - /motorola/ is corded and cordless landlines, radio batteries and
// antennas, /one-plus/ is four replacement batteries and a charger, /google/ is Fitbit and Chromecast.
// Searching handset names (moto g85, moto g56, oneplus 13, oneplus 15, edge 60) returns only Generic
// and Armor accessories, and 2,333 collected Jumia offers contain not one row for the three brands.
// Put any of them back here, or in JUMIA_BRANDS, if Jumia starts selling their phones.
const JBRANDS=(process.env.JUMIA_BRANDS||'apple,samsung,xiaomi,oppo,realme,infinix,honor,vivo,tecno,itel,nokia,huawei,nothing').split(',').map(s=>s.trim()).filter(Boolean);
const JBP=+process.env.JUMIA_BRAND_PAGES||8;
// Two ceilings, not one. The main phones category and a brand facet are different listings with
// different lengths, so they get different numbers: the main category stays at 16 and the brand
// facets go to 20. Samsung Egypt declares 17 pages of its facet, and the shared ceiling of 16
// silently dropped page 17 - the page that carries Galaxy A15 256GB, which we have never priced.
// Raised 16 -> 20 on 28 Dec 2026 for that reason; the main category ceiling was not touched.
const JBP_MAX=+process.env.JUMIA_MAX_PAGES||16;
const JBRAND_MAX=+process.env.JUMIA_BRAND_MAX_PAGES||20;
const BRAND_CAP={value:JBRAND_MAX,previous:16,changedAt:'2026-12-28T08:58:00Z',reason:'Samsung Egypt declares 17 brand pages; the old shared ceiling of 16 dropped page 17, which carries Galaxy A15 256GB'};
function jumiaCards(text, st){
  const out=[];
  for(const a of text.split('<article class="prd').slice(1)){
    const name=(a.match(/data-ga4-item_name="([^"]*)"/)||[])[1]; const brand=(a.match(/data-ga4-item_brand="([^"]*)"/)||[])[1]||'';
    const href=(a.match(/<a href="([^"]+)"[^>]*class="core"/)||[])[1]; const pr=(a.match(/EGP\s*([0-9][0-9,]*(?:\.[0-9]+)?)/)||[])[1];
    const old=(a.match(/EGP\s*[0-9][0-9,.]*[^]*?EGP\s*([0-9][0-9,]*(?:\.[0-9]+)?)/)||[])[1];
    const img=(a.match(/data-src="(https:[^"]+)"/)||[])[1];
    if(!name||!href||!pr) continue;
    const sku=(a.match(/data-ga4-item_id="([^"]*)"/)||[])[1]||null;
    // mpg pages are Jumia's multi-seller (marketplace) listings; they are not Jumia's own stock
    const marketplace=/-mpg\d+\.html/i.test(href)||/offers from/i.test(a);
    out.push({store:'Jumia',storeId:'jumia',country:'eg',currency:'EGP',title:`${brand} ${unesc(name)}`.trim(),url:'https://www.jumia.com.eg'+href.split('#')[0],price:num(pr),oldPrice:old?num(old):null,image:img||null,sku,marketplace});
    st.offers++;
  }
  return out;
}
async function jumia(){
  const J0=+process.env.J0||1, J1=+process.env.J1||25;
  let st={pages:0,ok:0,offers:0,marketplace:0,unique:0,errors:[]}; report.stores.jumia_eg=st;
  const local=[];
  const take=t=>{ for(const o of jumiaCards(t,st)) local.push(o); };
  // Jumia answers 404 for the page after a listing's last page. That is the end of the
  // listing, not a broken pass: name it, stop paging that listing, and keep it out of the
  // error count so one short listing cannot refuse the whole pass (same shape as the
  // Amazon tolerance). Any other page error still counts and can still refuse the pass.
  const endOfListing=st.endOfListing=[];
  const end=what=>{ endOfListing.push(what); console.log(`jumia: ${what} -> 404, end of listing (skipped, not an error)`); };
  // A page that refused twice is named here and counted in the run report, so a bad pass is a number
  // in the report rather than a quiet drop in offers.
  // A page that still fails is not a quiet skip. Main, 28 Dec 2026: Samsung page 8 answered 403 twice,
  // forty offers vanished, and the pass stayed green while the CAPPED line stayed silent - so "17 read
  // of 18 declared" read as a ceiling working rather than a page missing. Two short retries absorb a
  // transient refusal; what survives them is named loudly and fails the run.
  const skippedPages=st.skippedPages=[];
  const pageFailures=st.pageFailures=[];
  let pageFailed=false;
  const PAGE_ATTEMPTS=+process.env.PAGE_ATTEMPTS||3;
  const PAGE_BACKOFF_MS=(process.env.PAGE_BACKOFF_MS||'4000,10000').split(',').map(Number);
  const skip=(what,why,rowsEstimate)=>{
    pageFailed=true;
    pageFailures.push({page:what,status:String(why),rows_estimate:rowsEstimate==null?null:rowsEstimate});
    skippedPages.push(`${what.replace(/ /g,'')}:${why}`);
    console.log(`MISSING PAGE: jumia ${what} -> ${why} after ${PAGE_ATTEMPTS} attempts, about ${rowsEstimate==null?'unknown':rowsEstimate} offers lost - this pass is not green`);
  };

  // A 404 on page 1 of a brand facet is not the end of a listing. Page 1 exists for any brand still on
  // sale, so a 404 there means the facet answered 404 for a moment, the brand left the store, or the URL
  // is wrong. It gets ONE retry, and if it still 404s the brand is skipped for that pass and named.
  // It does NOT fail the pass (Main, 31 Dec 2026): a brand leaving a retailer is a normal event, and a
  // site whose Egyptian prices freeze because one brand left one store is worse than a brand missing
  // from one pass. What it must not do is stay silent, for two reasons: the absence counter is keyed on
  // the collection timestamp, so a quiet 404 is two passes away from costing a device its index status
  // for an upstream hiccup; and a brand that has been gone for five passes is a decision, not an event.
  // A 404 on a later page stays end-of-listing, because a listing that got shorter looks exactly like
  // that and is normal.
  const FACET_404_RETRY_MS=+process.env.FACET_404_RETRY_MS||6000;
  const gaps=loadGaps();
  const facetGaps=st.facetGaps=[];
  const facetGone=(b,why)=>{
    const key=`jumia:${b}`, now=new Date().toISOString(), prev=gaps[key];
    const passes=((prev&&prev.passes)||0)+1, firstSeenAt=(prev&&prev.firstSeenAt)||now;
    gaps[key]={store:'jumia',brand:b,firstSeenAt,lastSeenAt:now,passes,status:why};
    facetGaps.push({brand:b,passes,firstSeenAt,lastSeenAt:now,status:why});
    const label=passes===1?`first pass, ${stamp(now)}`:`repeat ${passes}, first ${stamp(firstSeenAt)}, last ${stamp(now)}`;
    console.log(`MISSING PAGE: jumia ${b} facet page 1 -> ${why} (${label}) - brand skipped for this pass, everything else publishes; a 404 on a later page is end-of-listing and stays quiet`);
  };
  const getPage=async(url,label)=>{
    for(let a=1;a<=PAGE_ATTEMPTS;a++){
      const r=await politeGet(url,{delay:3000,lang:'en'});
      if(r.ok||r.status===404) return r;
      if(a===PAGE_ATTEMPTS) return r;
      const w=PAGE_BACKOFF_MS[Math.min(a-1,PAGE_BACKOFF_MS.length-1)];
      RETRIES.n++;
      console.log(`jumia: ${label} -> ${r.status||r.skipped||r.error}, retry ${a}/${PAGE_ATTEMPTS-1} in ${Math.round(w/1000)}s`);
      await sleepMs(w);
    }
  };
  // How many pages a listing actually has is the listing's own number, not a constant we set and forget.
  // Samsung's facet ran to page 16 while the collector stopped at 8, and the unread half carried a Jumia
  // price for five devices we already publish (27 Dec 2026). The cap is now what the page says, up to a
  // hard ceiling, and both numbers are written into the run report every pass: a cut shows up as a number
  // instead of waiting for someone to notice a device missing.
  const lastPage=text=>{
    const m=text.match(/href="[^"]*[?&]page=(\d+)[^"]*"[^>]*aria-label="Last Page"/i)||text.match(/aria-label="Last Page"[^>]*href="[^"]*[?&]page=(\d+)/i);
    if(m) return +m[1];
    const all=[...text.matchAll(/[?&]page=(\d+)/g)].map(x=>+x[1]);
    return all.length?Math.max(...all):null;
  };
  const byBrand=st.byBrand={};
  // The ceiling and the reason it changed travel with every pass, so the number has a reason
  // beside it rather than just being different one day.
  report.jumiaBrandCap=Object.assign({},BRAND_CAP);
  // 1) main phones category
  let mainDeclared=null, mainRead=0;
  const mainLimit=()=>mainDeclared?Math.min(mainDeclared,JBP_MAX):J1;
  for(let p=J0;p<=mainLimit();p++){
    const r=await getPage(`https://www.jumia.com.eg/mobile-phones/?page=${p}`,`main page ${p}`); st.pages++;
    if(r.status===404){ end(`main page ${p}`); break; }
    if(!r.ok){
      skip(`main page ${p}`, r.status||r.skipped||r.error, mainRead?Math.round(local.length/mainRead):null);
      if(st.skippedPages.length>2) break;
      continue;
    }
    st.ok++;
    if(p===J0) mainDeclared=lastPage(r.text);
    if(!r.text.includes('<article class="prd')) break;
    mainRead++;
    take(r.text);
  }
  st.main={declared:mainDeclared,read:mainRead};
  if(mainDeclared&&mainDeclared>JBP_MAX) console.log(`jumia main category: the listing says ${mainDeclared} pages, we read ${mainRead} - CAPPED at ${JBP_MAX}, this needs the owner`);
  else if(mainDeclared&&mainRead<mainDeclared) console.log(`jumia main category: the listing says ${mainDeclared} pages, we read ${mainRead}`);
  // 2) brand facets: the category page omits the marketplace (multi-seller) listings, these carry them
  for(const b of JBRANDS){
    let declared=null, read=0, firstPage404=false;
    const limit=()=>declared?Math.min(declared,JBRAND_MAX):JBP;
    const base=local.length;
    for(let p=1;p<=limit();p++){
      let r=await getPage(`https://www.jumia.com.eg/mobile-phones/${b}/?page=${p}`,`${b} page ${p}`); st.pages++;
      if(r.status===404&&p===1){
        console.log(`jumia: ${b} facet page 1 -> 404, one retry before calling the facet missing`);
        await sleepMs(FACET_404_RETRY_MS);
        r=await getPage(`https://www.jumia.com.eg/mobile-phones/${b}/?page=1`,`${b} page 1 retry`); st.pages++;
        if(r.status===404){ facetGone(b,'404 on page 1 twice'); firstPage404=true; break; }
      }
      if(r.status===404){ end(`${b} page ${p}`); break; }
      if(!r.ok){ skip(`${b} page ${p}`, r.status||r.skipped||r.error, read?Math.round((local.length-base)/read):null); continue; }
      st.ok++;
      if(p===1){
        const key=`jumia:${b}`;
        if(gaps[key]){
          const g=gaps[key];
          console.log(`MISSING PAGE CLEARED: jumia ${b} facet page 1 answered again after ${g.passes} pass(es) (first seen ${stamp(g.firstSeenAt)}) - entry removed`);
          delete gaps[key];
        }
        declared=lastPage(r.text);
      }
      read++;
      const before=local.length; take(r.text);
      if(local.length===before) break;
    }
    byBrand[b]={declared,read};
    if(firstPage404) byBrand[b].firstPage404=true;
    if(declared&&declared>JBRAND_MAX) console.log(`jumia ${b}: the listing says ${declared} pages, we read ${read} - CAPPED at ${JBRAND_MAX} (brand ceiling), this needs the owner`);
    else if(declared&&read<declared) console.log(`jumia ${b}: the listing says ${declared} pages, we read ${read}`);
  }
  // A brand dropped from the list is not a gap any more: prune the entry with a line, so the file keeps
  // saying only what is still being tried instead of holding a permanent name nobody attempts.
  for(const k of Object.keys(gaps)){
    const g=gaps[k];
    if(!g||g.store!=='jumia'||JBRANDS.includes(g.brand)) continue;
    console.log(`facet gaps: jumia/${g.brand} is no longer attempted (removed from the brand list) after ${g.passes} pass(es), first ${stamp(g.firstSeenAt)} - entry pruned`);
    delete gaps[k];
  }
  // The gaps travel with the data so the next pass knows whether this is the first time or the fifth.
  // Written only when there is something to say, so a clean repo does not grow a file that says nothing;
  // the empty write after a recovery is what removes the last entry.
  if(Object.keys(gaps).length||fs.existsSync(GAPS_FILE)) saveGaps(gaps);
  const openGaps=Object.values(gaps).filter(g=>g&&g.store==='jumia');
  if(openGaps.length){
    console.log(`FACET GAPS: ${openGaps.length} brand facet(s) missing from this pass - carried in the summary, not hidden in the log`);
    for(const g of openGaps) console.log(`  jumia/${g.brand}: ${g.passes} consecutive pass(es), first ${stamp(g.firstSeenAt)}, last ${stamp(g.lastSeenAt)} - ${g.status}${g.passes>1?' (a repeat, not news)':' (first pass)'}`);
  }
  // one row per listing url
  const seen=new Set();
  for(const o of local){ if(seen.has(o.url)) continue; seen.add(o.url); offers.push(o); if(o.marketplace) st.marketplace++; }
  st.unique=seen.size;
}

async function raya(){
  let st={pages:0,ok:0,offers:0,errors:[]}; report.stores.raya_eg=st;
  for(const c of ['mobile-apple','mobile-samsung','mobile-xiaomi','mobile-oppo','mobile-realme','mobile-infinix','mobile-honor','mobile-vivo','mobile-itel']){
    const r=await politeGet(`https://www.rayashop.com/ar/${c}`,{delay:3000}); st.pages++;
    if(!r.ok){ st.errors.push(`${c}:${r.status||r.skipped||r.error}`); continue; } st.ok++;
    for(const card of r.text.split(/<article[\s>]/i).slice(1)){
      const body=card.split('</article>')[0];
      const href=(body.match(/href="(\/ar\/[^"]+)"/)||[])[1]; const alt=(body.match(/<img[^>]+alt="([^"]+)"/)||[])[1];
      const txt=body.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
      const pm=txt.match(/([0-9][0-9,]*)\s*ج\s*م/); const img=(body.match(/<img src="([^"]+)"/)||[])[1];
      if(!href||!alt||!pm) continue; if(/pre-booking/.test(href)) continue;
      offers.push({store:'راية شوب',storeId:'raya',country:'eg',currency:'EGP',title:unesc(alt),url:'https://www.rayashop.com'+href,price:num(pm[1]),oldPrice:null,image:img||null});
      st.offers++;
    }
  }
}
const AQ=['iphone 17 pro max','iphone 17 pro','iphone 17','iphone air','iphone 16 pro max','iphone 16 pro','iphone 16','iphone 16e','iphone 15','iphone 15 pro max','iphone 14','iphone 13','samsung galaxy s25 ultra','samsung galaxy s25','samsung galaxy s25 fe','samsung galaxy s24 ultra','samsung galaxy a56','samsung galaxy a36','samsung galaxy a26','samsung galaxy a17','samsung galaxy a16','samsung galaxy z fold7','samsung galaxy z flip7','xiaomi redmi note 14 pro','xiaomi redmi note 14','xiaomi redmi note 13','xiaomi poco x7 pro','xiaomi poco f7','oppo reno 14','oppo a5','realme 14 pro','realme c75','realme 15 pro','infinix hot 60','infinix note 50','honor 400','honor x9d','vivo v60','oneplus 13','google pixel 10 pro'];
// One retry per page on a transport error or a 5xx, same polite delay. robots skips and 4xx are not retried.
const RETRIES={n:0};
// A 403 (or any non-404 page refusal) is retried once after a longer pause instead of ending the
// facet. One blocked page should cost one page: before this, a 403 on samsung page 1 abandoned the
// whole Samsung facet and Egypt lost 26 pages of device coverage from three refusals.
// ---- Amazon transport: curl, Amazon only -----------------------------------
// Amazon answers node's fetch (undici) with a 503 block page - from the GitHub runner and from a
// plain sandbox alike - while the identical request through curl is served normally: same
// User-Agent, same Accept-Language, same spacing. So the block is the HTTP client, not our
// address and not our User-Agent. Amazon alone therefore goes out through curl; jumia, raya,
// twob and xcite keep politeGet. Nothing else about the Amazon pass changes: same User-Agent,
// the robots.txt check still runs (read over the same transport, because reading it through
// fetch would be blocked too), same 3.5s spacing per host, same single retry on 5xx, same
// write guard and tolerance. If curl is missing or cannot be spawned the pass fails loudly:
// it must never fall back to fetch and look like an ordinary page refusal.
const AMZ_DELAY=+process.env.AMZ_DELAY||3500;
const amzLastHit=new Map(), amzRobotsCache=new Map();
const sleepMs=ms=>new Promise(r=>setTimeout(r,ms));
async function amzExec(url,{lang='ar',timeout=30000}={}){
  try{
    const {stdout}=await pexec('curl',['-sS','-m',String(Math.round(timeout/1000)),'-A',BOT_UA,
      '-H',`Accept-Language: ${lang}`,'-H','Accept: text/html,application/xhtml+xml',
      '-L','--compressed','-w','\n%{http_code}',url],{maxBuffer:64*1024*1024,timeout:timeout+15000});
    const i=stdout.lastIndexOf('\n'); const code=+stdout.slice(i+1);
    return {code:Number.isFinite(code)?code:0,text:stdout.slice(0,i)};
  }catch(e){
    if(e&&(e.code==='ENOENT'||e.code===127)){
      console.log('::error title=Amazon transport missing::curl is not installed here, so the Amazon pass never ran. This is not a page refusal - install curl or restore the transport.');
      process.exit(2);
    }
    return {code:0,text:'',error:`curl:${String((e&&(e.code||e.message))||e).slice(0,60)}`};
  }
}
function parseRobotsTxt(txt){
  const groups=[]; let cur=null;
  for(const raw of txt.split(/\r?\n/)){
    const line=raw.replace(/#.*/,'').trim(); if(!line) continue;
    const i=line.indexOf(':'); if(i<0) continue;
    const k=line.slice(0,i).trim().toLowerCase(), v=line.slice(i+1).trim();
    if(k==='user-agent'){ if(!cur||cur.rules.length){cur={agents:[],rules:[]};groups.push(cur);} cur.agents.push(v.toLowerCase()); }
    else if((k==='disallow'||k==='allow')&&cur){ cur.rules.push([k,v]); }
  }
  const mine=groups.find(g=>g.agents.some(a=>a!=='*'&&a.length>2&&'maelumatiibot'.includes(a)))||groups.find(g=>g.agents.includes('*'));
  return mine?mine.rules.filter(([k,v])=>v):[];
}
async function amzRobots(host){
  const r=await amzExec(`https://${host}/robots.txt`,{lang:'en'});
  if(r.code!==200||/<html/i.test(r.text||'')){ console.log(`amazon robots: ${host} robots.txt unreadable (HTTP ${r.code||r.error}) - rules unknown, proceeding on the published /s allow`); return []; }
  const rules=parseRobotsTxt(r.text);
  const path='/s?k=x';
  const blocked=rules.some(([k,v])=>k==='disallow'&&new RegExp('^'+v.replace(/[.+?^${}()|[\]\\]/g,'\\$&').replace(/\*/g,'.*')).test(path));
  console.log(`amazon robots (curl, ${host}): ${rules.length} disallow rules read; /s ${blocked?'DISALLOWED':'allowed'}`);
  return rules;
}
async function amzCurl(url,{delay=AMZ_DELAY,lang='ar',timeout=30000}={}){
  const host=new URL(url).host;
  if(!amzRobotsCache.has(host)) amzRobotsCache.set(host,await amzRobots(host));
  const path=new URL(url).pathname+new URL(url).search;
  for(const [k,v] of amzRobotsCache.get(host)){
    if(k!=='disallow') continue;
    if(new RegExp('^'+v.replace(/[.+?^${}()|[\]\\]/g,'\\$&').replace(/\*/g,'.*')).test(path)) return {ok:false,status:0,skipped:'robots',text:''};
  }
  const wait=(amzLastHit.get(host)||0)+delay-Date.now(); if(wait>0) await sleepMs(wait);
  amzLastHit.set(host,Date.now());
  const r=await amzExec(url,{lang,timeout});
  if(!r.code) return {ok:false,status:0,error:r.error||'curl:no-status',text:r.text||''};
  return {ok:r.code>=200&&r.code<300,status:r.code,text:r.text};
}
async function amzGetRetry(url,opts){
  let r=await amzCurl(url,opts);
  if(!r.ok&&!r.skipped&&(r.status===0||r.status>=500)){ RETRIES.n++; console.log(`retry: ${url.slice(0,90)} (${r.status||r.error})`); r=await amzCurl(url,opts); }
  return r;
}
async function amazon(cc,host,cur){
  const key='amazon_'+cc; let st={pages:0,ok:0,offers:0,skipped:{unknown:0,blocked:0},errors:[]}; report.stores[key]=st; const seen=new Set();
  const PART=process.env.AQ_PART?+process.env.AQ_PART:null; for(const q of AQ.filter((_,i)=>PART===null||i%3===PART)){
    const r=await amzGetRetry(`https://www.${host}/s?k=${encodeURIComponent(q)}`,{delay:AMZ_DELAY,lang:'ar'}); st.pages++;
    if(!r.ok){ st.errors.push(`${q}:${r.status||r.skipped||r.error}`); if(st.errors.length>4) break; continue; } st.ok++;
    const parts=r.text.split(/<div[^>]+data-asin="(B[0-9A-Z]{9})"/);
    // A block/captcha page answers 200 with no result cards. Count it as a page with no
    // product data so the write guard refuses the pass instead of committing an empty set.
    if(/validateCaptcha|Type the characters you see|Enter the characters you see|api-services-support@amazon|automated access/i.test(r.text)){ st.skipped.blocked++; st.skipped.unknown++; continue; }
    if(parts.length<3 || !/a-price-whole">[0-9,]+/.test(r.text)){ st.skipped.unknown++; continue; }
    for(let i=1;i<parts.length;i+=2){
      const asin=parts[i]; if(seen.has(asin)) continue; const b=parts[i+1];
      const t=(b.match(/<h2[^>]*aria-label="([^"]+)"/)||[])[1]; const p=(b.match(/a-price-whole">([0-9,]+)/)||[])[1];
      const img=(b.match(/class="s-image"[^>]*src="([^"]+)"/)||[])[1];
      if(!t||!p) continue; seen.add(asin);
      offers.push({store:'أمازون',storeId:'amazon',country:cc,currency:cur,title:unesc(t),url:`https://www.${host}/dp/${asin}`,price:num(p),oldPrice:null,image:img||null});
      st.offers++;
    }
  }
}
// 2B is retired from the refresh (7 Dec 2026): the site answers 403 to cloud addresses and its
// robots.txt blocks scrapers. Kept here only so nobody re-adds it without reading this. The last
// snapshot in data/raw/twob.json stays in the build as a recorded price with its collection date.
async function twob(){
  const P1=+process.env.TWOB_PAGES||5;
  let st={pages:0,ok:0,offers:0,errors:[]}; report.stores.twob_eg=st;
  const seen=new Set();
  for(let p=1;p<=P1;p++){
    const r=await politeGet(`https://2b.com.eg/en/mobile-and-tablet/mobiles.html?p=${p}`,{delay:3000,lang:'en'}); st.pages++;
    if(!r.ok){ st.errors.push(`p${p}:${r.status||r.skipped||r.error}`); if(st.errors.length>2) break; continue; }
    st.ok++;
    const cards=r.text.split(/class="item product product-item[^"]*"/).slice(1);
    if(!cards.length) break;
    let added=0;
    for(const c of cards){
      const m=c.match(/product-item-link"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
      const fp=c.match(/data-price-type="finalPrice"[^>]*data-price-amount="(\d+(?:\.\d+)?)"/)||c.match(/data-price-amount="(\d+(?:\.\d+)?)"/);
      const op=c.match(/data-price-type="oldPrice"[^>]*data-price-amount="(\d+(?:\.\d+)?)"/);
      const img=c.match(/class="product-image-photo[^"]*"[^>]*src="(https:[^"]+)"/);
      const u=m?.[1]?.split('#')[0]; const t=m?.[2]?.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
      const pr=fp?num(fp[1]):0;
      if(!u||!t||!(pr>500)||seen.has(u)) continue;
      seen.add(u);
      offers.push({store:'2B',storeId:'twob',country:'eg',currency:'EGP',title:unesc(t),url:u,price:pr,oldPrice:op&&num(op[1])>pr?num(op[1]):null,image:img?.[1]||null});
      st.offers++; added++;
    }
    if(!added) break;
  }
}
// Amazon search-page scraping was re-enabled by the owner's decision on 7 December 2026 (he accepted the
// affiliate-account risk). paapi.mjs stays the preferred path whenever PA-API keys exist.
// NOTE (7 Dec 2026): the Amazon sources below are no longer scheduled. Amazon's /s?k= search
// pages answer HTTP 503 to every request from a cloud address, so the refresh workflow stopped
// calling amazon_eg / amazon_ae / amazon_sa. Prices come from collect-amazon-dp.mjs, which reads
// /dp/<ASIN> product pages. The code stays here (ONLY=amazon_eg still runs it by hand) because the
// search endpoints may answer again one day; check that before re-adding the workflow lines.
const only=process.env.ONLY?process.env.ONLY.split(','):['jumia','raya','amazon_eg','amazon_ae','amazon_sa'];
const jobs={jumia,raya,amazon_eg:()=>amazon('eg','amazon.eg','EGP'),amazon_ae:()=>amazon('ae','amazon.ae','AED'),amazon_sa:()=>amazon('sa','amazon.sa','SAR')};
await Promise.all(only.map(k=>jobs[k]().catch(e=>{report.stores[k]={...(report.stores[k]||{}),fatal:String(e)}})));
fs.mkdirSync('data/raw',{recursive:true});
const tag=process.env.TAG||only.join('+');
// ---- write guard -----------------------------------------------------------
// An errored pass is not a smaller pass: it is refused and the previous file is
// kept. A complete pass that is simply smaller IS written - a guard that refuses
// every smaller pass freezes the country forever and hides a dead source instead
// of protecting data. The previous file is backed up and the drop is logged.
const errs=[]; let pages=0,unparsed=0,blocked=0,skipped=0;
for(const [k,s] of Object.entries(report.stores)){
  for(const e of (s.errors||[])) errs.push(`${k}:${e}`);
  pages+=(s.pages||0);
  skipped+=(s.skippedPages||[]).length;
  unparsed+=(s.skipped&&s.skipped.unknown)||0;
  blocked+=(s.skipped&&s.skipped.blocked)||0;
}
// A page that never answered is a red run, not a quiet skip: the file this pass writes is still
// written (the rows it did get are real), but the exit status says the pass is short and must be
// looked at. Main, 28 Dec 2026: a pass that silently drops a page is worse than a pass that fails.
const pageFailures=Object.values(report.stores).reduce((n,s)=>n+((s.pageFailures||[]).length),0);
if(pageFailures) process.exitCode=1;
if(!offers.length){ console.log(`0 offers, keeping previous file for ${tag}`); console.log(JSON.stringify(report,null,1)); process.exit(process.exitCode||0); }
// A partial pass is refused: page errors, or pages that answered but carried no
// product data, above 10% of the pages attempted. A smaller but complete pass is
// written below - freezing a country forever is not protecting data.
// Page errors (after the one retry) and pages with no product data are each tolerated up to
// 10% of attempted pages. A block/captcha page is never tolerated: the file is refused.
const lim=Math.max(0,pages*0.1);
// Skipped pages (refused twice, listing continued) are held to half that tolerance: the pass loses
// about 36 offers per skip, so a pass that skips a tenth of its pages is refused more readily than
// one that merely errored, not less.
const skipLim=Math.max(0,pages*0.05);
const partial=unparsed>lim||errs.length>lim||blocked>0||skipped>skipLim;
if(partial){
  console.log(`partial/errored collect for ${tag} (${errs.length} page errors, ${unparsed}/${pages} pages with no product data, ${blocked} block pages, ${skipped} pages missing after their retries; retries used: ${RETRIES.n}), keeping previous file`);
  for(const e of errs.slice(0,5)) console.log(`  error: ${e}`);
  process.exit(process.exitCode||0);
}
const outPath=`data/raw/${tag}.json`;
let prev=null; try{ prev=JSON.parse(fs.readFileSync(outPath,'utf8')); }catch{}
if(prev){
  const prevUrls=new Set((prev.offers||[]).map(o=>o.url));
  const nowUrls=new Set(offers.map(o=>o.url));
  const dropped=(prev.offers||[]).filter(o=>!nowUrls.has(o.url));
  const added=offers.filter(o=>!prevUrls.has(o.url));
  if(dropped.length||added.length){
    const bdir='data/backup'; fs.mkdirSync(bdir,{recursive:true});
    const stamp=new Date().toISOString().replace(/[:.]/g,'-');
    const bpath=`${bdir}/${tag}-${stamp}.json`;
    fs.writeFileSync(bpath,JSON.stringify(prev));
    const kept=fs.readdirSync(bdir).filter(f=>f.startsWith(tag+'-')).sort();
    for(const f of kept.slice(0,Math.max(0,kept.length-5))) fs.unlinkSync(`${bdir}/${f}`);
    console.log(`::warning title=${tag} pass changed::${(prev.offers||[]).length} -> ${offers.length} offers (dropped ${dropped.length}, added ${added.length}). Previous file backed up to ${bpath}`);
    for(const o of dropped.slice(0,10)) console.log(`  dropped: ${o.title} (${o.price} ${o.currency}) ${o.url}`);
    if(dropped.length>10) console.log(`  ... and ${dropped.length-10} more dropped`);
  }
}
fs.writeFileSync(outPath,JSON.stringify({fetchedAt:new Date().toISOString(),offers,report}));
console.log(JSON.stringify(report,null,1), 'total', offers.length);
