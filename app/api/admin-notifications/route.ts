import {env} from 'cloudflare:workers';
import {getAdminAccess,can} from '../../../lib/admin-access';
import {response,payload,limited} from '../../../lib/community';
import {auditStatement} from '../../../lib/admin-console';
export const dynamic='force-dynamic';
export async function GET(){const access=await getAdminAccess();if(!can(access,'notifications'))return response({error:'Forbidden'},403);const db=env.DB!.withSession('first-primary');const history=await db.prepare("SELECT json_extract(payload,'$.campaign') id,json_extract(payload,'$.title') title,json_extract(payload,'$.body') body,MAX(created) created,COUNT(*) recipients,SUM(sent=1) processed,SUM(sent<>1 AND attempts>=5) failed FROM tournament_notices WHERE id LIKE 'admin:%' GROUP BY json_extract(payload,'$.campaign') ORDER BY created DESC LIMIT 20").all();const devices=await db.prepare('SELECT COUNT(DISTINCT user_id) count FROM push_subscriptions').first();return response({history:history.results,devices})}
export async function POST(request:Request){try{const access=await getAdminAccess();if(!can(access,'notifications'))return response({error:'Forbidden'},403);const d=await payload(request),db=env.DB!.withSession('first-primary');if(await limited(db,'admin-notifications:'+access!.user.userId,5))return response({error:'Too many requests'},429);
const title=String(d.title||'').trim(),body=String(d.body||'').trim(),url=String(d.url||'/?section=friends');if(!title||title.length>80||!body||body.length>240||!/^\/[\w/?=&%.-]*$/.test(url)||url.startsWith('//')||url.length>300||!['all','player','tournament','self'].includes(d.audience)||!/^[-a-z0-9]{36}$/.test(String(d.id)))return response({error:'Invalid message or audience'},400);
let selection='',args:string[]=[];
if(d.audience==='all')selection='SELECT user_id FROM player_profiles';
if(d.audience==='self'){selection='SELECT ? user_id';args=[access!.user.userId]}
if(d.audience==='player'){selection='SELECT user_id FROM social_profiles WHERE public_id=? OR friend_code=?';args=[String(d.target||''),String(d.target||'').toUpperCase()]}
if(d.audience==='tournament'){selection="SELECT json_extract(e.value,'$.uid') user_id FROM tournaments t,json_each(t.state,'$.entries') e WHERE t.id=? AND json_extract(e.value,'$.status') IN ('registered','active')";args=[String(d.target||'')]}
const count=await db.prepare('SELECT COUNT(*) n FROM ('+selection+')').bind(...args).first<{n:number}>();if(!count?.n)return response({error:'No recipients'},400);
const message=JSON.stringify({title,body,url,tag:'admin-'+d.id,campaign:d.id});const results=await db.batch([db.prepare("INSERT OR IGNORE INTO tournament_notices(id,user_id,payload,created) SELECT 'admin:'||?||':'||user_id,user_id,?,? FROM ("+selection+')').bind(d.id,message,Date.now(),...args),auditStatement(db,access!.user.userId,'notification-send',d.id,{title,audience:d.audience,recipients:count.n})]);return response({ok:true,queued:results[0].meta.changes});
}catch{return response({error:'Unable to queue notifications'},400)}}
