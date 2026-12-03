import {DatabaseSync} from 'node:sqlite';
import {readFileSync,writeFileSync,mkdtempSync,readdirSync,rmSync,mkdirSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import ts from 'typescript';
import assert from 'node:assert/strict';
import {restoreBackup} from './restore-backup.mjs';
import {AsyncLocalStorage} from 'node:async_hooks';
const temp=mkdtempSync(resolve('.usage-test-')),context=new AsyncLocalStorage();
try{
 const sqlite=new DatabaseSync(':memory:');for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())sqlite.exec(readFileSync('drizzle/'+f,'utf8'));
 const db={prepare(sql){return {args:[],bind(...args){this.args=args;return this},async first(){return sqlite.prepare(sql).get(...this.args)||null},async all(){return {results:sqlite.prepare(sql).all(...this.args)}},run(){const r=sqlite.prepare(sql).run(...this.args);return {meta:{changes:Number(r.changes)}}},sql}},async batch(stmts){sqlite.exec('BEGIN');try{const out=stmts.map(s=>{if(/^\s*SELECT/i.test(s.sql))return {results:sqlite.prepare(s.sql).all(...s.args)};return s.run()});sqlite.exec('COMMIT');return out}catch(e){sqlite.exec('ROLLBACK');throw e}},withSession(){return this}};
 const objects=new Map();const bucket={async put(k,v){objects.set(k,v)},async head(k){return objects.has(k)?{}:null},async get(k){return objects.has(k)?{text:async()=>objects.get(k),body:objects.get(k)}:null},async list(){return {objects:[...objects].map(([key,v])=>({key,size:v.length}))}}};
 globalThis.__usageSeed=JSON.parse(readFileSync('data/historic-games.json','utf8'));
 globalThis.__platformTest={env:{DB:db,BUCKET:bucket,SITE_ADMIN_EMAIL:'owner@example.test'},user:()=>context.getStore()||null};
 writeFileSync(join(temp,'env.mjs'),'export const env=globalThis.__platformTest.env;');mkdirSync(join(temp,'app'),{recursive:true});writeFileSync(join(temp,'app/chatgpt-auth.mjs'),'export async function getChatGPTUser(){return globalThis.__platformTest.user()}');
 writeFileSync(join(temp,'app/player-auth.mjs'),"export async function getPlayerUser(){const u=globalThis.__platformTest.user();return u?{...u,provider:u.provider||'chatgpt'}:null}");
 const files=['lib/scheduled-matches','lib/scheduled-match-types','lib/team-room','lib/secret-king','lib/app-navigation','lib/read-limited-body','lib/horus-office','app/api/horus-office/route','lib/bot-playing','lib/bot-pool','lib/bot-identities','lib/historic-games','lib/historic-game-data','app/api/usage/route','app/api/admin-usage/route','lib/usage','lib/game-review','lib/benefits','app/api/game-review/route','app/api/benefits/route','app/api/winner-badges/route','app/api/admin-benefits/route','lib/preferences','lib/broadcast','lib/room-maintenance','lib/pending-games','lib/game-notices','app/api/avatar/route','lib/profile-matches','lib/pc-match','lib/rewards','lib/benefits','lib/winner-emblems','lib/title-catalog','lib/review-appearance','lib/benefit-catalog','lib/reward-catalog','app/api/rewards/route','app/api/admin-notifications/route','app/api/notification-inbox/route','lib/email','lib/email-content','lib/admin-access','lib/admin-permission-keys','app/api/admin-members/route','lib/tournament-engine','lib/tournaments','lib/spectator','lib/room-access','lib/presence','lib/countries','lib/game','lib/client-runtime','lib/pgn','lib/rating','lib/results','lib/community','lib/direct-messages','lib/moderation','lib/admin-console','lib/push-encryption','lib/notification-copy','lib/push','lib/matchmaking','lib/chess-engine','lib/backup','app/api/live/route','app/api/watch/route','app/api/maintenance/route','app/api/tournaments/route','app/api/account/route','app/api/notifications/route','app/api/social/route','app/api/profile/route','app/api/matchmaking/route','app/api/chat/route','app/api/admin/route','app/api/game/route'];
 for(const file of files){let s=readFileSync(file+'.ts','utf8').replace("import seed from '../data/historic-games.json';",'const seed=globalThis.__usageSeed;').replace(/from ['"](\.{1,2}\/[^'"]+)['"]/g,(_,p)=>`from '${p.replace(/\.ts$/,'')}.mjs'`).replace(/from 'cloudflare:workers'/g,`from '${pathToFileURL(join(temp,'env.mjs'))}'`);const out=join(temp,file+'.mjs');mkdirSync(dirname(out),{recursive:true});writeFileSync(out,ts.transpileModule(s,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText)}
 const module=async p=>import(pathToFileURL(join(temp,p+'.mjs'))),usage=await module('lib/usage'),events=await module('app/api/usage/route'),admin=await module('app/api/admin-usage/route'),queue=await module('app/api/matchmaking/route'),community=await module('lib/community'),pc=await module('lib/pc-match'),matching=await module('lib/matchmaking'),{reviewDay}=await module('lib/game-review');
 const now=Date.now(),day=reviewDay(now),user=id=>id?{userId:id,email:id==='owner'?'owner@example.test':id+'@example.test',fullName:id,provider:'chatgpt'}:null;
 async function call(route,id,body,url='https://site.test/api/usage',headers={}){return context.run(user(id),()=>body===undefined?route.GET(new Request(url,{headers})):route.POST(new Request(url,{method:'POST',headers:{Origin:'https://site.test','Content-Type':'application/json',...headers},body:JSON.stringify(body)})))}
 async function json(r){const response=await r;return {status:response.status,...await response.json()}}
 for(const id of ['owner','alice','bob','carol','dave','erin','frank','gina','hank','ivan'])await community.ensureProfile(db,id,id);
 const roomId='abcdef123456',room={id:roomId,names:{w:'alice',b:'bob'},secrets:{w:'w',b:'b'},round:1,history:[],historyTimes:[],created:now,updated:now,ended:null,draw:null,rematch:[],visibility:'public'};
 sqlite.prepare('INSERT INTO rooms(id,state,version) VALUES(?,?,0)').run(roomId,JSON.stringify(room));sqlite.prepare('INSERT INTO player_rooms(id,user_id,room_id,color) VALUES(?,?,?,?)').run('alice:'+roomId,'alice',roomId,'w');
 assert.equal((await call(events,'alice',{kind:'custom_open'},undefined,{Origin:'https://other.test'})).status,403);
 assert.equal((await call(events,'alice',{kind:'nope'})).status,400);
 assert.equal((await call(events,'alice',{kind:'historic_view',target:'historic-99'})).status,404);
 assert.equal((await call(events,'alice',{kind:'historic_view',target:'historic-01'})).status,200);
 assert.equal((await json(call(events,'alice',{kind:'historic_view',target:'historic-01'}))).counted,false,'refresh is not a new view');
 assert.equal((await json(call(events,'alice',{kind:'live_view',target:roomId}))).counted,false,'players are not spectators');
 assert.equal((await json(call(events,'carol',{kind:'live_view',target:roomId}))).counted,true);
 assert.equal((await json(call(events,'carol',{kind:'live_view',target:roomId}))).counted,false);
 const guest=await call(events,null,{kind:'historic_view',target:'historic-01'}),cookie=guest.headers.get('Set-Cookie');assert.match(cookie,/HttpOnly; Secure; SameSite=Lax/);assert.equal((await json(call(events,null,{kind:'historic_view',target:'historic-01'},undefined,{Cookie:cookie.split(';')[0]}))).counted,false,'guest browser cookie deduplicates');
 room.lock={salt:'test',digest:'test'};sqlite.prepare('UPDATE rooms SET state=? WHERE id=?').run(JSON.stringify(room),roomId);assert.equal((await call(events,'carol',{kind:'live_view',target:roomId})).status,403,'locked rooms require access');delete room.lock;sqlite.prepare('UPDATE rooms SET state=? WHERE id=?').run(JSON.stringify(room),roomId);
 const session=crypto.randomUUID();assert.equal((await json(call(events,'alice',{kind:'custom_start',mode:'computer',session}))).counted,true);assert.equal((await json(call(events,'alice',{kind:'custom_start',mode:'computer',session}))).counted,false);assert.equal((await call(events,'alice',{kind:'custom_start',mode:'wrong',session})).status,400);await call(events,'alice',{kind:'custom_open'});
 const boundary=Date.parse('2026-11-01T23:00:00Z'),visitor='boundary';await usage.recordUsage(db,{kind:'custom_open',target:'',uid:'bob',visitor},boundary-1);await usage.recordUsage(db,{kind:'custom_open',target:'',uid:'bob',visitor},boundary);assert.equal(sqlite.prepare('SELECT COUNT(DISTINCT day) n FROM usage_events WHERE visitor=?').get(visitor).n,2,'Belgian midnight splits daily counters');
 function review(id,source,result){sqlite.prepare('INSERT INTO game_reviews(id,user_id,game_key,day,source,created,lease,result) VALUES(?,?,?,?,?,?,?,?)').run(id,'alice',id,day,source,now,'lease',result)}review('complete-daily','daily','{}');review('complete-bonus','grant:reward','{}');review('complete-unlimited','unlimited','{}');review('pending','daily',null);
 assert.equal((await call(admin,null,undefined,'https://site.test/api/admin-usage')).status,403);assert.equal((await call(admin,'alice',undefined,'https://site.test/api/admin-usage')).status,403);
 sqlite.prepare('INSERT INTO admin_members(user_id,role,permissions,updated,updated_by) VALUES(?,?,?,?,?)').run('alice','moderator','["players"]',now,'owner');assert.equal((await call(admin,'alice',undefined,'https://site.test/api/admin-usage')).status,403);sqlite.prepare('UPDATE admin_members SET permissions=? WHERE user_id=?').run('["overview"]','alice');assert.equal((await call(admin,'alice',undefined,'https://site.test/api/admin-usage')).status,200);
 assert.equal((await call(admin,'owner',undefined,'https://site.test/api/admin-usage?from=2026-02-30&to=2026-03-01')).status,400);assert.equal((await call(admin,'owner',undefined,'https://site.test/api/admin-usage?from=2025-01-01&to=2026-01-01')).status,400);
 sqlite.prepare("INSERT INTO platform_settings(key,value,updated) VALUES('pc_fallback_enabled','false',?)").run(now);
 await call(queue,'dave',{action:'start',seconds:600,increment:0});await call(queue,'erin',{action:'start',seconds:600,increment:0});assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM usage_searches WHERE status='human'").get().n,2);
 await call(queue,'dave',{action:'poll'});await call(queue,'dave',{action:'cancel'});assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM usage_searches WHERE user_id='dave'").get().n,1,'poll/cancel after atomic match cannot duplicate or reclassify');
 await call(queue,'frank',{action:'start',seconds:300,increment:0});await call(queue,'frank',{action:'start',seconds:300,increment:0});assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM usage_searches WHERE user_id='frank'").get().n,1,'double start reuses waiting entry');await call(queue,'frank',{action:'cancel'});assert.equal(sqlite.prepare("SELECT status FROM usage_searches WHERE user_id='frank'").get().status,'cancelled');
 const old=now-130000;sqlite.prepare('INSERT INTO matchmaking(user_id,display_name,seconds,increment,rating,created,seen) VALUES(?,?,?,?,?,?,?)').run('gina','gina',60,0,1200,old,now);await usage.searchStarted(db,'gina',old).run();await call(queue,'gina',{action:'poll'});assert.equal(sqlite.prepare("SELECT status FROM usage_searches WHERE user_id='gina'").get().status,'expired');
 await call(queue,'hank',{action:'start',seconds:180,increment:0});sqlite.prepare('UPDATE matchmaking SET seen=? WHERE user_id=?').run(now-16000,'hank');await usage.searchCleanup(db,now).run();assert.equal(sqlite.prepare("SELECT status FROM usage_searches WHERE user_id='hank'").get().status,'abandoned');sqlite.prepare('DELETE FROM matchmaking WHERE user_id=?').run('hank');
 await call(queue,'ivan',{action:'start',seconds:900,increment:0});const q=sqlite.prepare('SELECT * FROM matchmaking WHERE user_id=?').get('ivan'),future=q.created+16000;sqlite.prepare('UPDATE platform_settings SET value=? WHERE key=?').run('true','pc_fallback_enabled');sqlite.prepare('UPDATE social_profiles SET seen=0').run();sqlite.prepare('UPDATE matchmaking SET seen=? WHERE user_id=?').run(future,'ivan');await pc.matchComputer(db,'ivan',future);assert.equal(sqlite.prepare("SELECT status FROM usage_searches WHERE user_id='ivan'").get().status,'computer','PC fallback is distinct from human success');
 const report=await usage.usageReport(db,day,day,1,'',now);assert.equal(report.analysis.completed,3);assert.equal(report.analysis.daily,1);assert.equal(report.analysis.bonus,1);assert.equal(report.analysis.unlimited,1);assert.equal(report.analysis.players,1);assert.equal(report.totals.human,2);assert.equal(report.totals.computer,1);assert.equal(report.totals.cancelled,1);assert.equal(report.totals.expired,1);assert.equal(report.totals.abandoned,1);assert.equal(report.totals.searches,6);assert.equal(report.players.find(p=>p.name==='alice').analyses,3);assert.equal(report.totals.historicViews,2);assert.equal(report.audience.guestViews,1);assert.equal(report.totals.liveViews,1);assert.equal(report.totals.customStarts,1);assert.equal((await usage.usageReport(db,day,day,1,"%' OR 1=1 --",now)).players.length,0,'search binds and escapes wildcards');
 const result=await json(call(admin,'owner',undefined,'https://site.test/api/admin-usage?from='+day+'&to='+day));assert.equal(result.status,200);assert(result.views.some(v=>v.title?.en));assert(!JSON.stringify(result.players).includes('user_id'),'internal auth IDs omitted');assert(!JSON.stringify(result).includes('complete-daily'),'analysis results and game keys omitted');
 const office=await module('app/api/horus-office/route');
 const officeUrl='https://site.test/api/horus-office';
 const runUrl=officeUrl+'?period=24h';
 for(const id of [null,'bob','alice']){
  assert.equal((await call(office,id,undefined,officeUrl)).status,403);
  assert.equal((await call(office,id,{},runUrl)).status,403);
 }
 assert.equal((await call(office,'owner',{},runUrl,{Origin:'https://other.test'})).status,403);
 assert.equal((await call(office,'owner',{},officeUrl+'?period=1h')).status,400);
 assert.equal((await json(call(office,'owner',undefined,officeUrl))).run,null);
 sqlite.prepare("UPDATE admin_members SET role='admin' WHERE user_id='alice'").run();
 assert.equal((await call(office,'alice',undefined,officeUrl)).status,200);

 const insertRoom=sqlite.prepare('INSERT INTO rooms(id,state) VALUES(?,?)');
 const insertSearch=sqlite.prepare('INSERT INTO usage_searches(id,user_id,day,started,finished,seconds,status,room_id) VALUES(?,?,?,?,?,60,?,?)');
 const time=now-100000;
 function game(id,at,details={}){
  const state={...room,id,created:at-250,updated:at,history:['e4'],historyTimes:[at],...details};
  insertRoom.run(id,JSON.stringify(state));
  return state;
 }
 const human=game('office-human',time);
 game('office-old',time-2*86400000);
 game('office-pc',time+1,{pc:{color:'b',rating:1200}});
 game('office-legacy',time+2,{historyTimes:undefined});
 sqlite.prepare('INSERT INTO match_results(id,room_id,round,result,finished,snapshot) VALUES(?,?,1,?,?,?)')
  .run(human.id+':1',human.id,'white-win-mate',time+100,JSON.stringify(human));
 const team={game:{...human,id:'office-team'}, previousStarts:[{created:time-300,updated:time,historyTimes:[time-100]}]};
 sqlite.prepare('INSERT INTO team_rooms(id,state) VALUES(?,?)').run(team.game.id,JSON.stringify(team));
 for(const [i,elapsed] of [1000,2000,3000,4000,5000,6000,7000,8000].entries()){
  const status=i===4?'human':'computer', id='office-guest-'+i, at=time+i*10000;
  if(status==='human')game(id,at);
  else game(id,at,{bots:{b:{id:i===6?'pool-switch':'pool-repeat',strength:1200}}});
  insertSearch.run(id,'guest:test-stable',day,at-elapsed,at,status,id);
 }
 // Keep an unresolved match outside the narrow window and a pending search inside it.
 insertSearch.run('office-missing-bot','guest:test-older',day,time-2*86400000-1000,time-2*86400000,'computer','deleted-room');
 insertSearch.run('office-pending','guest:test-stable',day,now,null,'waiting',null);
 const [started,duplicate]=await Promise.all([json(call(office,'owner',{},runUrl)),json(call(office,'alice',{},runUrl))]);
 assert.deepEqual([started.status,duplicate.status].sort(),[200,409]);
 const run=(started.run||duplicate.run);
 assert.equal(run.period,'24h');
 assert.equal(run.started-run.from,86400000);
 assert(run.finished>=run.started);
 assert.equal(run.horus.status,'done');
 assert.deepEqual(run.horus.result.matches,{started:12,missing:1,variantSince:time-100,people:4,pool:7,pc:1,bots:0});
 assert.deepEqual(run.horus.result.searches,{cancelled:1,expired:1,abandoned:1});
 assert.equal(run.anubis.status,'done');
 assert.deepEqual(run.anubis.result.wait,{samples:8,median:4500,p95:8000});
 assert.deepEqual(run.anubis.result.repeats,{matched:8,unresolved:0,streaks:1});
 assert.equal((await json(call(office,'alice',undefined,officeUrl))).run.finished,run.finished);
 assert(!JSON.stringify(run).match(/guest:test|pool-repeat|office-guest|token/),'office returns aggregates only');
 const week=(await json(call(office,'owner',{},officeUrl+'?period=7d'))).run;
 assert.equal(week.started-week.from,7*86400000);
 assert.equal(week.horus.result.matches.started,13);
 assert.equal(week.anubis.result.repeats.unresolved,1);

 sqlite.exec('DELETE FROM usage_searches; DELETE FROM rooms; DELETE FROM team_rooms; DELETE FROM match_results;');
 const empty=(await json(call(office,'owner',{},runUrl))).run;
 assert.equal(empty.horus.result.matches.started,0);
 assert.deepEqual(empty.anubis.result.wait,{samples:0,median:null,p95:null});
 sqlite.exec('DROP TABLE team_rooms');
 const failed=(await json(call(office,'owner',{},runUrl))).run;
 assert.equal(failed.horus.status,'error');
 assert.equal(failed.anubis.status,'done');
 assert.equal((await json(call(office,'owner',undefined,officeUrl))).run.horus.status,'error');
 console.log('PASS: Horus Office admin roles and origin, concurrent report lock, 24-hour and seven-day reports, distinct opponent counts, closed search outcomes, wait statistics, repeat streaks and aggregate privacy, missing data and independent task failure.');
 sqlite.close();console.log('PASS: legal/private view targets, member and guest daily deduplication, players excluded, Brussels boundary, anonymous counters, custom mode and start deduplication, completed daily/bonus analysis totals, permission boundaries, bounded date ranges, atomic human and PC outcomes, cancel/timeout/abandonment and stable attempt counts, reports, player filters and private payload exclusion.');
}finally{delete globalThis.__platformTest;delete globalThis.__usageSeed;rmSync(temp,{recursive:true,force:true})}
