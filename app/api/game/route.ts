import {ratingCategory} from '../../../lib/rating';
import {queueGameNotices} from '../../../lib/game-notices';
import {accessRestriction} from '../../../lib/moderation';
import {roomAccess,makeLock,checkPassword,grantCookie,guestToken,guestPlayerId,newGuestToken,guestSessionCookie} from '../../../lib/room-access';
import {spectatorState} from '../../../lib/spectator';
import {disconnectGrace,disconnectApplies} from '../../../lib/presence';
import {limited,blocked,pairEligible} from '../../../lib/community';
import {finishRoom,resultStatement,settleRating} from '../../../lib/results';
import {env} from 'cloudflare:workers';
import {getPlayerUser} from '../../player-auth';
import {allowsPrivateRoomGuests,isGuestPlayer,joined,randomColor,apply,hash,name,state,newClock,timeControl,incrementControl,clockView,result,type Room,type Color} from '../../../lib/game';
export const dynamic='force-dynamic';
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const valid=(id:unknown):id is string=>typeof id==='string'&&/^[a-f0-9]{12}$/.test(id);
function db(){if(!env.DB)throw Error('الخدمة مش جاهزة');return env.DB.withSession('first-primary')}
export async function GET(request:Request){try{const url=new URL(request.url),id=url.searchParams.get('room');if(!valid(id))return json({error:'كود الغرفة غير صحيح'},400);const database=db();let row=await database.prepare('SELECT state, version FROM rooms WHERE id=?').bind(id).first<{state:string;version:number}>();if(!row)return json({error:'الغرفة مش موجودة. راجع الرابط'},404);const original:Room=JSON.parse(row.state),viewer=original.tournamentId?await getPlayerUser():null;const allowed=await roomAccess(database,original,request,viewer,env.SITE_ADMIN_EMAIL)||(!original.tournamentId&&!!original.lock&&await roomAccess(database,original,request,await getPlayerUser(),env.SITE_ADMIN_EMAIL));if(!allowed)return json({error:'الغرفة مقفولة بكلمة سر',locked:true},403);row=await finishRoom(database,id,row);const room:Room=JSON.parse(row.state),now=Date.now();if(room.tournamentId&&room.spectatorDelayMs){const playing=viewer&&await database.prepare('SELECT 1 FROM player_rooms WHERE room_id=? AND user_id=?').bind(id,viewer.userId).first();if(!playing)return json(spectatorState(room,row.version,now))}if(url.searchParams.get('version')===String(row.version)){const clock=clockView(room,now),expired=clock?.running&&clock.remaining[clock.active]<=0;return json({unchanged:true,version:row.version,serverNow:now,clock:expired?{...clock,running:false}:clock,result:expired?result(room,undefined,now):room.ended||undefined})}return json(state(room,row.version,now))}catch{return json({error:'تعذر الاتصال. جرّب تاني'},503)}}
const guestActions=new Set(['identify','heartbeat','move','abort','resign','draw','decline','rematch','cancel-rematch','decline-rematch','series-leave']);
export async function POST(request:Request){
 const url=new URL(request.url);if(request.headers.get('Origin')!==url.origin)return json({error:'طلب غير مسموح'},403);
 let data:Record<string,unknown>;try{const raw=await request.text();if(raw.length>4096)return json({error:'الطلب كبير'},413);data=JSON.parse(raw);if(!data||typeof data!=='object')throw Error()}catch{return json({error:'طلب غير صحيح'},400)}
 const started=Date.now();
 try{
 const account=await getPlayerUser();
 const guestEntry=!account&&(data.action==='join'||data.action==='unlock');
 const cookie=guestEntry||guestActions.has(String(data.action))?guestToken(request):null;
 if(!account&&!cookie&&!guestEntry)return json({error:'سجّل الدخول',code:'AUTH_REQUIRED'},401);
 const database=db();
 const guestId=cookie?await guestPlayerId(cookie):null;
 // Entry attempts are IP-limited even if a visitor discards their cookie.
 const identity=guestEntry?'invite:'+await hash(request.headers.get('CF-Connecting-IP')||'unknown'):account?.userId||guestId!;
 if(await limited(database,'game:'+identity,180))return json({error:'طلبات كتير. استنى دقيقة'},429);
 if(data.action==='create'){const restriction=await accessRestriction(database,account?.userId,'play');if(restriction)return json({error:restriction},403);
  if(account&&await database.prepare("SELECT t.id FROM tournaments t,json_each(t.state,'$.entries') e WHERE json_extract(t.state,'$.status')='running' AND json_extract(e.value,'$.uid')=? AND json_extract(e.value,'$.status')='active' LIMIT 1").bind(account.userId).first())return json({error:'عندك بطولة شغالة. ارجع لصفحة البطولة'},409);
  if(await limited(database,'create:'+identity,10))return json({error:'وصلت لحد إنشاء الغرف. استنى دقيقة'},429);
  const id=crypto.randomUUID().replaceAll('-','').slice(0,12),token=crypto.randomUUID()+crypto.randomUUID();
  const creatorColor:Color=data.color==='b'?'b':data.color==='random'?randomColor():'w';
  const room:Room={id,creatorColor,names:{w:creatorColor==='w'?name(data.name):'',b:creatorColor==='b'?name(data.name):''},secrets:{w:creatorColor==='w'?await hash(token):'',b:creatorColor==='b'?await hash(token):''},lock:await makeLock(data.password),historyTimes:[],history:[],created:Date.now(),updated:Date.now(),ended:null,draw:null,rematch:[],clock:newClock(data.seconds===undefined?0:timeControl(data.seconds),incrementControl(data.increment)),visibility:data.visibility==='public'?'public':'private',round:1,disconnectEnabled:data.presence===true,ratingEnabled:true,rated:false};
  const statements=[database.prepare('INSERT INTO rooms (id,state,version) VALUES (?,?,0)').bind(id,JSON.stringify(room))];
  if(room.disconnectEnabled)statements.push(database.prepare('INSERT INTO room_presence(id,room_id,round,color,seen) VALUES(?,?,?,?,?)').bind(id+':1:'+creatorColor,id,1,creatorColor,room.created));
  if(room.visibility==='public'&&!room.lock)statements.push(database.prepare('INSERT INTO challenges (room_id,seconds,created) VALUES (?,?,?)').bind(id,(room.clock?.initialMs||0)/1000,room.created));
  if(account)statements.push(database.prepare('INSERT INTO player_rooms(id,user_id,room_id,color) VALUES(?,?,?,?)').bind(account.userId+':'+id,account.userId,id,creatorColor));
  if(account)statements.push(database.prepare('INSERT OR IGNORE INTO player_profiles(user_id,display_name,created) VALUES(?,?,?)').bind(account.userId,room.names[creatorColor],room.created));
  await database.batch(statements);const res=json({state:state(room,0),token,color:creatorColor});if(room.lock)res.headers.set('Set-Cookie',await grantCookie(id,room.lock.digest));return res;
 }
 if(!valid(data.room))return json({error:'كود الغرفة غير صحيح'},400);
 let row=await database.prepare('SELECT state, version FROM rooms WHERE id=?').bind(data.room).first<{state:string;version:number}>();if(!row)return json({error:'الغرفة مش موجودة'},404);
 const initialRoom:Room=JSON.parse(row.state),initialVersion=row.version;
 if(guestEntry&&!allowsPrivateRoomGuests(initialRoom))return json({error:'سجّل الدخول',code:'AUTH_REQUIRED'},401);
 if(data.action==='unlock'){
 const locked=initialRoom;if(await limited(database,'unlock:'+identity,8))return json({error:'محاولات كتير. استنى دقيقة'},429);
 if(locked.lock){if(!await checkPassword(locked.lock,data.password))return json({error:'كلمة السر غير صحيحة',locked:true},403);const res=json({ok:true});res.headers.set('Set-Cookie',await grantCookie(locked.id,locked.lock.digest));return res}
 if(locked.tournamentId){const tr=await database.prepare('SELECT state FROM tournaments WHERE id=?').bind(locked.tournamentId).first<{state:string}>();const tour=tr?JSON.parse(tr.state):null;if(tour&&tour.status!=='draft'&&typeof data.password==='string'&&data.password===tour.code){const res=json({ok:true});res.headers.set('Set-Cookie',await grantCookie(tour.id,tour.code));return res}}
 return json({error:'كلمة السر غير صحيحة',locked:true},403);
 }
 if(data.action==='join'&&!await roomAccess(database,initialRoom,request,account,env.SITE_ADMIN_EMAIL))return json({error:'الغرفة مقفولة بكلمة سر',locked:true},403);
 const membershipFor=(id:string)=>database.prepare('SELECT color FROM player_rooms WHERE user_id=? AND room_id=?').bind(id,initialRoom.id).first<{color:Color}>();
 const guestMembership=guestId&&initialRoom.guestMatch?await membershipFor(guestId):null;
 if(!account&&!guestMembership&&data.action!=='join')return json({error:'مش مسموح تلعب باللون ده'},403);
 row=await finishRoom(database,String(data.room),row);
 let room:Room=JSON.parse(row.state),color:Color;
 if(data.action==='join'){const restriction=await accessRestriction(database,account?.userId,'play');if(restriction)return json({error:restriction},403);
  if(account&&await database.prepare('SELECT color FROM player_rooms WHERE user_id=? AND room_id=?').bind(account.userId,room.id).first())return json({error:'أنت بالفعل لاعب في الغرفة'},409);
  if(room.ended)return json({error:room.cancelReason==='acceptance-expired'?'انتهت مهلة قبول التحدي. افتح تحديا جديدا':'الغرفة اتقفلت'},409);
  if(joined(room))return json({error:'الغرفة اكتملت بلاعبين. تقدر تتفرج أو تعمل غرفة جديدة'},409);
  const creatorColor=room.creatorColor||'w',joinColor:Color=creatorColor==='w'?'b':'w';
  const creator=await database.prepare("SELECT user_id FROM player_rooms WHERE room_id=? AND color=?").bind(room.id,creatorColor).first<{user_id:string}>();if(account&&creator&&await blocked(database,account.userId,creator.user_id))return json({error:'اللعب مع اللاعب ده غير متاح'},403);room.rated=!!room.ratingEnabled&&!!account&&!!creator&&creator.user_id!==account.userId&&!!room.clock?.initialMs&&!room.clock?.perMove&&await pairEligible(database,account!.userId,creator!.user_id);
  if(!account&&(!creator||isGuestPlayer(creator.user_id)))return json({error:'سجّل الدخول',code:'AUTH_REQUIRED'},401);
  const entryCookie=account?null:cookie||newGuestToken();
  const member=account?.userId||(entryCookie?guestId||await guestPlayerId(entryCookie):null);
  if(entryCookie)room.guestMatch=true;
  const token=crypto.randomUUID()+crypto.randomUUID();room.disconnectEnabled=!!room.disconnectEnabled&&data.presence===true;room.names[joinColor]=name(data.name);room.secrets[joinColor]=await hash(token);room.updated=Date.now();room.presenceStarted=room.updated;if(room.clock?.perMove)room.clock.since=room.updated;
  const joinedState=JSON.stringify(room);
  const statements=[database.prepare('UPDATE rooms SET state=?,version=version+1 WHERE id=? AND version=?').bind(joinedState,room.id,row.version)];
  if(room.disconnectEnabled)statements.push(database.prepare('INSERT INTO room_presence(id,room_id,round,color,seen) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM rooms WHERE id=? AND version=? AND state=?)').bind(room.id+':'+(room.round||1)+':'+joinColor,room.id,room.round||1,joinColor,room.updated,room.id,row.version+1,joinedState));
  // The player record and challenge removal must commit with the winning join.
  // Match the new state as well as its version, so a competing join cannot claim it.
  if(member)statements.push(database.prepare('INSERT INTO player_rooms(id,user_id,room_id,color) SELECT ?,?,?,? WHERE EXISTS (SELECT 1 FROM rooms WHERE id=? AND version=? AND state=?)').bind(member+':'+room.id,member,room.id,joinColor,room.id,row.version+1,joinedState));
  if(room.visibility==='public')statements.push(database.prepare('DELETE FROM challenges WHERE room_id=? AND EXISTS (SELECT 1 FROM rooms WHERE id=? AND version=? AND state=?)').bind(room.id,room.id,row.version+1,joinedState));
  if(account)statements.push(database.prepare('INSERT OR IGNORE INTO player_profiles(user_id,display_name,created) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM rooms WHERE id=? AND version=? AND state=?)').bind(account.userId,room.names[joinColor],room.updated,room.id,row.version+1,joinedState));
  if(account)statements.push(database.prepare("UPDATE invitations SET status='accepted' WHERE room_id=? AND recipient=? AND status='pending' AND EXISTS(SELECT 1 FROM rooms WHERE id=? AND version=? AND state=?)").bind(room.id,account.userId,room.id,row.version+1,joinedState));
  const updates=await database.batch(statements);
  if(!updates[0].meta.changes)return json({error:'لاعب تاني سبقك. حدّث الصفحة'},409);
  await queueGameNotices(database,room).catch(()=>console.error('Game notice pending'));
  const response=json({state:state(room,row.version+1),token,color:joinColor});
  if(entryCookie&&!cookie)response.headers.set('Set-Cookie',guestSessionCookie(entryCookie));
  return response;
 }
 const accountMembership=account?await membershipFor(account.userId):null;
 const membership=accountMembership||(guestMembership?(row.version===initialVersion?guestMembership:await membershipFor(guestId!)):null);
 const memberId=accountMembership?account!.userId:guestId;
 if(membership)color=membership.color;
 else return json({error:'مش مسموح تلعب باللون ده'},403);
 if(data.action==='series-leave'){
  if(room.tournamentId||!room.ended||data.round!==(room.round||1))return json({ok:true});
  await database.prepare('INSERT INTO room_presence(id,room_id,round,color,seen) VALUES(?,?,?,?,0) ON CONFLICT(id) DO UPDATE SET seen=0').bind(room.id+':'+(room.round||1)+':'+color,room.id,room.round||1,color).run();
  const presence=await database.prepare('SELECT color,seen FROM room_presence WHERE room_id=? AND round=?').bind(room.id,room.round||1).all<{color:Color;seen:number}>();
  if(room.bots?presence.results.some(p=>!room.bots?.[p.color]&&p.seen===0):room.pc?presence.results.some(p=>p.color!==room.pc!.color&&p.seen===0):presence.results.length===2&&presence.results.every(p=>p.seen===0))await database.prepare("UPDATE rooms SET state=json_set(state,'$.series.closed',json('true')),version=version+1 WHERE id=? AND json_extract(state,'$.ended') IS NOT NULL AND COALESCE(json_extract(state,'$.round'),1)=? AND COALESCE(json_extract(state,'$.series.closed'),0)=0").bind(room.id,room.round||1).run();
  return json({ok:true});
 }
 if(data.action==='heartbeat'||data.action==='identify'&&room.tournamentId){
  if(joined(room)&&!room.ended)await database.prepare('INSERT INTO room_presence(id,room_id,round,color,seen) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET seen=MAX(seen,excluded.seen)').bind(room.id+':'+(room.round||1)+':'+color,room.id,room.round||1,color,Math.max(Date.now(),room.created+1)).run();
 }
 if(data.action==='heartbeat'){
  const players=room.disconnectEnabled?(await database.prepare('SELECT color,seen FROM room_presence WHERE room_id=? AND round=?').bind(room.id,room.round||1).all()).results:[];
  return json({players,enabled:disconnectApplies(room)&&players.length===2,started:room.presenceStarted||room.updated,grace:disconnectGrace,serverNow:Date.now(),result:room.ended});
 }
 if(data.action==='identify'){const res=json({color,state:state(room,row.version)});if(room.lock)res.headers.set('Set-Cookie',await grantCookie(room.id,room.lock.digest));return res}
 if(data.action==='rematch'){
  const restriction=await accessRestriction(database,memberId||undefined,'play');if(restriction)return json({error:restriction},403);
  const players=await database.prepare('SELECT user_id FROM player_rooms WHERE room_id=?').bind(room.id).all<{user_id:string}>();
  for(const player of players.results){const blocked=await accessRestriction(database,player.user_id,'play',false);if(blocked)return json({error:'إعادة المباراة غير متاحة حاليا'},403)}
 }
 if(data.version!==row.version)return json({error:'وصلت نقلة جديدة. جرّب تاني',refresh:true},409);
 const previous=room;const botIds=Object.values(room.bots||{}).flatMap(b=>b?[b.id]:[]);if(data.action==='rematch'&&botIds.length){for(const id of botIds){const available=await database.prepare("SELECT 1 FROM bot_players WHERE user_id=? AND enabled=1 AND (room_id IS NULL OR room_id=?) AND NOT EXISTS(SELECT 1 FROM platform_settings WHERE key IN ('bot_pool_enabled','new_games_enabled') AND value='false')").bind(id,room.id).first();if(!available)return json({error:'لاعب الكمبيوتر مش متاح دلوقتي. ابحث عن مباراة جديدة'},409)}}room=apply(room,color,String(data.action),data);if(previous.bots&&data.action==='rematch'){for(const botColor of ['w','b'] as const)if(previous.bots[botColor])room=apply(room,botColor,'rematch',{})}if(room.pc&&data.action==='rematch'){const oldBot=room.pc.color;room=apply(room,oldBot,'rematch',{});if(room.pc)room.pc.color=oldBot==='w'?'b':'w';}
 if((previous.round||1)!==(room.round||1)&&room.rated){const players=await database.prepare('SELECT user_id FROM player_rooms WHERE room_id=?').bind(room.id).all<{user_id:string}>();if(players.results.length===2)room.rated=await pairEligible(database,players.results[0].user_id,players.results[1].user_id)}
 const newRound=(previous.round||1)!==(room.round||1);
 const category=newRound?ratingCategory(room.clock):null;
 if(category&&room.bots){
  for(const bot of Object.values(room.bots)){
   if(!bot)continue;
   const current=await database.prepare('SELECT rating FROM player_ratings WHERE user_id=? AND category=?').bind(bot.id,category).first<{rating:number}>();
   if(current)bot.strength=current.rating;
  }
 }
 const encoded=JSON.stringify(room);
 const botGuard=newRound&&botIds.length?" AND NOT EXISTS(SELECT 1 FROM platform_settings WHERE key IN ('bot_pool_enabled','new_games_enabled') AND value='false')"+botIds.map(()=>" AND EXISTS(SELECT 1 FROM bot_players WHERE user_id=? AND enabled=1 AND (room_id IS NULL OR room_id=?))").join(''):'';
 const statements=[database.prepare('UPDATE rooms SET state=?,version=version+1 WHERE id=? AND version=?'+botGuard).bind(encoded,room.id,row.version,...(botGuard?botIds.flatMap(id=>[id,room.id]):[]))];
 if(newRound)for(const id of botIds)statements.push(database.prepare('UPDATE bot_players SET room_id=?,last_played=? WHERE user_id=? AND EXISTS(SELECT 1 FROM rooms WHERE id=? AND version=? AND state=?)').bind(room.id,Date.now(),id,room.id,row.version+1,encoded));
 const finished=(previous.round||1)!==(room.round||1)?previous:room;const record=resultStatement(database,finished,row.version+1,encoded);if(record)statements.push(record);
 if((previous.round||1)!==(room.round||1))statements.push(database.prepare("UPDATE player_rooms SET color=CASE color WHEN 'w' THEN 'b' ELSE 'w' END WHERE room_id=? AND EXISTS(SELECT 1 FROM rooms WHERE id=? AND version=? AND state=?)").bind(room.id,room.id,row.version+1,encoded));
 const updates=await database.batch(statements);
 if(!updates[0].meta.changes)return json({error:'وصل تحديث جديد. جرّب تاني',refresh:true},409);
 if(record)try{await settleRating(database,finished.id+':'+(finished.round||1))}catch{console.error('Rating update pending retry')}
 if(data.action==='cancel'&&room.visibility==='public')await database.prepare('DELETE FROM challenges WHERE room_id=?').bind(room.id).run();
 await queueGameNotices(database,room).catch(()=>console.error('Game notice pending'));
 if(data.action==='move')console.info(JSON.stringify({event:'move_committed',durationMs:Date.now()-started}));
 return json({state:state(room,row.version+1)});
 }catch(e){
  const message=e instanceof Error?e.message:'حصل خطأ. جرّب تاني';
  if(/D1_ERROR|D1_EXEC_ERROR/i.test(message)){
   console.error(JSON.stringify({event:'game_database_error',action:data.action,overloaded:/overloaded/i.test(message)}));
   return json({error:'تعذر الاتصال. جرّب تاني'},503);
  }
  return json({error:message},400);
 }
}
