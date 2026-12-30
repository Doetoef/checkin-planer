const $=id=>document.getElementById(id), KEY='checkin-planer-v1';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let S={places:[],log:[],pts:5,secs:5,park:2};
try{ S={...S,...JSON.parse(localStorage.getItem(KEY)||'{}')}; }catch(e){}
const save=()=>{ try{ localStorage.setItem(KEY,JSON.stringify(S)); }catch(e){ alert('Speichern ging nicht: '+e.message); } };
const day=(t=Date.now())=>{ const d=new Date(t); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); };
const doneToday=id=>S.log.some(l=>l.id===id&&day(l.t)===day());
const dist=(a,b)=>{ const r=Math.PI/180,x=Math.sin((b.lat-a.lat)*r/2),y=Math.sin((b.lng-a.lng)*r/2); return 12742000*Math.asin(Math.sqrt(x*x+Math.cos(a.lat*r)*Math.cos(b.lat*r)*y*y)); };
const min=s=>{ const m=Math.round(s/60); return m<60?m+' Min.':Math.floor(m/60)+' Std. '+m%60+' Min.'; };
const SPEED={foot:1.3,bike:4.2,car:8}, FAST={foot:1.7,bike:7,car:25}, GM={foot:'walking',bike:'bicycling',car:'driving'};

/* --- Karte --- */
const map=L.map('map',{preferCanvas:true}).setView([52.51,13.4],12);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap-Mitwirkende'}).addTo(map);
const dots=L.layerGroup().addTo(map), routeL=L.layerGroup().addTo(map); let me;
function drawDots(){ dots.clearLayers(); S.places.forEach(p=>{ const d=doneToday(p.id); L.circleMarker([p.lat,p.lng],{radius:6,weight:2,color:'#fff',fillColor:d?'#0a7a3d':'#6b6a64',fillOpacity:1}).bindPopup(esc(p.name)+(d?'<br>heute erledigt':'')).on('click',e=>choose(e)).addTo(dots); }); }

/* --- Externe Dienste --- */
async function getJson(u){ const c=new AbortController(), t=setTimeout(()=>c.abort(),15000); try{ const r=await fetch(u,{signal:c.signal}); if(!r.ok) throw Error('HTTP '+r.status); return await r.json(); } finally{ clearTimeout(t); } }
async function geocode(q){ const m=q.match(/^\s*(-?\d+\.\d+)\s*[,;]\s*(-?\d+\.\d+)\s*$/); if(m) return {lat:+m[1],lng:+m[2],name:q};
  const j=await getJson('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=de&q='+encodeURIComponent(q));
  if(!j.length) throw Error('Adresse nicht gefunden: '+q); return {lat:+j[0].lat,lng:+j[0].lon,name:j[0].display_name}; }
// Adresse für den Import suchen: erst genau, dann mit der ersten Nummer eines Bereichs (33-38 -> 33)
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function geoAddr(addr){ let rough=null; const m=addr.match(/^(.*?\d+\s?[a-z]?)\s?[-\/]\s?\d+\s?[a-z]?(,.*)$/i);
  for(const q of [addr,...(m?[m[1]+m[2]]:[])]){ await pause(1100);
    const j=await getJson('https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=1&countrycodes=de&q='+encodeURIComponent(q));
    if(j.length){ const g={lat:+j[0].lat,lng:+j[0].lon}; if(j[0].address?.house_number) return g; rough=rough||{...g,approx:true}; } }
  return rough; }
const osrm=(svc,mode,pts,q)=>getJson(`https://routing.openstreetmap.de/routed-${mode}/${svc}/v1/driving/${pts.map(p=>p.lng.toFixed(6)+','+p.lat.toFixed(6)).join(';')}?${q}`);
async function matrix(mode,pts){
  try{ const j=await osrm('table',mode,pts,'annotations=duration'); if(j.code!=='Ok') throw Error(j.code); return {D:j.durations.map(r=>r.map(x=>x??1e9)),est:false}; }
  catch(e){ return {D:pts.map(a=>pts.map(b=>dist(a,b)*1.3/SPEED[mode])),est:true}; } }
const locate=()=>new Promise((ok,no)=>navigator.geolocation?navigator.geolocation.getCurrentPosition(p=>ok({lat:p.coords.latitude,lng:p.coords.longitude,name:'Mein Standort'}),()=>no(Error('Standort nicht verfügbar. Erlaube den Zugriff oder gib eine Adresse ein.')),{enableHighAccuracy:true,timeout:15000}):no(Error('Dieser Browser liefert keinen Standort.')));

/* --- Route planen --- */
let mode='foot', kind='way', R=null;
const seg=(id,cb)=>$(id).onclick=e=>{ const b=e.target.closest('button'); if(!b) return; [...$(id).children].forEach(x=>{ x.classList.toggle('on',x===b); x.setAttribute('aria-pressed',x===b); }); cb(b.dataset.v); };
const parkShow=()=>{ $('parkBox').hidden=mode!=='car'||kind==='walk'; };
seg('mode',v=>{ mode=v; parkShow(); });
seg('kind',v=>{ kind=v; const w=v==='walk'; pick(null); $('toBox').hidden=v!=='way'; $('fromBox').hidden=$('modeBox').hidden=w; $('walkInfo').hidden=!w; $('go').textContent=w?'Top-Routen finden':'Beste Route finden'; parkShow(); $('budL').textContent=w?'Dauer des Spaziergangs (Minuten)':v==='tour'?'Gesamtzeit der Tour (Minuten)':'Umweg-Budget (Minuten zusätzlich)'; $('bud').value=v==='way'?10:60; });
['secs','park'].forEach(k=>{ $(k).value=S[k]; $(k).onchange=()=>{ S[k]=Math.max(0,+$(k).value||0); $(k).value=S[k]; save(); }; });
/* Start und Ziel: Adresse, aktueller Standort oder Punkt auf der Karte */
const HERE='Mein aktueller Standort', spot={from:null,to:null}, flag={}; let picking=null;
function mark(k,p){ flag[k]?.remove(); flag[k]=null; spot[k]=p; if(p) flag[k]=L.marker([p.lat,p.lng],{icon:L.divIcon({className:'',html:`<div class="pt">${k==='from'?'Start':'Ziel'}</div>`,iconSize:[0,0]}),interactive:false}).addTo(map); }
function pick(k){ picking=k; $('map').classList.toggle('pick',!!k); $('pickMsg').textContent=k?`Tippe auf der Karte auf ${k==='from'?'deinen Start':'dein Ziel'}.`:''; document.querySelectorAll('[data-pick]').forEach(b=>b.textContent=b.dataset.pick===k?'Abbrechen':'Auf Karte wählen'); if(k) $('pickMsg').scrollIntoView({block:'start'}); }
document.querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>pick(picking===b.dataset.pick?null:b.dataset.pick));
const choose=e=>{ if(!picking) return; const k=picking; map.closePopup(); mark(k,{lat:e.latlng.lat,lng:e.latlng.lng}); $(k).value=`Kartenpunkt (${e.latlng.lat.toFixed(5)}, ${e.latlng.lng.toFixed(5)})`; pick(null); $(k).scrollIntoView({block:'center'}); };
map.on('click',choose);
['from','to'].forEach(k=>{ $(k).oninput=()=>mark(k,null); $(k).onfocus=()=>$(k).select(); });
$('here').onclick=async()=>{ mark('from',null); $('from').value=HERE; $('msg').textContent='Suche deinen Standort …'; try{ const p=await locate(); if($('from').value===HERE&&!spot.from){ mark('from',p); spot.from=null; map.setView([p.lat,p.lng],15); } $('msg').textContent=''; }catch(e){ $('msg').textContent=e.message; } };
const point=async k=>{ const v=$(k).value.trim(); if(spot[k]) return spot[k]; if(k==='from'&&(!v||v===HERE)){ const p=await locate(); mark('from',p); spot.from=null; return p; } const p=await geocode(v); return p; };
$('go').onclick=async()=>{
  const b=$('go'); b.disabled=true; $('msg').textContent='Route wird berechnet …'; $('res').innerHTML=''; routeL.clearLayers(); R=null;
  try{
    const bud=+$('bud').value*60; if(!(bud>0)) throw Error('Bitte ein Zeitbudget über 0 angeben.');
    if(!S.places.length) throw Error('Noch keine Standorte. Importiere sie unter „Orte“ oder lade die Demo-Daten.');
    if(kind==='walk'){ await walk(bud); b.disabled=false; return; }
    if(kind==='way'&&!$('to').value.trim()) throw Error('Bitte ein Ziel eingeben.');
    const A=await point('from');
    const B=kind==='tour'?{...A}:await point('to');
    const dw=S.secs+(mode==='car'?S.park*60:0), direct=kind==='tour'?0:dist(A,B)*1.3/SPEED[mode];
    const c=S.places.filter(p=>!doneToday(p.id)).map(p=>({p,d:dist(A,p)+dist(p,B)}))
      .filter(x=>x.d/FAST[mode]+dw<=direct*1.5+bud*2).sort((a,b)=>a.d-b.d).slice(0,98).map(x=>x.p);
    const nodes=[A,B,...c], {D,est}=await matrix(mode,nodes); if(kind==='tour') D[0][1]=D[1][0]=0;
    if(D[0][1]>=1e9) throw Error('Zwischen Start und Ziel gibt es keine Verbindung.');
    const base=kind==='tour'?0:D[0][1]; let prev=[0,1];
    const vars=[.5,1,1.5,2].map(f=>{ prev=solve(D,base+bud*f,dw,{start:prev}); return {bud:bud*f,path:prev,cost:pathCost(D,prev,dw)}; });
    R={nodes,vars,base,full:c.length===98,est,mode,kind,sel:1}; $('msg').textContent=R.full&&vars[1].path.length>85?'Für die Berechnung zählen höchstens 98 Standorte in der Nähe. Bei so viel Zeit wäre eventuell noch mehr möglich.':est?'Der Routendienst war nicht erreichbar. Die Zeiten sind aus der Luftlinie geschätzt.':''; await show();
  }catch(e){ $('msg').textContent=e.message; } b.disabled=false; };
const street=p=>(p.address||p.name).split(',')[0].replace(/\s+\d.*$/,'');
function area(stops){ const n={}; stops.forEach(p=>{ const s=street(p); n[s]=(n[s]||0)+1; }); const top=Object.entries(n).sort((a,b)=>b[1]-a[1]).slice(0,2).map(x=>x[0]); const z={}; stops.forEach(p=>{ const m=(p.address||'').match(/\b\d{5}\b/); if(m) z[m[0]]=(z[m[0]]||0)+1; }); const plz=Object.entries(z).sort((a,b)=>b[1]-a[1])[0]; return top.join(' und ')+(plz?` (${plz[0]})`:''); }
async function walk(T){
  const time=(a,b)=>dist(a,b)*1.3/SPEED.foot, open=S.places.filter(p=>!doneToday(p.id));
  const {routes,est}=await findWalks(open,T,S.secs,time,async c=>{ const m=await matrix('foot',c); await pause(1000); return m; },5,async n=>{ $('msg').textContent=`Suche Top-Route ${n} von 5 …`; await pause(30); });
  if(!routes.length) throw Error('Keine passende Route gefunden. Erhöhe die Minuten.');
  R={walk:true,kind:'walk',mode:'foot',est,sel:0,vars:routes.map(x=>({...x,title:area(x.stops)}))}; $('msg').textContent=est?'Der Routendienst war nicht erreichbar. Die Zeiten sind teilweise aus der Luftlinie geschätzt.':''; await show(); }
async function show(){
  const r=R,v=r.vars[r.sel], stops=r.walk?v.stops:v.path.slice(1,-1).map(i=>r.nodes[i]), pts=r.walk?stops:v.path.map(i=>r.nodes[i]), way=r.kind==='way';
  // Google Maps nimmt höchstens 9 Zwischenstopps, längere Touren werden geteilt
  const links=[]; for(let i=0;i<pts.length-1;i+=10){ const s=pts.slice(i,i+11), f=p=>p.lat+','+p.lng;
    links.push('https://www.google.com/maps/dir/?api=1&travelmode='+GM[r.mode]+'&origin='+f(s[0])+'&destination='+f(s.at(-1))+(s.length>2?'&waypoints='+encodeURIComponent(s.slice(1,-1).map(f).join('|')):'')); }
  if(r.walk&&pts.length===1) links.push('https://www.google.com/maps/dir/?api=1&travelmode=walking&destination='+pts[0].lat+','+pts[0].lng);
  const first=r.walk?`<p>Start: ${esc(stops[0].name)}, ${esc(stops[0].address||'')}<br>Ende: ${esc(stops.at(-1).name)}, ${esc(stops.at(-1).address||'')}</p><a href="https://www.google.com/maps/dir/?api=1&amp;travelmode=transit&amp;destination=${stops[0].lat},${stops[0].lng}" target="_blank" rel="noopener"><button class="w">Anfahrt zum Startpunkt</button></a>`:'';
  $('res').innerHTML=`<div class="card">${r.walk?`<span class="mute">Platz ${r.sel+1}: ${esc(v.title)}</span><br>`:''}<b>${stops.length} Check-ins, ${stops.length*S.pts} Punkte</b><br><span class="mute">${min(v.cost)} insgesamt${way?`, davon ${min(Math.max(0,v.cost-r.base))} Umweg`:''}, inklusive ${S.secs} Sekunden pro Check-in${r.mode==='car'&&S.park?` und ${String(S.park).replace('.',',')} Min. Parken pro Stopp`:''}</span>
  ${first}${stops.length?links.map((l,i)=>`<a href="${esc(l)}" target="_blank" rel="noopener"><button class="p w">In Google Maps öffnen${links.length>1?` (Teil ${i+1} von ${links.length})`:''}</button></a>`).join(''):'<p>In diesem Budget liegt kein offener Standort. Erhöhe die Minuten.</p>'}</div>
  <div class="card"><table><tr><th>${r.walk?'Gegend':way?'Umweg-Budget':'Tourzeit'}</th><th>Check-ins</th><th>Punkte</th><th></th></tr>${r.vars.map((x,i)=>`<tr class="${i===r.sel?'sel':''}"><td>${r.walk?`${i+1}. ${esc(x.title)}`:min(x.bud)}</td><td>${cnt(x)}</td><td>${cnt(x)*S.pts}</td><td>${i===r.sel?'gewählt':`<button data-var="${i}">Wählen</button>`}</td></tr>`).join('')}</table></div>
  ${stops.length?`<div class="card">${stops.map((p,i)=>item(p,i+1)).join('')}</div>`:''}`;
  routeL.clearLayers(); const ll=pts.map(p=>[p.lat,p.lng]); map.fitBounds(L.latLngBounds(ll).pad(.15),{maxZoom:16});
  stops.forEach((p,i)=>L.marker([p.lat,p.lng],{icon:L.divIcon({className:'',html:`<div class="pin">${i+1}</div>`,iconSize:[28,28]})}).bindPopup(esc(p.name)).on('click',choose).addTo(routeL));
  let line=ll,dash='6 8'; if(!r.est&&pts.length>1) try{ const j=await osrm('route',r.mode,pts,'overview=full&geometries=geojson'); line=j.routes[0].geometry.coordinates.map(c=>[c[1],c[0]]); dash=null; }catch(e){}
  if(R===r&&r.vars[r.sel]===v) L.polyline(line,{color:'#2a78d6',weight:5,opacity:.8,dashArray:dash}).addTo(routeL);
}
const cnt=x=>x.stops?x.stops.length:x.path.length-2;
const item=(p,n)=>`<div class="li">${n?`<span class="num">${n}</span>`:''}<div>${esc(p.name)}<br><small>${esc(p.address||p.lat.toFixed(5)+', '+p.lng.toFixed(5))}${p.approx?'<br>Lage nur ungefähr':''}</small></div>${doneToday(p.id)?'<span class="ok">Erledigt</span>':`<button data-ci="${esc(p.id)}">Check-in erledigt</button>`}</div>`;
document.addEventListener('click',e=>{ const t=e.target.closest('button'); if(!t) return;
  if(t.dataset.var){ R.sel=+t.dataset.var; show(); $('res').scrollIntoView({block:'start'}); }
  if(t.dataset.ci){ const p=S.places.find(x=>x.id===t.dataset.ci); if(p&&!doneToday(p.id)){ S.log.push({id:p.id,name:p.name,t:Date.now(),pts:S.pts}); save(); t.outerHTML='<span class="ok">Erledigt</span>'; refresh(); if(near===p.id) $('live').textContent=''; } }
  if(t.dataset.undo){ S.log=S.log.filter(l=>l.t!==+t.dataset.undo); save(); refresh(); if(R) show(); }
  if(t.dataset.del&&confirm('Standort löschen?')){ S.places=S.places.filter(p=>p.id!==t.dataset.del); save(); refresh(); } });

/* --- Unterwegs-Modus: meldet sich in Reichweite, solange die App offen ist --- */
let watch=null,near=null,lock=null,ac=null;
const wake=async()=>{ try{ lock=await navigator.wakeLock?.request('screen'); }catch(e){} };
document.addEventListener('visibilitychange',()=>{ if(watch!==null&&!document.hidden) wake(); });
$('track').onclick=()=>{
  if(watch!==null){ navigator.geolocation.clearWatch(watch); watch=null; near=null; lock?.release(); lock=null; me?.remove(); me=null; $('track').textContent='Unterwegs-Modus starten'; $('live').textContent=''; return; }
  if(!navigator.geolocation){ $('live').textContent='Dieser Browser liefert keinen Standort.'; return; }
  ac=ac||new (window.AudioContext||window.webkitAudioContext)(); wake(); $('track').textContent='Unterwegs-Modus beenden'; $('live').textContent='Suche deinen Standort …';
  watch=navigator.geolocation.watchPosition(g=>{ const pos={lat:g.coords.latitude,lng:g.coords.longitude};
    me?me.setLatLng(pos):me=L.circleMarker(pos,{radius:8,color:'#fff',weight:3,fillColor:'#2a78d6',fillOpacity:1}).addTo(map);
    const n=S.places.filter(p=>!doneToday(p.id)).map(p=>({p,d:dist(pos,p)})).sort((a,b)=>a.d-b.d)[0];
    if(!n){ $('live').textContent='Kein offener Standort mehr für heute.'; return; }
    if(n.d<=50){ $('live').innerHTML=`<b>In Reichweite: ${esc(n.p.name)}</b> (${Math.round(n.d)} m)<br>Jetzt in der Treue-App einchecken, dann hier bestätigen. <button class="p w" data-ci="${esc(n.p.id)}">Check-in erledigt</button>`;
      if(near!==n.p.id){ near=n.p.id; navigator.vibrate?.([200,100,200]); const o=ac.createOscillator(); o.connect(ac.destination); o.start(); o.stop(ac.currentTime+.25); } }
    else{ near=null; $('live').textContent=`Nächster offener Standort: ${n.p.name}, ${n.d<1000?Math.round(n.d)+' m':(n.d/1000).toFixed(1).replace('.',',')+' km'} Luftlinie`; }
  },()=>{ $('live').textContent='Standort nicht verfügbar. Prüfe die Freigabe im Browser.'; },{enableHighAccuracy:true,maximumAge:3000}); };

/* --- Standorte importieren --- */
function parse(txt){ txt=txt.trim(); if(!txt) return [];
  if('[{'.includes(txt[0])){ const j=JSON.parse(txt), a=Array.isArray(j)?j:j.places||j.locations||j.data||[]; return a.map(o=>({name:o.name||o.title,address:o.address||'',lat:o.lat??o.latitude,lng:o.lng??o.lon??o.longitude})); }
  return txt.split(/\r?\n/).filter(l=>l.trim()).map(l=>{ const c=l.split(/\t|;/).map(s=>s.trim()); if(/^name$/i.test(c[0])) return null; const num=s=>s?+s.replace(',','.'):undefined; return {name:c[0],address:c[1]||'',lat:num(c[2]),lng:num(c[3]),approx:/^ungef/i.test(c[4]||'')}; }).filter(Boolean); }
const valid=p=>p.lat!=null&&p.lng!=null&&p.lat!==''&&p.lng!==''&&Math.abs(+p.lat)<=90&&Math.abs(+p.lng)<=180;
function add(p){ p={name:String(p.name),address:String(p.address||''),lat:+p.lat,lng:+p.lng,approx:!!p.approx}; const k=p.name.toLowerCase(), old=S.places.find(x=>x.name.toLowerCase()===k&&(p.address&&x.address?x.address===p.address:dist(x,p)<150));
  if(old){ Object.assign(old,p); return 0; } S.places.push({...p,id:'p'+Date.now().toString(36)+Math.random().toString(36).slice(2,7)}); return 1; }
async function imp(txt){ let neu=0,upd=0,skip=0,rough=0,fail=0,bad=[]; const m=$('impMsg'); $('imp').disabled=true;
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
$('q').oninput=()=>list();

/* --- Anzeigen --- */
function list(){ const q=$('q').value.toLowerCase(), a=S.places.filter(p=>(p.name+' '+p.address).toLowerCase().includes(q));
  $('plist').innerHTML=a.slice(0,100).map(p=>item(p)+`<button data-del="${esc(p.id)}">Löschen</button>`).join('')+(a.length>100?`<p class="mute">Die ersten 100 von ${a.length}. Nutze die Suche.</p>`:'')||'<p class="mute">Keine Standorte.</p>'; $('cnt').textContent=S.places.length; }
function dash(){ const now=new Date(), days=[...Array(14)].map((_,i)=>new Date(now.getFullYear(),now.getMonth(),now.getDate()-13+i,12).getTime());
  const sum=a=>a.reduce((s,l)=>s+l.pts,0), wk=days.slice(-7).map(d=>day(d)), uniq=new Set(S.log.map(l=>l.id)).size;
  $('tiles').innerHTML=[['Punkte gesamt',sum(S.log)],['Punkte in 7 Tagen',sum(S.log.filter(l=>wk.includes(day(l.t))))],['Check-ins heute',S.log.filter(l=>day(l.t)===day()).length],['Besuchte Standorte',uniq]].map(([a,b])=>`<div class="card"><span class="mute">${a}</span><b>${b}</b></div>`).join('');
  const v=days.map(d=>sum(S.log.filter(l=>day(l.t)===day(d)))), mx=Math.max(...v,5), W=336,bw=24, f=d=>new Date(d).getDate()+'.'+(new Date(d).getMonth()+1)+'.';
  $('chart').innerHTML=`<svg viewBox="0 0 ${W} 150" width="100%" role="img" aria-label="Punkte pro Tag, letzte 14 Tage"><line x1="0" x2="${W}" y1="125.5" y2="125.5" stroke="var(--line)"/>${v.map((x,i)=>{ const h=x/mx*100,X=i*bw+4,r=Math.min(4,h); return (x?`<path d="M${X} 125V${125-h+r}q0 ${-r} ${r} ${-r}h${16-2*r}q${r} 0 ${r} ${r}V125z" fill="var(--acc)"/>`:'')+(x&&x===Math.max(...v)&&v.indexOf(x)===i?`<text x="${X+8}" y="${119-h}" text-anchor="middle">${x}</text>`:'')+(i%3===1?`<text x="${X+8}" y="142" text-anchor="middle">${f(days[i])}</text>`:'')+`<rect x="${i*bw}" y="0" width="${bw}" height="126" fill="transparent" tabindex="0" data-tip="${f(days[i])}: ${x} Punkte"><title>${f(days[i])}: ${x} Punkte</title></rect>`; }).join('')}</svg>`;
  $('chart').onpointerover=e=>{ if(e.target.dataset.tip) $('tip').textContent=e.target.dataset.tip; };
  $('hist').innerHTML=S.log.slice().sort((a,b)=>b.t-a.t).slice(0,100).map(l=>`<div class="li"><div>${esc(l.name)}<br><small>${new Date(l.t).toLocaleString('de-DE',{dateStyle:'medium',timeStyle:'short'})}, ${l.pts} Punkte</small></div><button data-undo="${l.t}">Entfernen</button></div>`).join('')||'<p class="mute">Noch keine Check-ins erfasst.</p>'; }
$('chart').addEventListener('focusin',e=>{ if(e.target.dataset.tip) $('tip').textContent=e.target.dataset.tip; });
function refresh(){ list(); dash(); drawDots(); }
document.querySelector('nav').onclick=e=>{ const b=e.target.closest('button'); if(!b) return; document.querySelectorAll('nav button').forEach(x=>x.classList.toggle('on',x===b)); document.querySelectorAll('section').forEach(s=>s.classList.toggle('on',s.id===b.dataset.t)); if(b.dataset.t==='plan') map.invalidateSize(); };
refresh();
