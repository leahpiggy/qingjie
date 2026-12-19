const version='paperlane-v4';
const shell=['./','./index.html','./style.css','./app.js','./engine.js','./library.js','./icons.js','./app.webmanifest','./assets/folio.svg','./assets/mark.svg','./assets/icon-192.png','./assets/icon-512.png','./vendor/pdf.min.mjs','./vendor/pdf.worker.min.mjs'];
const scope=self.registration.scope;
const local=new Set(shell.map(file=>new URL(file,scope).href));
const ocr=new URL('../vendor/',scope).href;

self.addEventListener('install',event=>{
  event.waitUntil(caches.open(version).then(cache=>cache.addAll(shell)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const names=await caches.keys();
    await Promise.all(names.filter(n=>n.startsWith('paperlane-v')&&n!==version).map(n=>caches.delete(n)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET')return;
  const url=new URL(req.url);
  if(url.origin!==self.location.origin)return;
  url.search='';
  const model=url.href.startsWith(ocr)&&/^((tesseract|worker)\.min\.js|tessdata\/(chi_sim|eng)\.traineddata|tesseract-core\/tesseract-core[\w.-]+)$/.test(url.href.slice(ocr.length));
  if(!model&&!local.has(url.href))return;
  event.respondWith((async()=>{
    const cache=await caches.open(model?'paperlane-ocr-1':version);
    const cached=await cache.match(url.href);
    if(cached)return cached;
    const response=await fetch(req);
    if(response.ok)try{await cache.put(url.href,response.clone())}catch{}
    return response;
  })());
});
