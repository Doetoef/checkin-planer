/* --- Route planen --- */
const HERE='Mein aktueller Standort', INFO={walk:'Findet die Gegenden mit den meisten Check-ins. Start und Ende sind frei.',way:'Nimmt auf deinem Weg möglichst viele Check-ins mit.',tour:'Startet und endet am selben Ort.'};
let mode='foot', kind='walk', R=null, budget={walk:60,way:10,tour:60}, spot={from:null,to:null}, flag={}, picking=null;
const sel=(id,v)=>[...$(id).children].forEach(b=>{ b.classList.toggle('on',b.dataset.v===v); b.setAttribute('aria-pressed',b.dataset.v===v); });
function mark(k,p){ flag[k]?.remove(); flag[k]=null; spot[k]=p; if(p) flag[k]=L.marker([p.lat,p.lng],{icon:L.divIcon({className:'',html:`<div class="pt">${k==='from'?'Start':'Ziel'}</div>`,iconSize:[0,0]}),interactive:false}).addTo(map); }
function setKind(v){ kind=v; sel('kind',v); $('kindInfo').textContent=INFO[v]; $('fromBox').hidden=$('modeBox').hidden=v==='walk'; $('toBox').hidden=v!=='way'; $('budL').textContent=v==='way'?'Umweg höchstens':'Deine Zeit'; $('bud').value=budget[v]; $('go').textContent=v==='walk'?'Beste Spaziergänge finden':'Beste Route finden'; $('msg').textContent=''; ['from','to'].forEach(k=>{ if(flag[k]) v==='walk'||(k==='to'&&v!=='way')?flag[k].remove():flag[k].addTo(map); }); }
$('kind').onclick=e=>{ const b=e.target.closest('button'); if(b) setKind(b.dataset.v); };
$('mode').onclick=e=>{ const b=e.target.closest('button'); if(b){ mode=b.dataset.v; sel('mode',mode); } };
const stepBud=d=>{ const s=kind==='way'?5:15, v=+$('bud').value||0; $('bud').value=budget[kind]=Math.max(5,d>0?Math.floor(v/s)*s+s:Math.ceil(v/s)*s-s); };
$('less').onclick=()=>stepBud(-1); $('more').onclick=()=>stepBud(1); $('bud').oninput=()=>budget[kind]=+$('bud').value; $('bud').onfocus=()=>$('bud').select();
/* Punkt auf der Karte wählen: Karte wird dafür groß */
function pick(k){ $('toast').hidden=true; picking=k; document.body.classList.toggle('pick',!!k); $('pickbar').hidden=!k; $('pickMsg').textContent=k?`Tippe auf ${k==='from'?'deinen Start':'dein Ziel'}`:''; }
document.querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>pick(b.dataset.pick)); $('pickX').onclick=()=>pick(null);
const choose=e=>{ if(!picking) return; const k=picking; setTimeout(()=>map.closePopup()); mark(k,{lat:e.latlng.lat,lng:e.latlng.lng}); $(k).value=`Kartenpunkt (${e.latlng.lat.toFixed(5)}, ${e.latlng.lng.toFixed(5)})`; hereChip(); pick(null); };
map.on('click',choose);
const hereChip=()=>$('here').classList.toggle('on',$('from').value===HERE);
['from','to'].forEach(k=>{ $(k).oninput=()=>{ mark(k,null); hereChip(); }; $(k).onfocus=()=>$(k).select(); });
$('from').value=HERE; $('here').onclick=()=>{ mark('from',null); $('from').value=HERE; hereChip(); findMe(); };
async function findMe(){ try{ const p=await locate(); showMe(p); map.setView([p.lat,p.lng],15); $('msg').textContent=''; }catch(e){ $('msg').textContent=e.message; } }
$('loc').onclick=()=>{ if(T()){ follow=true; $('loc').classList.add('on'); if(pos) map.setView([pos.lat,pos.lng],17); } else findMe(); };
async function point(k){ const v=$(k).value.trim(); if(spot[k]) return spot[k]; if(k==='from'&&(!v||v===HERE)){ const p=await locate(); showMe(p); return p; } const p=await geocode(v); return p; }
const stayFor=m=>h=>S.secs*h.places.length+(m==='car'?S.park*60:0);
const openPlaces=()=>{ const d=doneSet(); return S.places.filter(p=>!d.has(p.id)); };
$('go').onclick=async()=>{
  const b=$('go'), label=b.textContent; b.disabled=true; b.textContent='Wird berechnet …'; $('msg').textContent='';
  try{
    const bud=(+$('bud').value||0)*60; if(!(bud>0)) throw Error('Bitte eine Zeit über 0 Minuten angeben.');
    if(!S.places.length) throw Error('Noch keine Standorte. Importiere sie zuerst unter „Orte“.');
    const halts=groupHalts(openPlaces(),dist);
    if(kind==='walk'){ const time=(a,b)=>dist(a,b)*1.3/SPEED.foot;
      const {routes,est}=await findWalks(halts,bud,stayFor('foot'),time,async c=>{ const m=await matrix('foot',c); await pause(1000); return m; },5,async n=>{ b.textContent=`Spaziergang ${n} von 5 …`; await pause(30); });
      if(!routes.length) throw Error('Keine passende Route gefunden. Gib dir mehr Zeit.');
      R={kind,mode:'foot',est,sel:0,vars:routes.map(x=>({...x,title:area(x.halts)}))};
    }else{
      if(kind==='way'&&!$('to').value.trim()) throw Error('Bitte ein Ziel angeben.');
      const A=await point('from'), B=kind==='tour'?{...A}:await point('to'), stay=stayFor(mode), direct=kind==='tour'?0:dist(A,B)*1.3/SPEED[mode];
      const c=halts.map(h=>({h,d:dist(A,h)+dist(h,B)})).filter(x=>x.d/FAST[mode]+stay(x.h)<=direct*1.5+bud*2).sort((a,b)=>a.d-b.d).slice(0,98).map(x=>x.h);
      const {D,est}=await matrix(mode,[A,B,...c]); if(kind==='tour') D[0][1]=D[1][0]=0;
      if(D[0][1]>=1e9) throw Error('Zwischen Start und Ziel gibt es keine Verbindung.');
      const base=D[0][1], st=[0,0,...c.map(stay)], gain=gains(c); let prev=[0,1];
      const vars=[.5,1,1.5,2].map(f=>{ prev=solve(D,base+bud*f,st,{start:prev,gain}); const cost=pathCost(D,prev,st); return {halts:prev.slice(1,-1).map(i=>c[i-2]),n:pathGain(prev,gain),cost,ends:[A,B],title:kind==='way'?`${min(Math.max(0,cost-base))} Umweg`:`Rundtour bis ${min(bud*f)}`}; }).filter((v,i,a)=>v.n&&(!i||v.n>a[i-1].n));
      if(!vars.length) throw Error('In dieser Zeit liegt kein offener Standort. Gib dir mehr Zeit.');
      R={kind,mode,est,sel:Math.max(0,vars.findLastIndex(v=>v.cost<=base+bud+1)),vars}; }
    showResults();
  }catch(e){ $('msg').textContent=e.message; } b.disabled=false; b.textContent=label; };
const street=p=>(p.address||p.name).split(',')[0].replace(/\s+\d.*$/,'').replace(/str\.$/,'straße').replace(/Str\.$/,'Straße');
function area(H){ const n={}; H.forEach(h=>h.places.forEach(p=>{ const s=street(p); n[s]=(n[s]||0)+1; })); return Object.entries(n).sort((a,b)=>b[1]-a[1]).slice(0,2).map(x=>x[0]).join(' und '); }
const view=v=>{ ['form','res','tour'].forEach(k=>$(k).hidden=k!==v); $('sheet').scrollTop=0; document.body.classList.toggle('tour',v==='tour'); $('hud').hidden=v!=='tour'; if(v!=='tour') document.body.classList.remove('arrived'); };
const fit=ll=>requestAnimationFrame(()=>{ map.invalidateSize({pan:false}); map.fitBounds(L.latLngBounds(ll),{paddingTopLeft:[28,document.body.classList.contains('tour')?90:28],paddingBottomRight:[28,48],maxZoom:17}); });
function showResults(){ const r=R; view('res');
  $('res').innerHTML=`<div class="top"><button id="back" aria-label="Zurück">${ico('arrow-left')}</button><b>${r.kind==='walk'?`Deine besten Spaziergänge`:r.kind==='way'?'Auf deinem Weg':'Deine Rundtour'}</b></div>
  <div class="cards">${r.vars.map((v,i)=>`<button data-var="${i}"><strong>${v.n}<span>${v.n===1?'Check-in':'Check-ins'}</span></strong><em>${esc(v.title)}</em><small>${min(v.cost)}, ${pl(v.halts.length,'Halt','Halte')}, ${v.n*S.pts} Punkte</small></button>`).join('')}</div>${r.est?'<p class="warn">Routendienst nicht erreichbar, Zeiten sind geschätzt.</p>':''}<div id="rsel"></div>`;
  $('back').onclick=()=>{ R=null; routeL.clearLayers(); view('form'); }; $('res').querySelector('.cards').onclick=e=>{ const b=e.target.closest('button'); if(b){ r.sel=+b.dataset.var; drawVar(); } }; drawVar(); }
async function drawVar(){ const r=R, v=r.vars[r.sel], H=v.halts, ll=(v.ends?[v.ends[0],...H,v.ends[1]]:H).map(p=>[p.lat,p.lng]);
  $('res').querySelectorAll('.cards button').forEach((b,i)=>{ b.classList.toggle('on',i===r.sel); b.setAttribute('aria-pressed',i===r.sel); });
  $('rsel').innerHTML=`<div class="acts"><button class="cta" id="start">${ico('navigation')}Tour starten</button>${r.kind==='walk'?`<a href="https://www.google.com/maps/dir/?api=1&amp;travelmode=transit&amp;destination=${H[0].lat},${H[0].lng}" target="_blank" rel="noopener">${ico('train-front')}Anfahrt</a>`:''}</div>
  <details><summary>${ico('list')}${H.length===1?'Halt ansehen':`Alle ${H.length} Halte ansehen`}</summary>${H.map((h,i)=>`<div class="stop"><i>${i+1}</i><div>${h.places.map(p=>`<p>${esc(p.name)}<small>${esc(p.address||'')}${p.approx?' (Lage nur ungefähr)':''}</small></p>`).join('')}</div></div>`).join('')}</details>`;
  $('start').onclick=()=>startTour({halts:H.map(h=>({lat:h.lat,lng:h.lng,ids:h.places.map(p=>p.id)})),mode:r.mode});
  routeL.clearLayers(); H.forEach((h,i)=>L.marker([h.lat,h.lng],{icon:pinIcon(i+1,h.places.length)}).bindPopup(h.places.map(p=>esc(p.name)).join('<br>')).addTo(routeL)); fit(ll);
  let line=ll, dash='6 9'; if(!r.est&&ll.length>1) try{ const j=await osrm('route',r.mode,ll.map(c=>({lat:c[0],lng:c[1]})),'overview=full&geometries=geojson'); line=j.routes[0].geometry.coordinates.map(c=>[c[1],c[0]]); dash=null; }catch(e){}
  if(R===r&&r.vars[r.sel]===v&&!T()) drawLine(line,routeL,dash); }
const drawLine=(l,layer,dash)=>{ L.polyline(l,{color:'#fff',weight:9,opacity:.9,interactive:false}).addTo(layer); L.polyline(l,{color:'#17150f',weight:5,dashArray:dash,interactive:false}).addTo(layer); };
$('free').onclick=()=>{ if(!S.places.length){ $('msg').textContent='Noch keine Standorte. Importiere sie zuerst unter „Orte“.'; return; } startTour({free:true,halts:[],mode:kind==='walk'?'foot':mode}); };

/* --- Check-ins speichern --- */
function checkin(ids){ const t=Date.now(), neu=ids.filter(id=>!doneToday(id)).map((id,i)=>({id,name:S.places.find(p=>p.id===id)?.name||'',t:t+i,pts:S.pts})); S.log.push(...neu); save(); refresh(); return neu.map(l=>l.t); }
function unlog(ts){ S.log=S.log.filter(l=>!ts.includes(l.t)); save(); refresh(); }

/* --- Anzeigen --- */
function list(){ const q=$('q').value.trim().toLowerCase(), done=doneSet(), a=S.places.filter(p=>(p.name+' '+p.address).toLowerCase().includes(q)); if(me){ const m=me.getLatLng(); a.sort((x,y)=>dist(m,x)-dist(m,y)); }
  $('cnt').textContent=S.places.length?`${S.places.length.toLocaleString('de-DE')} Standorte, ${done.size} heute erledigt`:'Noch keine Standorte';
  $('plist').innerHTML=a.slice(0,40).map(p=>`<div class="li"><div><b>${esc(p.name)}</b><small>${esc(p.address||'')}${p.approx?' (Lage nur ungefähr)':''}</small></div><button data-del="${esc(p.id)}" aria-label="${esc(p.name)} löschen">${ico('trash-2',19)}</button><button class="ck${done.has(p.id)?' ok':''}" data-ci="${esc(p.id)}" aria-pressed="${done.has(p.id)}" aria-label="Check-in bei ${esc(p.name)}">${ico('check')}</button></div>`).join('')+(a.length>40?`<p class="hint" style="padding:12px 0">40 von ${a.length.toLocaleString('de-DE')} angezeigt. Nutze die Suche für weitere.</p>`:'')||`<p class="hint" style="padding:12px 0">${S.places.length?'Nichts gefunden.':'Importiere deine Liste unten.'}</p>`;
  if(!S.places.length) $('impBox').open=true;
  $('fails').innerHTML=S.fail.length?`<details><summary>${ico('triangle-alert')}${S.fail.length} ${S.fail.length===1?'Problem':'Probleme'} gemeldet</summary>${S.fail.map(f=>`<div class="li"><div><b>${esc(f.name)}</b><small>${new Date(f.t).toLocaleString('de-DE',{dateStyle:'short',timeStyle:'short'})}${f.d!=null?`, ${Math.round(f.d)} m entfernt`:''}</small></div></div>`).join('')}<div class="two"><button class="btn line" id="failCopy">Liste kopieren</button><button class="btn line" id="failDel">Liste leeren</button></div></details>`:'';
  if(S.fail.length){ $('failCopy').onclick=async()=>{ const t=S.fail.map(f=>[f.name,f.address,f.d!=null?Math.round(f.d)+' m entfernt':'',f.acc?'GPS ±'+Math.round(f.acc)+' m':''].filter(Boolean).join('; ')).join('\n'); try{ await navigator.clipboard.writeText(t); toast('Liste kopiert'); }catch(e){ prompt('Zum Kopieren markieren:',t); } }; $('failDel').onclick=()=>{ if(confirm('Gemeldete Probleme löschen?')){ S.fail=[]; save(); list(); } }; } }
function dash(){ const now=new Date(), days=[...Array(14)].map((_,i)=>new Date(now.getFullYear(),now.getMonth(),now.getDate()-13+i,12).getTime()), sum=a=>a.reduce((s,l)=>s+l.pts,0), by={}; S.log.forEach(l=>(by[day(l.t)]??=[]).push(l)); const on=d=>by[day(d)]||[];
  $('total').textContent=sum(S.log).toLocaleString('de-DE');
  $('tiles').innerHTML=[[on(Date.now()).length,'Check-ins heute'],[sum(days.slice(-7).flatMap(on)),'Punkte in 7 Tagen'],[new Set(S.log.map(l=>l.id)).size,`von ${S.places.length.toLocaleString('de-DE')} Orten besucht`]].map(([b,a])=>`<div><b>${b}</b>${a}</div>`).join('');
  const v=days.map(d=>sum(on(d))), mx=Math.max(...v,1), W=Math.max(280,$('chart').clientWidth||340), bw=W/14, w=Math.min(24,bw-4), f=d=>new Date(d).getDate()+'.'+(new Date(d).getMonth()+1)+'.', top=v.indexOf(mx);
  $('chart').innerHTML=`<svg viewBox="0 0 ${W} 150" role="img" aria-label="Punkte pro Tag, letzte 14 Tage">${v.map((x,i)=>{ const h=x/mx*100, X=i*bw+(bw-w)/2; return `<rect x="${X}" y="${x?124-Math.max(4,h):121}" width="${w}" height="${x?Math.max(4,h):3}" rx="${x?4:1.5}" fill="${x?'#17150f':'#e4e1d8'}"/>${x&&i===top?`<text x="${X+w/2}" y="${116-h}" text-anchor="middle">${x}</text>`:''}${i%3===1?`<text x="${X+w/2}" y="143" text-anchor="middle">${f(days[i])}</text>`:''}<rect x="${i*bw}" y="0" width="${bw}" height="128" fill="transparent" tabindex="0" aria-label="${f(days[i])}: ${x} Punkte" data-tip="${f(days[i])}: ${x} Punkte"/>`; }).join('')}</svg>`;
  $('tip').textContent=sum(days.flatMap(on))?'Tippe auf einen Balken für den genauen Wert.':'Hier erscheinen deine Punkte pro Tag.';
  $('hist').innerHTML=Object.keys(by).sort().reverse().slice(0,14).map(d=>`<div class="dayh"><span>${new Date(d+'T12:00').toLocaleDateString('de-DE',{weekday:'long',day:'numeric',month:'long'})}</span><span>${sum(by[d])} Punkte</span></div>${by[d].slice().sort((a,b)=>b.t-a.t).map(l=>`<div class="li"><div><b>${esc(l.name)}</b><small>${new Date(l.t).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})} Uhr</small></div><button data-undo="${l.t}" aria-label="Check-in bei ${esc(l.name)} entfernen">${ico('trash-2',19)}</button></div>`).join('')}`).join('')||'<p class="hint">Noch keine Check-ins.</p>'; }
['pointerdown','pointerover','focusin'].forEach(t=>$('chart').addEventListener(t,e=>{ if(e.target.dataset.tip) $('tip').textContent=e.target.dataset.tip; }));
function resume(){ const t=T(); $('resume').innerHTML=t?`<div>Deine Tour läuft noch</div><button>Weiter</button>`:''; if(t) $('resume').lastChild.onclick=()=>startTour(null); }
function refresh(){ drawDots(); if(!$('orte').hidden) list(); if(!$('dash').hidden) dash(); }
document.addEventListener('click',e=>{ const b=e.target.closest('button'); if(!b) return; const d=b.dataset;
  if(d.ci&&b.classList.contains('ck')){ if(doneToday(d.ci)) unlog(S.log.filter(l=>l.id===d.ci&&day(l.t)===day()).map(l=>l.t)); else checkin([d.ci]); }
  if(d.undo&&confirm('Diesen Check-in entfernen?')) unlog([+d.undo]);
  if(d.del&&confirm('Standort löschen?')){ S.places=S.places.filter(p=>p.id!==d.del); save(); refresh(); } });
$('q').oninput=list;
['secs','park','pts'].forEach(k=>{ $(k).value=S[k]; $(k).onchange=()=>{ S[k]=Math.max(0,+$(k).value||0); $(k).value=S[k]; save(); }; });
$('splitHelp').onclick=()=>$('split').showModal(); $('splitOk').onclick=()=>$('split').close();
document.querySelector('nav').onclick=e=>{ const b=e.target.closest('button'); if(b) tab(b.dataset.t); };
function tab(t){ $('toast').hidden=true; document.querySelectorAll('nav button').forEach(x=>{ x.classList.toggle('on',x.dataset.t===t); x.setAttribute('aria-current',x.dataset.t===t?'page':'false'); }); $('stage').hidden=t!=='plan'; $('orte').hidden=t!=='orte'; $('dash').hidden=t!=='dash'; if(t!=='plan') refresh(); else{ if(R) return; resume(); } }
