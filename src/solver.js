/* Rechenkern: findet die Reihenfolge mit den meisten Check-ins innerhalb eines Zeitlimits.
   dwell = Aufenthalt je Halt (Zahl oder Liste), opts.gain = Check-ins je Halt (sonst 1).
   D = Matrix der Wegzeiten in Sekunden. Knoten 0 = Start, 1 = Ziel, ab 2 = Standorte. */
function makeRng(seed){ let s=seed>>>0; return ()=>{ s=(s+0x6D2B79F5)>>>0; let t=Math.imul(s^s>>>15,1|s); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
function pathCost(D,p,dwell){ let c=0; for(let i=1;i<p.length;i++) c+=D[p[i-1]][p[i]]; if(!Array.isArray(dwell)) return c+dwell*(p.length-2); for(let i=1;i<p.length-1;i++) c+=dwell[p[i]]; return c; }
const pathGain=(p,gain)=>gain?p.slice(1,-1).reduce((s,k)=>s+gain[k],0):p.length-2;
function solve(D,limit,dwell,opts={}){
  const n=D.length, t0=Date.now(), rnd=makeRng(opts.seed||7), iters=opts.iters||400, stay=k=>Array.isArray(dwell)?dwell[k]:dwell, G=opts.gain, g=k=>G?G[k]:1;
  const improve=p=>{ // Reihenfolge verkürzen: Abschnitte umdrehen und Stopps verschieben
    let cost=pathCost(D,p,dwell), again=true;
    while(again){ again=false;
      for(let i=1;i<p.length-1;i++) for(let j=1;j<p.length-1;j++){
        if(i===j) continue;
        const q=p.slice();
        if(i<j){ const r=p.slice(); r.splice(i,j-i+1,...p.slice(i,j+1).reverse()); const c=pathCost(D,r,dwell); if(c<cost-1e-6){p=r;cost=c;again=true;continue;} }
        const [x]=q.splice(i,1); q.splice(j,0,x); const c=pathCost(D,q,dwell); if(c<cost-1e-6){p=q;cost=c;again=true;}
      } }
    return p; };
  const fill=p=>{ // so lange Stopps einfügen, wie Zeit übrig ist
    let cost=pathCost(D,p,dwell); const used=new Set(p);
    for(;;){ const cand=[];
      for(let k=2;k<n;k++){ if(used.has(k)) continue; let b=Infinity,at=1;
        for(let i=1;i<p.length;i++){ const d=D[p[i-1]][k]+D[k][p[i]]-D[p[i-1]][p[i]]; if(d<b){b=d;at=i;} }
        if(cost+b+stay(k)<=limit+1e-6) cand.push([(b+stay(k)+1)/g(k),k,at,b]); }
      if(!cand.length) return p;
      cand.sort((a,b)=>a[0]-b[0]); const [,k,at,b]=cand[Math.floor(rnd()*rnd()*Math.min(4,cand.length))];
      p=p.slice(); p.splice(at,0,k); used.add(k); cost+=b+stay(k); } };
  const better=(a,b)=>pathGain(a,G)>pathGain(b,G)||(pathGain(a,G)===pathGain(b,G)&&pathCost(D,a,dwell)<pathCost(D,b,dwell)-1e-6);
  let best=opts.start?opts.start.slice():[0,1], cur=best;
  for(let it=0;it<iters&&(it<3||Date.now()-t0<(opts.ms||1500));it++){ // Suchzeit begrenzen
    let p=cur.slice();
    if(it%60===59) p=[0,1];
    else { let k=Math.min(p.length-2,1+Math.floor(rnd()*3)); if(k>0) p.splice(1+Math.floor(rnd()*(p.length-1-k)),k); }
    for(;;){ const l=p.length; p=improve(fill(p)); if(p.length===l) break; }
    if(better(p,best)) best=p;
    if(pathGain(p,G)>=pathGain(cur,G)||rnd()<.1) cur=p;
  }
  return best;
}
if(typeof module!=='undefined') module.exports={solve,pathCost,pathGain,makeRng};
