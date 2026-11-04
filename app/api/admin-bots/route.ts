import {env} from 'cloudflare:workers';
import {getAdminAccess,can} from '../../../lib/admin-access';
import {payload,response,limited} from '../../../lib/community';
import {ensureBotPool,releaseFinishedBots} from '../../../lib/bot-pool';
import {auditStatement} from '../../../lib/admin-console';
export const dynamic='force-dynamic';
export async function GET(){const access=await getAdminAccess();if(!access||!can(access,'settings'))return response({error:'غير مسموح'},403);try{
 const db=env.DB!.withSession('first-primary');await ensureBotPool(db);await releaseFinishedBots(db);
 const rows=await db.prepare(`SELECT b.user_id,b.strength,b.enabled,b.room_id,b.last_played,p.display_name,s.public_id,r.category,r.rating,r.games FROM bot_players b JOIN player_profiles p ON p.user_id=b.user_id JOIN social_profiles s ON s.user_id=b.user_id JOIN player_ratings r ON r.user_id=b.user_id ORDER BY b.user_id,r.category`).all();
 const settings=await db.prepare("SELECT key,value FROM platform_settings WHERE key IN ('bot_pool_enabled','bot_pool_exhibitions')").all<{key:string;value:string}>(),values=Object.fromEntries(settings.results.map(s=>[s.key,s.value]));
 const maintenance=await db.prepare("SELECT status,finished FROM maintenance_status WHERE id='bot-pool'").first();
 return response({rows:rows.results,enabled:values.bot_pool_enabled!=='false',exhibitions:values.bot_pool_exhibitions===undefined?4:Number(values.bot_pool_exhibitions),maintenance});
 }catch{return response({error:'تعذر تحميل لاعبي الكمبيوتر'},503)}}
export async function POST(request:Request){const access=await getAdminAccess();if(!access||!can(access,'settings'))return response({error:'غير مسموح'},403);try{
 const data=await payload(request),db=env.DB!.withSession('first-primary'),now=Date.now();if(await limited(db,'admin-bots:'+access.user.userId,30))return response({error:'طلبات كتير. استنى دقيقة'},429);await ensureBotPool(db,now);
 if(data.action==='player'&&typeof data.enabled==='boolean'){
  const id=String(data.id),before=await db.prepare('SELECT enabled FROM bot_players WHERE user_id=?').bind(id).first();if(!before)return response({error:'اللاعب مش موجود'},404);
  await db.batch([db.prepare('UPDATE bot_players SET enabled=? WHERE user_id=?').bind(data.enabled?1:0,id),auditStatement(db,access.user.userId,'bot-player',id,{before,enabled:data.enabled})]);return response({ok:true});
 }
 const key=data.action==='enabled'?'bot_pool_enabled':data.action==='exhibitions'?'bot_pool_exhibitions':null;if(!key)throw Error('إجراء غير صحيح');
 if(key==='bot_pool_enabled'&&typeof data.value!=='boolean'||key==='bot_pool_exhibitions'&&(!Number.isInteger(data.value)||Number(data.value)<0||Number(data.value)>12))throw Error('قيمة غير صحيحة');
 const value=String(data.value),before=await db.prepare('SELECT value FROM platform_settings WHERE key=?').bind(key).first();
 await db.batch([db.prepare('INSERT INTO platform_settings(key,value,updated) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated=excluded.updated').bind(key,value,now),auditStatement(db,access.user.userId,'bot-setting',key,{before,value})]);return response({ok:true});
 }catch{return response({error:'تعذر تعديل لاعبي الكمبيوتر'},400)}}
