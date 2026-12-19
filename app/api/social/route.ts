import {expirePendingGames,openVariantRoomSql,roomInviteLifetime} from '../../../lib/pending-games';
import {challengeTime} from '../../../lib/game-notices';
import {notifySocial} from '../../../lib/push';
import {env} from 'cloudflare:workers';
import {getPlayerUser} from '../../player-auth';
import {botPlayerSql} from '../../../lib/bot-identities';
import {ensureProfile,limited,blocked,payload,response} from '../../../lib/community';
import {unreadMessageCount} from '../../../lib/direct-messages';
export const dynamic='force-dynamic';
export async function GET(request?:Request){try{const user=await getPlayerUser();if(!user)return response({user:null});const db=env.DB!.withSession('first-primary');const profile=await ensureProfile(db,user.userId,user.fullName||'Player');
 const query=request?new URL(request.url).searchParams.get('q'):null;
 if(query!==null){const q=query.trim();if(q.length<2)return response({players:[]});if(q.length>64)return response({error:'اكتب اسم أو كود لاعب صحيح'},400);if(await limited(db,'friend-search:'+user.userId,40))return response({error:'طلبات كتير. استنى دقيقة'},429);
 const pattern='%'+q.replace(/[\\%_]/g,c=>'\\'+c)+'%';
 const rows=await db.prepare(`SELECT s.public_id,s.friend_code,s.avatar,s.country,p.display_name name,${botPlayerSql} is_bot,f.status,f.sender=? outgoing FROM social_profiles s JOIN player_profiles p ON p.user_id=s.user_id LEFT JOIN friendships f ON f.id=CASE WHEN s.user_id<? THEN s.user_id||':'||? ELSE ?||':'||s.user_id END WHERE s.user_id<>? AND (p.display_name LIKE ? ESCAPE '\\' OR s.friend_code=? OR s.public_id=?) AND NOT EXISTS(SELECT 1 FROM blocks WHERE (owner=? AND target=s.user_id) OR (target=? AND owner=s.user_id)) ORDER BY CASE WHEN s.friend_code=? OR s.public_id=? THEN 0 WHEN lower(p.display_name)=lower(?) THEN 1 ELSE 2 END,p.display_name,s.public_id LIMIT 20`).bind(user.userId,user.userId,user.userId,user.userId,user.userId,pattern,q.toUpperCase(),q,user.userId,user.userId,q.toUpperCase(),q,q).all();return response({players:rows.results});
 }
 const now=Date.now();
 await db.prepare('UPDATE social_profiles SET seen=? WHERE user_id=? AND seen<?').bind(now,user.userId,now-20000).run();
 const friends=await db.prepare(`SELECT f.id,f.status,f.sender=? outgoing,p.display_name name,s.public_id,s.avatar,s.country,s.seen,
  COALESCE(rb.rating,1200) bullet,COALESCE(rz.rating,1200) blitz,COALESCE(rr.rating,1200) rapid,
  CASE WHEN f.status='accepted' AND s.seen>unixepoch()*1000-65000 THEN (
   SELECT r.id FROM player_rooms pr JOIN rooms r ON r.id=pr.room_id
   LEFT JOIN tournaments tr ON tr.id=json_extract(r.state,'$.tournamentId')
   WHERE pr.user_id=s.user_id AND json_extract(r.state,'$.ended') IS NULL
    AND json_extract(r.state,'$.lock') IS NULL
    AND json_extract(r.state,'$.secrets.w')<>'' AND json_extract(r.state,'$.secrets.b')<>''
    AND (json_extract(r.state,'$.tournamentId') IS NULL OR
      (json_extract(tr.state,'$.visibility')='public' AND json_extract(tr.state,'$.status')<>'draft'))
   ORDER BY pr.rowid DESC LIMIT 1
  ) END playingRoom
  FROM friendships f JOIN social_profiles s ON s.user_id=CASE WHEN f.sender=? THEN f.recipient ELSE f.sender END JOIN player_profiles p ON p.user_id=s.user_id
  LEFT JOIN player_ratings rb ON rb.user_id=s.user_id AND rb.category='bullet'
  LEFT JOIN player_ratings rz ON rz.user_id=s.user_id AND rz.category='blitz'
  LEFT JOIN player_ratings rr ON rr.user_id=s.user_id AND rr.category='rapid'
  WHERE (f.sender=? OR f.recipient=?) AND NOT EXISTS(SELECT 1 FROM blocks WHERE (owner=? AND target=s.user_id) OR (target=? AND owner=s.user_id)) ORDER BY f.created DESC LIMIT 100`).bind(user.userId,user.userId,user.userId,user.userId,user.userId,user.userId).all();
 const invites=await db.prepare(`
  SELECT i.id,i.room_id,p.display_name name,i.created,
   COALESCE(json_extract(r.state,'$.clock.initialMs'),json_extract(v.state,'$.game.clock.initialMs')) initialMs,
   COALESCE(json_extract(r.state,'$.clock.incrementMs'),json_extract(v.state,'$.game.clock.incrementMs'),0) incrementMs,
   json_extract(r.state,'$.creatorColor') creatorColor,
   CASE WHEN v.id IS NOT NULL THEN
    CASE WHEN json_type(v.state,'$.secretKing')='object' THEN 'secret-king' ELSE 'team' END
   END mode
  FROM invitations i JOIN player_profiles p ON p.user_id=i.sender
  LEFT JOIN rooms r ON length(i.room_id)=12 AND r.id=i.room_id
  LEFT JOIN team_rooms v ON length(i.room_id)=32 AND v.id=i.room_id
  WHERE i.recipient=? AND i.status='pending'
   AND (
    (r.id IS NOT NULL AND json_extract(r.state,'$.ended') IS NULL
      AND (json_extract(r.state,'$.secrets.b')='' OR json_extract(r.state,'$.secrets.w')='')
      AND MIN(i.created,CAST(json_extract(r.state,'$.created') AS INTEGER))>
        CASE WHEN CAST(json_extract(r.state,'$.clock.initialMs') AS INTEGER)>=86400000 THEN ? ELSE ? END)
    OR (i.created>? AND EXISTS(SELECT 1 FROM team_rooms r WHERE r.id=v.id AND ${openVariantRoomSql}
      AND NOT EXISTS(SELECT 1 FROM json_each(r.state,'$.seats') WHERE json_extract(value,'$.id')=i.recipient)))
   )
   AND NOT EXISTS(SELECT 1 FROM blocks WHERE (owner=i.sender AND target=i.recipient) OR (owner=i.recipient AND target=i.sender))
  ORDER BY i.created DESC LIMIT 20
 `).bind(user.userId,now-86400000,now-roomInviteLifetime,now-roomInviteLifetime).all();
 const notices=await db.prepare("SELECT n.id,n.type,n.created,p.display_name name FROM social_notifications n JOIN player_profiles p ON p.user_id=n.actor WHERE n.user_id=? AND n.seen=0 AND NOT EXISTS(SELECT 1 FROM blocks WHERE (owner=n.user_id AND target=n.actor) OR (owner=n.actor AND target=n.user_id)) ORDER BY n.created DESC LIMIT 30").bind(user.userId).all();
 const blockedUsers=await db.prepare('SELECT s.public_id,p.display_name name FROM blocks b JOIN social_profiles s ON s.user_id=b.target JOIN player_profiles p ON p.user_id=b.target WHERE b.owner=?').bind(user.userId).all();
 return response({user:profile,friends:friends.results.map(f=>({...f,online:Number(f.seen)>Date.now()-65000,lastSeen:Number(f.seen)||null,seen:undefined})),invites:invites.results,notices:notices.results,blocks:blockedUsers.results,unreadMessages:await unreadMessageCount(db,user.userId).catch(()=>0)});}catch{return response({error:'تعذر تحميل الأصدقاء'},503)}}
export async function POST(request:Request){try{
 const data=await payload(request),user=await getPlayerUser();if(!user)return response({error:'سجّل الدخول الأول'},401);const db=env.DB!.withSession('first-primary');if(await limited(db,'social:'+user.userId,20))return response({error:'طلبات كتير. استنى دقيقة'},429);
 const profile=await ensureProfile(db,user.userId,user.fullName||'Player');
 if(data.action==='read-notices'){if(!Array.isArray(data.ids)||data.ids.length>30)return response({error:'طلب غير صحيح'},400);await db.batch(data.ids.map((id:unknown)=>db.prepare('UPDATE social_notifications SET seen=1 WHERE id=? AND user_id=?').bind(String(id),user.userId)));return response({ok:true})}
 if(data.action==='dismiss'){await db.prepare("UPDATE invitations SET status='dismissed' WHERE id=? AND recipient=?").bind(String(data.id),user.userId).run();return response({ok:true})}
 if(data.action==='report'){
 const room=String(data.room),reason=String(data.reason||'').trim();if(!['abuse','cheating','other'].includes(reason))return response({error:'اختار سبب البلاغ'},400);
 const member=await db.prepare("SELECT COALESCE(json_extract(r.state,'$.round'),1) round FROM player_rooms p JOIN rooms r ON r.id=p.room_id WHERE p.user_id=? AND p.room_id=?").bind(user.userId,room).first<{round:number}>();if(!member)return response({error:'البلاغ متاح للاعبي المباراة'},403);
 await db.prepare('INSERT OR IGNORE INTO reports(id,reporter,room_id,round,reason,created) VALUES(?,?,?,?,?,?)').bind(user.userId+':'+room+':'+member.round,user.userId,room,member.round,reason,Date.now()).run();return response({ok:true});
 }
 const code=data.action==='invite' && typeof data.code==='string' ? data.code.trim().toUpperCase() : null;
 if(code!==null&&!/^[A-HJ-NP-Z2-9]{6}$/.test(code))return response({error:'كود اللاعب غير صحيح'},400);
 const lookup=code===null
  ? db.prepare(`SELECT s.user_id,${botPlayerSql} is_bot FROM social_profiles s WHERE s.public_id=? OR s.friend_code=?`).bind(String(data.target).trim(),String(data.target).trim().toUpperCase())
  : db.prepare(`SELECT s.user_id,${botPlayerSql} is_bot FROM social_profiles s WHERE s.friend_code=?`).bind(code);
 const target=await lookup.first<{user_id:string;is_bot:number}>();
 if(!target||target.user_id===user.userId)return response({error:'كود اللاعب غير صحيح'},400);
 if(target.is_bot&&(data.action==='request'||data.action==='accept'))return response({error:'التواصل غير متاح'},403);
 const other=target.user_id,id=[user.userId,other].sort().join(':');
 if(data.action==='unblock'){await db.prepare('DELETE FROM blocks WHERE owner=? AND target=?').bind(user.userId,other).run();return response({ok:true})}
 if(data.action==='block'){await db.batch([db.prepare('INSERT OR IGNORE INTO blocks(id,owner,target,created) VALUES(?,?,?,?)').bind(user.userId+':'+other,user.userId,other,Date.now()),db.prepare('DELETE FROM friendships WHERE id=?').bind(id),db.prepare("UPDATE invitations SET status='dismissed' WHERE (sender=? AND recipient=?) OR (sender=? AND recipient=?)").bind(user.userId,other,other,user.userId)]);return response({ok:true})}
 if(await blocked(db,user.userId,other))return response({error:'التواصل مع اللاعب ده غير متاح'},403);
 if(data.action==='request'){const inserted=await db.prepare('INSERT OR IGNORE INTO friendships(id,sender,recipient,status,created) VALUES(?,?,?,\'pending\',?)').bind(id,user.userId,other,Date.now()).run();if(inserted.meta.changes)await notifySocial(db,other,env,{title:'PharChess · '+profile!.display_name,body:profile!.display_name+' أرسل لك طلب صداقة',url:'/?section=friends',tag:'friend-'+id},user.userId).catch(()=>console.error('Push dispatch failed'));}
 else if(data.action==='accept'){
 const changes=await db.batch([db.prepare("INSERT OR IGNORE INTO social_notifications(id,user_id,actor,type,created) SELECT 'accepted:'||id||':'||created,sender,recipient,'friend-accepted',? FROM friendships WHERE id=? AND recipient=? AND status='pending'").bind(Date.now(),id,user.userId),db.prepare("UPDATE friendships SET status='accepted' WHERE id=? AND recipient=? AND status='pending'").bind(id,user.userId)]);
 if(changes[1].meta.changes)await notifySocial(db,other,env,{title:'PharChess · '+profile!.display_name,body:profile!.display_name+' قبل طلب صداقتك',url:'/?section=friends',tag:'friend-accepted'},user.userId).catch(()=>console.error('Push dispatch failed'));
 }
 else if(data.action==='remove')await db.prepare('DELETE FROM friendships WHERE id=? AND (sender=? OR recipient=?)').bind(id,user.userId,user.userId).run();
 else if(data.action==='invite'){
  const room=typeof data.room==='string'?data.room:'';
  const variant=/^[a-f0-9]{32}$/.test(room);
  if(!variant&&!/^[a-f0-9]{12}$/.test(room))return response({error:'رابط الغرفة غير صحيح'},400);
  if(code===null){
   const friend=await db.prepare("SELECT 1 FROM friendships WHERE id=? AND status='accepted'").bind(id).first();
   if(!friend)return response({error:'أضف اللاعب للأصدقاء الأول'},403);
  }
  if(!variant)await expirePendingGames(db,Date.now(),room);
  const now=Date.now();
  const ownership=variant
   ? db.prepare(`SELECT json_extract(r.state,'$.game.clock.initialMs') initialMs,json_extract(r.state,'$.game.clock.incrementMs') incrementMs,
      CASE WHEN json_type(r.state,'$.secretKing')='object' THEN 'secret-king' ELSE 'team' END mode
     FROM team_rooms r WHERE r.id=? AND json_extract(r.state,'$.host')=? AND ${openVariantRoomSql}
      AND NOT EXISTS(SELECT 1 FROM json_each(r.state,'$.seats') WHERE json_extract(value,'$.id')=?)`)
      .bind(room,user.userId,other)
   : db.prepare(`SELECT json_extract(r.state,'$.clock.initialMs') initialMs,json_extract(r.state,'$.clock.incrementMs') incrementMs,NULL mode
     FROM rooms r JOIN player_rooms p ON p.room_id=r.id
     WHERE r.id=? AND p.user_id=? AND p.color=COALESCE(json_extract(r.state,'$.creatorColor'),'w')
      AND json_extract(r.state,'$.ended') IS NULL AND (json_extract(r.state,'$.secrets.b')='' OR json_extract(r.state,'$.secrets.w')='')`)
      .bind(room,user.userId);
  const owned=await ownership.first<{initialMs:number|null;incrementMs:number|null;mode:'secret-king'|'team'|null}>();
  if(!owned)return response({error:'افتح غرفة فيها مكان متاح الأول'},400);
  const inserted=await db.prepare(`INSERT INTO invitations(id,sender,recipient,room_id,created) VALUES(?,?,?,?,?)
   ON CONFLICT(id) DO UPDATE SET created=excluded.created,status='pending'
   WHERE length(excluded.room_id)=32 AND invitations.created<=?`)
   .bind(room+':'+other,user.userId,other,room,now,now-roomInviteLifetime).run();
  if(inserted.meta.changes){
   const mode=owned.mode==='secret-king'?'الملك السري · ':owned.mode==='team'?'فاهمني؟ · ':'';
   await notifySocial(db,other,env,{title:'PharChess · '+profile!.display_name,
    body:profile!.display_name+' يتحداك في ماتش '+mode+challengeTime(owned.initialMs||0,owned.incrementMs||0),
    url:'/?section=friends',tag:'challenge-'+room},user.userId).catch(()=>console.error('Push dispatch failed'));
  }
 }else return response({error:'طلب غير صحيح'},400);
 return response({ok:true});
 }catch{return response({error:'تعذر تنفيذ الطلب'},400)}}
