import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,writeFileSync,mkdtempSync,readdirSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import ts from 'typescript';
const temp=mkdtempSync(resolve('.room-maintenance-test-'));
try{
 for(const file of ['bot-playing','usage','game-review','game','rating','presence','results','pending-games','pc-match','chess-engine','community','room-maintenance']){
  const source=readFileSync('lib/'+file+'.ts','utf8').replace(/from '(\.\/[^']+)'/g,"from '$1.mjs'");
  writeFileSync(join(temp,file+'.mjs'),ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText);
 }
 const {newClock}=await import(pathToFileURL(join(temp,'game.mjs')));
 const {maintainRooms}=await import(pathToFileURL(join(temp,'room-maintenance.mjs')));
 const {finishRoom}=await import(pathToFileURL(join(temp,'results.mjs')));
 const sqlite=new DatabaseSync(':memory:');
 for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())sqlite.exec(readFileSync('drizzle/'+file,'utf8'));
 let beforeWrite=null;
 const db={prepare(sql){return {args:[],bind(...args){this.args=args;return this},async first(){return sqlite.prepare(sql).get(...this.args)||null},async all(){return {results:sqlite.prepare(sql).all(...this.args)}},run(){if(beforeWrite)beforeWrite(sql,this.args);const r=sqlite.prepare(sql).run(...this.args);return {meta:{changes:Number(r.changes)}}}}},async batch(stmts){sqlite.exec('BEGIN');try{const out=[];for(const s of stmts)out.push(await s.run());sqlite.exec('COMMIT');return out}catch(e){sqlite.exec('ROLLBACK');throw e}}};
 const now=100000000;
 const seed=(id,seconds=7200,extra={})=>{const r={id,names:{w:'White',b:'Black'},secrets:{w:'a',b:'b'},history:['e4','e5'],created:now-120000,updated:now-120000,ended:null,draw:null,rematch:[],round:1,clock:{...newClock(seconds),since:now-120000},...extra};sqlite.prepare('INSERT INTO rooms VALUES(?,?,0)').run(id,JSON.stringify(r));return r};
 const row=id=>sqlite.prepare('SELECT state,version FROM rooms WHERE id=?').get(id);
 const state=id=>JSON.parse(row(id).state);
 // More than one batch of unchanged long games used to hide later timeouts.
 seed('000-broken',7200,{history:['invalid-move']});
 for(let i=0;i<65;i++)seed('100-'+String(i).padStart(3,'0'));
 seed('900-expired',60);
 let first=await maintainRooms(db,now);assert.equal(first.failed,1);
 await maintainRooms(db,now);await maintainRooms(db,now);
 assert.equal(state('900-expired').ended,'black-win-time');
 assert.equal(state('100-000').ended,null,'started long games stay open');
 const issues=()=>JSON.parse(sqlite.prepare("SELECT value FROM platform_settings WHERE key='maintenance_room_issues'").get().value);
 assert(issues()['000-broken'],'a healthy subsequent batch cannot hide an unresolved error');
 sqlite.prepare('UPDATE rooms SET state=? WHERE id=?').run(JSON.stringify({...state('000-broken'),history:['e4','e5']}),'000-broken');
 await maintainRooms(db,now);assert(!issues()['000-broken'],'resolved errors disappear only after a successful check');
 // A short game with no first move must not outlive its separate start window.
 seed('start-empty',600,{history:[],created:now-600001,updated:now-600001});
 await finishRoom(db,'start-empty',row('start-empty'),now);assert.equal(state('start-empty').cancelReason,'not-started');
 assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM match_results WHERE room_id='start-empty'").get().n,0,'unplayed cancellation never changes rating');
 seed('start-pc',600,{history:[],created:now-600001,updated:now-600001,pc:{color:'w',rating:1200}});
 await finishRoom(db,'start-pc',row('start-pc'),now);assert.equal(state('start-pc').cancelReason,'not-started','PC cannot keep an abandoned game alive by generating the first move');
 seed('start-long',7200,{history:[],created:now-86400000,updated:now-86400000});
 await finishRoom(db,'start-long',row('start-long'),now);assert.equal(state('start-long').ended,null,'no disconnect cancellation for long games');
 seed('daily',86400,{history:[],created:now-3600000,updated:now-3600000,clock:{...newClock(86400),since:now-3600000}});
 await finishRoom(db,'daily',row('daily'),now);assert.equal(state('daily').ended,null,'daily challenges keep their per-move allowance');
 // Missing heartbeats must use the join time instead of disabling disconnects.
 seed('missing-presence',600,{disconnectEnabled:true,presenceStarted:now-60001});
 await finishRoom(db,'missing-presence',row('missing-presence'),now);assert.equal(state('missing-presence').ended,'black-win-disconnect');
 seed('start-race',600,{history:[],created:now-600001,updated:now-600001});
 beforeWrite=(sql,args)=>{if(sql.startsWith('UPDATE rooms')&&args[1]==='start-race'){beforeWrite=null;const r=state('start-race');r.history=['e4'];r.clock.since=now;r.updated=now;sqlite.prepare('UPDATE rooms SET state=?,version=version+1 WHERE id=?').run(JSON.stringify(r),'start-race')}};
 await finishRoom(db,'start-race',row('start-race'),now);assert.equal(state('start-race').ended,null,'a first move winning the race prevents stale cancellation');
 // Orphaned auxiliary rows and a game whose tournament disappeared.
 seed('orphan-tour',600,{tournamentId:'deleted-tournament'});
 sqlite.prepare('INSERT INTO matchmaking(user_id,display_name,seconds,rating,created,seen,room_id) VALUES(?,?,?,?,?,?,?)').run('stale','Stale',600,1200,now-200000,now-20000,null);
 sqlite.prepare('INSERT INTO matchmaking(user_id,display_name,seconds,rating,created,seen,room_id) VALUES(?,?,?,?,?,?,?)').run('matched','Matched',600,1200,now,now,'900-expired');
 sqlite.prepare('INSERT INTO challenges VALUES(?,?,?)').run('missing-room',600,now);
 sqlite.prepare('INSERT INTO invitations VALUES(?,?,?,?,?,?)').run('invite','a','b','missing-room',now,'pending');
 // The result committed, then the Worker died before rating settlement.
 seed('result-recovery',600,{ended:'white-win-resign',rated:true,updated:now});
 for(const [uid,color] of [['recover-white','w'],['recover-black','b']])sqlite.prepare('INSERT INTO player_rooms VALUES(?,?,?,?)').run(uid+':result-recovery',uid,'result-recovery',color);
 for(let i=0;i<6;i++)await maintainRooms(db,now);
 assert.equal(state('orphan-tour').cancelReason,'orphan-tournament');
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM matchmaking').get().n,0);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM challenges').get().n,0);
 assert.equal(sqlite.prepare("SELECT status FROM invitations WHERE id='invite'").get().status,'dismissed');
 assert.equal(sqlite.prepare("SELECT games FROM player_ratings WHERE user_id='recover-white'").get().games,1);
 assert(sqlite.prepare("SELECT rating_nonce FROM match_results WHERE id='result-recovery:1'").get().rating_nonce);
 await maintainRooms(db,now);assert.equal(sqlite.prepare("SELECT games FROM player_ratings WHERE user_id='recover-white'").get().games,1,'rating recovery is idempotent');
 assert(sqlite.prepare("SELECT id FROM rooms WHERE id='900-expired'").get(),'cleanup keeps match history');
 sqlite.close();
 console.log('PASS: durable multi-batch cleanup, isolated faults and persistent issues, first-move races, PC orphans, missing heartbeats, long/daily exemptions, orphan tournament rooms, transient queues and exactly-once result recovery.');
}finally{rmSync(temp,{recursive:true,force:true})}
