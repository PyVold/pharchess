import {searchMatched} from './usage';
import {BOT_WAIT_MS,randomColor,newClock,type Room,hash,isGuestPlayer} from './game';
import {pairEligible,type Database} from './community';
export type QueueEntry={user_id:string;display_name:string;seconds:number;increment:number;rating:number;created:number;seen:number;room_id:string|null;flexible?:number};
export async function matchPlayer(db:Database,userId:string,now=Date.now()){
 const me=await db.prepare('SELECT * FROM matchmaking WHERE user_id=?').bind(userId).first<QueueEntry>();
 if(!me||me.room_id)return me?.room_id||null;
 if(await pendingOffer(db,userId,now))return null;
 const other=await db.prepare(`SELECT q.* FROM matchmaking q WHERE q.user_id<>? AND q.room_id IS NULL AND q.seconds=? AND q.increment=? AND q.seen>? AND q.created>? AND ABS(q.rating-?)<=?
 AND NOT EXISTS(SELECT 1 FROM blocks b WHERE (b.owner=? AND b.target=q.user_id) OR (b.target=? AND b.owner=q.user_id)) AND NOT EXISTS(SELECT 1 FROM match_offers o WHERE o.status='pending' AND o.expires>? AND (o.a=q.user_id AND o.a_started=q.created OR o.b=q.user_id AND o.b_started=q.created)) ORDER BY q.created,q.user_id LIMIT 1`).bind(userId,me.seconds,me.increment,now-15000,now-120000,me.rating,Math.min(600,150+Math.floor((now-me.created)/1000)*5),userId,userId,now).first<QueueEntry>();
 if(!other)return null;
 return commitPair(db,me,other,now);
}
async function commitPair(db:Database,me:QueueEntry,other:QueueEntry,now:number,offer?:Offer){
 const id=crypto.randomUUID().replaceAll('-','').slice(0,12),white=randomColor()==='w'?me:other,black=white===me?other:me;
 const guestMatch=isGuestPlayer(me.user_id)||isGuestPlayer(other.user_id);
 const room:Room={id,guestMatch,names:{w:white.display_name,b:black.display_name},secrets:{w:await hash(crypto.randomUUID()),b:await hash(crypto.randomUUID())},historyTimes:[],history:[],created:now,updated:now,ended:null,draw:null,rematch:[],clock:newClock(offer?.seconds??me.seconds,offer?.increment??me.increment),round:1,disconnectEnabled:true,presenceStarted:now,ratingEnabled:!guestMatch,rated:!guestMatch&&(offer?.seconds??me.seconds)>0&&await pairEligible(db,me.user_id,other.user_id)};
 // The match clock starts only after the first legal move.
 
 const offerGuard=offer?"EXISTS(SELECT 1 FROM match_offers WHERE id=? AND status='pending' AND a_accepted=1 AND b_accepted=1 AND expires>?)":"NOT EXISTS(SELECT 1 FROM match_offers WHERE status='pending' AND expires>? AND (a=? AND a_started=? OR b=? AND b_started=? OR a=? AND a_started=? OR b=? AND b_started=?))";
 const offerArgs=offer?[offer.id,now]:[now,me.user_id,me.created,me.user_id,me.created,other.user_id,other.created,other.user_id,other.created];
 const statements=[db.prepare(`INSERT INTO rooms(id,state,version) SELECT ?,?,0 WHERE
 EXISTS(SELECT 1 FROM matchmaking WHERE user_id=? AND room_id IS NULL AND created=? AND seconds=? AND increment=? AND seen>?) AND
 EXISTS(SELECT 1 FROM matchmaking WHERE user_id=? AND room_id IS NULL AND created=? AND seconds=? AND increment=? AND seen>?)
 AND ${offerGuard} AND NOT EXISTS(SELECT 1 FROM blocks WHERE (owner=? AND target=?) OR (owner=? AND target=?))`).bind(id,JSON.stringify(room),me.user_id,me.created,me.seconds,me.increment,now-15000,other.user_id,other.created,other.seconds,other.increment,now-15000,...offerArgs,me.user_id,other.user_id,other.user_id,me.user_id)];
 for(const [p,color] of [[white,'w'],[black,'b']] as const){statements.push(db.prepare('INSERT INTO player_rooms(id,user_id,room_id,color) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM rooms WHERE id=?)').bind(p.user_id+':'+id,p.user_id,id,color,id));statements.push(db.prepare('UPDATE matchmaking SET room_id=? WHERE user_id=? AND EXISTS(SELECT 1 FROM rooms WHERE id=?)').bind(id,p.user_id,id))}
 if(offer)statements.push(db.prepare("UPDATE match_offers SET status='matched' WHERE id=? AND EXISTS(SELECT 1 FROM rooms WHERE id=?)").bind(offer.id,id));
 statements.push(searchMatched(db,id,'human',now));
 await db.batch(statements);
 return (await db.prepare('SELECT room_id FROM matchmaking WHERE user_id=?').bind(me.user_id).first<{room_id:string|null}>())?.room_id||null;
}

type Offer={id:string;a:string;b:string;a_started:number;b_started:number;seconds:number;increment:number;expires:number;status:string;a_accepted:number;b_accepted:number};
export async function pendingOffer(db:Database,uid:string,now:number){return db.prepare("SELECT o.* FROM match_offers o JOIN matchmaking q ON q.user_id=? AND q.room_id IS NULL WHERE o.status='pending' AND o.expires>? AND (o.a=q.user_id AND o.a_started=q.created OR o.b=q.user_id AND o.b_started=q.created)").bind(uid,now).first<Offer>()}
export async function closeMatchOffers(db:Database,uid:string){await db.prepare("UPDATE match_offers SET status='declined' WHERE status='pending' AND (a=? OR b=?)").bind(uid,uid).run()}
export async function offerMatch(db:Database,uid:string,now:number,answer?:{id:string;accept:boolean}){
 // Release both queues if a tab closed, cancelled, restarted, or stopped polling.
 await db.prepare("UPDATE match_offers SET status='expired' WHERE status='pending' AND (expires<=? OR NOT EXISTS(SELECT 1 FROM matchmaking WHERE user_id=match_offers.a AND created=match_offers.a_started AND room_id IS NULL AND seen>?) OR NOT EXISTS(SELECT 1 FROM matchmaking WHERE user_id=match_offers.b AND created=match_offers.b_started AND room_id IS NULL AND seen>?))").bind(now,now-15000,now-15000).run();
 let offer=await pendingOffer(db,uid,now);
 if(offer&&answer&&answer.id===offer.id){
  if(!answer.accept){await db.prepare("UPDATE match_offers SET status='declined' WHERE id=? AND status='pending'").bind(offer.id).run();return null}
  const column=offer.a===uid?'a_accepted':'b_accepted';
  await db.prepare(`UPDATE match_offers SET ${column}=1 WHERE id=? AND status='pending' AND expires>?`).bind(offer.id,now).run();
  offer=await pendingOffer(db,uid,now);
 }
 if(offer){
  if(offer.a_accepted&&offer.b_accepted){const me=await db.prepare('SELECT * FROM matchmaking WHERE user_id=? AND created=?').bind(offer.a,offer.a_started).first<QueueEntry>(),other=await db.prepare('SELECT * FROM matchmaking WHERE user_id=? AND created=?').bind(offer.b,offer.b_started).first<QueueEntry>();if(me&&other){await commitPair(db,me,other,now,offer);const room=await db.prepare('SELECT room_id FROM matchmaking WHERE user_id=?').bind(uid).first<{room_id:string|null}>();if(room?.room_id)return {room:room.room_id}}}
  return {offer:{id:offer.id,seconds:offer.seconds,increment:offer.increment,expires:offer.expires,accepted:!!(offer.a===uid?offer.a_accepted:offer.b_accepted)}};
 }
 return null;
}
export async function proposeMatch(db:Database,uid:string,now:number){
 const me=await db.prepare('SELECT * FROM matchmaking WHERE user_id=?').bind(uid).first<QueueEntry>();
 if(!me||me.room_id||!me.flexible||me.seconds<=0||me.seconds>=86400||now-me.created<2000||now-me.created>=BOT_WAIT_MS-2000)return null;
 if(await db.prepare('SELECT 1 FROM match_offers WHERE a=? AND a_started=? OR b=? AND b_started=?').bind(uid,me.created,uid,me.created).first())return null;
 const other=await db.prepare(`SELECT q.* FROM matchmaking q WHERE q.user_id<>? AND q.room_id IS NULL AND q.flexible=1 AND q.seconds>0 AND q.seconds<86400 AND q.seconds<>? AND q.increment=? AND q.seen>? AND q.created>? AND q.created<=? AND ABS(q.rating-?)<=? AND NOT EXISTS(SELECT 1 FROM blocks WHERE (owner=? AND target=q.user_id) OR (target=? AND owner=q.user_id)) AND NOT EXISTS(SELECT 1 FROM match_offers o WHERE o.a=q.user_id AND o.a_started=q.created OR o.b=q.user_id AND o.b_started=q.created) ORDER BY q.created,q.user_id LIMIT 1`).bind(uid,me.seconds,me.increment,now-15000,now-BOT_WAIT_MS+2000,now-2000,me.rating,Math.min(600,150+Math.floor((now-me.created)/1000)*5),uid,uid).first<QueueEntry>();
 if(!other)return null;
 const id=crypto.randomUUID().replaceAll('-',''),seconds=(me.created<=other.created?me:other).seconds;
 await db.prepare(`INSERT INTO match_offers(id,a,b,a_started,b_started,seconds,increment,expires) SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM matchmaking WHERE user_id=? AND created=? AND room_id IS NULL AND flexible=1 AND seen>?) AND EXISTS(SELECT 1 FROM matchmaking WHERE user_id=? AND created=? AND room_id IS NULL AND flexible=1 AND seen>?) AND NOT EXISTS(SELECT 1 FROM match_offers WHERE a=? AND a_started=? OR b=? AND b_started=? OR a=? AND a_started=? OR b=? AND b_started=?) AND NOT EXISTS(SELECT 1 FROM blocks WHERE (owner=? AND target=?) OR (owner=? AND target=?))`).bind(id,uid,other.user_id,me.created,other.created,seconds,me.increment,Math.min(me.created,other.created)+BOT_WAIT_MS,uid,me.created,now-15000,other.user_id,other.created,now-15000,uid,me.created,uid,me.created,other.user_id,other.created,other.user_id,other.created,uid,other.user_id,other.user_id,uid).run();
 return offerMatch(db,uid,now);
}
