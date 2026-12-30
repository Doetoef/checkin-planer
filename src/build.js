// Baut alle Teile zu einer Datei zusammen: node build.js <Leaflet-dist-Ordner>
const fs=require('fs'),p=require('path'),r=f=>fs.readFileSync(p.join(__dirname,f),'utf8'),l=f=>fs.readFileSync(p.join(process.argv[2],f),'utf8');
let h=r('page.html'); for(const [k,v] of Object.entries({LEAFLETCSS:l('leaflet.css'),APPCSS:r('app.css'),LEAFLETJS:l('leaflet.js').replace(/\/\/# sourceMappingURL.*/,''),SOLVER:r('solver.js')+r('walk.js'),APP:r('app.js')})) h=h.replace('/*'+k+'*/',()=>v);
fs.writeFileSync(p.join(__dirname,'..','index.html'),h);
