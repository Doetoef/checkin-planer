/* Halte: Standorte, die von einem Punkt aus gemeinsam in GPS-Reichweite liegen, werden ein Halt.
   Standpunkt ist immer ein echter Standort, alle anderen liegen höchstens r Meter daneben. */
function groupHalts(P,dist,r=30){
  const near=P.map((a,i)=>P.reduce((o,b,j)=>{ if(Math.abs(a.lat-b.lat)<.0005&&Math.abs(a.lng-b.lng)<.0008&&(i===j||dist(a,b)<=r)) o.push(j); return o; },[]));
  const free=new Set(P.keys()), out=[]; let size=Math.max(0,...near.map(n=>n.length));
  for(;size>0;size--) for(const i of [...free]){ if(!free.has(i)) continue; const m=near[i].filter(j=>free.has(j)); if(m.length<size) continue;
    m.forEach(j=>free.delete(j)); out.push({lat:P[i].lat,lng:P[i].lng,places:m.map(j=>P[j])}); }
  return out; }
/* Spaziergang: sucht in allen Halten die Gegenden mit den meisten Check-ins. Start und Ende sind frei.
   Jede weitere Route nutzt nur Halte, die noch in keiner vorigen vorkommen. */
const openMatrix=W=>{ const n=W.length, z=new Array(n+2).fill(0); return [z,z.slice(),...W.map(r=>[0,0,...r])]; }; // Knoten 0 und 1 kosten nichts
const gains=H=>[0,0,...H.map(h=>h.places.length)];
function walkSeeds(H,T,stay,time){ // von jedem Halt aus immer zum nächsten laufen und zählen
  const near=H.map((a,i)=>{ const o=[]; H.forEach((b,j)=>{ if(i!==j&&Math.abs(a.lat-b.lat)<.012&&Math.abs(a.lng-b.lng)<.02) o.push([time(a,b),j]); }); return o.sort((x,y)=>x[0]-y[0]); });
  return H.map((h,i)=>{ const seen=new Set([i]); let c=stay(h),at=i,n=h.places.length; for(;;){ const x=near[at].find(e=>!seen.has(e[1])); if(!x||c+x[0]+stay(H[x[1]])>T) break; c+=x[0]+stay(H[x[1]]); at=x[1]; n+=H[at].places.length; seen.add(at); } return {i,n,ids:[...seen]}; }).sort((a,b)=>b.n-a.n); }
async function findWalks(halts,T,stay,time,matrixFor,count,onStep){
  let rest=halts.slice(), est=false; const out=[];
  while(out.length<count&&rest.length){
    await onStep(out.length+1);
    const seeds=[]; for(const s of walkSeeds(rest,T,stay,time)){ if(seeds.every(q=>time(rest[q.i],rest[s.i])>500)) seeds.push(s); if(seeds.length===4) break; }
    let best=null; const run=(c,D,o)=>solve(D,T,[0,0,...c.map(stay)],{...o,gain:gains(c)});
    for(const s of seeds){ const m={lat:0,lng:0}; s.ids.forEach(i=>{ m.lat+=rest[i].lat/s.ids.length; m.lng+=rest[i].lng/s.ids.length; });
      const c=rest.map(p=>[time(m,p),p]).sort((a,b)=>a[0]-b[0]).slice(0,80).map(x=>x[1]);
      const path=run(c,openMatrix(c.map(a=>c.map(b=>time(a,b)))),{ms:400,iters:200}), n=pathGain(path,gains(c)); if(!best||n>best.n) best={c,n}; }
    const m=await matrixFor(best.c), D=openMatrix(m.D), path=run(best.c,D,{ms:1200}); est=est||m.est;
    if(path.length<3) break;
    const stops=path.slice(1,-1).map(i=>best.c[i-2]); out.push({halts:stops,n:pathGain(path,gains(best.c)),cost:pathCost(D,path,[0,0,...best.c.map(stay)])}); const used=new Set(stops); rest=rest.filter(p=>!used.has(p)); }
  return {routes:out.sort((a,b)=>b.n-a.n||a.cost-b.cost),est}; }
if(typeof module!=='undefined') module.exports={groupHalts,findWalks,walkSeeds,openMatrix,gains};
