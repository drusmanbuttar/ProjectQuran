const CACHE='pockett-quran-reading-2.0-study-v7';
const INDOPAK_FONT='./fonts/IndoPak.woff2';
const FILES=['./','./index.html','./style.css','./tip.css','./tip.js','./fonts/AmiriQuran.ttf','./fonts/UthmanicHafs1Ver18.woff2','./QPC-NOTICE.txt','./QPC-FONT-LICENSE.txt','./AMIRI-OFL.txt','./app.js','./study-content.js','./study-pack.json','./glosses.json','./root-dictionary.json','./ROOT-LICENSE.txt','./DigitalKhatt-MIT.txt','./DigitalKhatt-OFL.txt','./quranic-corpus-morphology-0.4.txt','./icons.js','./library.js','./illumination.png','./catalog.js','./arabic.json','./english.json','./urdu.json','./metadata.json','./manifest.webmanifest','./icon.svg','./icon-192.png','./icon-512.png','./sources.json','./DATA-LICENSE.txt','./TANZIL-LICENSE.txt','./privacy.html','./support.html'];
self.addEventListener('install', event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE);
    await cache.addAll(FILES.map(file=>new Request(file,{cache:'reload'})));
    const manifest=await (await cache.match('./study-pack.json')).json();
    if (manifest.editions?.some(edition=>edition.kind==='indopak')) {
      await cache.add(new Request(INDOPAK_FONT,{cache:'reload'}));
    }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(key=>key.startsWith('pockett-quran-')&&key!==CACHE).map(key=>caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return;
  const url=new URL(event.request.url);
  if(url.origin!==self.location.origin || ![...FILES,INDOPAK_FONT].some(file=>new URL(file,self.registration.scope).pathname===url.pathname))return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    return await cache.match(event.request,{ignoreSearch:true}) || fetch(event.request);
  })());
});
