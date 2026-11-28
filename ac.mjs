import fs from 'fs';
const seeds = ['سعر ايفون','سعر ايفون 17','سعر ايفون 16','سعر ايفون 15','سعر سامسونج','سعر سامسونج s25','سعر سامسونج a56','سعر سامسونج a36','سعر سامسونج a16','سعر شاومي','سعر ريدمي','سعر ريدمي نوت 14','سعر اوبو','سعر ريلمي','سعر انفنكس','سعر هونر','سعر فيفو','سعر ون بلس','سعر جوجل بيكسل','سعر ايباد','اسعار الموبايلات'];
const out = {};
for (const gl of ['eg','sa','ae']) {
  out[gl] = {};
  for (const q of seeds) {
    const u = 'https://suggestqueries.google.com/complete/search?client=firefox&hl=ar&gl='+gl+'&q='+encodeURIComponent(q);
    try { const r = await fetch(u, {headers:{'User-Agent':'Mozilla/5.0'}}); const j = await r.json(); out[gl][q] = j[1]; } catch(e) { out[gl][q] = ['ERR '+e.message]; }
    await new Promise(r=>setTimeout(r,700));
  }
}
fs.writeFileSync('data/autocomplete.json', JSON.stringify(out,null,1));
for (const q of seeds) console.log(q,'=>',(out.eg[q]||[]).slice(0,8).join(' | '));
