/* Sonntagsspaziergang: sucht in allen Standorten die Gegenden mit den meisten Check-ins.
   Start und Ende sind frei. Jede weitere Route nutzt nur Standorte, die noch in keiner vorigen vorkommen. */
const openMatrix=W=>{ const n=W.length, z=new Array(n+2).fill(0); return [z,z.slice(),...W.map(r=>[0,0,...r])]; }; // Knoten 0 und 1 kosten nichts
function walkSeeds(P,T,dwell,time){ // von jedem Ort aus immer zum nächsten laufen und zählen
  const near=P.map((a,i)=>{ const o=[]; P.forEach((b,j)=>{ if(i!==j&&Math.abs(a.lat-b.lat)<.012&&Math.abs(a.lng-b.lng)<.02) o.push([time(a,b),j]); }); return o.sort((x,y)=>x[0]-y[0]); });
  return P.map((p,i)=>{ const seen=new Set([i]); let c=dwell,at=i; for(;;){ const x=near[at].find(e=>!seen.has(e[1])); if(!x||c+x[0]+dwell>T) break; c+=x[0]+dwell; at=x[1]; seen.add(at); } return {i,ids:[...seen]}; }).sort((a,b)=>b.ids.length-a.ids.length); }
async function findWalks(places,T,dwell,time,matrixFor,count,onStep){
  let rest=places.slice(), est=false; const out=[];
  while(out.length<count&&rest.length){
    await onStep(out.length+1);
    const seeds=[]; for(const s of walkSeeds(rest,T,dwell,time)){ if(seeds.every(q=>time(rest[q.i],rest[s.i])>500)) seeds.push(s); if(seeds.length===4) break; }
    let best=null;
    for(const s of seeds){ const m={lat:0,lng:0}; s.ids.forEach(i=>{ m.lat+=rest[i].lat/s.ids.length; m.lng+=rest[i].lng/s.ids.length; });
      const c=rest.map(p=>[time(m,p),p]).sort((a,b)=>a[0]-b[0]).slice(0,80).map(x=>x[1]);
      const path=solve(openMatrix(c.map(a=>c.map(b=>time(a,b)))),T,dwell,{ms:400,iters:200}); if(!best||path.length>best.path.length) best={c,path}; }
    const m=await matrixFor(best.c), D=openMatrix(m.D), path=solve(D,T,dwell,{ms:1200}); est=est||m.est;
    if(path.length<3) break;
    const stops=path.slice(1,-1).map(i=>best.c[i-2]); out.push({stops,cost:pathCost(D,path,dwell)}); const used=new Set(stops); rest=rest.filter(p=>!used.has(p)); }
  return {routes:out.sort((a,b)=>b.stops.length-a.stops.length||a.cost-b.cost),est}; }
if(typeof module!=='undefined') module.exports={findWalks,walkSeeds,openMatrix};
