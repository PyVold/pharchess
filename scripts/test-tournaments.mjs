import {DatabaseSync} from 'node:sqlite';
import {readFileSync,writeFileSync,mkdtempSync,readdirSync,rmSync,mkdirSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import ts from 'typescript';
import assert from 'node:assert/strict';
import {restoreBackup} from './restore-backup.mjs';
import {AsyncLocalStorage} from 'node:async_hooks';
const temp=mkdtempSync(resolve('.tournament-test-')),context=new AsyncLocalStorage();
try{
 const sqlite=new DatabaseSync(':memory:');for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())sqlite.exec(readFileSync('drizzle/'+f,'utf8'));
 const db={prepare(sql){return {args:[],bind(...args){this.args=args;return this},async first(){return sqlite.prepare(sql).get(...this.args)||null},async all(){return {results:sqlite.prepare(sql).all(...this.args)}},run(){const r=sqlite.prepare(sql).run(...this.args);return {meta:{changes:Number(r.changes)}}},sql}},async batch(stmts){sqlite.exec('BEGIN');try{const out=stmts.map(s=>{if(/^\s*SELECT/i.test(s.sql))return {results:sqlite.prepare(s.sql).all(...s.args)};return s.run()});sqlite.exec('COMMIT');return out}catch(e){sqlite.exec('ROLLBACK');throw e}},withSession(){return this}};
 const objects=new Map();const bucket={async put(k,v){objects.set(k,v)},async head(k){return objects.has(k)?{}:null},async get(k){return objects.has(k)?{text:async()=>objects.get(k),body:objects.get(k)}:null},async list(){return {objects:[...objects].map(([key,v])=>({key,size:v.length}))}}};
 globalThis.__platformTest={env:{DB:db,BUCKET:bucket,SITE_ADMIN_EMAIL:'owner@example.test'},user:()=>context.getStore()||null};
 writeFileSync(join(temp,'env.mjs'),'export const env=globalThis.__platformTest.env;');mkdirSync(join(temp,'app'),{recursive:true});writeFileSync(join(temp,'app/chatgpt-auth.mjs'),'export async function getChatGPTUser(){return globalThis.__platformTest.user()}');
 writeFileSync(join(temp,'app/player-auth.mjs'),"export async function getPlayerUser(){const u=globalThis.__platformTest.user();return u?{...u,provider:u.provider||'chatgpt'}:null}");
 const files=['lib/scheduled-matches','lib/scheduled-match-types','lib/team-room','lib/secret-king','lib/app-navigation','lib/read-limited-body','lib/bot-playing','lib/bot-identities','lib/bot-pool','lib/usage','lib/game-review','app/api/admin-benefits/route','lib/preferences','lib/broadcast','lib/room-maintenance','lib/pending-games','lib/game-notices','app/api/avatar/route','lib/profile-matches','lib/pc-match','lib/rewards','lib/benefits','lib/winner-emblems','lib/title-catalog','lib/review-appearance','lib/benefit-catalog','lib/reward-catalog','app/api/rewards/route','app/api/admin-notifications/route','app/api/notification-inbox/route','lib/email','lib/email-content','lib/admin-access','lib/admin-permission-keys','app/api/admin-members/route','lib/tournament-engine','lib/tournaments','lib/spectator','lib/room-access','lib/presence','lib/countries','lib/game','lib/client-runtime','lib/pgn','lib/rating','lib/results','lib/community','lib/direct-messages','lib/moderation','lib/admin-console','lib/push-encryption','lib/notification-copy','lib/push','lib/matchmaking','lib/chess-engine','lib/backup','app/api/live/route','app/api/lobby/route','app/api/watch/route','app/api/maintenance/route','app/api/tournaments/route','app/api/account/route','app/api/notifications/route','app/api/social/route','app/api/profile/route','app/api/matchmaking/route','app/api/chat/route','app/api/admin/route','app/api/game/route'];
 for(const file of files){let s=readFileSync(file+'.ts','utf8').replace(/from ['"](\.{1,2}\/[^'"]+)['"]/g,(_,p)=>`from '${p.replace(/\.ts$/,'')}.mjs'`).replace(/from 'cloudflare:workers'/g,`from '${pathToFileURL(join(temp,'env.mjs'))}'`);const out=join(temp,file+'.mjs');mkdirSync(dirname(out),{recursive:true});writeFileSync(out,ts.transpileModule(s,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText)}
 const module=async p=>import(pathToFileURL(join(temp,p+'.mjs'))),social=await module('app/api/social/route'),profile=await module('app/api/profile/route'),queue=await module('app/api/matchmaking/route'),chat=await module('app/api/chat/route'),admin=await module('app/api/admin/route'),game=await module('app/api/game/route');
 const user=id=>id?{userId:id,email:id==='owner'?'owner@example.test':id+'@example.test',fullName:id}:null;
 async function call(route,id,body,url='https://site.test/api/test'){return context.run(user(id),()=>body===undefined?route.GET(new Request(url)):route.POST(new Request(url,{method:'POST',headers:{Origin:'https://site.test'},body:JSON.stringify(route===game?{presence:true,...body}:body)})))}
 const data=async r=>({status:r.status,...await r.json()});

 const tours=await module('app/api/tournaments/route'),{syncTournament,runTournamentMaintenance}=await module('lib/tournaments'),{standings,circlePairs,swissPairs,validateTour,tournamentAttendanceGrace}=await module('lib/tournament-engine');
 const labels=JSON.parse(readFileSync('components/tournament-text.json','utf8'));for(const [key,value] of Object.entries(labels))assert(Array.isArray(value)&&value.length===3&&value.every(s=>typeof s==='string'&&s.trim()),'Missing tournament translation: '+key);
 const {spectatorState}=await module('lib/spectator');
 const delayedRoom={id:'delayed-test',names:{w:'White',b:'Black'},secrets:{w:'hidden',b:'hidden'},history:['e4','e5'],historyTimes:[2000,4000],created:1000,updated:5000,ended:'white-win-resign',draw:'b',rematch:['w'],sceneUntil:9000,spectatorDelayMs:3000,clock:{initialMs:60000,remaining:{w:50000,b:50000},since:4000}};
 const delayed=spectatorState(delayedRoom,1,6000);assert.deepEqual(delayed.history,['e4']);assert.equal(delayed.result,null);assert.equal(delayed.clock,null);assert.equal(delayed.draw,null);assert.deepEqual(delayed.rematch,[]);assert(!delayed.pgn.includes('e5'));assert.equal(spectatorState(delayedRoom,1,8000).result,'white-win-resign');
 console.log('PASS: delayed spectator position, PGN, result, clocks and private game offers; all tournament language labels.');
 const create=async(mode,options={})=>{const made=await data(await call(tours,'owner',{action:'create',title:'Test '+mode,description:'Tournament testing',rules:'Test',mode,startAt:Date.now()+60000,visibility:'public',settings:{rounds:2,minPlayers:2,maxPlayers:4,checkinMinutes:0,breakSeconds:5,seconds:600,increment:2,durationMinutes:10,...options}}));assert.equal(made.status,200,JSON.stringify(made));return made.id};
 const view=async(id,viewer='owner',extra='')=>{const r=await call(tours,viewer,undefined,'https://site.test/api/tournaments?id='+id+extra);return {...await r.json(),httpStatus:r.status}}
 const state=id=>JSON.parse(sqlite.prepare('SELECT state FROM tournaments WHERE id=?').get(id).state);
 const act=async(id,action,extra={},who='owner')=>data(await call(tours,who,{id,action,...extra}));
 const resign=async(room,uid)=>{const r=sqlite.prepare('SELECT version FROM rooms WHERE id=?').get(room);const result=await data(await call(game,uid,{action:'resign',room,version:r.version}));assert.equal(result.status,200,JSON.stringify(result))};
 assert.equal((await data(await call(tours,'alice',{action:'create',mode:'arena',title:'Denied'}))).status,403);
 for(const mode of ['arena','swiss','roundrobin','knockout','groups','teams']){
  const id=await create(mode);assert.equal((await view(id,null)).httpStatus,403);assert.equal((await act(id,'publish')).status,200);
  for(const [i,uid] of ['a','b','c','d'].entries()){const joined=await act(id,'join',{team:i%2?'Blue':'Red'},uid);assert.equal(joined.status,200,JSON.stringify(joined))}
  assert.equal((await act(id,'join',{},'a')).status,400);assert.equal((await act(id,'start',{},'a')).status,403);
  assert.equal((await act(id,'start')).status,200);let t=state(id);assert.equal(t.status,'running');for(const fixture of t.fixtures.filter(f=>f.room)){const room=JSON.parse(sqlite.prepare('SELECT state FROM rooms WHERE id=?').get(fixture.room).state);assert.equal(room.clock.since,null,'tournament clocks wait for the first legal move')}assert.equal(t.fixtures.filter(f=>f.room).length,2);assert.equal((await data(await call(game,'a',{action:'create',name:'No overlapping game'}))).status,409);
  const publicView=await view(id,null);assert(!JSON.stringify(publicView).includes('"uid"'));assert(!JSON.stringify(publicView).includes('secret'));assert.equal(publicView.code,undefined);
  if(mode==='knockout'){
   const f=t.fixtures.find(f=>f.room),originalWhite=f.w;
   let r=sqlite.prepare('SELECT version FROM rooms WHERE id=?').get(f.room);assert.equal((await call(game,f.w,{action:'draw',room:f.room,version:r.version})).status,200);
   r=sqlite.prepare('SELECT version FROM rooms WHERE id=?').get(f.room);assert.equal((await call(game,f.b,{action:'draw',room:f.room,version:r.version})).status,200);
   await view(id);t=state(id);const replay=t.fixtures.find(x=>x.id===f.id);assert.equal(replay.rooms.length,2);assert.notEqual(replay.w,originalWhite);assert.equal(replay.score,null);
  }
  for(let round=0;round<12;round++){
   t=state(id);if(t.status==='finished')break;
   for(const f of t.fixtures.filter(f=>f.score===null&&f.room)){const r=sqlite.prepare('SELECT state FROM rooms WHERE id=?').get(f.room);if(!JSON.parse(r.state).ended)await resign(f.room,f.b)}
   await view(id);t=state(id);
   if(mode==='arena'){const row=sqlite.prepare('SELECT id,state,version FROM tournaments WHERE id=?').get(id);await syncTournament(db,row,t.startedAt+t.settings.durationMinutes*60000+1);break}
   const result=await act(id,'next-round');assert([200,400].includes(result.status),JSON.stringify(result));
  }
  t=state(id);assert.equal(t.status,'finished',mode+': '+JSON.stringify({round:t.round,paused:t.paused,events:t.events.slice(-2)}));
  const pairs=t.fixtures.filter(f=>f.b&&f.reason!=='tiebreak').map(f=>[f.w,f.b].sort().join(':'));if(mode==='swiss'||mode==='roundrobin')assert.equal(new Set(pairs).size,pairs.length,mode+' cannot repeat pairings');
  if(mode==='roundrobin')assert.equal(t.fixtures.length,6);if(mode==='knockout')assert.equal(t.fixtures.length,3);
  const done=await view(id);assert.equal(done.awards.length,3);assert.equal(done.standings.length,4);assert(done.events.length>0);
  const csv=await call(tours,null,undefined,'https://site.test/api/tournaments?id='+id+'&export=csv');assert.equal(csv.status,200);assert((await csv.text()).includes('Player'));
  assert.equal((await act(id,'message',{body:'hello'},'outsider')).status,400);
  assert.equal((await act(id,'message',{body:'hello'},'a')).status,200);
  assert.equal((await act(id,'mute',{target:t.entries.find(e=>e.uid==='a').pid,reason:'test moderation'})).status,200);
  assert.equal((await act(id,'message',{body:'blocked'},'a')).status,400);
  console.log('PASS lifecycle: '+mode+' ('+t.fixtures.length+' fixtures)');
 }
 const privateId=await create('arena');assert.equal((await act(privateId,'edit',{title:'Private test',mode:'arena',startAt:Date.now()+60000,visibility:'private',settings:{checkinMinutes:0}})).status,200);await act(privateId,'publish');assert.equal((await view(privateId,'outsider')).httpStatus,403);const privateTour=state(privateId);assert.equal((await view(privateId,'outsider','&code='+privateTour.code)).httpStatus,200);assert.equal((await act(privateId,'join',{code:privateTour.code},'outsider')).status,200);assert.equal((await view(privateId,'outsider')).httpStatus,200);
 const rolesId=await create('arena');await ensureProfileTest('helper');
 async function ensureProfileTest(uid){await context.run(user(uid),()=>module('lib/community').then(m=>m.ensureProfile(db,uid,uid)))}
 const {scheduledKey, scheduledMatches, scheduledMatchView}=await module('lib/scheduled-matches');
 await ensureProfileTest('showcase-one');
 await ensureProfileTest('showcase-two');
 const showcasePlayers=['showcase-one','showcase-two'].map(uid=>({
  uid, pid:sqlite.prepare('SELECT public_id FROM social_profiles WHERE user_id=?').get(uid).public_id, name:uid,
 }));
 const insertRating=sqlite.prepare('INSERT INTO player_ratings(id,user_id,category,rating,games) VALUES(?,?,?,?,?)');
 for(const [category,rating] of [['rapid',1462],['blitz',1711],['bullet',1942]]) {
  const uid=showcasePlayers[0].uid;
  insertRating.run(uid+':'+category,uid,category,rating,4);
 }
 const uid=showcasePlayers[1].uid;
 insertRating.run(uid+':blitz',uid,'blitz',1555,9);
 insertRating.run(uid+':rapid',uid,'rapid',1200,0);
 const showcaseNow=Date.now();
 const saveShowcase=(startAt,cancelled=false,seconds=600,increment=0)=>{
  const id=crypto.randomUUID().replaceAll('-','');
  const record={id,title:'Showcase',mode:'classic',startAt,seconds,increment,
   players:showcasePlayers,checked:[],room:null,cancelled,banner:null,revision:crypto.randomUUID()};
  sqlite.prepare('INSERT INTO platform_settings(key,value,updated) VALUES(?,?,?)').run(scheduledKey(id),JSON.stringify(record),showcaseNow);
  return id;
 };
 const later=saveShowcase(showcaseNow+120000);
 const featured=saveShowcase(showcaseNow+60000);
 saveShowcase(showcaseNow+1000,true);
 saveShowcase(showcaseNow-1000);
 const showcasePhoto='/api/avatar?id='+crypto.randomUUID().replaceAll('-','');
 sqlite.prepare('UPDATE social_profiles SET avatar=? WHERE user_id=?').run(showcasePhoto,showcasePlayers[0].uid);
 const upcoming=await scheduledMatches(db,'upcoming',showcaseNow);
 assert.deepEqual(upcoming.map(match=>match.id),[featured,later],'unpromoted upcoming events appear in start order');
 assert.equal(upcoming[0].players[0].avatar,showcasePhoto);
 assert.equal(upcoming[0].players[0].uid,undefined);
 assert.equal((await scheduledMatchView(db,featured)).players[0].avatar,showcasePhoto,'existing records read current profile photos');
 assert.deepEqual(upcoming[0].players.map(p=>p.rating),[1462,null],'Rapid uses the Rapid rating and never invents a rating');
 const rapidByIncrement=saveShowcase(showcaseNow+180000,false,300,10);
 const blitz=saveShowcase(showcaseNow+240000,false,300);
 const bullet=saveShowcase(showcaseNow+300000,false,60);
 assert.deepEqual((await scheduledMatchView(db,rapidByIncrement)).players.map(p=>p.rating),[1462,null]);
 assert.deepEqual((await scheduledMatchView(db,blitz)).players.map(p=>p.rating),[1711,1555]);
 assert.deepEqual((await scheduledMatchView(db,bullet)).players.map(p=>p.rating),[1942,null]);
 assert.equal((await scheduledMatchView(db,featured)).players[0].uid,undefined,'never expose internal player IDs');
 const helper=sqlite.prepare("SELECT public_id FROM social_profiles WHERE user_id='helper'").get();assert.equal((await act(rolesId,'role',{target:helper.public_id,role:'arbiter'})).status,200);assert.equal((await act(rolesId,'publish',{},'helper')).status,403);assert.equal((await view(rolesId,'helper')).arbiter,true);
 const snapshot=JSON.stringify(state(rolesId));assert.equal((await act(rolesId,'role',{target:helper.public_id,role:'organizer'},'helper')).status,403);assert.equal(JSON.stringify(state(rolesId)),snapshot);
 for(const n of [3,4,5,8]){const ids=Array.from({length:n},(_,i)=>String(i)),seen=new Set();for(let r=1;r<=(n%2?n:n-1);r++)for(const [a,b] of circlePairs(ids,r)){if(b){const key=[a,b].sort().join(':');assert(!seen.has(key));seen.add(key)}}assert.equal(seen.size,n*(n-1)/2)}

 const capped=await create('arena',{maxPlayers:2});await act(capped,'publish');const joined=await Promise.all(['e1','e2','e3','e4'].map(uid=>act(capped,'join',{},uid)));assert(joined.every(r=>r.status===200),JSON.stringify(joined));let cappedState=state(capped);assert.equal(cappedState.entries.filter(e=>e.status==='registered').length,2);assert.equal(cappedState.entries.filter(e=>e.status==='waitlist').length,2);const first=cappedState.entries.find(e=>e.status==='registered').uid;await act(capped,'withdraw',{},first);assert.equal(state(capped).entries.filter(e=>e.status==='registered').length,2,'waitlist fills a vacant slot');await act(capped,'cancel',{reason:'test cleanup'});
 const race=await create('swiss',{rounds:1});await act(race,'publish');for(const uid of ['r1','r2','r3','r4'])await act(race,'join',{},uid);const starts=await Promise.all([act(race,'start'),act(race,'start')]);assert(starts.some(r=>r.status===200));await Promise.all([view(race),view(race)]);assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM rooms WHERE json_extract(state,'$.tournamentId')=?").get(race).n,2,'concurrent starts do not duplicate games');await act(race,'cancel',{reason:'test cleanup'});
 sqlite.prepare("DELETE FROM request_limits WHERE id LIKE 'tournament:%'").run();
 const getTourRow=id=>sqlite.prepare('SELECT id,state,version FROM tournaments WHERE id=?').get(id);
 const setStart=(id,startAt)=>sqlite.prepare('UPDATE tournaments SET state=? WHERE id=?').run(JSON.stringify({...state(id),startAt}),id);
 async function at(now,run){const actual=Date.now;Date.now=()=>now;try{return await run()}finally{Date.now=actual}}
 const scheduled=await create('swiss',{rounds:1,checkinMinutes:15});await act(scheduled,'publish');
 for(const uid of ['scheduled1','scheduled2']){assert.equal((await act(scheduled,'join',{},uid)).status,200);assert.equal((await act(scheduled,'checkin',{},uid)).status,200)}
 const scheduledAt=state(scheduled).startAt;
 await syncTournament(db,getTourRow(scheduled),scheduledAt-1);
 assert.equal(state(scheduled).status,'open','stays open before the scheduled time');
 sqlite.prepare("DELETE FROM platform_settings WHERE key='maintenance_tournaments_cursor'").run();
 await at(scheduledAt,()=>runTournamentMaintenance(globalThis.__platformTest.env.DB,globalThis.__platformTest.env,true));
 const scheduledState=state(scheduled);
 assert.equal(scheduledState.status,'running');assert.equal(scheduledState.round,1);
 const scheduledGame=scheduledState.fixtures.find(f=>f.room);
 assert.equal((await view(scheduled,scheduledGame.w)).myRoom,scheduledGame.room);
 assert.equal((await view(scheduled,scheduledGame.b)).myRoom,scheduledGame.room);
 await at(scheduledAt+1000,async()=>{
  const loaded=await data(await call(game,scheduledGame.w,{action:'identify',room:scheduledGame.room}));
  assert.equal(loaded.status,200);assert.equal(loaded.color,'w');assert.equal(loaded.state.result,null);
  assert.equal(loaded.state.clock.running,false,'opening a room does not start the clock');
  const moved=await data(await call(game,scheduledGame.w,{action:'move',room:scheduledGame.room,version:loaded.state.version,from:'e2',to:'e4'}));
  assert.equal(moved.status,200,JSON.stringify(moved));assert.equal(moved.state.history.length,1);assert.equal(moved.state.clock.running,true);
 });
 await syncTournament(db,getTourRow(scheduled),scheduledAt+tournamentAttendanceGrace);
 assert.notEqual(state(scheduled).status,'cancelled','real attendance prevents automatic cancellation');
 if(state(scheduled).status==='running')await act(scheduled,'cancel',{reason:'test cleanup'});
 for(const color of ['w','b']){
  const id=await create('arena',{arrivalSeconds:90});assert.equal((await act(id,'publish')).status,200);
  for(const uid of ['show-'+color,'miss-'+color])assert.equal((await act(id,'join',{},uid)).status,200);
  assert.equal((await act(id,'start')).status,200);
  const opening=state(id).fixtures[0],present=opening[color],absent=opening[color==='w'?'b':'w'],created=opening.started;
  const roomUrl='https://site.test/api/game?room='+opening.room;
  await at(created+1000,async()=>{
   const loaded=await data(await call(game,present,{action:'identify',room:opening.room}));
   assert.equal(loaded.color,color);
   if(color==='w')assert.equal((await call(game,present,{action:'move',room:opening.room,version:loaded.state.version,from:'e2',to:'e4'})).status,200);
  });
  await at(created+89999,async()=>assert.equal((await data(await call(game,present,undefined,roomUrl))).result,null,'arrival remains open until the server deadline'));
  const winner=color==='w'?'white-win-no-show':'black-win-no-show';
  await at(created+90000,async()=>assert.equal((await data(await call(game,present,undefined,roomUrl))).result,winner));
  await Promise.all([syncTournament(db,getTourRow(id),created+90000),syncTournament(db,getTourRow(id),created+90000)]);
  const settled=state(id);
  assert.equal(settled.fixtures[0].score,color==='w'?1:0);
  assert.equal(settled.entries.find(e=>e.uid===absent).status,'withdrawn');
  assert.equal(settled.entries.find(e=>e.uid===present).status,'active');
  assert.equal(standings(settled).find(e=>e.uid===present).points,2);
  assert.equal((await act(id,'ready',{},absent)).status,400);
  assert.deepEqual({...sqlite.prepare('SELECT result,category FROM match_results WHERE room_id=?').get(opening.room)},{result:winner,category:null});
  await act(id,'cancel',{reason:'test cleanup'});
 }
 const disconnectTour=await create('arena',{arrivalSeconds:90});await act(disconnectTour,'publish');
 for(const uid of ['arrival1','arrival2'])assert.equal((await act(disconnectTour,'join',{},uid)).status,200);
 assert.equal((await act(disconnectTour,'start')).status,200);
 const disconnectGame=state(disconnectTour).fixtures[0];
 await at(disconnectGame.started+1000,async()=>{
  for(const uid of [disconnectGame.w,disconnectGame.b])assert.equal((await call(game,uid,{action:'identify',room:disconnectGame.room})).status,200);
 });
 await at(disconnectGame.started+89000,()=>call(game,disconnectGame.w,{action:'heartbeat',room:disconnectGame.room}));
 await syncTournament(db,getTourRow(disconnectTour),disconnectGame.started+90000);
 assert.equal(state(disconnectTour).fixtures[0].reason,'white-win-disconnect');
 assert(state(disconnectTour).entries.every(e=>e.status==='active'),'losing a connection after arriving is not a tournament withdrawal');
 await act(disconnectTour,'cancel',{reason:'test cleanup'});
 const roundRobin=await create('roundrobin');await act(roundRobin,'publish');
 for(const uid of ['walk1','walk2','walk3','walk4'])assert.equal((await act(roundRobin,'join',{},uid)).status,200);
 assert.equal((await act(roundRobin,'start')).status,200);
 const [walkover,played]=state(roundRobin).fixtures;
 const otherAt=walkover.started;
 await at(otherAt+1000,async()=>{
  await call(game,walkover.w,{action:'identify',room:walkover.room});
  await resign(played.room,played.b);
 });
 await syncTournament(db,getTourRow(roundRobin),otherAt+90000);
 await syncTournament(db,getTourRow(roundRobin),otherAt+95000);
 const nextWalkover=state(roundRobin).fixtures.find(f=>f.round===2&&(f.w===walkover.b||f.b===walkover.b));
 assert.equal(nextWalkover.room,null);
 assert.equal(nextWalkover.reason,'tournament-walkover');
 assert.equal(nextWalkover.score,nextWalkover.w===walkover.b?0:1);
 await act(roundRobin,'cancel',{reason:'test cleanup'});
 console.log('PASS: white or black wins by no-show at the deadline, absentee leaves pairing, and fixed schedules award subsequent walkovers without a room or Elo.');
 const empty=await create('arena',{checkinMinutes:15,repeatDays:7});await act(empty,'publish');
 assert.equal((await act(empty,'join',{},'unchecked')).status,200);
 const emptyAt=state(empty).startAt;
 await syncTournament(db,getTourRow(empty),emptyAt+tournamentAttendanceGrace-1);assert.equal(state(empty).status,'open');
 await syncTournament(db,getTourRow(empty),emptyAt+tournamentAttendanceGrace);assert.equal(state(empty).status,'cancelled');assert.equal(state(empty).cancelReason,'no-attendance');
 const nextEmptyEdition=state(state(empty).nextId);assert.equal(nextEmptyEdition.cancelReason,undefined);assert.equal(nextEmptyEdition.status,'open');assert.equal(nextEmptyEdition.startAt,emptyAt+7*86400000);
 assert.equal((await act(empty,'delete',{confirmTitle:'Test arena'})).status,200);
 const late=await create('arena',{checkinMinutes:15});await act(late,'publish');setStart(late,Date.now()-60000);
 for(const uid of ['late1','late2']){assert.equal((await act(late,'join',{},uid)).status,200);assert.equal((await act(late,'checkin',{},uid)).status,200)}
 assert.equal(state(late).status,'running','a waiting tournament can fill and draw matches during the grace period');
 await act(late,'cancel',{reason:'test cleanup'});
 const noshow=await create('arena');await act(noshow,'publish');for(const uid of ['n1','n2'])await act(noshow,'join',{},uid);await act(noshow,'start');
 const noState=state(noshow),noShowRoom=noState.fixtures[0].room,noShowAt=noState.startedAt+tournamentAttendanceGrace;
 await at(noShowAt-1,async()=>{
  await syncTournament(db,getTourRow(noshow));
  await call(game,null,undefined,'https://site.test/api/game?room='+noShowRoom);
 });
 assert.equal(state(noshow).status,'running');assert.equal(JSON.parse(sqlite.prepare('SELECT state FROM rooms WHERE id=?').get(noShowRoom).state).ended,null);
 await syncTournament(db,getTourRow(noshow),noShowAt);
 assert.equal(state(noshow).status,'cancelled');assert.equal(state(noshow).fixtures[0].reason,'no-show-both');assert(state(noshow).fixtures[0].noPoints);
 assert.equal(JSON.parse(sqlite.prepare('SELECT state FROM rooms WHERE id=?').get(noShowRoom).state).ended,'cancelled');
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM match_results WHERE room_id=?').get(noShowRoom).n,0,'double no-show does not change Elo');
 console.log('PASS: scheduled Swiss pairing with assigned seats, first legal move, late check-in, 15-minute empty and double-absence cancellation, and organizer deletion.');
 const recurring=await create('arena',{repeatDays:7});await act(recurring,'publish');for(const uid of ['z1','z2'])await act(recurring,'join',{},uid);await act(recurring,'start');let rec=state(recurring);for(const f of rec.fixtures)if(f.room)await resign(f.room,f.b);await view(recurring);rec=state(recurring);let recRow=sqlite.prepare('SELECT id,state,version FROM tournaments WHERE id=?').get(recurring);await syncTournament(db,recRow,rec.startedAt+rec.settings.durationMinutes*60000+1);assert(state(recurring).nextId);const next=state(state(recurring).nextId);assert.equal(next.status,'open');assert.equal(next.entries.length,0);assert.equal(next.series,rec.series);assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM tournament_notices WHERE user_id=?').get('z1').n>0,true);
 const seasonResponse=await data(await call(tours,null,undefined,'https://site.test/api/tournaments?season='+new Date().toISOString().slice(0,7)));assert(seasonResponse.players.length>0);
 const recoveryTour=await create('arena');await act(recoveryTour,'publish');for(const uid of ['recovery1','recovery2'])await act(recoveryTour,'join',{},uid);await act(recoveryTour,'start');
 const missingFixture=state(recoveryTour).fixtures.find(f=>f.room),missingRoom=missingFixture.room;sqlite.prepare('DELETE FROM rooms WHERE id=?').run(missingRoom);
 await syncTournament(db,sqlite.prepare('SELECT id,state,version FROM tournaments WHERE id=?').get(recoveryTour));
 const restoredFixture=state(recoveryTour).fixtures.find(f=>f.id===missingFixture.id);assert.notEqual(restoredFixture.room,missingRoom);assert(sqlite.prepare('SELECT id FROM rooms WHERE id=?').get(restoredFixture.room));assert.equal(restoredFixture.score,null);assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM player_rooms WHERE room_id=?').get(restoredFixture.room).n,2);
 await resign(restoredFixture.room,restoredFixture.b);sqlite.prepare('DELETE FROM rooms WHERE id=?').run(restoredFixture.room);await syncTournament(db,sqlite.prepare('SELECT id,state,version FROM tournaments WHERE id=?').get(recoveryTour));
 assert.equal(state(recoveryTour).fixtures.find(f=>f.id===missingFixture.id).score,1,'a missing room with a durable result uses that result instead of replaying the game');assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM match_results WHERE room_id=?').get(restoredFixture.room).n,1);await act(recoveryTour,'cancel',{reason:'test cleanup'});
 const {makeTourRoom}=await module('lib/tournaments'),{disconnectedPlayer}=await module('lib/presence');
 const arrivalTour=state(noshow);arrivalTour.settings.arrivalSeconds=300;const arrivalFixture=structuredClone(arrivalTour.fixtures.find(f=>f.room));const arrivalNow=Date.now(),arrivalRoom=await makeTourRoom(db,arrivalTour,arrivalFixture,arrivalNow);
 assert.equal(disconnectedPlayer(arrivalRoom,[],arrivalNow+60001),null,'configured arrival window must not forfeit at 60 seconds');
 assert.equal(disconnectedPlayer(arrivalRoom,[],arrivalNow+300000).deadline,arrivalNow+300000);
 console.log('PASS: concurrent registration capacity, waitlist promotion, duplicate-start protection, double no-show without Elo, recurring editions, durable notification outbox and monthly standings.');
 const live=await module('app/api/live/route'),watch=await module('app/api/watch/route'),maintenance=await module('app/api/maintenance/route');
 const getRoom=async(id,headers={})=>game.GET(new Request('https://site.test/api/game?room='+id,{headers}));
 const postRoom=async(body,headers={})=>context.run(user(body.name||'room-visitor'),()=>game.POST(new Request('https://site.test/api/game',{method:'POST',headers:{Origin:'https://site.test',...headers},body:JSON.stringify(body)})));
 const lockedCreate=await postRoom({action:'create',name:'Locked player',seconds:600,password:'test-room-password'});assert.equal(lockedCreate.status,200);const lockedGame=await lockedCreate.json(),lockedId=lockedGame.state.id;const ownerCookie=lockedCreate.headers.get('set-cookie').split(';')[0];assert(!JSON.stringify(lockedGame).includes('digest'));assert(!JSON.stringify(lockedGame).includes('test-room-password'));
 assert.equal((await getRoom(lockedId)).status,403);assert.equal((await getRoom(lockedId,{Cookie:ownerCookie})).status,200);assert.equal((await getRoom(lockedId,{Authorization:'Bearer '+lockedGame.token})).status,200);
 assert.equal((await watch.GET(new Request('https://site.test/api/watch?room='+lockedId))).status,403);assert.equal((await postRoom({action:'join',room:lockedId,name:'Intruder'})).status,403);
 assert.equal((await postRoom({action:'unlock',room:lockedId,password:'wrong'})).status,403);const unlocked=await postRoom({action:'unlock',room:lockedId,password:'test-room-password'});assert.equal(unlocked.status,200);const accessCookie=unlocked.headers.get('set-cookie').split(';')[0];assert.equal((await getRoom(lockedId,{Cookie:accessCookie})).status,200);assert.equal((await getRoom(lockedId,{Cookie:accessCookie+'tampered'})).status,403);
 const lockedJoin=await postRoom({action:'join',room:lockedId,name:'Locked guest'},{Cookie:accessCookie});assert.equal(lockedJoin.status,200);
 const ordinary=await data(await postRoom({action:'create',name:'Live white',seconds:600,visibility:'private'}));await postRoom({action:'join',room:ordinary.state.id,name:'Live black'});let feed=await (await live.GET()).json();assert(feed.matches.some(m=>m.id===ordinary.state.id),'unprotected friend games are discoverable');assert(!feed.matches.some(m=>m.id===lockedId));assert(!JSON.stringify(feed).includes('secrets'));assert(!JSON.stringify(feed).includes('digest'));assert.equal((await postRoom({action:'move',room:ordinary.state.id,version:1,from:'e2',to:'e4'})).status,403);
 sqlite.exec('DELETE FROM request_limits');
 const privateLive=await create('arena');await act(privateLive,'edit',{title:'Private live test',mode:'arena',startAt:Date.now()+60000,visibility:'private',settings:{checkinMinutes:0}});await act(privateLive,'publish');for(const uid of ['private1','private2']){const join=await act(privateLive,'join',{code:state(privateLive).code},uid);assert.equal(join.status,200,JSON.stringify(join))}const started=await act(privateLive,'start');assert.equal(started.status,200,JSON.stringify(started));const privateRoom=state(privateLive).fixtures[0].room;assert.equal((await getRoom(privateRoom)).status,403);assert.equal((await watch.GET(new Request('https://site.test/api/watch?room='+privateRoom))).status,403);const privateView=await call(tours,null,undefined,'https://site.test/api/tournaments?id='+privateLive+'&code='+state(privateLive).code);const privateCookie=privateView.headers.get('set-cookie').split(';')[0];assert.equal((await getRoom(privateRoom,{Cookie:privateCookie})).status,200);assert.equal((await context.run(user('private1'),()=>getRoom(privateRoom))).status,200);feed=await (await live.GET()).json();assert(!feed.matches.some(m=>m.id===privateRoom));assert(!feed.tournaments.some(t=>t.id===privateLive));
 assert.equal((await maintenance.POST(new Request('https://site.test/api/maintenance',{method:'POST'}))).status,401);globalThis.__platformTest.env.TOURNAMENT_CRON_SECRET='test-only-cron-secret';const cronResponse=await maintenance.POST(new Request('https://site.test/api/maintenance',{method:'POST',headers:{Authorization:'Bearer test-only-cron-secret'}}));assert.equal(cronResponse.status,200);assert.equal(sqlite.prepare("SELECT status FROM maintenance_status WHERE id='tournaments'").get().status,'ok');const repeated=await maintenance.POST(new Request('https://site.test/api/maintenance',{method:'POST',headers:{Authorization:'Bearer test-only-cron-secret'}}));assert.equal((await repeated.json()).skipped,true);const readBack=await maintenance.GET(new Request('https://site.test/api/maintenance',{headers:{Authorization:'Bearer test-only-cron-secret'}}));assert.equal((await readBack.json()).status.status,'ok');assert.equal((await maintenance.GET(new Request('https://site.test/api/maintenance'))).status,401);
 console.log('PASS: public live discovery, password hashing, guest/account access, wrong and tampered grants, protected polling/stream/join, private tournament rooms, read-only spectators, scheduler authorization and duplicate lease.');
 const adminPush=await module('app/api/admin-notifications/route'),inbox=await module('app/api/notification-inbox/route'),pushApi=await module('app/api/notifications/route');
 const draft={id:crypto.randomUUID(),title:'Test message',body:'Only the selected player',url:'/?section=friends',audience:'player',target:helper.public_id};
 assert.equal((await call(adminPush,null,draft)).status,403);assert.equal((await call(adminPush,'helper',draft)).status,403);
 const sent=await data(await call(adminPush,'owner',draft));assert.equal(sent.queued,1);assert.equal((await data(await call(adminPush,'owner',draft))).queued,0,'retry must not duplicate notices');
 const ownInbox=await data(await call(inbox,'helper'));const item=ownInbox.items.find(n=>n.payload.title===draft.title);assert(item);assert(!(await data(await call(inbox,'outsider'))).items.some(n=>n.id===item.id));
 assert.equal((await call(inbox,'outsider',{ids:[item.id]})).status,200);assert.equal(sqlite.prepare('SELECT read_at FROM tournament_notices WHERE id=?').get(item.id).read_at,0);
 await call(inbox,'helper',{ids:[item.id]});assert(sqlite.prepare('SELECT read_at FROM tournament_notices WHERE id=?').get(item.id).read_at>0);
 assert.equal((await call(adminPush,'owner',{...draft,id:crypto.randomUUID(),url:'//evil.test'})).status,400);
 assert.equal((await call(pushApi,'helper',{action:'test'})).status,409,'no subscription is not successful delivery');
 const {notifyPlayer}=await module('lib/push');assert.equal(await notifyPlayer(db,'helper',{}),false,'missing credentials are not success');
 const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);const vapid={WEB_PUSH_PRIVATE_KEY:JSON.stringify(await crypto.subtle.exportKey('jwk',pair.privateKey)),WEB_PUSH_PUBLIC_KEY:Buffer.from(await crypto.subtle.exportKey('raw',pair.publicKey)).toString('base64url')};
 const receiver=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);const pkey=Buffer.from(await crypto.subtle.exportKey('raw',receiver.publicKey)).toString('base64url'),auth=Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64url');
 sqlite.prepare('INSERT INTO push_subscriptions(endpoint,user_id,p256dh,auth,created) VALUES(?,?,?,?,?)').run('https://fcm.googleapis.com/test','helper',pkey,auth,Date.now());
 const originalFetch=globalThis.fetch;try{let request;globalThis.fetch=async(url,options)=>{request=options;return new Response('',{status:201})};assert.equal(await notifyPlayer(db,'helper',vapid,{title:'Test',body:'Body',url:'/'}),true);assert.equal(request.headers['Content-Encoding'],'aes128gcm');assert.equal(request.redirect,'manual','Cloudflare fetch requires manual redirect handling');assert(!request.headers.Topic,'different events must not replace each other at the provider');
 globalThis.fetch=async()=>new Response('',{status:503});assert.equal(await notifyPlayer(db,'helper',vapid,{title:'Test',body:'Body',url:'/'}),false);
 globalThis.fetch=async()=>new Response('',{status:410});assert.equal(await notifyPlayer(db,'helper',vapid,{title:'Test',body:'Body',url:'/'}),true);assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM push_subscriptions WHERE user_id='helper'").get().n,0);
 }finally{globalThis.fetch=originalFetch}
 assert(sqlite.prepare("SELECT COUNT(*) n FROM tournament_notices WHERE id LIKE '%:started:%'").get().n>0,'explicit start notifications include tournament participants');
 console.log('PASS: notification permissions, targeting, idempotency, inbox isolation, read ownership, safe URLs, encrypted delivery, failure reporting and expired subscription cleanup.');

 const rewardsApi=await module('app/api/rewards/route'),{tournamentRewards,inventory}=await module('lib/rewards'),{defaultRewards,validateRewards}=await module('lib/reward-catalog');
 const rewardRow=sqlite.prepare("SELECT id,state,version FROM tournaments WHERE json_extract(state,'$.status')='finished' AND json_extract(state,'$.mode')='roundrobin' LIMIT 1").get();
 const prizeTour=JSON.parse(rewardRow.state);prizeTour.rewards=defaultRewards.map(r=>({...r,analysisCredits:r.rank===1?5:0}));
 sqlite.prepare('UPDATE tournaments SET state=? WHERE id=?').run(JSON.stringify(prizeTour),prizeTour.id);
 const winners=tournamentRewards(prizeTour);assert.equal(winners.length,3);assert.equal(winners[0].skin,'ramesside');
 const champion=winners[0].uid;const {benefits}=await module('lib/benefits');assert.equal((await benefits(db,champion)).bonus,5,'tournament analysis prize');assert.equal((await benefits(db,champion)).bonus,5,'repeated reads never duplicate credits');
 const firstBadge=(await inventory(db,champion)).activeBadge;assert.equal(firstBadge.style,'tut');assert.equal(firstBadge.metal,'gold');assert.equal(firstBadge.expires,prizeTour.finishedAt+30*86400000);
 const badgeTarget=sqlite.prepare('SELECT public_id FROM social_profiles WHERE user_id=?').get(champion).public_id;
 const adminBenefits=await module('app/api/admin-benefits/route');assert.equal((await call(adminBenefits,'owner',{action:'revoke',player:badgeTarget,id:prizeTour.id+':'+champion+':badge',reason:'Revoke tournament emblem'})).status,200);assert.equal((await inventory(db,champion)).activeBadge,null,'tournament emblem can be revoked independently of the piece set');
 assert.throws(()=>validateRewards([{rank:1,title:'pharaoh',skin:'fake'}]));assert.throws(()=>validateRewards([defaultRewards[0],defaultRewards[0]]));
 assert.equal(tournamentRewards({...prizeTour,status:'cancelled'}).length,0);assert.equal(tournamentRewards({...prizeTour,status:'running'}).length,0);
 assert.equal(tournamentRewards({...prizeTour,fixtures:[]}).length,0,'no reward for zero played games');
 assert.equal((await call(rewardsApi,null,{title:prizeTour.id,skin:'ramesside'})).status,401);
 assert.equal((await call(rewardsApi,'outsider',{title:prizeTour.id,skin:'ramesside'})).status,403);
 assert.equal((await call(rewardsApi,champion,{title:prizeTour.id,skin:'amarna'})).status,403);
 const equipped=await data(await call(rewardsApi,champion,{title:prizeTour.id,skin:'ramesside'}));assert.equal(equipped.activeSkin,'ramesside');assert.equal(equipped.activeTitle,prizeTour.id);
 assert(!JSON.stringify(equipped).includes('"uid"'),'inventory does not expose internal player IDs');
 assert.equal((await inventory(db,champion)).earned.filter(e=>e.tournament===prizeTour.id).length,1,'repeated reads never duplicate rewards');
 const winnerTitle=(await inventory(db,champion)).activeTitleAward;assert.equal(winnerTitle.titleId,'pharaoh');assert.equal(winnerTitle.expires,prizeTour.finishedAt+30*86400000);assert.equal((await inventory(db,champion,false,winnerTitle.expires)).activeTitleAward,null);
 const titleSeed=await data(await call(adminBenefits,'owner',undefined,'https://site.test/api/admin-benefits'));
 const customDefinition=await data(await call(adminBenefits,'owner',{action:'title-save',revision:titleSeed.titles.revision,label:'Custom champion',days:7,reason:'Tournament title test'}));assert.equal(customDefinition.status,200);const customTitle=customDefinition.titles.items.find(t=>t.label==='Custom champion');
 const customTour=await data(await call(tours,'owner',{action:'create',title:'Custom title tournament',mode:'arena',startAt:Date.now()+60000,rewards:[{rank:1,title:customTitle.id,skin:'theban',titleDays:7,skinDays:5}]}));assert.equal(customTour.status,200,'custom catalog titles accepted for tournament prizes');
 const unknownTour=await data(await call(tours,'owner',{action:'create',title:'Unknown title tournament',mode:'arena',startAt:Date.now()+60000,rewards:[{rank:1,title:'missing_title',skin:'theban'}]}));assert.equal(unknownTour.status,400,'unknown titles rejected by tournament endpoint');
 const disqualified=structuredClone(prizeTour);disqualified.entries.find(e=>e.uid===champion).status='disqualified';sqlite.prepare('UPDATE tournaments SET state=? WHERE id=?').run(JSON.stringify(disqualified),prizeTour.id);
 assert.equal((await inventory(db,champion)).activeSkin,'');assert.equal((await call(rewardsApi,champion,{title:prizeTour.id,skin:'ramesside'})).status,403);
 prizeTour.visibility='private';sqlite.prepare('UPDATE tournaments SET state=? WHERE id=?').run(JSON.stringify(prizeTour),prizeTour.id);assert((await inventory(db,champion)).earned.some(e=>e.tournament===prizeTour.id));assert(!(await inventory(db,champion,true)).earned.some(e=>e.tournament===prizeTour.id),'private awards not exposed publicly');
 assert.equal((await call(rewardsApi,champion,{title:'',skin:''})).status,200);
 const teamPrize=JSON.parse(sqlite.prepare("SELECT state FROM tournaments WHERE json_extract(state,'$.status')='finished' AND json_extract(state,'$.mode')='teams' LIMIT 1").get().state);teamPrize.rewards=defaultRewards;const teamAwards=tournamentRewards(teamPrize);assert(teamAwards.length>0);for(const a of teamAwards){const team=teamPrize.entries.find(e=>e.uid===a.uid).team;for(const b of teamAwards.filter(b=>teamPrize.entries.find(e=>e.uid===b.uid).team===team))assert.equal(a.rank,b.rank)}

 const {commitTournament}=await module('lib/tournaments');const beforeAward=structuredClone(prizeTour);beforeAward.status='running';sqlite.prepare('UPDATE tournaments SET state=? WHERE id=?').run(JSON.stringify(beforeAward),prizeTour.id);const awardRow=sqlite.prepare('SELECT id,state,version FROM tournaments WHERE id=?').get(prizeTour.id);prizeTour.updated=Date.now();assert.equal(await commitTournament(db,prizeTour,awardRow),true);assert.equal(await commitTournament(db,prizeTour,awardRow),false,'stale completion cannot regrant');assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM tournament_notices WHERE id LIKE ?").get(prizeTour.id+':reward-%').n,3,'one reward notice per recipient');
 console.log('PASS: reward validation, podium and team grants, no unplayed/cancelled grants, ownership enforcement, persistence, duplicate prevention, disqualification revocation and private-profile isolation.');

 const {matchComputer,computerMove}=await module('lib/pc-match');const botNow=Date.now();
 sqlite.prepare('UPDATE social_profiles SET seen=0').run();await module('lib/community').then(m=>m.ensureProfile(db,'pc-human','PC tester'));sqlite.prepare('UPDATE social_profiles SET seen=0').run();
 sqlite.prepare('INSERT INTO matchmaking(user_id,display_name,seconds,increment,rating,created,seen) VALUES(?,?,?,?,?,?,?)').run('pc-human','PC tester',600,0,1450,botNow-10000,botNow);
 sqlite.prepare("INSERT INTO platform_settings(key,value,updated) VALUES('pc_fallback_enabled','false',?) ON CONFLICT(key) DO UPDATE SET value='false'").run(botNow);assert.equal(await matchComputer(db,'pc-human',botNow),null);
 sqlite.prepare("UPDATE platform_settings SET value='true' WHERE key='pc_fallback_enabled'").run();sqlite.prepare("UPDATE social_profiles SET seen=? WHERE user_id='helper'").run(botNow);assert.equal(await matchComputer(db,'pc-human',botNow-1),null,'fallback waits the full 10 seconds');
 const pcRoom=await matchComputer(db,'pc-human',botNow);assert(pcRoom,'online users who are not searching do not prevent fallback');assert.equal(await matchComputer(db,'pc-human',botNow),pcRoom,'repeat request returns same match');const pcState=JSON.parse(sqlite.prepare('SELECT state FROM rooms WHERE id=?').get(pcRoom).state);assert.equal(pcState.pc.rating,1450);assert.equal(pcState.rated,false);assert(pcState.names[pcState.pc.color].includes('PC'));assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM player_rooms WHERE room_id=?').get(pcRoom).n,1);
 if(pcState.pc.color==='b')pcState.history=['e4'];const pcMove=computerMove(pcState,botNow+1000);assert(pcMove);assert.equal(pcMove.history.length,pcState.history.length+1);assert.equal(computerMove({...pcState,sceneUntil:botNow+5000},botNow+1000),null);
 console.log('PASS: PC fallback respects admin switch, 10-second wait and unique queue assignment despite online users, discloses PC rating, plays legal moves and remains unrated.');

 sqlite.prepare('DELETE FROM matchmaking WHERE room_id IS NULL').run();
 for(const [id,seconds,rating] of [['fallback-human',600,1450],['fallback-other',300,1450]]){await communityProfile(id);sqlite.prepare('INSERT INTO matchmaking(user_id,display_name,seconds,increment,rating,created,seen) VALUES(?,?,?,?,?,?,?)').run(id,id,seconds,0,rating,Date.now()-16000,Date.now())}
 async function communityProfile(id){await (await module('lib/community')).ensureProfile(db,id,id)}
 sqlite.prepare("INSERT INTO platform_settings(key,value,updated) VALUES('bot_pool_enabled','false',?) ON CONFLICT(key) DO UPDATE SET value='false'").run(Date.now());
 const fallbackReply=await data(await call(queue,'fallback-human',{action:'poll'}));assert(fallbackReply.room,'an incompatible searching player does not prevent fallback');assert(JSON.parse(sqlite.prepare('SELECT state FROM rooms WHERE id=?').get(fallbackReply.room).state).pc);assert.equal(sqlite.prepare('SELECT room_id FROM matchmaking WHERE user_id=?').get('fallback-other').room_id,null);
 sqlite.prepare('DELETE FROM matchmaking WHERE room_id IS NULL').run();
 for(const id of ['human-first-a','human-first-b']){await communityProfile(id);sqlite.prepare('INSERT INTO matchmaking(user_id,display_name,seconds,increment,rating,created,seen) VALUES(?,?,?,?,?,?,?)').run(id,id,600,0,1450,Date.now()-16000,Date.now())}
 const humanReply=await data(await call(queue,'human-first-a',{action:'poll'}));assert(humanReply.room);assert(!JSON.parse(sqlite.prepare('SELECT state FROM rooms WHERE id=?').get(humanReply.room).state).pc,'compatible searching humans retain priority after 15 seconds');assert.equal(sqlite.prepare('SELECT room_id FROM matchmaking WHERE user_id=?').get('human-first-b').room_id,humanReply.room);
 console.log('PASS: online bystanders and incompatible searches allow PC fallback; compatible human searches retain priority.');

 {
 const {offerMatch,proposeMatch,matchPlayer,closeMatchOffers}=await module('lib/matchmaking');
 const offerNow=Date.now();let serial=0;
 async function offerPair({flexible=1,delta=0,blocked=false}={}){sqlite.prepare('DELETE FROM matchmaking').run();const a='offer-a-'+(++serial),b='offer-b-'+serial;for(const [id,seconds,rating] of [[a,600,1200],[b,300,1200+delta]]){await communityProfile(id);sqlite.prepare('INSERT INTO matchmaking(user_id,display_name,seconds,increment,rating,created,seen,flexible) VALUES(?,?,?,?,?,?,?,?)').run(id,id,seconds,0,rating,offerNow-3000,offerNow,flexible)}if(blocked)sqlite.prepare('INSERT INTO blocks(id,owner,target,created) VALUES(?,?,?,?)').run(a+':'+b,a,b,offerNow);return {a,b}}
 let pair=await offerPair();assert.equal(await proposeMatch(db,pair.a,offerNow-1001),null,'2 seconds of exact search first');let proposed=await proposeMatch(db,pair.a,offerNow);assert(proposed?.offer);assert.equal(proposed.offer.seconds,600);assert.equal(proposed.offer.expires,offerNow+7000);const offeredId=proposed.offer.id;
 assert.equal((await offerMatch(db,pair.b,offerNow)).offer.id,offeredId,'both users see the same offer');assert.equal(await matchComputer(db,pair.a,offerNow+6000),null,'PC fallback pauses while offer is pending');
 await communityProfile('offer-exact-arrival');sqlite.prepare('INSERT INTO matchmaking(user_id,display_name,seconds,increment,rating,created,seen) VALUES(?,?,?,?,?,?,?)').run('offer-exact-arrival','Exact arrival',600,0,1200,offerNow,offerNow);assert.equal(await matchPlayer(db,'offer-exact-arrival',offerNow),null,'pending offer reserves both players');
 assert.equal((await offerMatch(db,pair.a,offerNow+1000,{id:offeredId,accept:true})).offer.accepted,true);assert.equal(sqlite.prepare('SELECT room_id FROM matchmaking WHERE user_id=?').get(pair.a).room_id,null,'one acceptance cannot start a game');await offerMatch(db,'outsider',offerNow+1000,{id:offeredId,accept:true});assert.equal(sqlite.prepare('SELECT b_accepted FROM match_offers WHERE id=?').get(offeredId).b_accepted,0,'outsiders cannot accept');
 const agreed=await offerMatch(db,pair.b,offerNow+2000,{id:offeredId,accept:true});assert(agreed.room);const agreedState=JSON.parse(sqlite.prepare('SELECT state FROM rooms WHERE id=?').get(agreed.room).state);assert.equal(agreedState.clock.initialMs,600000);assert(!agreedState.pc);assert.equal(sqlite.prepare('SELECT room_id FROM matchmaking WHERE user_id=?').get(pair.a).room_id,agreed.room);assert.equal(await matchComputer(db,pair.b,offerNow+6000),agreed.room,'repeat poll cannot create a second match');
 pair=await offerPair();proposed=await proposeMatch(db,pair.a,offerNow);await offerMatch(db,pair.a,offerNow+1000,{id:proposed.offer.id,accept:false});assert.equal(await offerMatch(db,pair.b,offerNow+2000),null);assert.equal(await proposeMatch(db,pair.b,offerNow+2000),null,'no repeated proposal for same searches');const declinedRoom=await matchComputer(db,pair.b,offerNow+7000);assert(declinedRoom);assert.equal(JSON.parse(sqlite.prepare('SELECT state FROM rooms WHERE id=?').get(declinedRoom).state).clock.initialMs,300000,'decline preserves original time');
 pair=await offerPair();proposed=await proposeMatch(db,pair.a,offerNow);assert.equal(await offerMatch(db,pair.a,offerNow+7000,{id:proposed.offer.id,accept:true}),null,'late acceptance rejected');assert(await matchComputer(db,pair.a,offerNow+7000),'timeout resumes PC fallback');
 pair=await offerPair();await proposeMatch(db,pair.a,offerNow);await closeMatchOffers(db,pair.b);assert.equal(await offerMatch(db,pair.a,offerNow+1),null,'cancel releases opponent');
 pair=await offerPair();await proposeMatch(db,pair.a,offerNow);sqlite.prepare('UPDATE matchmaking SET seen=? WHERE user_id=?').run(offerNow-20000,pair.b);assert.equal(await offerMatch(db,pair.a,offerNow+1),null,'disconnected opponent releases offer');
 for(const options of [{flexible:0},{delta:1000},{blocked:true}]){pair=await offerPair(options);assert.equal(await proposeMatch(db,pair.a,offerNow),null,'opt-out, rating and blocks respected')}
 pair=await offerPair();const concurrentOffers=await Promise.all([proposeMatch(db,pair.a,offerNow),proposeMatch(db,pair.b,offerNow)]);assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM match_offers WHERE status='pending' AND (a=? OR b=?)").get(pair.a,pair.a).n,1,'concurrent proposals reserve a player once');assert.equal(concurrentOffers[0].offer.id,concurrentOffers[1].offer.id);
 pair=await offerPair();const apiProposal=await data(await call(queue,pair.a,{action:'poll'}));assert(apiProposal.offer);const apiAcceptA=await data(await call(queue,pair.a,{action:'offer-answer',offer:apiProposal.offer.id,accept:true}));assert(apiAcceptA.offer.accepted);const apiAcceptB=await data(await call(queue,pair.b,{action:'offer-answer',offer:apiProposal.offer.id,accept:true}));assert(apiAcceptB.room);assert.equal(JSON.parse(sqlite.prepare('SELECT state FROM rooms WHERE id=?').get(apiAcceptB.room).state).clock.initialMs,600000);
 console.log('PASS: alternative-time proposals, opt-out, 10-second exact search, shared offer, dual consent, participant isolation, pending reservations, original-time fallback, timeout, cancellation, disconnect, rating/block filters and concurrent creation.');

 }
 const {opponentProfiles}=await module('lib/profile-matches');const pcOpponents=await opponentProfiles(db,'pc-human');assert(!pcOpponents.has(pcRoom),'PC has no profile link');const historyUser=prizeTour.entries[0].uid;const historyAccount=await data(await call(await module('app/api/account/route'),historyUser));assert(historyAccount.matches.some(m=>m.opponentId),'registered opponent gets public profile link');assert(!historyAccount.matches.some(m=>m.opponentId===historyUser),'no internal user ID exposed');
 const historyPid=prizeTour.entries[0].pid;const historyProfile=await data(await call(profile,'outsider',undefined,'https://site.test/api/profile?id='+historyPid));assert.equal(historyProfile.status,200);assert(Array.isArray(historyProfile.matches));assert(historyProfile.matches.every(m=>typeof m.pgn==='string'&&['w','b'].includes(m.color)));for(const m of historyProfile.matches){const r=sqlite.prepare('SELECT white_user_id FROM match_results WHERE id=?').get(m.id+':'+m.round);if(r)assert.equal(m.color,r.white_user_id===historyUser?'w':'b','profile outcomes use the profile owner’s seat');}assert(!JSON.stringify(historyProfile.matches).includes('secrets'));
 console.log('PASS: registered opponent profile links, PC exclusion and public game history without room secrets.');

 const avatarApi=await module('app/api/avatar/route'),photo=new FormData();photo.append('file',new File([new Uint8Array([255,216,255,224,0,0])],'avatar.jpg',{type:'image/jpeg'}));const uploadResponse=await context.run(user('pc-human'),()=>avatarApi.POST(new Request('https://site.test/api/avatar',{method:'POST',headers:{Origin:'https://site.test'},body:photo})));const uploaded=await data(uploadResponse);assert.equal(uploaded.status,200,JSON.stringify(uploaded));assert.match(uploaded.url,/^\/api\/avatar\?id=[a-f0-9]{32}$/);assert.equal(sqlite.prepare('SELECT avatar FROM social_profiles WHERE user_id=?').get('pc-human').avatar,uploaded.url);assert(objects.has('avatars/'+uploaded.url.split('=')[1]));
 console.log('PASS: authenticated multipart avatar upload persists the photo and updates the player profile.');

 const staffApi=await module('app/api/admin-members/route'),friendCode=sqlite.prepare('SELECT friend_code FROM social_profiles WHERE user_id=?').get('pc-human').friend_code;
 assert.equal((await call(staffApi,'outsider',{action:'save',id:friendCode,role:'admin',permissions:['settings']})).status,403);
 assert.equal((await call(staffApi,'owner',{action:'save',id:' '+friendCode.toLowerCase()+' ',role:'moderator',permissions:['players']})).status,200);
 assert.equal(sqlite.prepare('SELECT role FROM admin_members WHERE user_id=?').get('pc-human').role,'moderator');const staffList=await data(await call(staffApi,'owner'));assert.equal(staffList.members.find(m=>m.friend_code===friendCode).role,'moderator');
 assert.equal((await call(staffApi,'owner',{action:'save',id:friendCode,role:'moderator',permissions:['fake']})).status,400);
 assert.equal((await call(staffApi,'owner',{action:'remove',id:friendCode})).status,200);assert.equal(sqlite.prepare('SELECT role FROM admin_members WHERE user_id=?').get('pc-human'),undefined);
 assert.equal((await call(tours,'owner',{action:'role',id:prizeTour.id,target:friendCode.toLowerCase(),role:'arbiter'})).status,200,'tournament roles also accept friend codes');
 console.log('PASS: staff assignment accepts trimmed case-insensitive friend codes, lists friend codes and preserves owner-only permission checks.');

 const dailyCreated=await data(await call(game,'daily-a',{action:'create',name:'Day A',seconds:86400}));assert.equal(dailyCreated.status,200);const dailyId=dailyCreated.state.id;const dailyJoined=await data(await call(game,'daily-b',{action:'join',room:dailyId,name:'Day B'}));assert.equal(dailyJoined.status,200);assert.equal(dailyJoined.state.rated,false);assert.equal(dailyJoined.state.clock.perMove,true);assert.equal(dailyJoined.state.clock.running,true,'daily first move has a deadline');
 const dailyRecovered=await data(await call(game,'daily-a',{action:'identify',room:dailyId}));assert.equal(dailyRecovered.status,200);assert.equal(dailyRecovered.color,'w');
 assert.equal((await call(game,'daily-a',{action:'move',room:dailyId,version:dailyRecovered.state.version,from:'e2',to:'e4'})).status,200);
 let dailyRoom=JSON.parse(sqlite.prepare('SELECT state FROM rooms WHERE id=?').get(dailyId).state);const {queueGameNotices,challengeTime}=await module('lib/game-notices');assert.equal(challengeTime(600000),'10 دقايق');
 const turnNotice=sqlite.prepare("SELECT payload FROM tournament_notices WHERE user_id='daily-b' AND id LIKE ?").all('game:'+dailyId+':1:1:turn');assert.equal(turnNotice.length,1);assert(JSON.parse(turnNotice[0].payload).body.includes('Day A'));
 const deadline=dailyRoom.clock.since+dailyRoom.clock.remaining.b;await queueGameNotices(db,dailyRoom,deadline-3600000);await queueGameNotices(db,dailyRoom,deadline-1800000);assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM tournament_notices WHERE id=?").get('game:'+dailyId+':1:1:time').n,1,'one warning per turn');assert(JSON.parse(sqlite.prepare('SELECT payload FROM tournament_notices WHERE id=?').get('game:'+dailyId+':1:1:time').payload).body.includes('Day A'));
 const dailyQueue=await data(await call(queue,'daily-a',{action:'start',seconds:600,increment:0}));assert(!dailyQueue.room,'daily challenge does not hijack live matchmaking');assert(sqlite.prepare('SELECT user_id FROM matchmaking WHERE user_id=?').get('daily-a'));await call(queue,'daily-a',{action:'cancel'});
 await call(profile,'daily-b');const pidB=sqlite.prepare('SELECT public_id FROM social_profiles WHERE user_id=?').get('daily-b').public_id,pidA=sqlite.prepare('SELECT public_id FROM social_profiles WHERE user_id=?').get('daily-a').public_id;
 assert.equal((await call(social,'daily-a',{action:'request',target:pidB})).status,200);assert.equal((await call(social,'daily-b',{action:'accept',target:pidA})).status,200);
 const actorA=sqlite.prepare('SELECT display_name FROM player_profiles WHERE user_id=?').get('daily-a').display_name,actorB=sqlite.prepare('SELECT display_name FROM player_profiles WHERE user_id=?').get('daily-b').display_name;const socialPayloads=sqlite.prepare("SELECT payload FROM tournament_notices WHERE json_extract(payload,'$.actor') IN ('daily-a','daily-b')").all().map(r=>JSON.parse(r.payload));assert(socialPayloads.some(p=>p.body.includes(actorA)&&p.body.includes('طلب صداقة')));assert(socialPayloads.some(p=>p.body.includes(actorB)&&p.body.includes('قبل طلب')));
 const liveInvite=await data(await call(game,'daily-a',{action:'create',name:'Live A',seconds:600}));assert.equal((await call(social,'daily-a',{action:'invite',target:pidB,room:liveInvite.state.id})).status,200);assert(sqlite.prepare("SELECT payload FROM tournament_notices WHERE json_extract(payload,'$.tag')=?").get('challenge-'+liveInvite.state.id).payload.includes(actorA+' يتحداك في ماتش 10 دقايق'));
 const pendingDaily=await data(await call(game,'daily-a',{action:'create',name:'Other day',seconds:259200}));assert.equal((await call(social,'daily-a',{action:'invite',target:pidB,room:pendingDaily.state.id})).status,200);sqlite.prepare('UPDATE invitations SET created=? WHERE room_id=?').run(Date.now()-3600000,pendingDaily.state.id);const dailySocial=await data(await call(social,'daily-b'));assert(dailySocial.invites.some(i=>i.room_id===pendingDaily.state.id),'daily invitation survives beyond the live 15-minute window');
 const accountDays=await data(await call(await module('app/api/account/route'),'daily-a'));assert(accountDays.matches.some(m=>m.id===dailyId&&m.daily));assert(accountDays.matches.some(m=>m.id===liveInvite.state.id&&!m.joined&&!m.daily),'waiting live invitation appears alongside daily games');assert(accountDays.matches.some(m=>m.id===pendingDaily.state.id&&m.daily&&!m.joined));
 const dashboard=await data(await call(await module('app/api/account/route'),'daily-a',undefined,'https://site.test/api/account?dashboard=1'));
 assert.deepEqual(dashboard.matches.map(m=>m.id).sort(),accountDays.matches.filter(m=>!m.result).map(m=>m.id).sort());
 assert.deepEqual(dashboard.lastTimeControl,accountDays.lastTimeControl);
 assert.deepEqual(dashboard.stats,accountDays.stats);
 assert(dashboard.matches.every(m=>!m.pgn),'dashboard skips PGN export');
 console.log('PASS: daily challenges persist alongside live games, per-move deadlines, named requests/acceptance/invites, turn notices and deduplicated deadline reminders.');


 const lobby=await module('app/api/lobby/route');
 const expiredPublic=await data(await call(game,'lobby-expiry',{action:'create',name:'Expired public game',seconds:600,visibility:'public'}));
 assert.equal(expiredPublic.status,200);
 const expiredId=expiredPublic.state.id;
 const expiredRoom=JSON.parse(sqlite.prepare('SELECT state FROM rooms WHERE id=?').get(expiredId).state);
 expiredRoom.created=Date.now()-601000;
 sqlite.prepare('UPDATE rooms SET state=? WHERE id=?').run(JSON.stringify(expiredRoom),expiredId);
 sqlite.prepare('UPDATE challenges SET created=? WHERE room_id=?').run(expiredRoom.created,expiredId);
 const lobbyFeed=await data(await lobby.GET());
 assert.equal(lobbyFeed.status,200);
 assert(!lobbyFeed.challenges.some(challenge=>challenge.id===expiredId));
 assert.equal((await call(social,'daily-b')).status,200);
 assert.equal(JSON.parse(sqlite.prepare('SELECT state FROM rooms WHERE id=?').get(expiredId).state).ended,null,'unrelated reads do not sweep rooms');
 const {expirePendingGames,pendingDeadline}=await module('lib/pending-games');
 for(const seconds of [600,86400,259200]){const made=await data(await call(game,'expiry-owner-'+seconds,{action:'create',name:'Expiry',seconds}));assert.equal(made.status,200);const r=JSON.parse(sqlite.prepare('SELECT state FROM rooms WHERE id=?').get(made.state.id).state),ttl=seconds>=86400?86400000:600000;r.created=Date.now()-ttl-10;sqlite.prepare('UPDATE rooms SET state=? WHERE id=?').run(JSON.stringify(r),r.id);assert.equal(pendingDeadline(r),r.created+ttl);const rejected=await data(await call(game,'expiry-join-'+seconds,{action:'join',room:r.id,name:'Late'}));assert.equal(rejected.status,409);assert.equal(JSON.parse(sqlite.prepare('SELECT state FROM rooms WHERE id=?').get(r.id).state).cancelReason,'acceptance-expired')}
 const expiryDaily=JSON.parse(sqlite.prepare('SELECT state FROM rooms WHERE id=?').get(pendingDaily.state.id).state);expiryDaily.created=Date.now()-86400000-10;sqlite.prepare('UPDATE rooms SET state=? WHERE id=?').run(JSON.stringify(expiryDaily),expiryDaily.id);await expirePendingGames(db);assert.equal(sqlite.prepare('SELECT status FROM invitations WHERE room_id=?').get(expiryDaily.id).status,'dismissed');assert.equal(sqlite.prepare("SELECT sent FROM tournament_notices WHERE json_extract(payload,'$.tag')=?").get('challenge-'+expiryDaily.id).sent,1,'expired challenge pushes are not retried');
 const acceptedRoom=JSON.parse(sqlite.prepare('SELECT state FROM rooms WHERE id=?').get(dailyId).state);assert.equal(pendingDeadline(acceptedRoom),null);await expirePendingGames(db,Date.now()+864000000,dailyId);assert.equal(JSON.parse(sqlite.prepare('SELECT state FROM rooms WHERE id=?').get(dailyId).state).ended,null,'accepted games cannot be cancelled by acceptance expiry');
 console.log('PASS: 10-minute versus 24-hour acceptance expiry, late joins rejected, pending invitations dismissed and accepted games preserved.');
 // One failed maintenance stage must not leave all later cleanup unfinished.
 const orphanId='eeeeeeeeeeef',orphanRoom={...acceptedRoom,id:orphanId,clock:{...(await module('lib/game')).newClock(600)},history:[],historyTimes:[],pc:undefined,tournamentId:undefined,created:Date.now()-700000,updated:Date.now()-700000,presenceStarted:Date.now()-700000,ended:null,disconnectEnabled:false};
 sqlite.prepare('INSERT INTO rooms(id,state,version) VALUES(?,?,0)').run(orphanId,JSON.stringify(orphanRoom));
 sqlite.prepare("UPDATE maintenance_status SET started=0 WHERE id='tournaments'").run();
 sqlite.prepare("DELETE FROM platform_settings WHERE key='maintenance_rooms_cursor'").run();
 const prepareBeforeFault=db.prepare;let faultInjected=false;db.prepare=function(sql){if(!faultInjected&&sql.startsWith("UPDATE rooms SET state=json_set")){faultInjected=true;throw Error('injected pending cleanup failure')}return prepareBeforeFault.call(this,sql)};
 const failedStage=await maintenance.POST(new Request('https://site.test/api/maintenance',{method:'POST',headers:{Authorization:'Bearer test-only-cron-secret'}}));db.prepare=prepareBeforeFault;
 assert.equal(failedStage.status,503);assert((await failedStage.json()).failures.includes('pending'));assert.equal(JSON.parse(sqlite.prepare('SELECT state FROM rooms WHERE id=?').get(orphanId).state).cancelReason,'not-started');
 console.log('PASS: a failed cleanup stage is reported while unrelated orphan games still close.');

 const removalId=await create('arena');
 for(const action of ['archive','restore','delete'])assert.equal((await act(removalId,action,{confirmTitle:'Test arena'},'outsider')).status,403,'outsiders cannot remove tournaments');
 assert.equal((await act(removalId,'archive')).status,200);assert(state(removalId).archivedAt);
 const currentList=await data(await call(tours,'owner',undefined,'https://site.test/api/tournaments'));
 const archiveList=await data(await call(tours,'owner',undefined,'https://site.test/api/tournaments?archived=1'));
 assert(!currentList.tournaments.some(t=>t.id===removalId));assert(archiveList.tournaments.some(t=>t.id===removalId));
 assert.equal((await act(removalId,'publish')).status,400,'archived tournaments are read-only');
 const clonedArchive=await act(removalId,'clone');assert.equal(clonedArchive.status,200);assert.equal(state(clonedArchive.id).archivedAt,undefined);
 assert.equal((await act(removalId,'restore')).status,200);assert.equal(state(removalId).archivedAt,undefined);
 assert.equal((await act(removalId,'publish')).status,200);
 assert.equal((await act(removalId,'archive')).status,400);assert.equal((await act(removalId,'delete',{confirmTitle:'Test arena'})).status,400);
 assert.equal((await act(removalId,'cancel',{reason:'Remove test tournament'})).status,200);
 assert.equal((await act(removalId,'delete',{confirmTitle:'Wrong name'})).status,400);assert(state(removalId));
 sqlite.prepare('INSERT INTO tournament_messages(id,tournament_id,user_id,body,created) VALUES(?,?,?,?,?)').run('removal-chat',removalId,'owner','test',Date.now());
 const resultCount=sqlite.prepare('SELECT COUNT(*) n FROM match_results').get().n;
 assert.equal((await act(removalId,'delete',{confirmTitle:'Test arena'})).status,200);
 assert.equal(sqlite.prepare('SELECT id FROM tournaments WHERE id=?').get(removalId),undefined);
 assert.equal(sqlite.prepare('SELECT id FROM tournament_messages WHERE tournament_id=?').get(removalId),undefined);
 assert.equal(sqlite.prepare("SELECT id FROM tournament_notices WHERE json_extract(payload,'$.tag')=?").get('tournament-'+removalId),undefined);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM match_results').get().n,resultCount);
 assert.equal((await view(removalId)).httpStatus,404);
 const completedId=prizeTour.id,completedBefore=state(completedId),completedGames=sqlite.prepare('SELECT COUNT(*) n FROM match_results').get().n;
 assert.equal((await act(completedId,'archive')).status,200);assert.equal(state(completedId).status,'finished');
 const completedAfter=await view(completedId);assert.deepEqual(completedAfter.standings,JSON.parse(JSON.stringify((await module('lib/tournaments')).tourView(completedBefore,'owner',true).standings)));
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM match_results').get().n,completedGames);
 assert.equal((await act(completedId,'restore')).status,200);
 console.log('PASS: archive/restore, separate lists, archived clone, permission boundaries, active-event guards, exact-name deletion, child cleanup and preserved game history.');
 {
 const rules=await module('lib/game'),id='abcdef012345',now=Date.now(),initial={id,names:{w:'Series white',b:'Series black'},secrets:{w:'hash-w',b:'hash-b'},history:[],historyTimes:[],created:now,updated:now,ended:null,draw:null,rematch:[],round:1,clock:rules.newClock(600),rated:true};
 sqlite.prepare('INSERT INTO rooms(id,state,version) VALUES(?,?,0)').run(id,JSON.stringify(initial));for(const [uid,color] of [['series-w','w'],['series-b','b']]){await communityProfile(uid);sqlite.prepare('INSERT INTO player_rooms(id,user_id,room_id,color) VALUES(?,?,?,?)').run(uid+':'+id,uid,id,color)}
 const stopped=await data(await call(game,'series-b',{action:'abort',room:id,version:0}));assert.equal(stopped.state.result,'cancelled');assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM match_results WHERE room_id=?').get(id).n,0);
 await call(game,'series-w',{action:'heartbeat',room:id});await call(game,'series-b',{action:'heartbeat',room:id});await call(game,'series-w',{action:'series-leave',room:id,round:1});assert(!JSON.parse(sqlite.prepare('SELECT state FROM rooms WHERE id=?').get(id).state).series?.closed,'one departure keeps the series');await call(game,'series-b',{action:'series-leave',room:id,round:1});assert.equal(JSON.parse(sqlite.prepare('SELECT state FROM rooms WHERE id=?').get(id).state).series.closed,true);
 let stored=sqlite.prepare('SELECT state,version FROM rooms WHERE id=?').get(id);await call(game,'series-w',{action:'rematch',room:id,version:stored.version});stored=sqlite.prepare('SELECT state,version FROM rooms WHERE id=?').get(id);const rematched=await data(await call(game,'series-b',{action:'rematch',room:id,version:stored.version}));assert.equal(rematched.state.round,2);assert.equal(rematched.state.seriesEpoch,2);assert.deepEqual(rematched.state.seriesScore,{w:0,b:0});await call(game,'series-w',{action:'series-leave',room:id,round:1});assert(!JSON.parse(sqlite.prepare('SELECT state FROM rooms WHERE id=?').get(id).state).series.closed,'stale departure cannot close a newer round');
 console.log('PASS: authenticated abort, ended-game heartbeats, one/both departures, series reset and stale-round departure isolation.');
 }
 sqlite.prepare("DELETE FROM request_limits WHERE id LIKE 'tournament:%'").run();
 const roster=await create('teams',{rounds:1,maxPlayers:3,approval:true});await act(roster,'publish');
 assert.equal((await call(profile,'blue-player',{avatar:'k',country:'EG'})).status,200);
 assert.equal((await act(roster,'join',{team:'Blue'},'blue-player')).status,200);
 const blue=state(roster).entries[0],target={target:blue.pid};
 assert.equal(blue.country,'EG','registration records the country from the player profile');
 assert.equal((await view(roster,null)).entries[0].country,'EG','public participants include the selected country');
 assert.equal((await act(roster,'withdraw',{},'blue-player')).status,200);
 assert.equal((await act(roster,'join',{},'blue-player')).status,200);
 assert.equal(state(roster).entries.length,1);
 assert.equal(state(roster).entries[0].team,'Blue');
 assert.equal(state(roster).entries[0].status,'pending');
 assert.equal((await act(roster,'disqualify',{...target,reason:'Test exclusion'},'blue-player')).status,403);
 assert.equal((await act(roster,'disqualify',{...target,reason:'Test exclusion'})).status,200);
 assert.equal((await act(roster,'disqualify',{...target,reason:'Already excluded'})).status,400);
 assert.equal((await act(roster,'withdraw',{},'blue-player')).status,400);
 assert.equal((await act(roster,'join',{},'blue-player')).status,400);
 assert.equal((await act(roster,'reinstate',target,'blue-player')).status,403);
 assert.equal((await act(roster,'reinstate',target)).status,200);
 assert.equal(state(roster).entries[0].status,'pending');
 assert.equal((await act(roster,'approve',target)).status,200);
 assert.equal((await call(profile,'blue-player',{avatar:'k',country:'BE'})).status,200);
 let flagView=await view(roster,null);
 assert.equal(flagView.entries[0].country,'BE','existing entrants use their current profile country');
 assert.equal(flagView.standings[0].country,'BE');
 assert.equal((await call(profile,'blue-player',{avatar:'k',country:''})).status,200);
 flagView=await view(roster,null);
 assert.equal(flagView.entries[0].country,'','removing a country from the profile removes the roster flag');
 assert.equal((await act(roster,'disqualify',{...target,reason:'Test confirmed player'})).status,200);
 assert.equal((await act(roster,'reinstate',target)).status,200);
 assert.equal(state(roster).entries[0].status,'registered');
 assert(!('statusBeforeDisqualification' in state(roster).entries[0]));
 await act(roster,'join',{team:'Red'},'red-player');
 await act(roster,'approve',{target:state(roster).entries.find(e=>e.uid==='red-player').pid});
 await act(roster,'join',{team:'Red'},'withdrawn-player');
 await act(roster,'withdraw',{},'withdrawn-player');
 assert.equal((await act(roster,'start')).status,200);
 assert.equal((await act(roster,'join',{},'withdrawn-player')).status,400);
 await act(roster,'cancel',{reason:'test cleanup'});

 const fullRoster=await create('arena',{maxPlayers:2});await act(fullRoster,'publish');
 for(const uid of ['full-a','full-b','full-c'])assert.equal((await act(fullRoster,'join',{},uid)).status,200);
 const fullTarget={target:state(fullRoster).entries[0].pid};
 assert.equal((await act(fullRoster,'disqualify',{...fullTarget,reason:'Test full roster'})).status,200);
 assert.equal((await act(fullRoster,'reinstate',fullTarget)).status,200);
 assert.equal(state(fullRoster).entries[0].status,'waitlist');
 assert.equal(state(fullRoster).entries.filter(e=>e.status==='registered').length,2);
 assert.equal((await act(fullRoster,'withdraw',{},'full-c')).status,200);
 assert.equal(state(fullRoster).entries[0].status,'registered');
 await act(fullRoster,'cancel',{reason:'test cleanup'});

 const arenaRoster=await create('arena');await act(arenaRoster,'publish');
 for(const uid of ['returning-a','returning-b','returning-c','returning-d'])await act(arenaRoster,'join',{},uid);
 assert.equal((await act(arenaRoster,'start')).status,200);
 const active=state(arenaRoster).entries.find(e=>e.uid==='returning-a');
 const match=state(arenaRoster).fixtures.find(f=>f.w===active.uid||f.b===active.uid);
 assert.equal((await act(arenaRoster,'disqualify',{target:active.pid,reason:'Test running tournament'})).status,200);
 const forfeited=state(arenaRoster).fixtures.find(f=>f.id===match.id);
 assert.notEqual(forfeited.score,null);
 assert.equal((await act(arenaRoster,'reinstate',{target:active.pid})).status,200);
 assert.equal(state(arenaRoster).entries.find(e=>e.uid===active.uid).status,'active');
 assert.equal(state(arenaRoster).fixtures.find(f=>f.id===match.id).score,forfeited.score);
 await act(arenaRoster,'cancel',{reason:'test cleanup'});
 console.log('PASS: withdrawn players can rejoin before play, exclusions cannot be bypassed, and arbiters can reinstate players while preserving their registration or recorded results.');

 sqlite.close();console.log('PASS: six complete formats, automatic game rooms, pairing uniqueness, knockout draw replay, rating integration, private invitations, role boundaries, moderation, exports and overlap prevention.');
}finally{rmSync(temp,{recursive:true,force:true})}
