const fs=require('fs'),path=require('path');
const src=f=>fs.readFileSync(path.join(__dirname,'../src',f),'utf8');
const order=['util','data','state','sim','art','fx','render','ui','main'];
const js=order.map(f=>'/* ---- '+f+'.js ---- */\n'+src(f+'.js').replace(/^'use strict';\n/,'').replace(/if \(typeof module !== 'undefined'\) module\.exports = \w+;\n?/,'')).join('\n');
let html=src('index.html').replace('/*CSS*/',()=>src('style.css')).replace('/*JS*/',()=>"'use strict';\n"+js);
const out=path.join(__dirname,'../dist');
fs.writeFileSync(path.join(out,'index.html'),html);
fs.writeFileSync(path.join(out,'manifest.webmanifest'),JSON.stringify({name:'Skyward City',short_name:'Skyward',start_url:'./index.html',display:'fullscreen',orientation:'landscape',background_color:'#0d1426',theme_color:'#0d1426',icons:[{src:'icon-192.png',sizes:'192x192',type:'image/png'},{src:'icon-512.png',sizes:'512x512',type:'image/png',purpose:'any maskable'}]},null,1));
fs.writeFileSync(path.join(out,'sw.js'),`// Skyward offline cache
const C='skyward-v'+${Date.now()};
const FILES=['./','./index.html','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request).then(res=>{const cp=res.clone();caches.open(C).then(c=>c.put(e.request,cp));return res}).catch(()=>caches.match('./index.html'))))});
`);
console.log('built',(html.length/1024).toFixed(0)+'KB');
