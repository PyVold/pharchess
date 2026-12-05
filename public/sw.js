// Release:27b2d063a5fe2e96
// Release:d3e654d9c6712119
/* Static assets only. Live games, account data and auth always use the network. */
const CACHE='pharaoh-mobile-royals-v2';
const ASSETS=['/pieces/egyptian-royals-v2.png','/offline.html','/icons/tut-icon-192.png','/icons/tut-icon-512.png','/icons/tut-icon-180.png','/icons/tut-maskable-512.png','/pieces/pharaoh-sculpted-v1.webp','/art/nile-sunset-v1.webp'];
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS)))});
self.addEventListener('activate',event=>{event.waitUntil((async()=>{const keys=await caches.keys();await Promise.all(keys.filter(key=>key.startsWith('pharaoh-mobile-')&&key!==CACHE).map(key=>caches.delete(key)));await self.clients.claim()})())});
// A waiting update is activated by an app tab once it can safely refresh.
self.addEventListener('message',event=>{if(event.data?.type==='ACTIVATE_UPDATE')self.skipWaiting()});
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin)return;
 if(request.mode==='navigate'&&url.pathname==='/'){
  event.respondWith(fetch(request).catch(async()=>await caches.match('/offline.html')||new Response('Connect to the internet to play Pharaoh Chess.',{status:503,headers:{'Content-Type':'text/plain;charset=utf-8'}})));
  return;
 }
 if(ASSETS.includes(url.pathname))event.respondWith((async()=>{const cached=await caches.match(url.pathname);if(cached)return cached;const response=await fetch(request);if(response.ok&&response.type!=='opaque'){const cache=await caches.open(CACHE);await cache.put(url.pathname,response.clone())}return response})());
});
// Structured push content is end-to-end encrypted. Legacy empty pushes stay supported.
async function noticeLanguage(){
 try{
  const cache=await caches.open('pharchess-preferences-v1'),saved=await cache.match('/notification-language');
  const language=saved&&await saved.text();
  if(language==='ar'||language==='fr')return language;
 }catch{}
 return 'en';
}
self.addEventListener('push',event=>{
 event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(clients=>{for(const client of clients)client.postMessage({type:'SOCIAL_CHANGED'})}));
 let data={};try{data=event.data?event.data.json():{}}catch{}if(!data||typeof data!=='object')data={};
 const relative=typeof data.url==='string'&&data.url.startsWith('/')&&!data.url.startsWith('//')?data.url:'/?section=friends';
 event.waitUntil((async()=>{
  const language=await noticeLanguage();
  const copy=language==='ar'?data:data.localized?.[language]??data;
  const fallback={en:'New activity from your friends',fr:'Nouvelle activité de vos amis',ar:'لديك نشاط جديد في الأصدقاء'};
  return self.registration.showNotification(typeof copy.title==='string'?copy.title.slice(0,100):language==='ar'?'شطرنج الفراعنة':'Pharaoh Chess',{
   body:typeof copy.body==='string'?copy.body.slice(0,250):fallback[language],
   lang:language,icon:'/icons/tut-icon-192.png',badge:'/icons/tut-icon-192.png',
   tag:typeof data.tag==='string'?data.tag.slice(0,60):'pharaoh-social',data:{url:relative}
  });
 })());
});
self.addEventListener('notificationclick',event=>{event.notification.close();event.waitUntil((async()=>{const candidate=event.notification.data?.url||'/?section=friends';let target=new URL(candidate,self.location.origin);if(target.origin!==self.location.origin)target=new URL('/?section=friends',self.location.origin);const id=target.searchParams.get('tournament'),message=id&&/^[a-f0-9]{16}$/.test(id)?{type:'OPEN_TOURNAMENT',id}:{type:'OPEN_NOTIFICATION',url:target.pathname+target.search};const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});for(const client of clients){if(new URL(client.url).origin===self.location.origin){client.postMessage(message);await client.focus();return}}await self.clients.openWindow(target.href)})())});
