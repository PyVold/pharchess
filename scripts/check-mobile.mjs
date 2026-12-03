import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const manifest=JSON.parse(fs.readFileSync('public/manifest.webmanifest','utf8'));
assert.equal(manifest.display,'standalone');assert.equal(manifest.scope,'/');assert.equal(manifest.id,'/');assert.equal(new URL(manifest.start_url,'https://chess.test').pathname,'/');assert.equal(manifest.prefer_related_applications,false);
for(const size of [192,512]){
 const icon=manifest.icons.find(i=>i.sizes===`${size}x${size}`&&i.purpose==='any');assert(icon);const png=fs.readFileSync('public'+icon.src);assert.equal(png.readUInt32BE(16),size);assert.equal(png.readUInt32BE(20),size);
}
assert(manifest.icons.some(i=>i.purpose==='maskable'));
const apple=fs.readFileSync('public/icons/icon-180.png');assert.equal(apple.readUInt32BE(16),180);
const handlers={},storage=new Map(),deleted=[],networkCalls=[];let skipped=0,claimed=0,online=true;
function cache(name){if(!storage.has(name))storage.set(name,new Map());const entries=storage.get(name);return {async addAll(paths){for(const path of paths){assert(fs.existsSync('public'+path),`missing precache asset ${path}`);entries.set(path,new Response(path==='/offline.html'?'OFFLINE FALLBACK':'STATIC ASSET'))}},async match(path){return entries.get(path)?.clone()},async put(path,response){entries.set(path,response)}}}
const caches={async open(name){return cache(name)},async keys(){return [...storage.keys()]},async delete(name){deleted.push(name);return storage.delete(name)},async match(path){for(const name of storage.keys()){const hit=await cache(name).match(path);if(hit)return hit}}};
const self={location:{origin:'https://chess.test'},clients:{async claim(){claimed++}},skipWaiting(){skipped++},addEventListener(type,fn){handlers[type]=fn}};
const context={self,caches,URL,Response,fetch:async request=>{networkCalls.push(request.url);if(!online)throw Error('offline');return new Response('LIVE NETWORK')}};
vm.runInNewContext(fs.readFileSync('public/sw.js','utf8'),context);
let installation;handlers.install({waitUntil(promise){installation=promise}});await installation;assert.equal(skipped,0,'installation must not interrupt an existing live match');
function request(path,method='GET',mode='cors'){let response;handlers.fetch({request:{url:'https://chess.test'+path,method,mode},respondWith(p){response=Promise.resolve(p)}});return response}
assert.equal(await (await request('/?room=abcdef123456','GET','navigate')).text(),'LIVE NETWORK');
assert.equal(await caches.match('/?room=abcdef123456'),undefined,'game navigation is not cached');
for(const [path,method,mode] of [['/api/game?room=abcdef123456','GET','cors'],['/api/game','POST','cors'],['/api/account','GET','cors'],['/api/watch?room=abcdef123456','GET','cors'],['/signin-with-chatgpt','GET','navigate'],['/callback','GET','navigate'],['/signout-with-chatgpt','GET','navigate']])assert.equal(request(path,method,mode),undefined,`must not intercept ${path}`);
online=false;assert.equal(await (await request('/?room=abcdef123456','GET','navigate')).text(),'OFFLINE FALLBACK');assert.equal(await (await request('/pieces/pharaoh-sculpted-v1.webp')).text(),'STATIC ASSET');
assert.equal(request('/other-asset.js'),undefined,'only explicitly allowed public assets may be cached');
await caches.open('pharaoh-mobile-old');await caches.open('another-app');let activation;handlers.activate({waitUntil(p){activation=p}});await activation;assert.deepEqual(deleted,['pharaoh-mobile-old']);assert.equal(claimed,1);assert(storage.has('another-app'));
handlers.message({data:{type:'unrelated'}});assert.equal(skipped,0);handlers.message({data:{type:'ACTIVATE_UPDATE'}});assert.equal(skipped,1);
console.log('Passed: install manifest, real icon sizes, static precache, network-only game/auth/API/stream traffic, offline recovery, scoped cache cleanup, and explicit update activation');
let refreshed=0;self.clients.matchAll=async()=>[{postMessage(m){if(m.type==='SOCIAL_CHANGED')refreshed++}}];let notification;self.registration={async showNotification(title,options){notification={title,options}}};let delivery;handlers.push({waitUntil(p){delivery=p}});await delivery;assert.equal(refreshed,1,'push updates the live social badge');assert.equal(notification.options.tag,'pharaoh-social');assert.equal(notification.options.data.url,'/?section=friends');
let focused=0,opened=0,message;self.clients.matchAll=async()=>[{url:'https://chess.test/?room=existing',async focus(){focused++},postMessage(m){message=m}}];self.clients.openWindow=async()=>{opened++};let clicked,closed=0;handlers.notificationclick({notification:{close(){closed++}},waitUntil(p){clicked=p}});await clicked;assert.equal(focused,1);assert.equal(opened,0);assert.equal(closed,1);assert.equal(message.type,'OPEN_NOTIFICATION');assert.equal(message.url,'/?section=friends');
console.log('Passed: visible push notification and notification click focuses an existing game without reloading it');

// A detected release refreshes once, after gameplay is safe, without a banner.
const ts=(await import('typescript')).default,updateSource=ts.transpileModule(fs.readFileSync('components/mobile-app.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
const attempted=new Map();
let reloads=0;
function renderAppUpdate(version,liveMatch=false,updatesPaused=false,offline=false){
 let index=0;
 const state=[true,true,true,false,false,false,null,offline,version,false],effects=[],exports={};
 const jsx=(type,props)=>({type,...props});
 const require=name=>name==='react'?{useState:()=>[state[index++],()=>{}],useEffect:fn=>effects.push(fn),useRef:value=>({current:value})}:name==='react/jsx-runtime'?{jsx,jsxs:jsx,Fragment:'fragment'}:name==='react-dom'?{createPortal:children=>children}:name==='./i18n'?{useI18n:()=>({t:x=>x})}:name.includes('build-version')?{BUILD_VERSION:'test'}:name.includes('client-runtime')?{nativeRuntime:()=>null}:new Proxy({},{get:(_,key)=>String(key)});
 vm.runInNewContext(updateSource,{exports,require,document:{getElementById:()=>({})},navigator:{onLine:!offline},sessionStorage:{getItem:key=>attempted.get(key),setItem:(key,value)=>attempted.set(key,value)},location:{reload:()=>reloads++}});
 const tree=exports.MobileApp({visible:true,liveMatch,updatesPaused});
 effects.at(-1)();
 assert(!JSON.stringify(tree).includes('app-update-banner'));
}
renderAppUpdate(null);assert.equal(reloads,0);
renderAppUpdate('release',true);assert.equal(reloads,0);
renderAppUpdate('release',false,true);assert.equal(reloads,0);
renderAppUpdate('release',false,false,true);assert.equal(reloads,0);
renderAppUpdate('release');assert.equal(reloads,1);
renderAppUpdate('release');assert.equal(reloads,1);
renderAppUpdate('next-release');assert.equal(reloads,2);
console.log('Passed: silent refresh, live and loading guards, offline deferral, and one reload per release');

// Stored notifications and the service worker agree on language, without translating user content.
const noticeSource=ts.transpileModule(fs.readFileSync('lib/notification-copy.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const copyExports={};vm.runInNewContext(noticeSource,{exports:copyExports});
const {notificationCopy,withPushLocales}=copyExports;
const fixture={title:'عندك ماتش مجدول',body:'تحدي المؤسسين',url:'/scheduled-match?id=abc',tag:'scheduled-match:abc'};
assert.equal(notificationCopy(fixture,'en').title,'You have a scheduled match');
assert.equal(notificationCopy(fixture,'fr').title,'Vous avez un match programmé');
assert.equal(notificationCopy(fixture,'ar').title,fixture.title);
assert.equal(notificationCopy(fixture,'fr').body,fixture.body,'organizer title stays as authored');
const messageCopy={title:'Osama',body:'أهلًا',url:'/?section=messages',tag:'message-user'};
assert.equal(withPushLocales(messageCopy),messageCopy,'message preview stays as sent');
const admin={...fixture,tag:'admin-abc'};assert.equal(withPushLocales(admin),admin,'custom campaign text stays as written');
const friend={title:'PharChess · أسامة',body:'أسامة أرسل لك طلب صداقة',url:'/?section=friends',tag:'friend-id'};
assert.equal(notificationCopy(friend,'en').body,'أسامة sent you a friend request.');
const time={title:'الوقت قرب يخلص · تحدي مع Yasssoooo',body:'الحق العب في تحدي مع Yasssoooo · متبقي حوالي 5 دقيقة',tag:'game-123-time',url:'/?room=123'};
assert.match(notificationCopy(time,'en').body,/5 min left/);
const tour={title:'Pharaoh Chess · البطولة بدأت — Tournament started',body:'بطولة مصر',tag:'tournament-abc',url:'/?tournament=abc'};
assert.equal(notificationCopy(tour,'fr').title,'Pharaoh Chess · Le tournoi a commencé');
for(const [lang,title] of [['fr','Vous avez un match programmé'],['ar','عندك ماتش مجدول'],['en','You have a scheduled match']]){
 await (await caches.open('pharchess-preferences-v1')).put('/notification-language',new Response(lang));
 const promises=[];handlers.push({data:{json:()=>withPushLocales(fixture)},waitUntil(p){promises.push(p)}});await Promise.all(promises);
 assert.equal(notification.title,title);assert.equal(notification.options.lang,lang);assert.equal(notification.options.body,fixture.body);assert.equal(notification.options.data.url,fixture.url);
}
console.log('Passed: notifications in Arabic, French and English; entered names and user/organizer text preserved');
