// تطبيع عناوين المنتجات وتحليل الموديل والسعة
const AR_MAP = [
  [/[آأإ]/g,'ا'],[/ى/g,'ي'],[/ة/g,'ه'],[/[ـًٌٍَُِّْ]/g,''],
];
export function arClean(s){ let t=String(s||''); for(const [r,x] of AR_MAP) t=t.replace(r,x); return t; }
const WORDS = [
  ['ايفون','iphone'],['فون','phone'],['ابل','apple'],['انفينيكس','infinix'],['انفينکس','infinix'],['انفنيكس','infinix'],['هواوي','huawei'],['هواوى','huawei'],['نوفا','nova'],['نوكيا','nokia'],['ايتل','itel'],['ناثينج','nothing'],['جيراسول','girasole'],['سامسونج','samsung'],['جالكسي','galaxy'],['جلاكسي','galaxy'],['شاومي','xiaomi'],['ريدمي','redmi'],['ريلمي','realme'],['انفنكس','infinix'],['انفينكس','infinix'],['اوبو','oppo'],['رينو','reno'],['هونر','honor'],['هواوي','huawei'],['فيفو','vivo'],['ون بلس','oneplus'],['بيكسل','pixel'],['جوجل','google'],['تكنو','tecno'],['تيكنو','tecno'],['سبارك','spark'],['كامون','camon'],['نوت','note'],['هوت','hot'],['سمارت','smart'],['بروماكس','pro max'],['ميني','mini'],['لايت','lite'],['برو','pro'],['ماكس','max'],['بلس','plus'],['بلاي','play'],['الترا','ultra'],['زد','z'],['فولد','fold'],['فليب','flip'],['جي تي','gt'],['اير','air'],['ماجيك','magic'],['بوكو','poco'],['ايباد','ipad'],['ايرباودز','airpods'],
];
export function normTitle(t){
  let s = arClean(t).toLowerCase().replace(/&quot;/g,'"').replace(/&amp;/g,'&');
  s = s.replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  for(const [a,b] of WORDS) s = s.split(arClean(a)).join(' '+b+' ');
  return s.replace(/\s+/g,' ').trim();
}
export function parseStorage(title){
  const s = normTitle(title).replace(/،/g,' ');
  const vals = [];
  const re = /(\d+(?:\.\d+)?)\s*(gb|tb|جيجابايت|جيجا|تيرابايت|تيرا|g\b)/gi;
  let m;
  while((m=re.exec(s))){
    let n=parseFloat(m[1]); const u=m[2].toLowerCase();
    const after = s.slice(m.index+m[0].length, m.index+m[0].length+8);
    if(/^\s*(ram|رام)/.test(after)) continue;
    if(u==='tb'||u.startsWith('تيرا')) n*=1024;
    vals.push(n);
  }
  const ok = vals.filter(v=>[32,64,128,256,512,1024,2048].includes(v));
  if(ok.length) return Math.max(...ok);
  // A store writes storage as "256B", "128/ 6GB", "(4+4/64)" or "(RAM:4,ROM:128)". These are only read when the
  // unit-bearing pass found nothing, and only a number from the closed set above is accepted, so a RAM figure,
  // a screen size or a battery can never be mistaken for a storage size.
  const alt=[];
  let m2;
  const re2=/\b(\d{2,4})\s*b\b/gi; while((m2=re2.exec(s))) alt.push(parseFloat(m2[1]));
  const re3=/\/\s*(\d{2,4})\b/g; while((m2=re3.exec(s))) alt.push(parseFloat(m2[1]));
  const re3b=/\b(\d{2,4})\s*\//g; while((m2=re3b.exec(s))) alt.push(parseFloat(m2[1]));
  const re3c=/\b(\d{2,4})\s*capacity/gi; while((m2=re3c.exec(s))) alt.push(parseFloat(m2[1]));
  const re4=/\(\s*\d+\s*\+\s*\d+\s*\/\s*(\d{2,4})\s*\)/g; while((m2=re4.exec(s))) alt.push(parseFloat(m2[1]));
  const re5=/rom\s*:?\s*(\d{2,4})/gi; while((m2=re5.exec(s))) alt.push(parseFloat(m2[1]));
  const ok2=alt.filter(v=>[32,64,128,256,512,1024,2048].includes(v));
  return ok2.length? Math.max(...ok2) : null;
}
export function parseRam(title){
  const s = normTitle(title);
  let m = s.match(/(\d+)\s*(?:gb|جيجا|جيجابايت|g)?\s*(?:ram|رام)/);
  if(m) return +m[1];
  m = s.match(/\d+\s*gb\s*\/\s*(\d+)\s*gb/); if(m && [2,3,4,6,8,12,16,24].includes(+m[1])) return +m[1];
  return null;
}
const BRANDS = {
  apple:{ar:'ايفون',en:'Apple',slug:'apple',label:'ابل'},
  samsung:{ar:'سامسونج',en:'Samsung',slug:'samsung',label:'سامسونج'},
  xiaomi:{ar:'شاومي',en:'Xiaomi',slug:'xiaomi',label:'شاومي'},
  oppo:{ar:'اوبو',en:'Oppo',slug:'oppo',label:'اوبو'},
  realme:{ar:'ريلمي',en:'Realme',slug:'realme',label:'ريلمي'},
  infinix:{ar:'انفنكس',en:'Infinix',slug:'infinix',label:'انفنكس'},
  honor:{ar:'هونر',en:'Honor',slug:'honor',label:'هونر'},
  vivo:{ar:'فيفو',en:'Vivo',slug:'vivo',label:'فيفو'},
  oneplus:{ar:'ون بلس',en:'OnePlus',slug:'oneplus',label:'ون بلس'},
  google:{ar:'جوجل بيكسل',en:'Google',slug:'google',label:'جوجل'},
  tecno:{ar:'تيكنو',en:'Tecno',slug:'tecno',label:'تيكنو'},
  huawei:{ar:'هواوي',en:'Huawei',slug:'huawei',label:'هواوي'},
  nothing:{ar:'ناثينج',en:'Nothing',slug:'nothing',label:'ناثينج'},
};
export { BRANDS };
const PRO = (x)=>x? x.replace(/\s+/g,' ').trim():'';
// يرجع {brand, key, nameEn, nameAr} أو null
// Words a store puts between the brand and the model ("OPPO Mobile A6X", "Xiaomi MOBILE 14C", "Honor Choice T10").
// They are dropped before matching so the model rule sees brand and model next to each other. Nothing that
// distinguishes one model from another (pro, max, ultra, lite, plus, fe, edge, air, mini, note) is ever dropped.
const FILLER = /\b(mobile|smartphone|smart phone|cell phone|dual sim|dual|sim|series|phone)\b/g;
export function parseModel(title){
  const full = normTitle(title).replace(FILLER,' ').replace(/\s+/g,' ').trim();
  let s = full;
  const plusAt = full.search(/\s\+\s/);
  if(plusAt > 0 && /(free|buds|earbuds|cover|case|gift|band|watch|charger|screen|هديه|هدية|شاحن|جراب|كفر)/i.test(full.slice(plusAt))) s = full.slice(0,plusAt).trim();
  if(/\b(case|cover|charger|cable|adapter|screen protector|glass|airpods|watch|buds|tablet|tab |ipad|laptop|macbook|strap|band)\b/.test(s) || /(جراب|كفر|شاحن|سماعه|ساعه)/.test(arClean(title))) return null;
  let m;
  if((m=s.match(/iphone\s*(\d{1,2})\s*(e)?\b\s*(pro max|pro|plus|mini)?/)) ){
    const gen=+m[1]; if(gen<11||gen>20) return null;
    const suf=[m[2]?'e':'',m[3]||''].join(' ').trim();
    const en=`iPhone ${gen}${m[2]||''}${m[3]?' '+cap(m[3]):''}`;
    const ar=`ايفون ${gen}${m[2]?'e':''}${m[3]?' '+arSuf(m[3]):''}`;
    return mk('apple',en,ar);
  }
  if(/iphone\s*air\b/.test(s)) return mk('apple','iPhone Air','ايفون اير');
  const samBrand=/samsung|جالكسي|جلاكسي/.test(s);
  const galAdj=/(?:^|[\s,،])galaxy\s*(?:z\s*(?:fold|flip)\s*\d+|s\s*\d{2}|a\s*\d{2}|m\s*\d{2}|f\s*\d{2})/.test(s);
  if((samBrand||galAdj) && (m=s.match(/(?:samsung\s*)?(?:galaxy\s*)?(z\s*(?:fold|flip)\s*\d+|s\s*\d{2}|a\s*\d{2}|m\s*\d{2}|f\s*\d{2})\s*(ultra|plus|\+|fe|edge)?/))){
    let core=m[1].replace(/\s+/g,'').toUpperCase().replace('Z','Z ').replace('FOLD','Fold ').replace('FLIP','Flip ').replace(/\s+/g,' ').trim();
    core=core.replace(/^Z (Fold|Flip)\s?(\d+)/,'Z $1$2').replace(/Z (Fold|Flip)(\d+)/,'Z $1 $2');
    const suf=m[2]==='+'?'plus':m[2]; 
    const en=`Samsung Galaxy ${core}${suf?' '+(suf==='fe'?'FE':cap(suf)):''}`;
    const ar=`سامسونج ${core.replace('Z Fold','زد فولد').replace('Z Flip','زد فليب')}${suf?' '+arSuf(suf):''}`;
    return mk('samsung',en,ar);
  }
  if((m=s.match(/(redmi note|xiaomi note|redmi|xiaomi a|poco)\s*([a-z]?\d{1,2}[a-z]?)\s*(pro\s*max|pro\s*\+|pro plus|pro|plus|ultra|max)?/))){
    const fam=m[1]==='xiaomi note'?'redmi note':m[1]==='xiaomi a'?'redmi':m[1];
    if(fam==='redmi'&&/^[a-z]?\d{1,2}[a-z]?$/.test(m[2])===false) return null;
    const num=m[1]==='xiaomi a'?'A'+m[2].toUpperCase():m[2].toUpperCase();
    const suf=m[3]?m[3].replace(/\s+/g,'').replace('proplus','pro+'):'';
    const en=`Xiaomi ${cap(fam)} ${num}${suf?' '+(suf==='pro+'?'Pro+':cap(suf.replace(/pro\s*max/,'pro max'))):''}`;
    const famAr=fam==='redmi note'?'ريدمي نوت':fam==='redmi'?'ريدمي':'بوكو';
    const ar=`${famAr} ${num}${suf?' '+(suf==='pro+'?'برو بلس':suf.replace(/pro\s*max/,'برو ماكس').replace(/^pro$/,'برو').replace(/^max$/,'ماكس').replace(/^ultra$/,'الترا').replace(/^plus$/,'بلس')):''}`;
    return mk('xiaomi',en,ar);
  }
  if((m=s.match(/xiaomi\s*(\d{2}[a-z]?)\s*(pro|ultra|t pro|t)?\b/)) && !/redmi|poco/.test(s)){
    const en=`Xiaomi ${m[1].toUpperCase()}${m[2]?' '+cap(m[2]):''}`; const ar=`شاومي ${m[1].toUpperCase()}${m[2]?' '+arSuf(m[2]):''}`; return mk('xiaomi',en,ar);
  }
  if((m=s.match(/oppo\s*(reno\s*\d{1,2}[a-z]?|find\s*x\d{1,2}[a-z]?|a\d{1,2}[a-z]?)\s*(pro\s*max|pro\s*\+|pro|f|fs|t)?\b/))){
    const core=m[1].replace(/\s+/g,' ').replace(/^reno(\d)/,'reno $1'); const suf=m[2]?m[2].replace(/\s+/g,'').replace('promax','pro max'):'';
    const en=`Oppo ${titleCase(core)}${suf?' '+(suf==='pro+'?'Pro+':suf==='pro max'?'Pro Max':cap(suf)):''}`;
    const ar=`اوبو ${core.replace('reno','رينو').toUpperCase()===core.toUpperCase()?core:core.replace('reno','رينو')}${suf?' '+(suf==='pro'?'برو':suf==='pro+'?'برو بلس':suf.toUpperCase()):''}`;
    return mk('oppo',en,ar);
  }
  if((m=s.match(/realme\s*(c\d{1,3}|gt\s*\d?[a-z]*|note\s*\d+|\d{1,2})\s*(pro\s*\+|pro plus|pro|plus|neo\s*\d*|\+|lite)?/))){
    const core=m[1].replace(/\s+/g,' ').toUpperCase(); const suf=m[2]?m[2].replace(/\s+/g,'').replace('proplus','pro+'):'';
    const en=`Realme ${core}${suf?' '+(suf==='pro+'?'Pro+':cap(suf)):''}`; const ar=`ريلمي ${core}${suf?' '+(suf==='pro+'?'برو بلس':arSuf(suf)):''}`; return mk('realme',en,ar);
  }
  if((m=s.match(/infinix\s*(hot|note|smart|zero|gt)\s*(edge|\d{1,3}[a-z]?)\s*(pro\s*\+|pro plus|pro|plus|play|i|s)?\b/))){
    const suf=m[3]?m[3].replace(/\s+/g,'').replace('proplus','pro+'):'';
    const en=`Infinix ${cap(m[1])} ${m[2].toUpperCase()}${suf?' '+(suf==='pro+'?'Pro+':cap(suf)):''}`;
    const fam={hot:'هوت',note:'نوت',smart:'سمارت',zero:'زيرو',gt:'جي تي'}[m[1]];
    const ar=`انفنكس ${fam} ${m[2].toUpperCase()}${suf?' '+(suf==='pro+'?'برو بلس':arSuf(suf)):''}`; return mk('infinix',en,ar);
  }
  if((m=s.match(/honor\s*(play\s*\d{1,3}[a-z]?|choice\s*t?\d{1,3}[a-z]?|t\d{1,3}[a-z]?|x\d{1,2}[a-z]?|magic\s*\d[a-z]*|\d{1,3}[a-z]?)\s*(pro\+?|lite|plus|5g)?\b/))){
    const sp=m[1].match(/^(play|choice|t)\s*([0-9]+[a-z]?)$/);
    const core=sp?(sp[1]==='t'?'T':cap(sp[1])+' ')+sp[2].toUpperCase():m[1].toUpperCase().replace(/\s+/g,' '); const suf=m[2]&&m[2]!=='5g'?m[2]:'';
    const en=`Honor ${core}${suf?' '+cap(suf):''}`; const ar=`هونر ${core}${suf?' '+arSuf(suf):''}`; return mk('honor',en,ar);
  }
  if((m=s.match(/vivo\s*(v\d{2}[a-z]?|y\d{2,3}[a-z]?|x\d{2,3}[a-z]*)\s*(pro|ultra|lite|plus|fe)?\b/))){
    const en=`Vivo ${m[1].toUpperCase()}${m[2]?' '+(m[2]==='fe'?'FE':cap(m[2])):''}`; const ar=`فيفو ${m[1].toUpperCase()}${m[2]?' '+arSuf(m[2]):''}`; return mk('vivo',en,ar);
  }
  if((m=s.match(/oneplus\s*(\d{1,2}[rts]?|nord\s*\w*\d*|ace\s*\d)\s*(pro)?/))){
    const en=`OnePlus ${m[1].toUpperCase()}${m[2]?' Pro':''}`; const ar=`ون بلس ${m[1].toUpperCase()}${m[2]?' برو':''}`; return mk('oneplus',en,ar);
  }
  if((m=s.match(/pixel\s*(\d{1,2}a?)\s*(pro xl|pro fold|pro|xl)?/)) && /google|pixel/.test(s)){
    const en=`Google Pixel ${m[1]}${m[2]?' '+titleCase(m[2]):''}`; const ar=`جوجل بيكسل ${m[1]}${m[2]?' '+arSuf(m[2]):''}`; return mk('google',en,ar);
  }
  if((m=s.match(/huawei\s*(nova\s*(?:y)?\s*\d{1,2}[a-z]*|y\d{1,2}[a-z]?)\s*(pro|max|lite|plus|se|i)?\b/))){
    const raw=m[1].replace(/\s+/g,' ');
    const en='Huawei '+raw.replace(/^nova/i,'Nova').replace(/^y(\d)/i,'Y$1').replace(/^nova\s+(\S)/i,(x,a)=>'Nova '+a.toUpperCase());
    const suf=m[2]?({pro:' برو',max:' ماكس',lite:' لايت',plus:' بلس',se:' SE',i:' i'}[m[2].toLowerCase()]||' '+cap(m[2])):'';
    const ar='هواوي '+raw.replace(/nova/i,'نوفا').replace(/(^|\s)y(\d)/i,(x,a,b)=>a+'Y'+b);
    return mk('huawei',en.trim()+(m[2]?' '+cap(m[2]):''),ar.trim()+suf);
  }
  if((m=s.match(/nothing\s*(?:phone\s*)?(?:\(\s*)?(3a|2a|1|3|4a)(?:\s*\))?\s*(pro)?\b/))){
    const suf=m[2]?' Pro':'';
    return mk('nothing',`Nothing Phone (${m[1].toUpperCase()})${suf}`,`ناثينج (${m[1].toUpperCase()})${suf?' برو':''}`);
  }
  if((m=s.match(/nothing\s*cmf\s*(?:phone\s*)?(\d[a-z]?)\s*(pro)?\b/))){
    return mk('nothing',`Nothing CMF Phone ${m[1].toUpperCase()}${m[2]?' Pro':''}`,`ناثينج CMF فون ${m[1].toUpperCase()}${m[2]?' برو':''}`);
  }
  if((m=s.match(/tecno\s*(spark\s*slim|spark\s*(?:go\s*)?\d{1,2}[a-z]?|camon\s*\d{2}|pova\s*\d)\s*(pro|plus)?/))){
    const en=`Tecno ${titleCase(m[1])}${m[2]?' '+cap(m[2]):''}`; const ar=`تيكنو ${m[1].replace('spark','سبارك').replace('camon','كامون')}${m[2]?' '+arSuf(m[2]):''}`; return mk('tecno',en,ar);
  }
  return null;
}
function cap(s){return s.split(' ').map(w=>w.charAt(0).toUpperCase()+w.slice(1)).join(' ');}
function titleCase(s){return cap(s);}
function arSuf(x){return {'pro max':'برو ماكس','pro':'برو','plus':'بلس','ultra':'الترا','fe':'FE','edge':'ايدج','mini':'ميني','lite':'لايت','max':'ماكس','xl':'XL','pro xl':'برو XL','t':'T','t pro':'T برو','play':'بلاي'}[x]||x.toUpperCase();}
function mk(brand,en,ar){
  const slug = en.toLowerCase().replace(/\+/g,'-plus').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  return {brand,nameEn:en,nameAr:ar,key:slug};
}
export function slugAr(s){ return arClean(s).replace(/[+]/g,' بلس ').replace(/[^\u0621-\u064Aa-zA-Z0-9]+/g,'-').replace(/^-|-$/g,'').toLowerCase(); }
