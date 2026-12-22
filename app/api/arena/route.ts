import {env} from 'cloudflare:workers';
import {getPlayerUser} from '../../player-auth';
import {arena,WEEK,highlights,recoverPicks} from '../../../lib/arena';
import {response,limited} from '../../../lib/community';
import {accessRestriction} from '../../../lib/moderation';
export const dynamic='force-dynamic';
export async function GET(request:Request){
 try{
  const db=env.DB!.withSession('first-primary'),now=Date.now();
  try{await recoverPicks(db,now)}catch{console.warn("Weekly review index unavailable")}
  if(new URL(request.url).searchParams.has('highlights'))return response({items:await highlights(db,now)});
  const user=await getPlayerUser();
  return response(await arena(db,user?.userId||'',now));
 }catch{return response({error:'unavailable'},503)}
}
export async function POST(request:Request){
 if(request.headers.get('Origin')!==new URL(request.url).origin)return response({error:'origin'},403);
 try{
  const user=await getPlayerUser();if(!user)return response({error:'login'},401);
  const db=env.DB!.withSession('first-primary'),uid=user.userId;
  if(await limited(db,'arena:'+uid,10))return response({error:'limit'},429);
  if(await accessRestriction(db,uid,'play',false))return response({error:'restricted'},403);
  const id=await request.text();
  if(!/^[a-f0-9-]{36}$/.test(id))return response({error:'invalid'},400);
  const data=await arena(db,uid,Date.now()),entry=data.entries.find(e=>e.id===id);
  if(data.voted)return response({error:'voted'},409);
  if(!data.canVote||!entry||data.me===entry.pid||data.week+WEEK<=Date.now())return response({error:'ineligible'},403);
  const vote=await db.prepare('INSERT OR IGNORE INTO platform_settings(key,value,updated) VALUES(?,?,?)').bind('arena:vote:'+data.week+':'+data.me,id,Date.now()).run();
  return response({ok:!!vote.meta.changes},vote.meta.changes?200:409);
 }catch{return response({error:'unavailable'},503)}
}
