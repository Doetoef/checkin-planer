// Lädt immer zuerst die neueste Version, ohne Netz die zuletzt gespeicherte
const C='planer', base=new URL('./',self.location).href;
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{ if(e.request.method!=='GET'||!e.request.url.startsWith(base)) return;
  e.respondWith(fetch(e.request.url,{cache:'no-cache'}).then(r=>{ if(r.ok){ const c=r.clone(), k=e.request.mode==='navigate'?base:e.request.url; e.waitUntil(caches.open(C).then(x=>x.put(k,c))); } return r; }).catch(async()=>(await caches.match(e.request.mode==='navigate'?base:e.request.url))||Response.error())); });
