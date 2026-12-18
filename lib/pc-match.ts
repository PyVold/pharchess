import {chooseComputerMove} from './bot-playing';
import {searchMatched} from './usage';
import {BOT_WAIT_MS,randomColor,newClock,hash,type Room,engine,apply,result} from './game';
import {search} from './chess-engine';
import type {Database} from './community';
import type {QueueEntry} from './matchmaking';
export async function matchComputer(db:Database,uid:string,now=Date.now()){
 const enabled=await db.prepare("SELECT value FROM platform_settings WHERE key='pc_fallback_enabled'").first<{value:string}>();if(enabled?.value==='false')return null;
 const q=await db.prepare('SELECT * FROM matchmaking WHERE user_id=?').bind(uid).first<QueueEntry>();if(q&&q.seconds>=86400)return null;if(!q||q.room_id||now-q.created<BOT_WAIT_MS)return q?.room_id||null;
 if(await db.prepare("SELECT 1 FROM match_offers WHERE status='pending' AND expires>? AND (a=? AND a_started=? OR b=? AND b_started=?)").bind(now,uid,q.created,uid,q.created).first())return null;
 // The API tries a compatible human first. Presence elsewhere must not delay fallback.
 const id=crypto.randomUUID().replaceAll('-','').slice(0,12),human=randomColor(),bot=human==='w'?'b':'w',rating=Math.max(400,Math.min(3000,q.rating));
 const room:Room={id,pc:{color:bot,rating},creatorColor:human,names:{w:human==='w'?q.display_name:'حورس PC · '+rating,b:human==='b'?q.display_name:'حورس PC · '+rating},secrets:{w:await hash(crypto.randomUUID()),b:await hash(crypto.randomUUID())},history:[],historyTimes:[],created:now,updated:now,ended:null,draw:null,rematch:[],round:1,clock:newClock(q.seconds,q.increment),rated:false,ratingEnabled:false,disconnectEnabled:false,visibility:'private'};
 const guard="EXISTS(SELECT 1 FROM matchmaking WHERE user_id=? AND created=? AND room_id IS NULL AND seen>?) AND NOT EXISTS(SELECT 1 FROM match_offers WHERE status='pending' AND expires>? AND (a=? AND a_started=? OR b=? AND b_started=?)) AND NOT EXISTS(SELECT 1 FROM platform_settings WHERE key='pc_fallback_enabled' AND value='false')";
 await db.batch([db.prepare('INSERT INTO rooms(id,state,version) SELECT ?,?,0 WHERE '+guard).bind(id,JSON.stringify(room),uid,q.created,now-15000,now,uid,q.created,uid,q.created),db.prepare('INSERT INTO player_rooms(id,user_id,room_id,color) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM rooms WHERE id=?)').bind(uid+':'+id,uid,id,human,id),db.prepare('UPDATE matchmaking SET room_id=? WHERE user_id=? AND EXISTS(SELECT 1 FROM rooms WHERE id=?)').bind(id,uid,id),searchMatched(db,id,'computer',now)]);
 return (await db.prepare('SELECT room_id FROM matchmaking WHERE user_id=?').bind(uid).first<{room_id:string|null}>())?.room_id||null;
}
// This cheap check lets the live stream drive a computer reply without
// replaying the whole game (or running a search) while the human is thinking.
export function computerMoveDue(room:Room,now=Date.now()):boolean{
 if((!room.pc&&!room.bots)||room.ended||now<(room.sceneUntil||0))return false;
 const active=room.history.length%2?'b':'w';
 if(room.draw){const responding=room.draw==='w'?'b':'w';if(room.pc?.color===responding||room.bots?.[responding])return true}
 return !!(room.bots?.[active]||room.pc?.color===active)&&now-room.updated>=(room.bots?1200:650);
}
export function computerMove(room:Room,now=Date.now()):Room|null{
 if(!computerMoveDue(room,now)||result(room,undefined,now))return null;
 const c=engine(room),color=c.turn(),bot=room.bots?.[color];
 if(room.draw){const responding=room.draw==='w'?'b':'w';if(room.pc?.color===responding||room.bots?.[responding]&&Math.abs(search(c.fen(),1,15).score)<150)return apply(room,responding,'draw',{},now)}
 if(!bot&&room.pc?.color!==color)return null;
 if(now-room.updated<(room.bots?1200:650))return null;
 const rating=bot?.strength??room.pc!.rating;
 const identity=bot?.id||'horus',gameKey=room.id+':'+(room.round||1);
 const san=chooseComputerMove(c,room.history,identity,rating,gameKey);
 if(!san)return null;const move=c.move(san);return apply(room,color,'move',{from:move.from,to:move.to,promotion:move.promotion},now);
}
