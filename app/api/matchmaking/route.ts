import {searchStarted,searchClosed,markUsageStarted} from '../../../lib/usage';
import {matchPoolBot} from '../../../lib/bot-pool';
import {matchComputer} from '../../../lib/pc-match';
import {BOT_WAIT_MS,timeControl,incrementControl,hash} from '../../../lib/game';
import {ratingCategory} from '../../../lib/rating';
import {accessRestriction} from '../../../lib/moderation';
import {finishRoom} from '../../../lib/results';
import {env} from 'cloudflare:workers';
import {getPlayerUser} from '../../player-auth';
import {guestToken,guestPlayerId,guestSessionCookie,newGuestToken} from '../../../lib/room-access';
import {ensureProfile,limited,payload,response} from '../../../lib/community';
import {matchPlayer,offerMatch,proposeMatch,closeMatchOffers,type QueueEntry} from '../../../lib/matchmaking';
export const dynamic='force-dynamic';
const searchActions=new Set(['start','search','poll','offer-answer','cancel','ack']);
export async function POST(request:Request){try{
 if(request.headers.get('Origin')!==new URL(request.url).origin)return response({error:'طلب غير مسموح'},403);
 const data=await payload(request);
 if(!searchActions.has(String(data?.action)))return response({error:'طلب غير صحيح'},400);
 const user=await getPlayerUser(),guest=!user;
 const db=env.DB!.withSession('first-primary');
 const existingToken=guest?guestToken(request):null;
 if(guest&&!existingToken&&data.action!=='start')return response(data.action==='cancel'?{cancelled:true}:{expired:true});
 if(guest&&data.action==='start'){
  const ip=request.headers.get('CF-Connecting-IP');
  if(ip&&await limited(db,'guest-search:'+await hash(ip),15))return response({error:'طلبات كتير. استنى دقيقة'},429);
 }
 const token=guest?(existingToken||newGuestToken()):null;
 const userId=user?.userId||await guestPlayerId(token!);
 if(await limited(db,'queue:'+userId,40))return response({error:'طلبات كتير. استنى دقيقة'},429);
 function reply(body:unknown,status=200){
  const res=response(body,status);
  if(token&&!existingToken&&status===200)res.headers.set('Set-Cookie',guestSessionCookie(token));
  return res;
 }
 const now=Date.now();
 if(data.action==='cancel'){
 await closeMatchOffers(db,userId);
 // Cancellation never hides a match which won the atomic race.
 await db.batch([searchClosed(db,userId,'cancelled',now),db.prepare('DELETE FROM matchmaking WHERE user_id=? AND room_id IS NULL').bind(userId)]);const matched=await db.prepare('SELECT room_id FROM matchmaking WHERE user_id=?').bind(userId).first<{room_id:string}>();return reply({room:matched?.room_id||undefined,cancelled:!matched});
 }
 if(data.action==='ack'){await db.prepare('DELETE FROM matchmaking WHERE user_id=? AND room_id=?').bind(userId,String(data.room)).run();return reply({ok:true})}
 let row=await db.prepare('SELECT * FROM matchmaking WHERE user_id=?').bind(userId).first<QueueEntry>();if(row?.room_id){const assigned=await db.prepare('SELECT state,version FROM rooms WHERE id=?').bind(row.room_id).first<{state:string;version:number}>();const current=assigned?await finishRoom(db,row.room_id,assigned):null;if(current&&!JSON.parse(current.state).ended)return reply({room:row.room_id});await db.prepare('DELETE FROM matchmaking WHERE user_id=? AND room_id=?').bind(userId,row.room_id).run();row=null;}
 const restriction=await accessRestriction(db,userId,'play');if(restriction)return reply({error:restriction},403);
 if(data.action==='start'){
 if(user&&await db.prepare("SELECT t.id FROM tournaments t,json_each(t.state,'$.entries') e WHERE json_extract(t.state,'$.status')='running' AND json_extract(e.value,'$.uid')=? AND json_extract(e.value,'$.status')='active' LIMIT 1").bind(userId).first())return reply({error:'عندك بطولة شغالة. ارجع لصفحة البطولة'},409);
 const active=await db.prepare("SELECT r.id,r.state,r.version FROM rooms r JOIN player_rooms p ON p.room_id=r.id WHERE p.user_id=? AND COALESCE(CAST(json_extract(r.state,'$.clock.initialMs') AS INTEGER),0)<86400000 AND json_extract(r.state,'$.ended') IS NULL AND json_extract(r.state,'$.secrets.b')<>'' AND json_extract(r.state,'$.secrets.w')<>'' ORDER BY json_extract(r.state,'$.updated') DESC LIMIT 10").bind(userId).all<{id:string;state:string;version:number}>();
 for(const candidate of active.results){const current=await finishRoom(db,candidate.id,candidate);if(!JSON.parse(current.state).ended)return reply({room:candidate.id})}

 let seconds:number,increment:number;try{seconds=timeControl(data.seconds);increment=seconds?incrementControl(data.increment):0}catch(e){return reply({error:(e as Error).message},400)}
 if(guest&&(!seconds||seconds>3600))return reply({error:'اختار وقت من دقيقة لساعة للعب كزائر'},400);
 const profile=user?await ensureProfile(db,userId,user.fullName||'Player'):null;const category=ratingCategory({initialMs:seconds*1000,incrementMs:increment*1000})||'rapid';const rating=user?await db.prepare('SELECT rating FROM player_ratings WHERE user_id=? AND category=?').bind(userId,category).first<{rating:number}>():null;
 await db.batch([db.prepare('INSERT INTO matchmaking(user_id,display_name,seconds,increment,rating,created,seen,flexible) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET display_name=excluded.display_name,seconds=excluded.seconds,increment=excluded.increment,rating=excluded.rating,created=excluded.created,seen=excluded.seen,flexible=excluded.flexible WHERE matchmaking.room_id IS NULL AND matchmaking.seen<?').bind(userId,profile?.display_name||'Guest '+userId.slice(-4).toUpperCase(),seconds,increment,rating?.rating||1200,now,now,data.flexible===true?1:0,now-15000),searchStarted(db,userId,now)]);await markUsageStarted(db,now);
 row=await db.prepare('SELECT * FROM matchmaking WHERE user_id=?').bind(userId).first<QueueEntry>();
 }
 if(!row)return reply({expired:true});if(now-row.created>120000){await db.batch([searchClosed(db,userId,'expired',now),db.prepare('DELETE FROM matchmaking WHERE user_id=? AND room_id IS NULL AND created=?').bind(userId,row.created)]);const latest=await db.prepare('SELECT room_id FROM matchmaking WHERE user_id=?').bind(userId).first<{room_id:string|null}>();return reply(latest?.room_id?{room:latest.room_id}:{expired:true})}
 await db.prepare('UPDATE matchmaking SET seen=? WHERE user_id=? AND room_id IS NULL').bind(now,userId).run();
 const waiting=()=>({started:row!.created,remainingMs:Math.max(100,row!.created+BOT_WAIT_MS-Date.now())});
 const activeOffer=await offerMatch(db,userId,now,data.action==='offer-answer'?{id:String(data.offer),accept:data.accept===true}:undefined);if(activeOffer)return reply({...activeOffer,...waiting()});const human=await matchPlayer(db,userId,now);if(human)return reply({room:human,started:row.created});
 if(now-row.created<BOT_WAIT_MS){
  const proposed=row.flexible?await proposeMatch(db,userId,now):null;
  return reply({...proposed,...waiting()});
 }
 // Omit an unassigned room: older native clients stringify JSON null as the nonempty ID "null".
 let matched:string|null;
 try{matched=await matchPoolBot(db,userId,now)}
 catch(error){
  if(guest)throw error;
  // A failed pool lookup must not delay Horus. Both paths guard the same queue row.
  matched=null;
 }
 if(!matched&&!guest)matched=await matchComputer(db,userId,now);
 return reply({...(matched?{room:matched}:{}),started:row.created});
 }catch{return response({error:'تعذر الاتصال. حاول تاني',retryable:true},503)}}
