import {env} from 'cloudflare:workers';
import {getAdminAccess,can} from '../../../lib/admin-access';
import {response,payload,limited} from '../../../lib/community';
import {createBackup} from '../../../lib/backup';
export const dynamic='force-dynamic';

export async function GET(request:Request){const access=await getAdminAccess();if(!can(access,'backups'))return response({error:'غير مسموح'},403);try{const key=new URL(request.url).searchParams.get('backup');if(key){if(!/^backups\/\d{4}-\d{2}-\d{2}\.json$/.test(key))return response({error:'Invalid backup'},400);const object=await env.BUCKET!.get(key);if(!object)return response({error:'Not found'},404);return new Response(object.body,{headers:{'Content-Type':'application/json','Content-Disposition':'attachment; filename="pharaoh-'+key.slice(8)+'"','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})}
 const backups=await env.BUCKET!.list({prefix:'backups/',limit:1000});
 return response({backups:backups.objects.map(b=>({key:b.key,size:b.size})).sort((a,b)=>b.key.localeCompare(a.key))});}catch{console.error('Admin dashboard unavailable');return response({error:'تعذر تحميل الإدارة'},503)}}
export async function POST(request:Request){const access=await getAdminAccess();if(!can(access,'backups'))return response({error:'غير مسموح'},403);try{const data=await payload(request);if(await limited(env.DB!.withSession('first-primary'),'admin',10))return response({error:'استنى دقيقة'},429);
 if(data.action==='backup')return response({key:await createBackup(env.DB!,env.BUCKET!)});
 return response({error:'طلب غير صحيح'},400);}catch{console.error('Admin action failed');return response({error:'تعذر تنفيذ العملية'},503)}}
