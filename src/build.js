// Baut alle Teile zu einer Datei zusammen: node build.js <Leaflet-dist-Ordner>
const fs=require('fs'),p=require('path'),r=f=>fs.readFileSync(p.join(__dirname,f),'utf8'),l=f=>fs.readFileSync(p.join(process.argv[2],f),'utf8');
const font=`@font-face{font-family:Figtree;font-weight:300 900;font-display:swap;src:url(data:font/woff2;base64,${fs.readFileSync(p.join(__dirname,'figtree.woff2')).toString('base64')}) format('woff2')}`;
let h=r('page.html'); for(const [k,v] of Object.entries({LEAFLETCSS:l('leaflet.css'),FONT:font,APPCSS:r('app.css'),LEAFLETJS:l('leaflet.js').replace(/\/\/# sourceMappingURL.*/,''),SOLVER:r('solver.js')+r('walk.js'),APP:['icons.js','core.js','app.js','import.js','tour.js'].map(r).join('\n')})) h=h.replace('/*'+k+'*/',()=>v);
fs.writeFileSync(p.join(__dirname,'..','index.html'),h);
