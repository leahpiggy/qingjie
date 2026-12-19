const version='paperlane-v5';
const shell=['./','./index.html','./style.css','./app.js','./engine.js','./library.js','./icons.js','./app.webmanifest','./assets/folio.svg','./assets/mark.svg','./assets/icon-192.png','./assets/icon-512.png','./vendor/pdf.min.mjs','./vendor/pdf.worker.min.mjs'];
const scope=self.registration.scope;
const local=new Set(shell.map(file=>new URL(file,scope).href));
const ocr=new URL('../vendor/',scope).href;

self.addEventListener('install',event=>{
  // A new cache name alone still leaves the browser HTTP cache in play.
  // Fetch one release consistently, then serve it through stable, relative paths.
  event.waitUntil((async()=>{
    const cache=await caches.open(version);
    await Promise.all(shell.map(async file=>{
      const key=new URL(file,scope);
      const fresh=new URL(key);fresh.searchParams.set('release',version);
      const response=await fetch(fresh,{cache:'reload'});
      if(!response.ok)throw Error('Missing Paperlane asset: '+file);
      await cache.put(key,response);
    }));
    await self.skipWaiting();
  })());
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
