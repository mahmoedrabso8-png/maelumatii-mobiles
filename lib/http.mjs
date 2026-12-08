export const BOT_UA = 'MaelumatiiBot/1.0 (+https://maelumatii.com/bot)';
const robotsCache = new Map();
const sleep = ms => new Promise(r=>setTimeout(r,ms));
function parseRobots(txt){
  const groups=[]; let cur=null;
  for(const raw of txt.split(/\r?\n/)){
    const line=raw.replace(/#.*/,'').trim(); if(!line) continue;
    const i=line.indexOf(':'); if(i<0) continue;
    const k=line.slice(0,i).trim().toLowerCase(), v=line.slice(i+1).trim();
    if(k==='user-agent'){ if(!cur||cur.rules.length){cur={agents:[],rules:[]};groups.push(cur);} cur.agents.push(v.toLowerCase()); }
    else if((k==='disallow'||k==='allow')&&cur){ cur.rules.push([k,v]); }
  }
  const mine=groups.find(g=>g.agents.some(a=>a!=='*'&&'maelumatiibot'.includes(a)&&a.length>2))||groups.find(g=>g.agents.includes('*'));
  return mine?mine.rules:[];
}
function toRe(p){ return new RegExp('^'+p.replace(/[.+?^${}()|[\]\\]/g,'\\$&').replace(/\*/g,'.*').replace(/\\\$$/,'$')); }
export async function robotsAllowed(url){
  const u=new URL(url); const host=u.origin;
  if(!robotsCache.has(host)){
    let rules=[]; try{ const r=await fetch(host+'/robots.txt',{headers:{'User-Agent':BOT_UA}}); const t=await r.text(); if(r.ok&&!/<html/i.test(t)) rules=parseRobots(t); }catch{}
    robotsCache.set(host,rules.map(([k,v])=>[k,v,v?toRe(v):null]));
  }
  const path=u.pathname+u.search; let best=null;
  for(const [k,v,re] of robotsCache.get(host)){ if(!v) continue; if(re.test(path)){ if(!best||v.length>best.len||(v.length===best.len&&k==='allow')) best={k,len:v.length}; } }
  return !(best&&best.k==='disallow');
}
const lastHit=new Map();
// accept defaults to the page shape. Sitemap and feed fetches pass their own: eXtra answers 404 to
// its sitemap when the request advertises text/html (measured 8 Dec 2026), and 200 to */*.
export async function politeGet(url,{delay=2500,lang='ar',timeout=30000,accept='text/html,application/xhtml+xml'}={}){
  if(!(await robotsAllowed(url))) return {ok:false,status:0,skipped:'robots',text:''};
  const host=new URL(url).host; const wait=(lastHit.get(host)||0)+delay-Date.now(); if(wait>0) await sleep(wait);
  lastHit.set(host,Date.now());
  try{
    const r=await fetch(url,{headers:{'User-Agent':BOT_UA,'Accept-Language':lang,'Accept':accept},signal:AbortSignal.timeout(timeout),redirect:'follow'});
    const text=await r.text(); return {ok:r.ok,status:r.status,text};
  }catch(e){ return {ok:false,status:0,error:String(e.message||e),text:''}; }
}
