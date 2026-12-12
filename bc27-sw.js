const CACHE='bc27-shell-v6';
const paths=['bc27.html','app-v100.js','test-v016.html','styles.css','config.js','app-v019.js','test-v019.html','test-v017.html','test-v018.html','manifest.webmanifest','icons/bc27-192.png','icons/bc27-512.png'];
const urls=paths.map(p=>new URL(p,self.registration.scope).href);
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(urls.map(u=>new Request(u,{cache:'reload'}))))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('bc27-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||!urls.includes(e.request.url))return;e.respondWith(fetch(e.request).then(async r=>{if(r.ok){try{await (await caches.open(CACHE)).put(e.request,r.clone());}catch{}}return r;}).catch(async()=>{const r=await (await caches.open(CACHE)).match(e.request);return r||Response.error();}));});