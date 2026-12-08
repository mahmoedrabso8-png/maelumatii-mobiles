export const THEMEJS = String.raw`try{if(localStorage.getItem('th')==='dk')document.documentElement.classList.add('dk')}catch(e){}`;
export const THEMEBODY = String.raw`(function(){var b=document.getElementById('tg'),h=document.documentElement;if(b){var s=function(){var dk=h.classList.contains('dk');b.textContent=dk?'☀️':'🌙';b.setAttribute('aria-pressed',dk?'true':'false')};b.onclick=function(){h.classList.toggle('dk');try{localStorage.setItem('th',h.classList.contains('dk')?'dk':'lt')}catch(e){}s()};s()}var qp=null;try{qp=new URLSearchParams(location.search).get('c')}catch(e){}var mc=null;try{mc=localStorage.getItem('mc')}catch(e){}var cc=(qp&&/^(eg|sa|ae|kw)$/.test(qp)?qp:null)||document.body.getAttribute('data-cc')||mc;[].forEach.call(document.querySelectorAll('.cur a'),function(a){a.classList.remove('on');a.removeAttribute('aria-current');if(cc&&a.getAttribute('data-c')===cc){a.className='on';a.setAttribute('aria-current','page')}a.addEventListener('click',function(){try{localStorage.setItem('mc',a.getAttribute('data-c'))}catch(e){}})})
var CK='mob-cmp',tray=null;
function loadCmp(){try{var a=JSON.parse(localStorage.getItem(CK)||'[]');return Array.isArray(a)?a.slice(0,2):[]}catch(e){return[]}}
function saveCmp(a){try{localStorage.setItem(CK,JSON.stringify(a.slice(0,2)))}catch(e){}}
function paintCmp(){
  var a=loadCmp();
  if(!a.length&&!tray)return;
  [].forEach.call(document.querySelectorAll('.cmp-add.on'),function(btn){btn.classList.remove('on');btn.textContent='+ قارن';});
  a.forEach(function(x){var btn=document.querySelector('.cmp-add[data-k="'+String(x.k).replace(/["\\]/g,'')+'"]');if(btn){btn.classList.add('on');btn.textContent='✓ للمقارنة';}});
  if(!a.length){if(tray)tray.style.display='none';return;}
  if(!tray){tray=document.createElement('div');tray.id='cmpTray';tray.className='cmp-tray';document.body.appendChild(tray);}
  tray.style.display='flex';
  var html='<div class="cmp-items">'+a.map(function(x){return '<span class="cmp-chip">'+x.n.replace(/</g,'&lt;')+' <button type="button" data-rm="'+x.k+'" aria-label="إزالة">×</button></span>'}).join('')+'</div><div class="cmp-acts">';
  if(a.length===2){html+='<button type="button" class="btn-buy" id="cmpGo">قارن الآن (2/2) ←</button>';}
  else{html+='<span class="cmp-hint">اختر موبايل تاني للمقارنة (1/2)</span>';}
  html+='<button type="button" class="cmp-clr" id="cmpClr">مسح</button></div>';
  tray.innerHTML=html;
  [].forEach.call(tray.querySelectorAll('[data-rm]'),function(rb){rb.onclick=function(){saveCmp(loadCmp().filter(function(x){return x.k!==rb.getAttribute('data-rm')}));paintCmp();};});
  var clr=document.getElementById('cmpClr');if(clr)clr.onclick=function(){saveCmp([]);paintCmp();};
  var go=document.getElementById('cmpGo');if(go)go.onclick=function(){
    var cur=loadCmp();if(cur.length<2)return;
    var cmpt=document.getElementById('cmpt');
    if(cmpt&&window.__setCmpPair){window.__setCmpPair(cur[0].k,cur[1].k);cmpt.scrollIntoView({behavior:'smooth'});}
    else{var target=(cc&&cc!=='eg')?(document.querySelector('.cur a[data-c="'+cc+'"]')&&document.querySelector('.cur a[data-c="'+cc+'"]').getAttribute('href')||'/'):'/';location.href=target+'?ca='+encodeURIComponent(cur[0].k)+'&cb='+encodeURIComponent(cur[1].k)+'#cmpt';}
  };
}
document.addEventListener('click',function(e){
  var btn=e.target&&e.target.closest?e.target.closest('.cmp-add'):null;
  if(!btn)return;
  e.preventDefault();e.stopPropagation();
  var k=btn.getAttribute('data-k'),n=btn.getAttribute('data-n')||k;
  var a=loadCmp(),idx=-1;
  for(var i=0;i<a.length;i++)if(a[i].k===k){idx=i;break;}
  if(idx>=0)a.splice(idx,1);else{if(a.length>=2)a.shift();a.push({k:k,n:n});}
  saveCmp(a);paintCmp();
});
paintCmp();
})();`;
export const HEROJS = String.raw`(function(){var hq=document.getElementById('hq'),hb=document.getElementById('hsb');function go(){if(!hq)return;var q=document.getElementById('q');q.value=hq.value;q.dispatchEvent(new Event('input'));q.focus()}if(hq&&hb){hb.onclick=go;hq.addEventListener('keydown',function(e){if(e.key==='Enter')go()})}var g=document.getElementById('hg');if(!g)return;var cc=document.body.getAttribute('data-cc')||'eg',cs=[].slice.call(g.children),rg=document.getElementById('hrs'),em=document.getElementById('hem'),bud='',br='',ram=0,sto=0,g5=0,srt='';function run(){var lo=0,hi=1e15;if(bud){var t=bud.split(',');lo=+t[0];hi=+t[1]}var vis=[];cs.forEach(function(e){var p=+e.getAttribute('data-'+cc)||0,ok=p>0;if(ok&&bud&&(p<lo||p>hi||(lo>0&&p===lo&&bud.indexOf('1e12')>0)))ok=false;if(ok&&br&&e.getAttribute('data-b')!==br)ok=false;if(ok&&ram&&(+e.getAttribute('data-r')||0)<ram)ok=false;if(ok&&sto&&(+e.getAttribute('data-s')||0)<sto)ok=false;if(ok&&g5&&e.getAttribute('data-5g')!=='1')ok=false;e.style.display=ok?'':'none';if(ok){e._p=p;vis.push(e)}});vis.sort(function(x,y){return srt==='p'?x._p-y._p:srt==='d'?y._p-x._p:(+y.getAttribute('data-d'))-(+x.getAttribute('data-d'))});vis.forEach(function(e){g.appendChild(e)});rg.textContent=vis.length+' موبايل';em.style.display=vis.length?'none':'block'}function bind(sel,attr,set){var bs=document.querySelectorAll(sel);[].forEach.call(bs,function(b){b.onclick=function(){[].forEach.call(bs,function(x){x.classList.remove('on');x.setAttribute('aria-pressed','false')});b.classList.add('on');b.setAttribute('aria-pressed','true');set(b.getAttribute(attr)||'');run()}})}bind('[data-bud]','data-bud',function(v){bud=v});bind('[data-br]','data-br',function(v){br=v});bind('[data-ram]','data-ram',function(v){ram=+v||0});bind('[data-sto]','data-sto',function(v){sto=+v||0});bind('[data-srt]','data-srt',function(v){srt=v});var b5=document.querySelector('[data-f5g]');if(b5)b5.onclick=function(){g5=g5?0:1;b5.classList.toggle('on',!!g5);b5.setAttribute('aria-pressed',g5?'true':'false');run()};run()})();`;
export const CMPJS = String.raw`(function(){var R=document.getElementById('cmpt');if(!R)return;var A=document.getElementById('ca'),B=document.getElementById('cb'),O=document.getElementById('cout'),K=document.getElementById('ccs'),N=document.getElementById('cnote'),D=null,CN={eg:'مصر',sa:'السعودية',ae:'الإمارات',kw:'الكويت'},SY={eg:'ج.م',sa:'ر.س',ae:'د.إ',kw:'د.ك'},ACT=R.getAttribute('data-cc')||'eg';if(R.getAttribute('data-pref')){try{var m=localStorage.getItem('mc');if(m&&CN[m])ACT=m}catch(e){}}K.value=ACT;function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}function cell(win,txt,lab){var td=el('td');td.appendChild(el('span',null,txt));if(win)td.appendChild(el('span','win',lab||'الأعلى'));return td}function row(T,label,ta,tb,wa,wb,lab){var tr=el('tr');tr.appendChild(el('th',null,label));tr.appendChild(cell(wa,ta,lab));tr.appendChild(cell(wb,tb,lab));T.appendChild(tr)}function num(label,T,va,vb,fa,fb){if(!va||!vb)return;var w=va!==vb;row(T,label,fa,fb,w&&va>vb,w&&vb>va)}function avail(){return D.filter(function(d){return d.p[ACT]})}function fillSel(S,keep){var L=avail();S.textContent='';L.forEach(function(d){var o=el('option',null,d.n);o.value=d.k;S.appendChild(o)});if(keep&&L.some(function(d){return d.k===keep}))S.value=keep}function get(k){for(var i=0;i<D.length;i++)if(D[i].k===k)return D[i]}function note(){N.textContent='';var n=avail().length;if(n<40){N.appendChild(el('span',null,'الكتالوج في '+CN[ACT]+' أصغر من باقي الدول ('+n+' جوال). تقدر تقارن بأسعار دولة تانية: '));['sa','ae','eg'].filter(function(c){return c!==ACT}).forEach(function(c){var b=el('button',null,CN[c]);b.type='button';b.onclick=function(){K.value=c;setC(c)};N.appendChild(b)});N.style.display='block'}else N.style.display='none'}function chips(){[].forEach.call(document.querySelectorAll('.qk button'),function(q){var a=get(q.getAttribute('data-a')),b=get(q.getAttribute('data-b'));q.style.display=(a&&b&&a.p[ACT]&&b.p[ACT])?'':'none'})}function setC(c){ACT=c;try{localStorage.setItem('mc',c)}catch(e){}var ka=A.value,kb=B.value;fillSel(A,ka);fillSel(B,kb);var L=avail();if(L.length>1&&A.value===B.value)B.value=L[1].k;note();chips();var q=[].filter.call(document.querySelectorAll('.qk button'),function(x){return x.style.display!=='none'})[0];if(q&&(!ka||!get(ka)||!get(ka).p[ACT]||!get(kb)||!get(kb).p[ACT])){A.value=q.getAttribute('data-a');B.value=q.getAttribute('data-b')}render()}function render(){var a=get(A.value),b=get(B.value);O.textContent='';if(!a||!b||!a.p[ACT]||!b.p[ACT])return;var tb=el('table'),th=el('thead'),hr=el('tr');hr.appendChild(el('th',null,'وجه المقارنة'));[a,b].forEach(function(d){var h=el('th'),l=el('a',null,d.n);l.href=d.u+(ACT!=='eg'?'?c='+ACT:'');h.appendChild(l);hr.appendChild(h)});th.appendChild(hr);tb.appendChild(th);var T=el('tbody'),pa=a.p[ACT],pb=b.p[ACT],w=pa.v!==pb.v;row(T,'السعر في '+CN[ACT]+' ('+SY[ACT]+')',pa.l,pb.l,w&&pa.v<pb.v,w&&pb.v<pa.v,'أرخص');num('البطارية',T,a.mah,b.mah,a.s.battery,b.s.battery);num('الرام',T,a.ram,b.ram,a.ram+' جيجا',b.ram+' جيجا');num('سعة التخزين',T,a.sto,b.sto,a.st,b.st);[['screen','الشاشة'],['chip','المعالج'],['camera','الكاميرا الخلفية'],['front','الكاميرا الأمامية'],['charging','الشحن'],['weight','الوزن'],['os','نظام التشغيل']].forEach(function(k){if(a.s[k[0]]&&b.s[k[0]])row(T,k[1],a.s[k[0]],b.s[k[0]],false,false)});if(a.n5&&b.n5)row(T,'شبكة 5G',a.n5?'مدعومة':'غير مؤكدة',b.n5?'مدعومة':'غير مؤكدة',false,false);var lk=el('tr');lk.appendChild(el('th',null,'المتاجر'));[a,b].forEach(function(d){var td=el('td'),l=el('a',null,'كل الأسعار والمتاجر');l.href=d.u+(ACT!=='eg'?'?c='+ACT:'');td.appendChild(l);lk.appendChild(td)});T.appendChild(lk);tb.appendChild(T);var wr=el('div','tw');wr.appendChild(tb);O.appendChild(wr);O.appendChild(el('p','note','"أرخص" تظهر على أقل سعر متاح في '+CN[ACT]+'، و"الأعلى" على المواصفات الرقمية (البطارية، الرام، التخزين).'))}function applyPair(ka,kb){if(!D)return;var da=get(ka),db=get(kb);if(!da||!db)return;if(!da.p[ACT]||!db.p[ACT]){var shared=['eg','sa','ae','kw'].filter(function(c){return da.p[c]&&db.p[c]})[0];if(shared){ACT=shared;K.value=shared;fillSel(A,ka);fillSel(B,kb);note();chips();}}if(da.p[ACT]&&db.p[ACT]){A.value=ka;B.value=kb;render();}}window.__setCmpPair=applyPair;fetch('/compare-data.json').then(function(r){return r.json()}).then(function(j){D=j;fillSel(A);fillSel(B);var L=avail();B.value=L.length>1?L[1].k:A.value;K.onchange=function(){setC(K.value)};A.onchange=render;B.onchange=render;[].forEach.call(document.querySelectorAll('.qk button'),function(q){q.onclick=function(){A.value=q.getAttribute('data-a');B.value=q.getAttribute('data-b');render()}});note();chips();var sp=new URLSearchParams(location.search),qa=sp.get('ca'),qb=sp.get('cb');if(qa&&qb){applyPair(qa,qb);return;}var q=[].filter.call(document.querySelectorAll('.qk button'),function(x){return x.style.display!=='none'})[0];if(q){A.value=q.getAttribute('data-a');B.value=q.getAttribute('data-b')}render()})})();`;
export const CALC2JS = String.raw`(function(){var P=document.getElementById('cal-p');if(!P)return;var C=document.getElementById('cal-c'),S=document.getElementById('cal-s'),PH=document.getElementById('cal-ph'),M=document.getElementById('cal-m'),R=document.getElementById('cal-r'),L=document.getElementById('cal-l'),H0=L.getAttribute('href'),T0=L.textContent,D=null,SYM={eg:'ج.م',sa:'ر.س',ae:'د.إ',kw:'د.ك'},MX={eg:[1000,150000,500,20000],sa:[100,10000,50,3000],ae:[100,10000,50,3000],kw:[10,1000,5,300]};function f(x){return x.toLocaleString('en-US',{maximumFractionDigits:(Math.round(x*100)%100)?2:0})}function setv(id,v,p){document.getElementById(id).textContent=p>0?f(v)+' '+SYM[C.value]:'\u2014'}function go(){var p=parseFloat(P.value)||0;setv('cal-t4',p/4,p);setv('cal-b12',p/12,p);var m=parseInt(M.value,10)||1,r=parseFloat(R.value)||0,tot=p*(1+(r/100)*(m/12));setv('cal-cm',tot/m,p);setv('cal-ct',tot,p);document.getElementById('cal-mv').textContent=m;document.getElementById('cal-rv').textContent=r;S.value=p;document.getElementById('cal-pv').textContent=f(p)+' '+SYM[C.value]}function cfg(reset){var m=MX[C.value];S.min=m[0];S.max=m[1];S.step=m[2];if(reset)P.value=m[3]}function phones(){PH.textContent='';var o=document.createElement('option');o.value='';o.textContent='— اختر جوالاً من القائمة —';PH.appendChild(o);if(!D)return;D.forEach(function(d,i){var p=d.p[C.value];if(!p)return;var e=document.createElement('option');e.value=i;e.textContent=d.n+' — '+p.l;PH.appendChild(e)})}PH.onchange=function(){if(PH.value===''||!D){L.setAttribute('href',H0);L.textContent=T0;return}var d=D[+PH.value];P.value=d.p[C.value].v;L.setAttribute('href',d.u);L.textContent='شوف عروض المتاجر لهذا الجوال ←';go()};C.onchange=function(){cfg(true);PH.onchange();phones();go()};P.addEventListener('input',go);S.addEventListener('input',function(){P.value=S.value;go()});M.addEventListener('input',go);R.addEventListener('input',go);try{var mc=localStorage.getItem('mc');if(mc&&SYM[mc])C.value=mc}catch(e){}cfg(true);go();fetch('/compare-data.json').then(function(r){return r.json()}).then(function(j){D=j;phones()})})();`;
export const CSS3 = String.raw`
:root{
  --bg:#f4f6fb;--surf:#ffffff;--surf2:#f8fafc;--ink:#0f172a;--mut:#64748b;--line:#e2e8f0;
  --pri:#1d4ed8;--pri-h:#1e40af;--pri-soft:#eff6ff;--pri-ink:#1e40af;
  --buy:#059669;--buy-h:#047857;--buy-soft:#ecfdf5;
  --red:#dc2626;--amb:#b45309;
  --sh:0 1px 3px rgba(15,23,42,.06),0 4px 14px rgba(15,23,42,.04);
  --sh-h:0 12px 28px rgba(29,78,216,.12),0 2px 8px rgba(15,23,42,.06);
}
html.dk{
  --bg:#0b1120;--surf:#111827;--surf2:#1e293b;--ink:#f1f5f9;--mut:#94a3b8;--line:rgba(255,255,255,.11);
  --pri:#3b82f6;--pri-h:#60a5fa;--pri-soft:rgba(59,130,246,.15);--pri-ink:#93c5fd;
  --buy:#10b981;--buy-h:#059669;--buy-soft:rgba(16,185,129,.15);
  --red:#f87171;--amb:#fbbf24;
  --sh:0 2px 10px rgba(0,0,0,.35);--sh-h:0 12px 28px rgba(0,0,0,.5);
}
*{box-sizing:border-box}
html{scroll-behavior:smooth;overflow-x:clip}
body{margin:0;background:var(--bg);color:var(--ink);font-family:"Tajawal","Cairo","Segoe UI",Tahoma,"Noto Sans Arabic",system-ui,sans-serif;line-height:1.68;font-size:16px;overflow-x:clip}
h1,h2,h3,.sec h2,.logo{font-family:"Cairo","Tajawal","Segoe UI",sans-serif}
a{color:var(--pri);text-decoration:none}
a:hover{text-decoration:underline}
.w{max-width:1180px;margin:0 auto;padding:0 18px}
img{max-width:100%}

/* Header */
header.top{background:var(--surf);border-bottom:1px solid var(--line);box-shadow:var(--sh);position:sticky;top:0;z-index:20}
header.top .w{display:flex;align-items:center;gap:10px;min-height:64px;padding-block:8px}
.logo{display:inline-flex;align-items:center;gap:8px;font-weight:900;font-size:18px;color:var(--ink);white-space:nowrap;flex:none;text-decoration:none!important}
.logo b{color:var(--pri)}
.logo i{display:inline-grid;place-items:center;width:34px;height:34px;border-radius:10px;background:linear-gradient(135deg,#1d4ed8,#1e3a8a);color:#fff;font-style:normal;font-size:17px;box-shadow:0 3px 10px rgba(29,78,216,.25)}
.sb{flex:1 1 200px;min-width:170px;position:relative}
.sb input{width:100%;height:40px;border:1.5px solid var(--line);border-radius:12px;padding:0 12px;font:inherit;font-size:14px;background:var(--surf2);color:var(--ink);transition:.15s}
.sb input:focus{outline:none;border-color:var(--pri);background:var(--surf);box-shadow:0 0 0 3px var(--pri-soft)}
.sb input::placeholder{color:var(--mut)}
.sr{position:absolute;top:44px;inset-inline:0;background:var(--surf);border:1px solid var(--line);border-radius:14px;box-shadow:var(--sh-h);display:none;max-height:420px;overflow:auto;z-index:30}
.sr a{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 14px;color:var(--ink);border-bottom:1px solid var(--line);text-decoration:none!important}
.sr a:last-child{border-bottom:0}
.sr a:hover{background:var(--pri-soft)}
.sr small{color:var(--pri);font-weight:800;white-space:nowrap}
.tn{display:flex;align-items:center;gap:2px;flex:none;flex-wrap:nowrap}
.tn a{color:var(--ink);padding:6px 8px;border-radius:9px;font-size:13px;font-weight:700;white-space:nowrap;text-decoration:none!important;transition:.15s}
.tn a:hover{background:var(--pri-soft);color:var(--pri)}
.tn a.cta{background:var(--buy-soft);color:var(--buy);border:1px solid rgba(5,150,105,.25)}
.tn a.cta:hover{background:var(--buy);color:#fff}
.ctl{display:flex;align-items:center;gap:6px;flex:none}
.cur{display:flex;background:var(--surf2);border:1px solid var(--line);border-radius:10px;padding:2px;gap:2px}
.cur a{color:var(--mut);font-size:12px;padding:5px 8px;border-radius:8px;text-decoration:none!important;font-weight:700;white-space:nowrap;display:inline-flex;align-items:center;justify-content:center;min-width:24px;min-height:24px}
.cur a:hover{color:var(--ink)}
.cur a.on{background:var(--pri);color:#fff}
.tg{width:36px;height:36px;border-radius:10px;border:1px solid var(--line);background:var(--surf2);color:var(--ink);cursor:pointer;font-size:15px;display:inline-grid;place-items:center;flex:none}
.tg:hover{border-color:var(--pri)}
@media(max-width:1100px){
  header.top .w{flex-wrap:wrap}
  .sb{order:3;flex:1 1 280px}
  .tn{order:4;flex:1 1 100%;overflow-x:auto;flex-wrap:nowrap;scrollbar-width:none;padding:2px 0 4px}
  .tn::-webkit-scrollbar{display:none}
}
@media(max-width:600px){
  header.top .w{gap:6px;padding:6px 12px}
  .logo{font-size:14.5px;gap:5px}
  .logo i{width:28px;height:28px;font-size:14px;border-radius:8px}
  .ctl{margin-inline-start:auto;gap:4px}
  .cur a{padding:4px 5px;font-size:11px;min-width:24px;min-height:24px}
  .tg{width:30px;height:30px;font-size:14px}
  .sb{flex:1 1 100%}
}

/* Breadcrumb, headings, cards */
nav.cr{font-size:13.5px;color:var(--mut);margin:14px 0 8px}
nav.cr a{color:var(--mut)}
h1{font-size:27px;line-height:1.35;margin:6px 0 10px;color:var(--ink)}
h2{font-size:21px;margin:28px 0 12px;color:var(--ink)}
.card{background:var(--surf);border:1px solid var(--line);border-radius:16px;padding:18px;box-shadow:var(--sh)}
.note{color:var(--mut);font-size:13.5px;margin:6px 0}
.sec{display:flex;align-items:baseline;justify-content:space-between;margin:28px 0 14px}
.sec h2{margin:0;font-size:21px}
.sec>a{font-size:14px;font-weight:700;color:var(--pri);text-decoration:none!important}
.sec>a:hover{text-decoration:underline!important}

/* Hero Banner */
.hero2.cx{position:relative;overflow:hidden;background:linear-gradient(135deg,#0f172a 0%,#1e3a8a 60%,#1d4ed8 100%);color:#fff;margin:14px 0 18px;padding:30px 22px 26px;border-radius:22px;text-align:center;box-shadow:0 14px 36px rgba(15,23,42,.18)}
.hero2.cx::before{content:"";position:absolute;inset:0;opacity:.14;pointer-events:none;background-image:radial-gradient(#93c5fd 1px,transparent 1px);background-size:26px 26px}
.hero2>*{position:relative;z-index:1}
.hero2.cx h1{font-size:30px;margin:0 0 8px;color:#fff;font-weight:900}
.hero2.cx p{margin:0 auto 16px;color:#dbeafe;max-width:680px;font-size:15.5px}
.gt{color:#93c5fd}
.pill{display:inline-block;background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.22);border-radius:999px;padding:4px 14px;font-size:12.5px;color:#e0e7ff;margin-bottom:10px}
.cc{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin:14px 0 4px}
.cc a{background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.22);color:#fff!important;border-radius:12px;padding:8px 14px;font-size:14px;font-weight:700;text-decoration:none!important;transition:.15s;min-width:142px}
.cc a:hover{background:rgba(255,255,255,.22)}
.cc a[aria-current="page"]{background:#fff;color:#0f172a!important;border-color:#fff;box-shadow:0 4px 14px rgba(0,0,0,.15)}
.cc a small{display:block;font-size:11px;font-weight:500;opacity:.82;margin-top:2px}
.fr{display:flex;flex-wrap:wrap;gap:7px;justify-content:center;align-items:center;margin:14px 0 0;font-size:13px;color:#dbeafe;min-height:34px}
.fr button{font:inherit;font-size:13px;font-weight:700;border:1px solid rgba(255,255,255,.24);background:rgba(255,255,255,.1);color:#fff;border-radius:999px;padding:5px 14px;cursor:pointer;transition:.15s}
.fr button:hover{background:rgba(255,255,255,.22)}
.fr button.on{background:#fff;border-color:#fff;color:#1d4ed8}
.fr button.fl{border-color:rgba(253,224,71,.55);color:#fef08a}
.fr button.fl.on{background:#fef08a;color:#0f172a;border-color:#fef08a}

/* Country Badge (.cf) with real contrast in both modes */
.cf{font-style:normal;font-family:Arial,sans-serif;font-size:10.5px;font-weight:800;background:var(--pri-soft);color:var(--pri-ink);border:1px solid rgba(29,78,216,.2);border-radius:5px;padding:1px 6px;display:inline-block;line-height:15px}
.hero2 .cf{background:rgba(255,255,255,.2);color:#fff;border-color:rgba(255,255,255,.28)}
.cc a[aria-current="page"] .cf{background:#1d4ed8;color:#fff;border-color:#1d4ed8}

/* Brand Grid */
.brands{display:grid;grid-template-columns:repeat(auto-fit,minmax(108px,1fr));gap:10px;margin:8px 0 10px}
.brands a{background:var(--surf);border:1px solid var(--line);border-top:3px solid var(--c,var(--pri));border-radius:14px;padding:14px 10px;display:flex;align-items:center;justify-content:center;text-align:center;color:var(--ink);font-weight:800;font-size:14px;box-shadow:var(--sh);text-decoration:none!important;transition:.15s}
.brands a:hover{transform:translateY(-2px);border-color:var(--pri);box-shadow:var(--sh-h)}
.bl{display:inline-grid;place-items:center;border-radius:50%;background:var(--c);color:#fff;font-weight:800;font-family:Arial,sans-serif;flex:none}

/* Product Grid & Clean Cards */
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(232px,1fr));gap:14px;align-items:stretch}
.dc.lz{display:none}.dc{position:relative;display:flex;flex-direction:column;gap:8px;height:100%;background:var(--surf);border:1px solid var(--line);border-radius:16px;padding:14px;color:var(--ink);box-shadow:var(--sh);text-decoration:none!important;transition:.18s}
.dc:hover{transform:translateY(-3px);border-color:var(--pri);box-shadow:var(--sh-h)}
.dc .im{background:#ffffff;border:1px solid #eef2f7;border-radius:12px;height:166px;padding:10px;display:grid;place-items:center;overflow:hidden}
.dc .im img{width:100%;height:146px;object-fit:contain}
.dc .bt{display:flex;align-items:center;justify-content:space-between;gap:6px}
.dc .b-tag{background:var(--pri-soft);color:var(--pri-ink);border-radius:999px;padding:2px 9px;font-size:11.5px;font-weight:700}
.cmp-add{border:1px solid var(--line);background:var(--surf2);color:var(--mut);border-radius:999px;padding:2px 9px;font:inherit;font-size:11px;font-weight:700;cursor:pointer;transition:.15s;flex:none}
.cmp-add:hover{border-color:var(--pri);color:var(--pri)}
.cmp-add.on{background:var(--pri);color:#fff;border-color:var(--pri)}
.cmp-tray{position:fixed;bottom:14px;inset-inline:14px;max-width:780px;margin:0 auto;z-index:40;background:var(--surf);border:1.5px solid var(--pri);border-radius:16px;padding:10px 14px;box-shadow:var(--sh-h);display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.cmp-items{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.cmp-chip{display:inline-flex;align-items:center;gap:6px;background:var(--pri-soft);color:var(--pri-ink);border-radius:999px;padding:4px 10px;font-size:12.5px;font-weight:700}
.cmp-chip button{border:0;background:none;color:inherit;font-weight:900;cursor:pointer;font-size:15px;line-height:1;padding:0 2px}
.cmp-acts{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.cmp-hint{font-size:12.5px;color:var(--mut);font-weight:700}
.cmp-clr{border:1px solid var(--line);background:var(--surf2);color:var(--mut);border-radius:10px;padding:8px 12px;font:inherit;font-size:12.5px;font-weight:700;cursor:pointer}
.cmp-tray .btn-buy{padding:8px 14px;font-size:13px}
.dc .n{font-size:14.5px;font-weight:800;line-height:1.45;color:var(--ink);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:42px}
.dc .sp{display:flex;gap:5px;flex-wrap:wrap;min-height:24px}
.dc .sp span{background:var(--surf2);border:1px solid var(--line);border-radius:6px;padding:2px 8px;font-size:11.5px;color:var(--mut);font-weight:600}
.pv{white-space:nowrap}
.md a{font-weight:800}
.pr-num .mkt{display:block;font-size:11px;font-weight:700;color:var(--mut);margin-top:2px;white-space:nowrap}
.pr-row{margin-top:auto;padding-top:10px;border-top:1px solid var(--line);display:flex;flex-direction:column;align-items:stretch;gap:1px}
.dc .pr-num{font-size:19px;font-weight:900;color:var(--pri);white-space:nowrap;line-height:1.2;unicode-bidi:isolate}
.dc .pr-num span{font-size:12.5px;font-weight:700}
.dc .pr-store{font-size:12px;color:var(--mut);display:inline-flex;align-items:center;gap:4px;white-space:normal;flex-wrap:wrap;unicode-bidi:isolate}
.mk{font-size:10.5px;font-weight:800;color:var(--mut);background:var(--surf2);border:1px solid var(--line);border-radius:6px;padding:1px 5px;white-space:nowrap;line-height:1.5}
.dc .cp{display:flex;gap:6px;flex-wrap:wrap;font-size:11.5px;color:var(--mut);padding-top:4px}
.dc .cp span{background:var(--surf2);border-radius:6px;padding:2px 7px;border:1px solid var(--line)}
.badge,.dc .badge{position:absolute;top:12px;inset-inline-start:12px;background:#dc2626;color:#ffffff;border:none;border-radius:999px;font-size:11.5px;font-weight:800;padding:3px 9px;z-index:2;box-shadow:0 2px 6px rgba(220,38,38,.28)}
html.dk .badge,html.dk .dc .badge{background:#dc2626;color:#ffffff;border:none}

/* Chips, filter bar & tables */
.chips{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}
.chips a{background:var(--surf);border:1px solid var(--line);border-radius:999px;padding:7px 15px;color:var(--ink);font-size:14px;font-weight:600;box-shadow:var(--sh);text-decoration:none!important}
.chips a:hover{background:var(--pri-soft);color:var(--pri);border-color:var(--pri)}
.flt{position:sticky;top:66px;z-index:10;background:var(--surf);border:1px solid var(--line);border-radius:14px;padding:10px;display:flex;gap:8px;flex-wrap:wrap;margin:10px 0 16px;box-shadow:var(--sh)}
.flt select,.flt input{font:inherit;border:1px solid var(--line);border-radius:10px;padding:0 10px;background:var(--surf2);color:var(--ink);min-width:0;flex:1 1 130px;height:38px;line-height:normal;box-sizing:border-box}
.flt label{height:38px;line-height:38px;box-sizing:border-box}
.rs{color:var(--mut);font-size:14px;margin:0 0 10px}
table{width:100%;border-collapse:collapse}
th,td{padding:11px 12px;border-bottom:1px solid var(--line);text-align:start;font-size:14.5px;color:var(--ink)}
th{color:var(--mut);font-weight:700;background:var(--surf2)}
tr.lo td{background:var(--buy-soft);font-weight:700;box-shadow:inset 4px 0 0 var(--buy)}
.sp td:first-child{color:var(--mut);width:32%;min-width:110px;font-weight:700}
.sp td:last-child{color:var(--ink);text-align:start;unicode-bidi:plaintext}
.ch{width:100%;height:auto}.hst{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 6px}.hst .hs{flex:1 1 140px;min-height:76px;background:var(--surf2);border:1px solid var(--line);border-radius:12px;padding:8px 10px;display:flex;flex-direction:column;justify-content:center;gap:2px}.hs-l{font-size:12px;color:var(--mut);line-height:1.5}.hs-v{font-weight:800;font-size:15px;line-height:1.45}.hs-d{font-size:11.5px;color:var(--mut);line-height:1.5}

/* Buttons & Device Page Hierarchy */
.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;background:var(--pri);color:#fff!important;border-radius:10px;padding:10px 18px;font-weight:700;text-decoration:none!important;transition:.15s;border:0;cursor:pointer}
.btn:hover{background:var(--pri-h)}
.btn-buy{display:inline-flex;align-items:center;justify-content:center;gap:6px;background:var(--buy);color:#fff!important;border-radius:10px;padding:11px 18px;font-weight:800;text-decoration:none!important;transition:.15s;border:0;cursor:pointer;box-shadow:0 4px 12px rgba(5,150,105,.22)}
.btn-buy:hover{background:var(--buy-h)}
.btn-sec{display:inline-flex;align-items:center;justify-content:center;gap:6px;background:var(--surf);color:var(--pri)!important;border:1.5px solid var(--pri);border-radius:10px;padding:9px 16px;font-weight:700;text-decoration:none!important;transition:.15s;cursor:pointer}
.btn-sec:hover{background:var(--pri-soft)}
.dev{display:grid;grid-template-columns:240px 1fr;gap:22px;align-items:start;margin-top:10px}
.dev-img{background:#ffffff;border:1px solid var(--line);border-radius:18px;padding:14px;display:grid;place-items:center;box-shadow:var(--sh)}
.dev-img img{width:100%;height:240px;object-fit:contain}
.gvb{background:var(--surf);border:1px solid var(--line);border-top:4px solid var(--pri);border-radius:16px;box-shadow:var(--sh);padding:16px;margin:12px 0}
.gvb-top{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:8px;flex-wrap:wrap}
.gvb-label{font-size:12.5px;font-weight:800;color:var(--pri-ink);background:var(--pri-soft);padding:3px 12px;border-radius:999px}
.gvb-sum{margin:0 0 10px;font-size:15px;color:var(--ink)}
.gvb-actions{display:flex;gap:10px;flex-wrap:wrap}
.top3{display:grid;grid-template-columns:repeat(auto-fit,minmax(225px,1fr));gap:12px;margin:12px 0}
.best{display:flex;flex-direction:column;gap:6px;border:1.5px solid var(--line);background:var(--surf);border-radius:16px;padding:16px;box-shadow:var(--sh)}
.best.active-cc{border:2px solid var(--pri);background:var(--pri-soft)}
.best .l{color:var(--mut);font-size:13.5px;display:flex;align-items:center;gap:6px}
.best .pr{font-size:27px;font-weight:900;color:var(--ink);line-height:1.25}
.best.active-cc .pr{color:var(--pri)}
.best .st-nm{font-size:14px;color:var(--ink)}
.best .btn-buy,.best .btn-sec,.best .btn{margin-top:auto;width:100%}
.tabs{display:flex;gap:6px;margin-bottom:10px;flex-wrap:wrap}
.tabs button{font:inherit;font-size:13.5px;font-weight:700;border:1px solid var(--line);background:var(--surf2);color:var(--ink);border-radius:9px;padding:6px 14px;cursor:pointer}
.tabs button.on{background:var(--pri);color:#fff;border-color:var(--pri)}

/* Sticky Mobile Buy Bar */
.gsb{display:none}
@media(max-width:680px){
  .gsb{display:flex;position:fixed;bottom:0;inset-inline:0;z-index:25;background:var(--surf);border-top:1px solid var(--line);box-shadow:0 -4px 18px rgba(15,23,42,.12);padding:10px 14px;align-items:center;gap:10px;justify-content:space-between}
  .gsb .n{font-weight:800;font-size:13.5px;color:var(--ink)}
  .gsb .p{color:var(--buy);font-weight:800;font-size:13px}
  .gsb .b{background:var(--pri);color:#fff!important;border-radius:10px;padding:8px 13px;font-weight:700;font-size:13px;white-space:nowrap;text-decoration:none!important}
  .gsb .b.buy{background:var(--buy)}
  body.has-gsb{padding-bottom:66px}
}

/* Comparisons, Calculator, Finder, Guides */
.vs{display:grid;grid-template-columns:1fr auto 1fr;gap:12px;align-items:center;margin:14px 0}
.vd{background:var(--surf);border:1px solid var(--line);border-radius:18px;padding:16px;text-align:center;box-shadow:var(--sh)}
.vd img{height:180px;max-width:100%;object-fit:contain;border-radius:12px;background:#fff;padding:8px}
.vd h2{margin:8px 0 4px;font-size:18px}
.vd p{margin:0 0 10px;color:var(--mut)}
.vsb{background:var(--pri);color:#fff;border-radius:50%;width:44px;height:44px;display:grid;place-items:center;font-weight:900;font-family:Arial}
.pc{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.pc h3,.card h3{font-size:16px;margin:4px 0 8px;color:var(--ink)}
.pc ul{margin:0;padding-inline-start:18px}
.so{display:flex;justify-content:space-between;padding:8px 12px;border-radius:9px;color:var(--ink);font-size:14px;border:1px solid transparent;text-decoration:none!important}
.so.lo{background:var(--buy-soft);border-color:rgba(5,150,105,.25);font-weight:700}
.so:hover{background:var(--pri-soft)}
.sc{margin-bottom:12px}
.cmpt,.lp{background:var(--surf);color:var(--ink);border-radius:20px;border:1px solid var(--line);box-shadow:var(--sh);padding:22px;margin:24px 0}
.cmpt h2,.lp h2{margin:8px 0 6px;font-size:23px;color:var(--ink)}
.cmpt .tag{background:#fef3c7;color:#92400e;border-radius:999px;padding:3px 12px;font-size:12px;font-weight:700}
.cmpt .qk{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}
.cmpt .qk button{font:inherit;font-size:13px;background:var(--surf2);border:1px solid var(--line);color:var(--ink);border-radius:999px;padding:6px 14px;cursor:pointer}
.cmpt .qk button:hover{border-color:var(--pri);color:var(--pri)}
.cmpt .sel{display:grid;grid-template-columns:1fr auto 1fr;gap:14px;align-items:end;margin:16px 0}
.cmpt label{font-size:13px;color:var(--mut);display:flex;flex-direction:column;gap:6px;font-weight:700}
.cmpt select{width:100%;height:44px;border:1px solid var(--line);border-radius:12px;padding:0 10px;font:inherit;background:var(--surf2);color:var(--ink)}
.xvs{width:42px;height:42px;border-radius:50%;background:var(--pri);color:#fff;display:grid;place-items:center;font-weight:800}
.cmpt .tw{overflow-x:auto;border:1px solid var(--line);border-radius:14px}
.cmpt table{min-width:560px}
.win{background:var(--buy-soft);color:var(--buy);border-radius:999px;padding:1px 8px;font-size:11px;font-weight:800;margin-inline-start:6px;white-space:nowrap}
#cnote{display:none;background:#fef3c7;color:#78350f;border-radius:12px;padding:10px 14px;margin:10px 0;font-size:14px}
#cnote button{font:inherit;font-size:13px;margin-inline-start:6px;border:1px solid #d97706;background:#fff;color:#78350f;border-radius:999px;padding:3px 12px;cursor:pointer}
.calx{background:linear-gradient(135deg,#0f172a,#1e3a8a);color:#fff;border-radius:22px;padding:24px;margin:20px 0;display:grid;grid-template-columns:1fr 1.8fr;gap:20px}
.calx h2,.calx h3{margin:0;color:#fff}
.calx .pill2{display:inline-block;background:rgba(16,185,129,.22);color:#6ee7b7;border-radius:999px;padding:3px 12px;font-size:12px;font-weight:700}
.calx .ctl2{background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.14);border-radius:16px;padding:16px;display:flex;flex-direction:column;gap:12px;margin-top:12px}
.calx label{font-size:13px;color:#dbeafe;display:flex;flex-direction:column;gap:6px}
.calx select,.calx input[type=number]{height:44px;border-radius:10px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.1);color:#fff;font:inherit;padding:0 10px}
.calx select option{color:#0f172a}
.plans{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}
.plan{background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.15);border-radius:16px;padding:18px;display:flex;flex-direction:column;gap:8px}
.plan .pt{display:flex;justify-content:space-between;align-items:center;font-size:12px;color:#dbeafe}
.plan .pt b{background:rgba(255,255,255,.14);border-radius:999px;padding:2px 10px}
.plan .big{font-size:27px;font-weight:800;color:#93c5fd}
.plan .sm{font-size:12.5px;color:#cbd5e1}
.plan .go{margin-top:auto;text-align:center;background:var(--buy);color:#fff!important;border-radius:10px;padding:10px;font-weight:700;text-decoration:none!important}
.pf-box{background:linear-gradient(135deg,#0f172a,#1e3a8a);color:#fff;border-radius:20px;padding:22px;margin:16px 0;box-shadow:var(--sh)}
.pf-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
.pf-box label{font-size:13px;color:#dbeafe;display:flex;flex-direction:column;gap:6px;font-weight:700}
.pf-box select,.pf-box input[type=number]{height:44px;border-radius:10px;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.1);color:#fff;font:inherit;padding:0 10px}
.pf-box select option{color:#0f172a}
.pf-box input[type=range]{width:100%}
.pf-rk{display:inline-flex;align-self:flex-start;background:var(--pri-soft);color:var(--pri-ink);border:1px solid rgba(29,78,216,.2);border-radius:999px;font-size:11.5px;font-weight:800;padding:2px 10px}
.gtabs{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}
.gtabs button{font:inherit;font-size:13.5px;font-weight:700;background:var(--surf2);border:1px solid var(--line);color:var(--ink);border-radius:999px;padding:7px 16px;cursor:pointer}
.gtabs button.on{background:var(--pri);color:#fff;border-color:var(--pri)}
.gg{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:14px}
.gc{display:flex;flex-direction:column;gap:8px;background:var(--surf2);border:1px solid var(--line);border-radius:16px;padding:16px;color:var(--ink);text-decoration:none!important}
.gc:hover{border-color:var(--pri)}
.gc .gm{display:flex;justify-content:space-between;font-size:12px;color:var(--mut)}
.gc .gm b{background:var(--pri-soft);color:var(--pri-ink);border-radius:8px;padding:2px 10px}
.gc .gt2{font-weight:800;font-size:16.5px;line-height:1.45}
.gc .gs{color:var(--mut);font-size:13.5px}
.gc .gr{margin-top:auto;color:var(--pri);font-weight:700;font-size:13.5px;border-top:1px solid var(--line);padding-top:10px}
.trust{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px;margin:26px 0}
.trust div{background:var(--surf);border:1px solid var(--line);border-radius:14px;padding:14px 16px;font-size:13.5px;color:var(--mut);box-shadow:var(--sh)}
.trust b{display:block;color:var(--ink);font-size:15.5px;margin-bottom:3px}
.sts{display:flex;gap:8px;flex-wrap:wrap;margin:6px 0}
.sts span{background:var(--surf);border:1px solid var(--line);border-radius:999px;padding:5px 14px;font-size:13px;font-weight:700;color:var(--ink)}
.cc2{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px;margin:12px 0}
.cc2>a,.cc2>.card{background:var(--surf);border:1px solid var(--line);border-radius:14px;padding:14px 16px;text-decoration:none!important;color:var(--ink);box-shadow:var(--sh)}
.cc2 b{font-size:16px}.cc2 p{margin:6px 0 0;color:var(--mut);font-size:13.5px}
footer{margin:36px 0 28px;color:var(--mut);font-size:13px}
footer .card{background:var(--surf);color:var(--mut);border:1px solid var(--line);padding:22px}
footer a{color:var(--pri)}
.calin{display:flex;gap:14px;flex-wrap:wrap}.calin label{display:flex;flex-direction:column;gap:4px;font-weight:700;font-size:14px}.calin input,.calin select{font:inherit;padding:8px 12px;border:1px solid var(--line);border-radius:10px;background:var(--surf2);color:var(--ink);min-width:180px}
@media(max-width:860px){.calx{grid-template-columns:1fr}.plans{grid-template-columns:1fr}}
@media(max-width:700px){
  .dev{grid-template-columns:1fr}.dev-img img{height:190px}
  .vs{grid-template-columns:1fr 1fr}.vsb{display:none}.pc{grid-template-columns:1fr}
  .cmpt .sel,.pf-grid{grid-template-columns:1fr}.xvs{margin:0 auto}
  .grid{grid-template-columns:repeat(2,1fr);gap:10px}
  .dc{padding:10px}.dc .im{height:126px}.dc .im img{height:110px}.dc .pr-num{font-size:16.5px}.dc .n{font-size:13.5px}
  .hero2.cx{padding:24px 14px 20px;border-radius:18px}.hero2.cx h1{font-size:23px;min-height:2.7em}
  /* reserve the filter row height so a font swap cannot resize it */
  .hero2 .fr{min-height:120px}
  h1{font-size:22px}
  /* nav wraps instead of scrolling sideways on phones */
  .tn{flex-wrap:wrap;overflow-x:visible;justify-content:center;gap:4px;padding:2px 0}
  .tn a{padding:5px 8px;font-size:12px}
  /* 24px tap targets: range sliders */
  input[type=range]{min-height:24px}
  /* 24px tap targets for inline text links */
  footer a,.cr a,.sec a,main p a:not(.btn):not(.btn-buy):not(.btn-sec),main li a:not(.btn):not(.btn-buy):not(.btn-sec),main td a:not(.btn):not(.btn-buy):not(.btn-sec),main th a{display:inline-block;min-height:24px;line-height:24px}
}
@media(max-width:380px){
  /* keep the header top row on one line on the narrowest phones */
  .logo{font-size:13px;gap:4px}
  .logo i{width:26px;height:26px;font-size:13px}
  .cur a{padding:3px 4px;font-size:10.5px}
  .tg{width:28px;height:28px}
}
`;
export const GUIDEJS = String.raw`(function(){var t=document.querySelectorAll('.gtabs button'),c=document.querySelectorAll('.gg .gc');[].forEach.call(t,function(b){b.onclick=function(){[].forEach.call(t,function(x){x.classList.remove('on');x.setAttribute('aria-pressed','false')});b.classList.add('on');b.setAttribute('aria-pressed','true');var k=b.getAttribute('data-k');[].forEach.call(c,function(e){e.style.display=(!k||e.getAttribute('data-k')===k)?'':'none'})}})})();`;
