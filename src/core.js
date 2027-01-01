const $=id=>document.getElementById(id), KEY='checkin-planer-v1';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let S={places:[],log:[],fail:[],pts:5,secs:5,park:2,tour:null,tip:false};
try{ S={...S,...JSON.parse(localStorage.getItem(KEY)||'{}')}; }catch(e){}
const save=()=>{ try{ localStorage.setItem(KEY,JSON.stringify(S)); }catch(e){ alert('Speichern ging nicht: '+e.message); } };
const day=(t=Date.now())=>{ const d=new Date(t); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); };
const doneSet=()=>{ const h=day(), s=new Set(); S.log.forEach(l=>{ if(day(l.t)===h) s.add(l.id); }); return s; };
const doneToday=id=>S.log.some(l=>l.id===id&&day(l.t)===day());
const dist=(a,b)=>{ const r=Math.PI/180,x=Math.sin((b.lat-a.lat)*r/2),y=Math.sin((b.lng-a.lng)*r/2); return 12742000*Math.asin(Math.sqrt(x*x+Math.cos(a.lat*r)*Math.cos(b.lat*r)*y*y)); };
const min=s=>{ const m=Math.round(s/60); return m<60?m+' Min.':Math.floor(m/60)+' Std.'+(m%60?' '+m%60+' Min.':''); };
const metres=d=>d<995?Math.max(0,Math.round(d/(d<100?5:10))*(d<100?5:10))+' m':(d/1000).toFixed(1).replace('.',',')+' km';
const SPEED={foot:1.3,bike:4.2,car:8}, FAST={foot:1.7,bike:7,car:25};
document.querySelectorAll('[data-i]').forEach(e=>e.insertAdjacentHTML('afterbegin',ico(e.dataset.i)));
const pl=(n,a,b)=>n+' '+(n===1?a:b);
let toastT; function toast(m,undo){ const t=$('toast'); t.innerHTML=`<span>${esc(m)}</span>${undo?'<button>Rückgängig</button>':''}`; t.hidden=false; if(undo) t.lastChild.onclick=()=>{ t.hidden=true; undo(); }; clearTimeout(toastT); toastT=setTimeout(()=>t.hidden=true,6000); }

/* --- Karte --- */
const map=L.map('map',{preferCanvas:true,zoomControl:false}).setView([52.51,13.4],12);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap-Mitwirkende'}).addTo(map); map.attributionControl.setPrefix('');
const dots=L.layerGroup().addTo(map), routeL=L.layerGroup().addTo(map), legL=L.layerGroup().addTo(map); let me=null, acc=null;
new ResizeObserver(()=>map.invalidateSize({pan:false})).observe($('map'));
function drawDots(){ dots.clearLayers(); const done=doneSet(); S.places.forEach(p=>{ const d=done.has(p.id); L.circleMarker([p.lat,p.lng],{radius:5,weight:1.5,color:'#fff',fillColor:d?'#0a7a3d':'#17150f',fillOpacity:d?1:.6}).bindPopup(`<b>${esc(p.name)}</b><br>${esc(p.address||'')}${d?'<br>heute erledigt':''}`).on('click',e=>choose(e)).addTo(dots); }); }
function showMe(p,a){ const ll=[p.lat,p.lng]; if(!me){ acc=L.circle(ll,{radius:a||0,stroke:false,fillColor:'#1a66e8',fillOpacity:.14,interactive:false}).addTo(map); me=L.marker(ll,{icon:L.divIcon({className:'',html:'<div class="meDot"></div>',iconSize:[20,20]}),interactive:false,zIndexOffset:900}).addTo(map); } else { me.setLatLng(ll); acc.setLatLng(ll).setRadius(a||0); } }
const pinIcon=(txt,n,next)=>L.divIcon({className:'',html:`<div class="pin${n>1?' many':''}${next?' next':''}" data-n="${n}×">${txt}</div>`,iconSize:[28,28]});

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

