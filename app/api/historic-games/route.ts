import {env} from 'cloudflare:workers';
import {getAdminAccess,can} from '../../../lib/admin-access';
import {response,limited} from '../../../lib/community';
import {historicKey,readHistoric,validateHistoric,historicIdentity} from '../../../lib/historic-games';
import {auditStatement} from '../../../lib/admin-console';
export const dynamic='force-dynamic';
export async function GET(){try{const db=env.DB!.withSession('first-primary'),access=await getAdminAccess();const row=await db.prepare('SELECT value FROM platform_settings WHERE key=?').bind(historicKey).first<{value:string}>();return response({...readHistoric(row?.value),manager:can(access,'historic_games')})}catch{return response({error:'تعذر تحميل المباريات التاريخية'},503)}}
export async function POST(request:Request){try{
 const access=await getAdminAccess();if(!can(access,'historic_games'))return response({error:'الصلاحية غير متاحة لحسابك'},403);if(request.headers.get('Origin')!==new URL(request.url).origin)return response({error:'طلب غير مسموح'},403);
 const raw=await request.text();if(raw.length>60000)return response({error:'الطلب كبير'},413);const data=JSON.parse(raw),db=env.DB!.withSession('first-primary');if(await limited(db,'historic-games:'+access!.user.userId,20))return response({error:'استنى دقيقة'},429);
 const row=await db.prepare('SELECT value FROM platform_settings WHERE key=?').bind(historicKey).first<{value:string}>(),current=readHistoric(row?.value);
 if(data.revision!==current.revision)return response({error:'القائمة اتغيرت. حدّث الصفحة وحاول تاني'},409);
 let target='';
 if(data.action==='add'){if(current.games.length>=1000)throw Error('وصلت للحد الأقصى: ١٠٠٠ مباراة');const next=validateHistoric(data);if(current.games.some(g=>historicIdentity(g.pgn)===historicIdentity(next.pgn)))throw Error('المباراة موجودة بالفعل');current.games.push(next);target=next.id}
 else if(data.action==='delete'){const game=current.games.find(g=>g.id===data.id);if(!game)return response({error:'المباراة غير موجودة'},404);if(data.confirmTitle!==game.title.ar)throw Error('تأكيد الحذف غير صحيح');current.games=current.games.filter(g=>g.id!==data.id);target=game.id}
 else throw Error('الإجراء غير معروف');
 current.revision=crypto.randomUUID();const value=JSON.stringify(current);if(value.length>900000)throw Error('قائمة المباريات وصلت للحد المسموح');
 const written=await db.prepare('INSERT INTO platform_settings(key,value,updated) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated=excluded.updated WHERE platform_settings.value=?').bind(historicKey,value,Date.now(),row?.value||'').run();if(!written.meta.changes)return response({error:'القائمة اتغيرت. حدّث الصفحة وحاول تاني'},409);
 await auditStatement(db,access!.user.userId,'historic-'+data.action,target,{}).run();return response({...current,manager:true});
 }catch(error){return response({error:error instanceof Error?error.message:'تعذر حفظ المباريات التاريخية'},400)}}
