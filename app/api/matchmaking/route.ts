import {searchStarted,searchClosed,markUsageStarted} from '../../../lib/usage';
import {matchPoolBot} from '../../../lib/bot-pool';
import {matchComputer} from '../../../lib/pc-match';
import {timeControl,incrementControl} from '../../../lib/game';
import {ratingCategory} from '../../../lib/rating';
import {accessRestriction} from '../../../lib/moderation';
import {finishRoom} from '../../../lib/results';
import {env} from 'cloudflare:workers';
import {getPlayerUser} from '../../player-auth';
import {ensureProfile,limited,payload,response} from '../../../lib/community';
import {matchPlayer,offerMatch,proposeMatch,closeMatchOffers,type QueueEntry} from '../../../lib/matchmaking';
export const dynamic='force-dynamic';
export async function POST(request:Request){try{
 const data=await payload(request),user=await getPlayerUser();if(!user)return response({error:'سجّل الدخول الأول'},401);
 const db=env.DB!.withSession('first-primary');if(await limited(db,'queue:'+user.userId,40))return response({error:'طلبات كتير. استنى دقيقة'},429);
 const now=Date.now();
 if(data.action==='cancel'){
 await closeMatchOffers(db,user.userId);
 // Cancellation never hides a match which won the atomic race.
 await db.batch([searchClosed(db,user.userId,'cancelled',now),db.prepare('DELETE FROM matchmaking WHERE user_id=? AND room_id IS NULL').bind(user.userId)]);const matched=await db.prepare('SELECT room_id FROM matchmaking WHERE user_id=?').bind(user.userId).first<{room_id:string}>();return response({room:matched?.room_id||null,cancelled:!matched});
 }
 if(data.action==='ack'){await db.prepare('DELETE FROM matchmaking WHERE user_id=? AND room_id=?').bind(user.userId,String(data.room)).run();return response({ok:true})}
 let row=await db.prepare('SELECT * FROM matchmaking WHERE user_id=?').bind(user.userId).first<QueueEntry>();if(row?.room_id){const assigned=await db.prepare('SELECT state,version FROM rooms WHERE id=?').bind(row.room_id).first<{state:string;version:number}>();const current=assigned?await finishRoom(db,row.room_id,assigned):null;if(current&&!JSON.parse(current.state).ended)return response({room:row.room_id});await db.prepare('DELETE FROM matchmaking WHERE user_id=? AND room_id=?').bind(user.userId,row.room_id).run();row=null;}
 if(['search','start','poll','offer-answer'].includes(String(data.action))){const restriction=await accessRestriction(db,user.userId,'play');if(restriction)return response({error:restriction},403)}if(data.action==='start'){
 if(await db.prepare("SELECT t.id FROM tournaments t,json_each(t.state,'$.entries') e WHERE json_extract(t.state,'$.status')='running' AND json_extract(e.value,'$.uid')=? AND json_extract(e.value,'$.status')='active' LIMIT 1").bind(user.userId).first())return response({error:'عندك بطولة شغالة. ارجع لصفحة البطولة'},409);
 const active=await db.prepare("SELECT r.id,r.state,r.version FROM rooms r JOIN player_rooms p ON p.room_id=r.id WHERE p.user_id=? AND COALESCE(CAST(json_extract(r.state,'$.clock.initialMs') AS INTEGER),0)<86400000 AND json_extract(r.state,'$.ended') IS NULL AND json_extract(r.state,'$.secrets.b')<>'' AND json_extract(r.state,'$.secrets.w')<>'' ORDER BY json_extract(r.state,'$.updated') DESC LIMIT 10").bind(user.userId).all<{id:string;state:string;version:number}>();
 for(const candidate of active.results){const current=await finishRoom(db,candidate.id,candidate);if(!JSON.parse(current.state).ended)return response({room:candidate.id})}

 let seconds:number,increment:number;try{seconds=timeControl(data.seconds);increment=seconds?incrementControl(data.increment):0}catch(e){return response({error:(e as Error).message},400)}
 const profile=await ensureProfile(db,user.userId,user.fullName||'Player');const category=ratingCategory({initialMs:seconds*1000,incrementMs:increment*1000})||'rapid';const rating=await db.prepare('SELECT rating FROM player_ratings WHERE user_id=? AND category=?').bind(user.userId,category).first<{rating:number}>();
 await db.batch([db.prepare('INSERT INTO matchmaking(user_id,display_name,seconds,increment,rating,created,seen,flexible) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET display_name=excluded.display_name,seconds=excluded.seconds,increment=excluded.increment,rating=excluded.rating,created=excluded.created,seen=excluded.seen,flexible=excluded.flexible WHERE matchmaking.room_id IS NULL AND matchmaking.seen<?').bind(user.userId,profile!.display_name,seconds,increment,rating?.rating||1200,now,now,data.flexible===true?1:0,now-15000),searchStarted(db,user.userId,now)]);await markUsageStarted(db,now);
 row=await db.prepare('SELECT * FROM matchmaking WHERE user_id=?').bind(user.userId).first<QueueEntry>();
 }
 if(!row)return response({expired:true});if(now-row.created>120000){await db.batch([searchClosed(db,user.userId,'expired',now),db.prepare('DELETE FROM matchmaking WHERE user_id=? AND room_id IS NULL AND created=?').bind(user.userId,row.created)]);const latest=await db.prepare('SELECT room_id FROM matchmaking WHERE user_id=?').bind(user.userId).first<{room_id:string|null}>();return response(latest?.room_id?{room:latest.room_id}:{expired:true})}
 await db.prepare('UPDATE matchmaking SET seen=? WHERE user_id=? AND room_id IS NULL').bind(now,user.userId).run();const activeOffer=await offerMatch(db,user.userId,now,data.action==='offer-answer'?{id:String(data.offer),accept:data.accept===true}:undefined);if(activeOffer)return response({...activeOffer,started:row.created});const human=await matchPlayer(db,user.userId,now);if(human)return response({room:human,started:row.created});const proposed=await proposeMatch(db,user.userId,now);if(proposed)return response({...proposed,started:row.created});return response({room:await matchPoolBot(db,user.userId,now)||await matchComputer(db,user.userId,now),started:row.created});
 }catch{return response({error:'تعذر البحث عن لاعب'},503)}}
