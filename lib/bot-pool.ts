import {botIdentities} from './bot-identities';
import {type Database,pairEligible} from './community';
import {BOT_WAIT_MS,hash,newClock,randomColor,isGuestPlayer,type Room,type Color} from './game';
import {ratingCategory} from './rating';
import {finishRoom} from './results';
import {searchMatched} from './usage';
import type {QueueEntry} from './matchmaking';

export type PoolBot={user_id:string;display_name:string;strength:number;rating:number;last_played:number};
export async function ensureBotPool(db:Database,now=Date.now()){
 if(await db.prepare("SELECT 1 FROM platform_settings WHERE key='bot_pool_initialized_v2' AND value='1'").first())return;
 // Service identities only: no login credentials, fake email addresses or subscriptions.
 // Keep initialization below D1 statement and bound-parameter limits.
 for(let start=0;start<botIdentities.length;start+=12){const bots=botIdentities.slice(start,start+12),tuples=(n:number)=>bots.map(()=>'('+Array(n).fill('?').join(',')+')').join(',');
  await db.batch([
   db.prepare('INSERT OR IGNORE INTO player_profiles(user_id,display_name,created) VALUES '+tuples(3)).bind(...bots.flatMap(b=>[b.id,b.name,now])),
   db.prepare('INSERT OR IGNORE INTO social_profiles(user_id,public_id,avatar,bio,seen,friend_code) VALUES '+tuples(6)).bind(...bots.flatMap(b=>[b.id,b.publicId,'k','لاعب كمبيوتر من PharChess · Computer player',0,'PC'+b.id.slice(-3).padStart(4,'0')])),
   db.prepare('INSERT OR IGNORE INTO bot_players(user_id,strength) VALUES '+tuples(2)).bind(...bots.flatMap(b=>[b.id,b.strength])),
   ...['bullet','blitz','rapid'].map(category=>db.prepare('INSERT OR IGNORE INTO player_ratings(id,user_id,category,rating) VALUES '+tuples(4)).bind(...bots.flatMap(b=>[b.id+':'+category,b.id,category,b.rating]))),
  ]);
 }

 await db.prepare("INSERT OR IGNORE INTO platform_settings(key,value,updated) VALUES('bot_pool_initialized_v2','1',?)").bind(now).run();
}
export async function releaseFinishedBots(db:Database,now=Date.now()){
 // Only release a lease after its durable room has ended (or vanished).
 await db.prepare("UPDATE bot_players SET room_id=NULL,last_played=? WHERE room_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM rooms WHERE rooms.id=bot_players.room_id AND json_extract(state,'$.ended') IS NULL)").bind(now).run();
}
const poolGuard="NOT EXISTS(SELECT 1 FROM platform_settings WHERE key IN ('bot_pool_enabled','new_games_enabled') AND value='false')";
const available="b.enabled=1 AND b.room_id IS NULL AND NOT EXISTS(SELECT 1 FROM admin_controls c WHERE c.user_id=b.user_id AND (c.play_until=-1 OR c.play_until>?))";
async function roomFor(players:{user_id:string;display_name:string;strength?:number;rating?:number}[],seconds:number,increment:number,now:number):Promise<Room>{
 const white=randomColor()==='w'?players[0]:players[1],black=white===players[0]?players[1]:players[0];
 const bots:Room['bots']={};for(const [p,c] of [[white,'w'],[black,'b']] as const)if(p.strength!==undefined)bots[c]={id:p.user_id,strength:p.strength};
 return {id:crypto.randomUUID().replaceAll('-','').slice(0,12),bots,names:{w:white.display_name,b:black.display_name},secrets:{w:await hash(crypto.randomUUID()),b:await hash(crypto.randomUUID())},history:[],historyTimes:[],created:now,updated:now,ended:null,draw:null,rematch:[],round:1,clock:newClock(seconds,increment),rated:seconds>0,ratingEnabled:true,visibility:'public',disconnectEnabled:players.some(p=>p.strength===undefined),presenceStarted:now};
}
function participants(db:Database,room:Room,players:{user_id:string;display_name:string;strength?:number}[],now:number){
 const out=[];for(const p of players){const color:Color=room.bots?.w?.id===p.user_id?'w':room.bots?.b?.id===p.user_id?'b':room.bots?.w?'b':'w';
  out.push(db.prepare('INSERT INTO player_rooms(id,user_id,room_id,color) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM rooms WHERE id=?)').bind(p.user_id+':'+room.id,p.user_id,room.id,color,room.id));
  if(p.strength!==undefined)out.push(db.prepare('UPDATE bot_players SET room_id=?,last_played=? WHERE user_id=? AND EXISTS(SELECT 1 FROM rooms WHERE id=?)').bind(room.id,now,p.user_id,room.id));
 }return out;
}
export async function matchPoolBot(db:Database,uid:string,now=Date.now()){
 const q=await db.prepare('SELECT * FROM matchmaking WHERE user_id=?').bind(uid).first<QueueEntry>();
 if(!q||q.room_id||q.seconds<=0||q.seconds>=86400||now-q.created<BOT_WAIT_MS)return q?.room_id||null;
 if(await db.prepare("SELECT 1 FROM platform_settings WHERE key IN ('bot_pool_enabled','new_games_enabled') AND value='false'").first())return null;
 if(await db.prepare("SELECT 1 FROM match_offers WHERE status='pending' AND expires>? AND (a=? AND a_started=? OR b=? AND b_started=?)").bind(now,uid,q.created,uid,q.created).first())return null;
 await ensureBotPool(db,now);await releaseFinishedBots(db,now);
 const category=ratingCategory({initialMs:q.seconds*1000,incrementMs:q.increment*1000})!;
 const guestMatch=isGuestPlayer(uid);
 const bots=await db.prepare(`SELECT b.*,p.display_name,r.rating FROM bot_players b JOIN player_profiles p ON p.user_id=b.user_id JOIN player_ratings r ON r.user_id=b.user_id AND r.category=? WHERE ${available} AND ${guestMatch?'b.strength BETWEEN 1000 AND 1400':'ABS(r.rating-?)<=?'} AND NOT EXISTS(SELECT 1 FROM blocks WHERE (owner=? AND target=b.user_id) OR (target=? AND owner=b.user_id)) ORDER BY ${guestMatch?`CASE WHEN b.user_id IN (SELECT opponent.user_id FROM player_rooms mine JOIN player_rooms opponent ON opponent.room_id=mine.room_id AND opponent.user_id<>mine.user_id JOIN rooms recent ON recent.id=mine.room_id WHERE mine.user_id=? ORDER BY CAST(json_extract(recent.state,'$.created') AS INTEGER) DESC LIMIT 5) THEN 1 ELSE 0 END,RANDOM()`:'ABS(r.rating-?),b.last_played,b.user_id'} LIMIT 5`).bind(category,now,...(guestMatch?[]:[q.rating,Math.min(600,150+Math.floor((now-q.created)/1000)*5)]),uid,uid,guestMatch?uid:q.rating).all<PoolBot>();
 for(const bot of bots.results){const room=await roomFor([q,bot],q.seconds,q.increment,now);room.guestMatch=guestMatch;room.ratingEnabled=!guestMatch;room.rated=!guestMatch&&await pairEligible(db,uid,bot.user_id);
  const guard=`${poolGuard} AND EXISTS(SELECT 1 FROM bot_players WHERE user_id=? AND enabled=1 AND room_id IS NULL) AND EXISTS(SELECT 1 FROM matchmaking WHERE user_id=? AND created=? AND room_id IS NULL AND seen>?) AND NOT EXISTS(SELECT 1 FROM match_offers WHERE status='pending' AND expires>? AND (a=? AND a_started=? OR b=? AND b_started=?))`;
  await db.batch([db.prepare('INSERT INTO rooms(id,state,version) SELECT ?,?,0 WHERE '+guard).bind(room.id,JSON.stringify(room),bot.user_id,uid,q.created,now-15000,now,uid,q.created,uid,q.created),...participants(db,room,[q,bot],now),db.prepare('UPDATE matchmaking SET room_id=? WHERE user_id=? AND EXISTS(SELECT 1 FROM rooms WHERE id=?)').bind(room.id,uid,room.id),searchMatched(db,room.id,'computer',now)]);
  const matched=await db.prepare('SELECT room_id FROM matchmaking WHERE user_id=?').bind(uid).first<{room_id:string|null}>();if(matched?.room_id)return matched.room_id;
 }return null;
}
async function startExhibition(db:Database,now:number,max:number){
 const candidates=await db.prepare(`SELECT b.*,p.display_name,r.rating FROM bot_players b JOIN player_profiles p ON p.user_id=b.user_id JOIN player_ratings r ON r.user_id=b.user_id AND r.category='blitz' WHERE ${available} ORDER BY b.last_played,b.user_id LIMIT 100`).bind(now).all<PoolBot>();
 let a:PoolBot|undefined,b:PoolBot|undefined;
 for(const candidate of candidates.results){const partner=candidates.results.filter(p=>p.user_id!==candidate.user_id&&Math.abs(p.rating-candidate.rating)<=400).sort((x,y)=>Math.abs(x.rating-candidate.rating)-Math.abs(y.rating-candidate.rating))[0];if(partner){a=candidate;b=partner;break}}
 if(!a||!b)return;
 const room=await roomFor([a,b],300,0,now);room.rated=await pairEligible(db,a.user_id,b.user_id);
 // The entire admission and both reservations share one atomic D1 batch.
 const guard=`${poolGuard} AND EXISTS(SELECT 1 FROM bot_players WHERE user_id=? AND enabled=1 AND room_id IS NULL) AND EXISTS(SELECT 1 FROM bot_players WHERE user_id=? AND enabled=1 AND room_id IS NULL) AND (SELECT COUNT(*) FROM rooms WHERE json_extract(state,'$.ended') IS NULL AND json_extract(state,'$.bots.w') IS NOT NULL AND json_extract(state,'$.bots.b') IS NOT NULL)<? AND NOT EXISTS(SELECT 1 FROM matchmaking WHERE room_id IS NULL AND seen>?)`;
 await db.batch([db.prepare('INSERT INTO rooms(id,state,version) SELECT ?,?,0 WHERE '+guard).bind(room.id,JSON.stringify(room),a.user_id,b.user_id,max,now-15000),...participants(db,room,[a,b],now)]);
}
export async function runBotMaintenance(database:D1Database,now=Date.now()){
 const db=database.withSession('first-primary');
 const claim=await db.prepare("INSERT INTO maintenance_status(id,started,status) VALUES('bot-pool',?,'running') ON CONFLICT(id) DO UPDATE SET started=excluded.started,status='running' WHERE (maintenance_status.status<>'running' AND COALESCE(maintenance_status.finished,0)<?) OR maintenance_status.started<?").bind(now,now-2000,now-30000).run();if(!claim.meta.changes)return;
 try{
  await ensureBotPool(db,now);
  const rooms=await db.prepare("SELECT id,state,version FROM rooms WHERE json_extract(state,'$.bots') IS NOT NULL AND json_extract(state,'$.ended') IS NULL ORDER BY CAST(json_extract(state,'$.updated') AS INTEGER),id LIMIT 12").all<{id:string;state:string;version:number}>();
  for(const r of rooms.results)await finishRoom(db,r.id,r,now);
  await releaseFinishedBots(db,now);
  const setting=await db.prepare("SELECT value FROM platform_settings WHERE key='bot_pool_exhibitions'").first<{value:string}>(),max=setting?Math.max(0,Math.min(12,Number(setting.value)||0)):4;
  await startExhibition(db,now,max);
  await db.prepare("UPDATE maintenance_status SET status='ok',finished=? WHERE id='bot-pool' AND started=?").bind(Date.now(),now).run();
 }catch{await db.prepare("UPDATE maintenance_status SET status='failed',finished=? WHERE id='bot-pool' AND started=?").bind(Date.now(),now).run();console.error('Computer player maintenance failed')}
}
