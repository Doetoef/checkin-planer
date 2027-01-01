/* --- Tour: führt von Halt zu Halt und ersetzt unterwegs die Karten-App --- */
const REACH=45, TURN={left:['corner-up-left','Links abbiegen'],right:['corner-up-right','Rechts abbiegen'],'slight left':['arrow-up-left','Leicht links halten'],'slight right':['arrow-up-right','Leicht rechts halten'],'sharp left':['corner-up-left','Scharf links abbiegen'],'sharp right':['corner-up-right','Scharf rechts abbiegen'],uturn:['rotate-ccw','Umkehren']};
let watch=null, pos=null, follow=true, lock=null, ac=null, leg=null, legBusy=false, legTry=0, H=null, here=false, html='';
const T=()=>{ if(S.tour&&!S.tour.end&&Date.now()-S.tour.t0>12*36e5) S.tour=null; return S.tour; };
const place=id=>S.places.find(p=>p.id===id);
const left=h=>h.ids.filter(id=>!doneToday(id)&&!S.tour.skip.includes(id)&&place(id));
const wake=async()=>{ try{ lock=await navigator.wakeLock?.request('screen'); }catch(e){} };
document.addEventListener('visibilitychange',()=>{ if(watch!==null&&!document.hidden) wake(); });
function startTour(t){ if(t) S.tour={...t,t0:Date.now(),skip:[]}; save(); R=null; routeL.clearLayers(); flag.from?.remove(); flag.to?.remove(); H=null; leg=null; here=false; follow=true; html=''; $('loc').classList.add('on');
  try{ ac=ac||new (window.AudioContext||window.webkitAudioContext)(); }catch(e){} view('tour'); wake(); drawTour();
  if(t&&!S.tip){ S.tip=true; save(); $('split').showModal(); }
  if(watch===null&&navigator.geolocation) watch=navigator.geolocation.watchPosition(g=>{ pos={lat:g.coords.latitude,lng:g.coords.longitude,acc:g.coords.accuracy}; showMe(pos,pos.acc); tick(); if(follow&&!here) map.setView([pos.lat,pos.lng],Math.max(16,map.getZoom())); },()=>{ if(!pos) paint('<h2>Standort nicht verfügbar</h2><p>Erlaube den Zugriff auf deinen Standort in den Einstellungen des Browsers.</p>'); },{enableHighAccuracy:true,maximumAge:2000});
  tick(); }
map.on('dragstart',()=>{ follow=false; $('loc').classList.remove('on'); });
function stopWatch(){ if(watch!==null) navigator.geolocation.clearWatch(watch); watch=null; lock?.release?.(); lock=null; legL.clearLayers(); routeL.clearLayers(); $('loc').classList.remove('on'); }
$('quit').onclick=()=>{ if(S.tour?.end||confirm('Tour beenden?')) finish(); };
/* Nächster Halt: nach Plan oder, ohne Plan, der nächstgelegene */
function nextHalt(){ const t=S.tour; if(!t.free) return t.halts.find(h=>left(h).length)||null;
  if(!pos) return null; const near=openPlaces().filter(p=>!t.skip.includes(p.id)).map(p=>({p,d:dist(pos,p)})).sort((a,b)=>a.d-b.d); if(!near.length) return null;
  if(H&&left(H).length&&near[0].d>dist(pos,H)*.6) return H;
  const h=groupHalts(near.slice(0,60).map(x=>x.p),dist).sort((a,b)=>dist(pos,a)-dist(pos,b))[0]; return {lat:h.lat,lng:h.lng,ids:h.places.map(p=>p.id)}; }
function tick(){ if(!T()||S.tour.end) return; if(S.tour.free&&!pos){ paint('<h2>Suche deinen Standort …</h2><p>Das dauert draußen nur wenige Sekunden.</p>'); hud(); return; }
  const n=here?H:nextHalt(); if(!n){ finish(); return; }
  if(n!==H){ H=n; leg=null; legTry=0; drawTour(); }
  const d=pos?dist(pos,H):Infinity;
  if(!here&&pos&&(d<=25||left(H).every(id=>dist(pos,place(id))<=REACH))) arrive();
  else if(here&&!H.manual&&d>120){ here=false; drawTour(); }
  here?paintHere():paintGo(); hud(); }
function arrive(){ here=true; $('sheet').scrollTop=0; H.list=null; H.ts=[]; navigator.vibrate?.([200,100,200]); try{ const o=ac.createOscillator(),g=ac.createGain(); g.gain.value=.2; o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime+.25); }catch(e){} if(pos) map.setView([H.lat,H.lng],18); }
function hud(){ const t=S.tour, done=S.log.filter(l=>l.t>=t.t0).length, rest=t.free?0:t.halts.reduce((s,h)=>s+left(h).length,0); $('hudN').textContent=t.free?pl(done,'Check-in','Check-ins'):`${done} von ${done+rest} Check-ins`; $('hudP').textContent=done*S.pts+' Punkte'; $('hudB').parentElement.hidden=!!t.free; $('hudB').style.width=(done+rest?done/(done+rest)*100:0)+'%'; }
function drawTour(){ routeL.clearLayers(); const t=S.tour; if(!t||t.end) return; (t.free?(H?[H]:[]):t.halts).forEach((h,i)=>{ const n=left(h).length; if(n) L.marker([h.lat,h.lng],{icon:pinIcon(t.free?'':i+1,n,h===H),zIndexOffset:h===H?500:0}).addTo(routeL); }); }
/* Wegstrecke zum nächsten Halt */
async function getLeg(){ if(legBusy||!pos||!H||Date.now()-legTry<15000) return; legBusy=true; legTry=Date.now(); const h=H;
  try{ const j=await osrm('route',S.tour.mode,[pos,h],'overview=full&geometries=geojson&steps=true'), r=j.routes[0], line=r.geometry.coordinates.map(c=>({lat:c[1],lng:c[0]})); let a=0;
    if(H===h&&!here){ leg={line,len:r.distance,steps:r.legs[0].steps.map(s=>{ const o={at:a,type:s.maneuver.type,mod:s.maneuver.modifier,name:s.name}; a+=s.distance; return o; })}; legL.clearLayers(); drawLine(line.map(p=>[p.lat,p.lng]),legL); paintGo(); } }catch(e){} legBusy=false; if(H!==h){ legTry=0; if(H&&!here) getLeg(); } }
function along(){ const k=Math.cos(pos.lat*Math.PI/180)*111320, X=p=>[(p.lng-pos.lng)*k,(p.lat-pos.lat)*111320]; let best={off:Infinity,at:0}, sum=0; for(let i=1;i<leg.line.length;i++){ const a=X(leg.line[i-1]), b=X(leg.line[i]), dx=b[0]-a[0], dy=b[1]-a[1], q=dx*dx+dy*dy, u=q?Math.max(0,Math.min(1,-(a[0]*dx+a[1]*dy)/q)):0, off=Math.hypot(a[0]+u*dx,a[1]+u*dy), l=Math.sqrt(q); if(off<best.off-1) best={off,at:sum+u*l}; sum+=l; } best.at*=sum?leg.len/sum:1; return best; }
const WIND=['Norden','Nordosten','Osten','Südosten','Süden','Südwesten','Westen','Nordwesten'];
function paint(h){ if(h!==html){ html=h; $('tour').innerHTML=h; } document.body.classList.toggle('arrived',here); }
function paintGo(){ const ids=left(H), P=ids.map(place); let d=pos?dist(pos,H):null, icon='arrow-up', text='Suche deinen Standort …', big='…';
  if(pos){ big=metres(d); const y=(H.lat-pos.lat), x=(H.lng-pos.lng)*Math.cos(pos.lat*Math.PI/180); text='Richtung '+WIND[Math.round(Math.atan2(x,y)/Math.PI*4+8)%8]; icon='navigation';
    if(leg){ const a=along(); if(a.off>45) getLeg(); else{ const s=leg.steps.find(s=>s.at>a.at+5&&s.type!=='depart'&&(s.type==='arrive'||TURN[s.mod])), rest=Math.max(0,leg.len-a.at); big=metres(rest);
        if(s&&s.type!=='arrive'){ const t=TURN[s.mod]; icon=t[0]; text=`In ${metres(s.at-a.at)} ${t[1].toLowerCase()}${s.name?' ('+s.name+')':''}`; } else { icon='arrow-up'; text='Geradeaus bis zum Halt'; } } } else getLeg(); }
  paint(`<div class="turn"><span>${ico(icon,32)}</span><div><strong>${big}</strong><p>${esc(text)}</p></div></div><div class="next"><b>Nächster Halt: ${P.length} ${P.length===1?'Check-in':'Check-ins'}</b><p>${P.map(p=>esc(p.name+(p.address?', '+p.address.split(',')[0]:''))).join('<br>')}</p></div>
  <div class="acts"><button class="cta" data-a="here">${ico('map-pin')}Ich bin da</button><button class="sec" data-a="skip">${ico('skip-forward')}Auslassen</button></div>${S.tour.mode==='car'?`<div class="acts"><a style="flex:1" href="https://www.google.com/maps/dir/?api=1&amp;travelmode=driving&amp;destination=${H.lat},${H.lng}" target="_blank" rel="noopener">Mit Sprachansage in Google Maps</a></div>`:''}`); }
/* Am Halt: alle Läden in Reichweite als Liste zum Abhaken */
function paintHere(){ const t=S.tour; if(!H.list) H.list=left(H); if(pos) openPlaces().forEach(p=>{ if(!t.skip.includes(p.id)&&!H.list.includes(p.id)&&dist(pos,p)<=REACH) H.list.push(p.id); });
  const P=H.list.map(place).filter(p=>p&&!t.skip.includes(p.id)), open=P.filter(p=>!doneToday(p.id)); if(!open.length){ advance(); return; }
  paint(`<h2>${P.length===1?'Hier einchecken':`${P.length} Check-ins an diesem Halt`}</h2><p>In der Treue-App einchecken, dann hier abhaken.</p>${P.map(p=>`<div class="chk${doneToday(p.id)?' done':''}"><button class="ci" data-c="${esc(p.id)}" aria-pressed="${doneToday(p.id)}"><i>${ico('check',20)}</i><span><b>${esc(p.name)}</b><small>${esc((p.address||'').split(',')[0])}${p.approx?' (Lage nur ungefähr)':''}</small></span></button>${doneToday(p.id)?'':`<button class="no" data-f="${esc(p.id)}">Ging nicht</button>`}</div>`).join('')}${pos&&pos.acc>50?`<p class="warn">${ico('triangle-alert',18)}GPS gerade ungenau (±${Math.round(pos.acc)} m)</p>`:''}
  <div class="acts stick">${open.length>1?`<button class="cta" data-a="all">${ico('check')}Alle ${open.length} erledigt</button>`:`<button class="cta" data-a="all">${ico('check')}Erledigt</button>`}<button class="sec" data-a="skip">${ico('skip-forward')}Weiter</button></div>`); }
function advance(){ const ts=H.ts||[], h=H, n=ts.length; here=false; H=null; leg=null; legL.clearLayers(); follow=true; $('loc').classList.add('on'); html='';
  if(n) toast(`${pl(n,'Check-in','Check-ins')}, +${n*S.pts} Punkte`,()=>{ unlog(ts); if(!S.tour) return; if(S.tour.end){ delete S.tour.end; startTour(null); } h.ts=[]; h.list=null; h.manual=true; H=h; here=true; drawTour(); tick(); });
  tick(); if(pos&&!here&&S.tour&&!S.tour.end) map.setView([pos.lat,pos.lng],17); }
$('tour').onclick=e=>{ const b=e.target.closest('button'); if(!b) return; const d=b.dataset, t=S.tour;
  if(d.c){ if(doneToday(d.c)){ const ts=S.log.filter(l=>l.id===d.c&&day(l.t)===day()).map(l=>l.t); unlog(ts); H.ts=H.ts.filter(x=>!ts.includes(x)); } else H.ts.push(...checkin([d.c])); tick(); }
  if(d.f){ const p=place(d.f); S.fail.push({id:p.id,name:p.name,address:p.address,t:Date.now(),d:pos?dist(pos,p):null,acc:pos?.acc,pos:pos&&{lat:pos.lat,lng:pos.lng}}); t.skip.push(p.id); save(); tick(); toast('Notiert. Du findest es unter „Orte“.'); }
  if(d.a==='here'){ H.manual=true; arrive(); tick(); }
  if(d.a==='all'){ H.ts.push(...checkin(H.list.filter(id=>!t.skip.includes(id)&&!doneToday(id)))); tick(); }
  if(d.a==='skip'){ t.skip.push(...(here?H.list:H.ids).filter(id=>!doneToday(id)&&!t.skip.includes(id))); save(); here?advance():(H=null,leg=null,legL.clearLayers(),tick()); }
  if(d.a==='end') close(); };
function close(){ $('toast').hidden=true; S.tour=null; save(); H=null; view('form'); resume(); }
function finish(){ const t=S.tour; if(!t) return; if(t.end){ close(); return; } const l=S.log.filter(x=>x.t>=t.t0), dur=(Date.now()-t.t0)/1000; t.end=Date.now(); save(); here=false; stopWatch(); hud();
  paint(`<h2>${l.length?'Tour geschafft':'Tour beendet'}</h2><div class="sum"><div><b>${l.length}</b>${l.length===1?'Check-in':'Check-ins'}</div><div><b>${l.length*S.pts}</b>Punkte</div><div><b>${Math.round(dur/60)}</b>Minuten</div></div>${l.length>1?`<p class="hint" style="margin-top:10px">Im Schnitt ein Check-in alle ${dur/l.length<90?Math.round(dur/l.length)+' Sekunden':(dur/l.length/60).toFixed(1).replace('.',',')+' Minuten'}, Wege eingerechnet.</p>`:''}<div class="acts"><button class="cta" data-a="end">Fertig</button></div>`); }

setKind('walk'); sel('mode','foot'); hereChip(); if(S.tour?.end) S.tour=null; tab('plan'); refresh();
if(S.places.length){ const la=S.places.map(p=>p.lat).sort((a,b)=>a-b), ln=S.places.map(p=>p.lng).sort((a,b)=>a-b); map.setView([la[la.length>>1],ln[ln.length>>1]],13); }
if('serviceWorker' in navigator&&location.protocol==='https:') navigator.serviceWorker.register('sw.js').catch(()=>{});
