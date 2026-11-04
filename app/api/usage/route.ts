import {env} from 'cloudflare:workers';
import {getPlayerUser} from '../../player-auth';
import {response,limited} from '../../../lib/community';
import {recordUsage,usageDigest,markUsageStarted,usageKinds,type UsageKind} from '../../../lib/usage';
import {roomAccess} from '../../../lib/room-access';
import {historicKey,readHistoric} from '../../../lib/historic-games';
import type {Room} from '../../../lib/game';
export const dynamic='force-dynamic';
export async function POST(request:Request){
 if(request.headers.get('Origin')!==new URL(request.url).origin)return response({error:'طلب غير مسموح'},403);
 try{
 const raw=await request.text();if(raw.length>1500)return response({error:'الطلب كبير'},413);let data;try{data=JSON.parse(raw)}catch{return response({error:'طلب غير صحيح'},400)}if(!data||typeof data!=='object'||Array.isArray(data))return response({error:'طلب غير صحيح'},400);
 if(!usageKinds.includes(data.kind))return response({error:'طلب غير صحيح'},400);
 const db=env.DB!.withSession('first-primary'),user=await getPlayerUser();
 const cookie=/(?:^|;\s*)pharchess_usage=([a-f0-9]{32})(?:;|$)/.exec(request.headers.get('cookie')||'')?.[1],guest=cookie||crypto.randomUUID().replaceAll('-','');
 const visitor=await usageDigest(user?'member:'+user.userId:'guest:'+guest);
 if(await limited(db,'usage:'+visitor,100)||await limited(db,'usage:global',3000))return response({error:'استنى دقيقة'},429);
 const kind=data.kind as UsageKind;let target='',mode='';
 if(kind==='live_view'){
 const id=String(data.target||'');if(!/^[a-f0-9]{12}$/.test(id))return response({error:'مباراة غير صالحة'},400);
 const row=await db.prepare('SELECT state FROM rooms WHERE id=?').bind(id).first<{state:string}>();if(!row)return response({error:'المباراة مش موجودة'},404);const room=JSON.parse(row.state) as Room;
 if(!await roomAccess(db,room,request,user,env.SITE_ADMIN_EMAIL))return response({error:'غير مسموح'},403);
 if(user&&await db.prepare('SELECT 1 FROM player_rooms WHERE room_id=? AND user_id=?').bind(id,user.userId).first())return response({ok:true,counted:false});
 if(!room.secrets.w||!room.secrets.b)return response({ok:true,counted:false});target=id+':'+(room.round||1);
 }else if(kind==='historic_view'){
 const id=String(data.target||'');if(!/^historic-\d{2}$|^[a-f0-9]{16}$/.test(id))return response({error:'مباراة غير صالحة'},400);
 const row=await db.prepare('SELECT value FROM platform_settings WHERE key=?').bind(historicKey).first<{value:string}>();if(!readHistoric(row?.value).games.some(g=>g.id===id))return response({error:'المباراة مش موجودة'},404);target=id;
 }else if(kind==='custom_start'){
 if(!['local','computer'].includes(data.mode)||typeof data.session!=='string'||! /^[a-f0-9-]{36}$/.test(data.session))return response({error:'طلب غير صحيح'},400);mode=data.mode;
 }
 const counted=await recordUsage(db,{kind,target,mode,uid:user?.userId||null,visitor,session:data.session});await markUsageStarted(db);
 const result=response({ok:true,counted});if(!cookie&&!user)result.headers.set('Set-Cookie',`pharchess_usage=${guest}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax`);return result;
 }catch{return response({error:'تعذر تسجيل الاستخدام'},503)}
}
