import assert from 'node:assert/strict';
export async function testBotPool({sqlite,db,module,call,data,game}){
 const pool=await module('lib/bot-pool'),{botIdentities}=await module('lib/bot-identities'),{apply,state,engine}=await module('lib/game'),{finishRoom}=await module('lib/results'),{matchComputer,computerMove}=await module('lib/pc-match'),{ensureProfile}=await module('lib/community'),{exportPgn}=await module('lib/pgn');
 const now=Date.now(),emailCount=sqlite.prepare('SELECT COUNT(*) n FROM email_contacts').get().n;
 await Promise.all([pool.ensureBotPool(db,now),pool.ensureBotPool(db,now)]);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM bot_players').get().n,100);
 assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM player_ratings WHERE user_id LIKE 'pharchess-bot:%'").get().n,300);
 assert.equal(new Set(botIdentities.map(b=>b.name)).size,100);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM email_contacts').get().n,emailCount,'computer identities never subscribe to email');
 const adminBots=await module('app/api/admin-bots/route'),ratingsApi=await module('app/api/ratings/route');
 const readRatings=async(uid,id,round=1)=>data(await call(ratingsApi,uid,undefined,'https://site.test/api/ratings?room='+id+'&category=blitz&round='+round));
 assert.equal((await call(adminBots,'outsider')).status,403);
 assert.equal((await call(adminBots,null,{action:'enabled',value:false})).status,403);
 assert.equal((await data(await call(adminBots,'owner'))).rows.length,300);
 sqlite.exec('DELETE FROM matchmaking; DELETE FROM match_offers; UPDATE bot_players SET enabled=0');
 const only=botIdentities.find(b=>b.rating>=1190&&b.rating<=1210);
 sqlite.prepare('UPDATE bot_players SET enabled=1 WHERE user_id=?').run(only.id);
 async function queue(uid,rating=1200){await ensureProfile(db,uid,uid);sqlite.prepare('INSERT OR REPLACE INTO matchmaking(user_id,display_name,seconds,increment,rating,created,seen) VALUES(?,?,300,0,?,?,?)').run(uid,uid,rating,now-16000,now)}
 await queue('pool-race-a');await queue('pool-race-b');
 const pairs=await Promise.all([pool.matchPoolBot(db,'pool-race-a',now),pool.matchPoolBot(db,'pool-race-b',now)]);
 assert.equal(pairs.filter(Boolean).length,1,'only one simultaneous search reserves the only available computer');
 const id=pairs.find(Boolean),human=pairs[0]?'pool-race-a':'pool-race-b';
 const getRoom=id=>sqlite.prepare('SELECT state,version FROM rooms WHERE id=?').get(id);
 let row=getRoom(id),room=JSON.parse(row.state),humanColor=sqlite.prepare('SELECT color FROM player_rooms WHERE room_id=? AND user_id=?').get(id,human).color;
 assert.equal(room.visibility,'public');assert(room.rated);assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM player_rooms WHERE room_id=?').get(id).n,2);
 assert.deepEqual(state(room,0,now).computers,{w:humanColor==='b',b:humanColor==='w'});
 assert(!JSON.stringify(state(room,0,now)).includes(only.id),'public state exposes a computer marker without internal service ids');
 assert(exportPgn(state(room,0,now)).includes(humanColor==='w'?'[BlackType "program"]':'[WhiteType "program"]'));
 if(humanColor==='b'){
  const moved=computerMove({...room,updated:now-2000},now);assert(moved);assert.equal(moved.history.length,1);assert.equal(computerMove(moved,now+2000),null,'computer never moves for a human');
 }else assert.equal(computerMove({...room,updated:now-2000},now),null,'computer waits for the human');
 room=apply(room,'w','move',{from:'e2',to:'e4'},now-500);room=apply(room,'b','move',{from:'e7',to:'e5'},now-250);
 sqlite.prepare('UPDATE rooms SET state=?,version=2 WHERE id=?').run(JSON.stringify(room),id);
 const before=sqlite.prepare("SELECT rating FROM player_ratings WHERE user_id=? AND category='blitz'").get(only.id).rating;
 const ended=await data(await call(game,human,{action:'resign',room:id,version:2}));assert.equal(ended.status,200);
 assert(ended.state.result);assert.equal(sqlite.prepare("SELECT games FROM player_ratings WHERE user_id=? AND category='blitz'").get(only.id).games,1);
 const after=sqlite.prepare("SELECT rating FROM player_ratings WHERE user_id=? AND category='blitz'").get(only.id).rating;assert.notEqual(before,after);
 const resultRatings=await readRatings(human,id);assert.equal(resultRatings.status,200);assert(resultRatings.players.every(p=>p.status==='rated'));
 const botColor=humanColor==='w'?'b':'w',botRating=resultRatings.players.find(p=>p.color===botColor),humanRating=resultRatings.players.find(p=>p.color===humanColor);
 assert.equal(botRating.rating,after);assert.equal(botRating.change,after-before);assert.equal(humanRating.change,-botRating.change);
 assert(resultRatings.players.every(p=>!('user_id' in p)),'rating payload hides internal account ids');
 sqlite.prepare("UPDATE player_ratings SET rating=rating+64 WHERE user_id=? AND category='blitz'").run(only.id);
 assert.equal((await readRatings(human,id)).players.find(p=>p.color===botColor).rating,after,'finished ratings and deltas belong to this game, not later games');
 sqlite.prepare("UPDATE player_ratings SET rating=rating-64 WHERE user_id=? AND category='blitz'").run(only.id);
 assert.equal((await readRatings(human,id,2)).status,409,'another round cannot receive the previous delta');

 row=getRoom(id);await Promise.all([finishRoom(db,id,row),finishRoom(db,id,row)]);assert.equal(sqlite.prepare("SELECT games FROM player_ratings WHERE user_id=? AND category='blitz'").get(only.id).games,1,'ratings settle once');
 await pool.ensureBotPool(db);assert.equal(sqlite.prepare("SELECT rating FROM player_ratings WHERE user_id=? AND category='blitz'").get(only.id).rating,after,'initialization never resets earned ratings');
 await pool.releaseFinishedBots(db);assert.equal(sqlite.prepare('SELECT room_id FROM bot_players WHERE user_id=?').get(only.id).room_id,null);
 const occupied='fedcba987654';sqlite.prepare('INSERT INTO rooms VALUES(?,?,0)').run(occupied,JSON.stringify({...room,id:occupied,ended:null}));sqlite.prepare('UPDATE bot_players SET room_id=? WHERE user_id=?').run(occupied,only.id);
 // Completed rooms recover their ledger before returning final deltas.
 for(const [recoverId,ending,expected] of [['abcdef001122','white-win-resign',16],['abcdef001123','agreement',0]]){
  const a='rating-a-'+recoverId,b='rating-b-'+recoverId;await ensureProfile(db,a,a);await ensureProfile(db,b,b);
  const finishedRoom={...room,id:recoverId,bots:undefined,pc:undefined,ended:ending,rated:true};sqlite.prepare('INSERT INTO rooms VALUES(?,?,0)').run(recoverId,JSON.stringify(finishedRoom));
  for(const [uid,color] of [[a,'w'],[b,'b']])sqlite.prepare('INSERT INTO player_rooms VALUES(?,?,?,?)').run(uid+':'+recoverId,uid,recoverId,color);
  const recovered=await readRatings(a,recoverId);assert.equal(recovered.players.find(p=>p.color==='w').change,expected);assert.equal(recovered.players.find(p=>p.color==='b').change,-expected||0);
  assert(recovered.players.every(p=>p.status==='rated'));await readRatings(a,recoverId);assert.equal(sqlite.prepare("SELECT games FROM player_ratings WHERE user_id=? AND category='blitz'").get(a).games,1,'retrying ratings never settles twice');
 }
 const conflict=await data(await call(game,human,{action:'rematch',room:id,version:getRoom(id).version}));assert.equal(conflict.status,409,'a rematch cannot steal a computer in another active game');
 assert.equal(JSON.parse(getRoom(id).state).round,1);
 sqlite.prepare('UPDATE bot_players SET room_id=NULL WHERE user_id=?').run(only.id);
 const rematch=await data(await call(game,human,{action:'rematch',room:id,version:getRoom(id).version}));assert.equal(rematch.status,200);assert.equal(rematch.state.round,2);
 const newRoundRatings=await readRatings(human,id,2);assert(newRoundRatings.players.every(p=>p.change===null&&p.status==='playing'),'rematch does not inherit the previous rating change');
 const rematched=JSON.parse(getRoom(id).state);assert.equal(rematched.bots[humanColor].id,only.id,'computer and human swap colors');assert.equal(sqlite.prepare('SELECT room_id FROM bot_players WHERE user_id=?').get(only.id).room_id,id);
 const abort=await data(await call(game,human,{action:'abort',room:id,version:getRoom(id).version}));assert.equal(abort.status,200);assert.equal(abort.state.result,'cancelled');
 const abortedRatings=await readRatings(human,id,2);assert(abortedRatings.players.every(p=>p.change===0&&p.status==='unrated'),'abort explicitly shows no rating change');
 assert.equal(sqlite.prepare("SELECT games FROM player_ratings WHERE user_id=? AND category='blitz'").get(only.id).games,1,'unstarted abort does not affect ratings');
 assert.equal((await data(await call(adminBots,'owner',{action:'enabled',value:false}))).status,200);
 await pool.releaseFinishedBots(db);await queue('pool-disabled');assert.equal(await pool.matchPoolBot(db,'pool-disabled',now),null);
 const fallback=await matchComputer(db,'pool-disabled',now);assert(fallback);const pc=JSON.parse(getRoom(fallback).state);assert(pc.pc);assert(!pc.rated);assert(pc.names.w.includes('حورس PC')||pc.names.b.includes('حورس PC'));
 assert.equal((await call(adminBots,'owner',{action:'enabled',value:'true'})).status,400);
 assert.equal((await call(adminBots,'owner',{action:'exhibitions',value:13})).status,400);
 assert.equal((await call(adminBots,'owner',{action:'enabled',value:true})).status,200);
 assert.equal((await call(adminBots,'owner',{action:'player',id:only.id,enabled:false})).status,200);
 assert.equal(sqlite.prepare('SELECT enabled FROM bot_players WHERE user_id=?').get(only.id).enabled,0);
 sqlite.exec('UPDATE bot_players SET enabled=1');
 await queue('pool-outside-range',4000);assert.equal(await pool.matchPoolBot(db,'pool-outside-range',now),null,'no mismatched rating is forced');
 // Offered matches and cancelled searches must not become computer games.
 await queue('pool-offer');sqlite.prepare("INSERT INTO match_offers(id,a,b,a_started,b_started,seconds,increment,expires) VALUES('bot-offer','pool-offer','pool-race-b',?,?,300,0,?)").run(now-16000,now-16000,now+10000);
 assert.equal(await pool.matchPoolBot(db,'pool-offer',now),null);
 assert.equal(await pool.matchPoolBot(db,'missing-queue',now),null);
 sqlite.exec('DELETE FROM matchmaking; DELETE FROM match_offers');
 // Every bot is busy in a real active room: none can be selected twice.
 for(const [i,b] of botIdentities.entries()){
  const busyId=(100000000000+i).toString(16).padStart(12,'0');sqlite.prepare('INSERT INTO rooms VALUES(?,?,0)').run(busyId,JSON.stringify({...room,id:busyId,ended:null}));sqlite.prepare('UPDATE bot_players SET room_id=? WHERE user_id=?').run(busyId,b.id);
 }
 await queue('pool-all-busy');assert.equal(await pool.matchPoolBot(db,'pool-all-busy',now),null);assert(await matchComputer(db,'pool-all-busy',now),'Horus PC remains available when all 100 players are busy');
 sqlite.exec("UPDATE rooms SET state=json_set(state,'$.ended','cancelled') WHERE id IN (SELECT room_id FROM bot_players); DELETE FROM matchmaking");await pool.releaseFinishedBots(db);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM bot_players WHERE room_id IS NOT NULL').get().n,0);
 await call(adminBots,'owner',{action:'exhibitions',value:2});
 for(let i=0;i<4;i++){sqlite.prepare("DELETE FROM maintenance_status WHERE id='bot-pool'").run();await pool.runBotMaintenance(db,Date.now()+i*2200)}
 let live=sqlite.prepare("SELECT id,state FROM rooms WHERE json_extract(state,'$.bots.w') IS NOT NULL AND json_extract(state,'$.bots.b') IS NOT NULL AND json_extract(state,'$.ended') IS NULL").all();
 assert.equal(live.length,2,'server maintenance respects the exhibition cap');assert(live.some(r=>JSON.parse(r.state).history.length>0),'server advances exhibition games without a player client');
 const leased=sqlite.prepare('SELECT user_id,room_id FROM bot_players WHERE room_id IS NOT NULL').all();assert.equal(leased.length,4);assert.equal(new Set(leased.map(b=>b.user_id)).size,4);
 await call(adminBots,'owner',{action:'enabled',value:false});const count=sqlite.prepare('SELECT COUNT(*) n FROM rooms').get().n;
 sqlite.prepare("DELETE FROM maintenance_status WHERE id='bot-pool'").run();await pool.runBotMaintenance(db,Date.now()+12000);assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM rooms').get().n,count,'pause prevents new games while existing games keep advancing');
 assert.equal(sqlite.prepare("SELECT status FROM maintenance_status WHERE id='bot-pool'").get().status,'ok');
 console.log('PASS: 100 idempotent computer profiles, 300 ratings, visible program metadata, concurrent exclusive reservations, legal server moves, exactly-once Elo, abort safety, rematch reservation/color swap, admin authorization/pause/individual controls, rating mismatch/all-busy Horus fallback, pending offers, server exhibitions and concurrency cap.');
}
