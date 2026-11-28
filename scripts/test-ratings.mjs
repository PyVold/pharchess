import {DatabaseSync} from 'node:sqlite';
import {readFileSync,writeFileSync,mkdtempSync,readdirSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import ts from 'typescript';
import assert from 'node:assert/strict';
const temp=mkdtempSync(resolve('.rating-test-'));
try{
 for(const file of ['usage','game-review','game','rating','presence','results','pending-games','pc-match','bot-playing','chess-engine','community']){
  const source=readFileSync(`lib/${file}.ts`,'utf8').replace(/from '(\.\/[^']+)'/g,"from '$1.mjs'");
  writeFileSync(join(temp,file+'.mjs'),ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText);
 }
 const {apply,state,newClock}=await import(pathToFileURL(join(temp,'game.mjs')));
 const {glickoUpdate,ratingState,ratedScore,ratingCategory}=await import(pathToFileURL(join(temp,'rating.mjs')));
 const {resultStatement,settleRating,finishRoom}=await import(pathToFileURL(join(temp,'results.mjs')));
 const sqlite=new DatabaseSync(':memory:');
 for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())sqlite.exec(readFileSync('drizzle/'+file,'utf8'));
 let failRatingUpdate=false;
 const db={prepare(sql){return {args:[],bind(...args){this.args=args;return this},async first(){return sqlite.prepare(sql).get(...this.args)||null},async all(){return {results:sqlite.prepare(sql).all(...this.args)}},run(){if(failRatingUpdate&&sql.startsWith('UPDATE player_ratings'))throw Error('injected failure');const r=sqlite.prepare(sql).run(...this.args);return {meta:{changes:Number(r.changes)}}}}},async batch(stmts){sqlite.exec('BEGIN');try{const out=[];for(const s of stmts)out.push(s.run());sqlite.exec('COMMIT');return out}catch(e){sqlite.exec('ROLLBACK');throw e}}};
 function seed(id,w='alice',b='bob',rated=true){const room={id,names:{w:'Alice',b:'Bob'},secrets:{w:'secret',b:'secret2'},history:['e4','e5'],created:1000,updated:1000,ended:null,draw:null,rematch:[],round:1,clock:newClock(600),rated};room.clock.since=1000;sqlite.prepare('INSERT INTO rooms VALUES(?,?,0)').run(id,JSON.stringify(room));for(const [user,color] of [[w,'w'],[b,'b']])if(user)sqlite.prepare('INSERT INTO player_rooms VALUES(?,?,?,?)').run(user+':'+id,user,id,color);return room}
 async function save(room,version,previous){const encoded=JSON.stringify(room),record=resultStatement(db,previous||room,version+1,encoded,2000);await db.batch([db.prepare('UPDATE rooms SET state=?,version=version+1 WHERE id=? AND version=?').bind(encoded,room.id,version),...(record?[record]:[])]);return encoded}
 assert.equal(ratedScore('white-win-fake'),null);assert.equal(ratedScore('cancelled'),null);
 assert.equal(ratingCategory(newClock(60)), 'bullet');assert.equal(ratingCategory(newClock(180)), 'blitz');assert.equal(ratingCategory(newClock(300,10)), 'rapid');assert.equal(ratingCategory(newClock(0)),null);
 let room=seed('one');room=apply(room,'b','resign',{},2000);await save(room,0);await Promise.all([settleRating(db,'one:1'),settleRating(db,'one:1')]);
 assert.equal(sqlite.prepare("SELECT rating FROM player_ratings WHERE user_id='alice'").get().rating,1362);assert.equal(sqlite.prepare("SELECT games FROM player_ratings WHERE user_id='alice'").get().games,1);
 // A new player and an established opponent produce independently persisted deltas.
 let asymmetric=seed('asymmetric','established','new-human');
 sqlite.prepare("INSERT INTO player_ratings(id,user_id,category,rating,games,rd,last_rated_at) VALUES('established:rapid','established','rapid',1200,100,53,2000)").run();
 asymmetric=apply(asymmetric,'b','resign',{},2000);await save(asymmetric,0);
 await Promise.all([settleRating(db,'asymmetric:1'),settleRating(db,'asymmetric:1')]);
 const ledger=sqlite.prepare("SELECT * FROM match_results WHERE id='asymmetric:1'").get();
 assert(ledger.white_delta>0&&ledger.white_delta<8);assert(ledger.black_delta<-100);assert.notEqual(ledger.white_delta,-ledger.black_delta);assert.equal(ledger.rating_system,'glicko-1');
 for(const [uid,delta] of [['established',ledger.white_delta],['new-human',ledger.black_delta]]){const row=sqlite.prepare('SELECT * FROM player_ratings WHERE user_id=?').get(uid);assert.equal(row.rating,1200+delta);assert.equal(row.last_rated_at,2000);assert(row.rd>=53&&row.rd<=350)}
 assert.equal(sqlite.prepare("SELECT games FROM player_ratings WHERE user_id='established'").get().games,101);
 assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM player_ratings WHERE user_id='established' AND category='blitz'").get().n,0,'categories remain independent');
 // Two concurrent games sharing Alice must both settle exactly once.
 for(const [id,opponent] of [['two','carol'],['three','dave']]){let r=seed(id,'alice',opponent);r=apply(r,'w','resign',{},2000);await save(r,0)}
 await Promise.all([settleRating(db,'two:1'),settleRating(db,'three:1')]);assert.equal(sqlite.prepare("SELECT games FROM player_ratings WHERE user_id='alice'").get().games,3);
 // A failed player update rolls back the claim and both ratings, then can retry.
 let failed=apply(seed('four','eve','fred'),'b','resign',{},2000);await save(failed,0);failRatingUpdate=true;await assert.rejects(settleRating(db,'four:1'));failRatingUpdate=false;assert.equal(sqlite.prepare("SELECT rating_nonce FROM match_results WHERE id='four:1'").get().rating_nonce,null);await settleRating(db,'four:1');assert.equal(sqlite.prepare("SELECT games FROM player_ratings WHERE user_id='eve'").get().games,1);
 // Timeout is recorded by a read and repeated reads cannot count it twice.
 const timed=seed('five','grace','henry');timed.history=['e4','e5'];sqlite.prepare('UPDATE rooms SET state=? WHERE id=?').run(JSON.stringify(timed),timed.id);let row={state:JSON.stringify(timed),version:0};row=await finishRoom(db,'five',row,601001);await finishRoom(db,'five',row,602000);assert.equal(sqlite.prepare("SELECT result FROM match_results WHERE id='five:1'").get().result,'black-win-time');assert.equal(sqlite.prepare("SELECT games FROM player_ratings WHERE user_id='henry'").get().games,1);
 // Rematches retain independent results even after the room history resets.
 const before=room;room=apply(room,'w','rematch',{},2100);await save(room,1);const prior=room;room=apply(room,'b','rematch',{},2200);await save(room,2,prior);assert.equal(room.round,2);assert.equal(room.created,2200);room=apply(room,'w','move',{from:'e2',to:'e4'},2210);room=apply(room,'b','move',{from:'e7',to:'e5'},2220);room=apply(room,'w','draw',{},2300);await save(room,3);room=apply(room,'b','draw',{},2400);await save(room,4);await settleRating(db,'one:2');assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM match_results WHERE room_id='one'").get().n,2);
 // Casual/guest results are durable, but never alter a rating.
 let casual=apply(seed('six','guest-account',null,false),'b','resign',{},2000);await save(casual,0);await settleRating(db,'six:1');assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM player_ratings WHERE user_id='guest-account'").get().n,0);
 // Stale room versions cannot add a bogus result.
 const stale=apply(seed('seven','ian','jane'),'b','resign',{},2000);await save(stale,99);assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM match_results WHERE room_id='seven'").get().n,0);
 assert.ok(!JSON.stringify(state(room,5)).includes('archives'));assert.ok(!sqlite.prepare("SELECT snapshot FROM match_results LIMIT 1").get().snapshot.includes('secret'));
 // Disconnects use server presence and the normal exactly-once rating ledger.
 const disconnected=seed('disconnect','offline-white','online-black');disconnected.disconnectEnabled=true;disconnected.presenceStarted=1000;
 sqlite.prepare('UPDATE rooms SET state=? WHERE id=?').run(JSON.stringify(disconnected),disconnected.id);
 for(const [color,seen] of [['w',1000],['b',60000]])sqlite.prepare('INSERT INTO room_presence VALUES(?,?,?,?,?)').run('disconnect:1:'+color,'disconnect',1,color,seen);
 let disconnectRow={state:JSON.stringify(disconnected),version:0};
 assert.equal((await finishRoom(db,'disconnect',disconnectRow,60999)).version,0);
 disconnectRow=await finishRoom(db,'disconnect',disconnectRow,61000);assert.equal(JSON.parse(disconnectRow.state).ended,'black-win-disconnect');
 await finishRoom(db,'disconnect',disconnectRow,70000);assert.equal(sqlite.prepare("SELECT games FROM player_ratings WHERE user_id='online-black'").get().games,1);
 const {disconnectedPlayer}=await import(pathToFileURL(join(temp,'presence.mjs')));
 assert.equal(disconnectedPlayer({...disconnected,disconnectEnabled:false},[{color:'w',seen:1000},{color:'b',seen:60000}],99999),null);
 assert.equal(disconnectedPlayer(disconnected,[{color:'w',seen:60000},{color:'b',seen:60000}],61000),null,'reconnection before expiry resets the deadline');
 assert.equal(disconnectedPlayer({...disconnected,secrets:{w:'x',b:''}},[],99999),null,'waiting rooms never forfeit');
 const raced=seed('presence-race','race-white','race-black');raced.disconnectEnabled=true;raced.presenceStarted=1000;
 sqlite.prepare('UPDATE rooms SET state=? WHERE id=?').run(JSON.stringify(raced),raced.id);
 for(const [color,seen] of [['w',1000],['b',60000]])sqlite.prepare('INSERT INTO room_presence VALUES(?,?,?,?,?)').run('presence-race:1:'+color,raced.id,1,color,seen);
 const racingDb={...db,async batch(statements){sqlite.prepare("UPDATE room_presence SET seen=61000 WHERE room_id='presence-race' AND color='w'").run();return db.batch(statements)}};
 const racedRow=await finishRoom(racingDb,raced.id,{state:JSON.stringify(raced),version:0},61000);
 assert.equal(JSON.parse(racedRow.state).ended,null,'concurrent successful reconnection wins over stale expiry');
 assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM match_results WHERE room_id='presence-race'").get().n,0);
 const ordered=seed('presence-order','order-white','order-black');ordered.disconnectEnabled=true;ordered.presenceStarted=1000;ordered.history=['e4','e5'];ordered.clock.remaining.b=70000;
 sqlite.prepare('UPDATE rooms SET state=? WHERE id=?').run(JSON.stringify(ordered),ordered.id);
 for(const [color,seen] of [['w',1000],['b',120000]])sqlite.prepare('INSERT INTO room_presence VALUES(?,?,?,?,?)').run('presence-order:1:'+color,ordered.id,1,color,seen);
 const orderedRow=await finishRoom(db,ordered.id,{state:JSON.stringify(ordered),version:0},120000);
 assert.equal(JSON.parse(orderedRow.state).ended,'black-win-disconnect','the earlier disconnect deadline beats a later clock timeout');
 for(const plies of [0,1]){let early=seed('early-'+plies,'early-white-'+plies,'early-black-'+plies);early.history=['e4'].slice(0,plies);early=apply(early,'w','resign',{},2000);await save(early,0);await settleRating(db,early.id+':1');assert.equal(sqlite.prepare('SELECT category FROM match_results WHERE room_id=?').get(early.id).category,null);assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM player_ratings WHERE user_id=?').get('early-white-'+plies).n,0,'early endings never change ratings')}
 const reply=seed('reply-deadline','reply-white','reply-black');reply.history=['e4'];reply.historyTimes=[2000];reply.clock.since=2000;sqlite.prepare('UPDATE rooms SET state=? WHERE id=?').run(JSON.stringify(reply),reply.id);const replyRow={state:JSON.stringify(reply),version:0};assert.equal((await finishRoom(db,reply.id,replyRow,31999)).version,0);const cancelled=await finishRoom(db,reply.id,replyRow,32000);assert.equal(JSON.parse(cancelled.state).ended,'cancelled');assert.equal(JSON.parse(cancelled.state).cancelReason,'first-reply-timeout');assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM match_results WHERE room_id=?').get(reply.id).n,0);assert.equal((await finishRoom(db,reply.id,cancelled,40000)).version,cancelled.version,'automatic abort is durable and idempotent');
 console.log('PASS: zero rating changes until both first moves, exact 30-second black reply deadline and durable no-result cancellation.');
 console.log('PASS: disconnect grace boundary, reconnection, server result, one rating update, legacy clients and waiting rooms.');
 console.log('PASS: Glicko, categories, exactly-once claims, concurrent games, transaction rollback, timeout, rematches, guests, stale versions and secret-free snapshots.');
 sqlite.close();
}finally{rmSync(temp,{recursive:true,force:true})}
