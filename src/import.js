/* --- Standorte importieren --- */
function parse(txt){ txt=txt.trim(); if(!txt) return [];
  if('[{'.includes(txt[0])){ const j=JSON.parse(txt), a=Array.isArray(j)?j:j.places||j.locations||j.data||[]; return a.map(o=>({name:o.name||o.title,address:o.address||'',lat:o.lat??o.latitude,lng:o.lng??o.lon??o.longitude})); }
  return txt.split(/\r?\n/).filter(l=>l.trim()).map(l=>{ const c=l.split(/\t|;/).map(s=>s.trim()); if(/^name$/i.test(c[0])) return null; const num=s=>s?+s.replace(',','.'):undefined; return {name:c[0],address:c[1]||'',lat:num(c[2]),lng:num(c[3]),approx:/^ungef/i.test(c[4]||'')}; }).filter(Boolean); }
const valid=p=>p.lat!=null&&p.lng!=null&&p.lat!==''&&p.lng!==''&&Math.abs(+p.lat)<=90&&Math.abs(+p.lng)<=180;
function add(p){ p={name:String(p.name),address:String(p.address||''),lat:+p.lat,lng:+p.lng,approx:!!p.approx}; const k=p.name.toLowerCase(), old=S.places.find(x=>x.name.toLowerCase()===k&&(p.address&&x.address?x.address===p.address:dist(x,p)<150));
  if(old){ Object.assign(old,p); return 0; } S.places.push({...p,id:'p'+Date.now().toString(36)+Math.random().toString(36).slice(2,7)}); return 1; }
async function imp(txt){ let neu=0,upd=0,skip=0,rough=0,fail=0,bad=[]; const m=$('impMsg'); $('imp').disabled=true; $('impBox').open=true;
  try{ const a=parse(txt); for(let i=0;i<a.length;i++){ const p=a[i];
      if(!p.name){ bad.push('Zeile '+(i+1)); continue; }
      if(!valid(p)){ if(!p.address){ bad.push(p.name); continue; } if(S.places.some(x=>!x.approx&&x.name.toLowerCase()===String(p.name).toLowerCase()&&x.address===p.address)){ skip++; continue; }
        m.textContent=`Suche Koordinaten: ${i+1} von ${a.length}. Bitte die App offen lassen.`;
        try{ const g=await geoAddr(p.address); fail=0; if(g){ Object.assign(p,g); if(g.approx) rough++; } else bad.push(p.name+', '+p.address); }
        catch(e){ if(++fail>=3) throw Error('Die Adresssuche ist nicht erreichbar. Bereits gefundene Standorte sind gespeichert, starte den Import später einfach erneut.'); bad.push(p.name+', '+p.address); }
        if(!valid(p)) continue; }
      add(p)?neu++:upd++; save(); }
    m.textContent=`${neu} neu, ${upd} aktualisiert${skip?`, ${skip} schon vorhanden`:''}${rough?`, ${rough} nur ungefähr verortet`:''}${bad.length?'. Nicht übernommen: '+bad.join(', '):''}.`; if(neu+upd) $('txt').value=''; save(); refresh();
  }catch(e){ m.textContent='Import abgebrochen: '+e.message; refresh(); } $('imp').disabled=false; }
$('imp').onclick=()=>imp($('txt').value);
$('file').onchange=async e=>{ if(e.target.files[0]) await imp(await e.target.files[0].text()); e.target.value=''; };
$('demo').onclick=()=>{ const r=makeRng(42); for(let i=1;i<=60;i++) add({name:'Demo-Standort '+i,address:'erfundener Punkt',lat:52.51+(r()-.5)*.07,lng:13.4+(r()-.5)*.13}); save(); refresh(); $('impMsg').textContent='60 erfundene Demo-Standorte geladen.'; };
$('undemo').onclick=()=>{ S.places=S.places.filter(p=>!/^Demo-Standort /.test(p.name)); S.log=S.log.filter(l=>!/^Demo-Standort /.test(l.name)); save(); refresh(); $('impMsg').textContent='Demo-Daten entfernt.'; };
const dl=(n,o)=>{ const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([JSON.stringify(o,null,1)],{type:'application/json'})); a.download=n; a.click(); };
$('share').onclick=()=>dl('standorte.json',{places:S.places.map(({id,...p})=>p)});
$('backup').onclick=()=>dl('checkin-backup-'+day()+'.json',S);
$('restore').onchange=async e=>{ try{ const o=JSON.parse(await e.target.files[0].text()); if(!Array.isArray(o.places)||!Array.isArray(o.log)) throw 0; if(confirm('Aktuelle Daten durch das Backup ersetzen?')){ S={...S,...o}; save(); refresh(); } }catch(x){ alert('Das ist keine gültige Backup-Datei.'); } e.target.value=''; };
