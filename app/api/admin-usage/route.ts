import {env} from 'cloudflare:workers';
import {getAdminAccess,can} from '../../../lib/admin-access';
import {response} from '../../../lib/community';
import {usageReport,usageRange} from '../../../lib/usage';
import {reviewDay} from '../../../lib/game-review';
import {historicKey,readHistoric} from '../../../lib/historic-games';
export const dynamic='force-dynamic';
export async function GET(request:Request){
 const access=await getAdminAccess();if(!can(access,'overview'))return response({error:'الصلاحية غير متاحة لحسابك'},403);
 try{const url=new URL(request.url),now=Date.now(),from=url.searchParams.get('from')||reviewDay(now-6*86400000),to=url.searchParams.get('to')||reviewDay(now);try{usageRange(from,to,now)}catch(error){return response({error:(error as Error).message},400)}
 const db=env.DB!.withSession('first-primary'),report=await usageReport(db,from,to,Number(url.searchParams.get('page'))||1,url.searchParams.get('q')||'',now);
 const row=await db.prepare('SELECT value FROM platform_settings WHERE key=?').bind(historicKey).first<{value:string}>(),games=readHistoric(row?.value).games;
 const roomIds=report.views.filter(v=>v.kind==='live_view').map(v=>String(v.target).split(':')[0]);
 const rooms=await db.prepare('SELECT id,state FROM rooms WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(roomIds)).all<{id:string;state:string}>();
 const names=new Map(rooms.results.map(r=>[r.id,JSON.parse(r.state).names]));
 const views=report.views.map(v=>{if(v.kind==='historic_view')return {...v,title:games.find(g=>g.id===v.target)?.title||null};const g=names.get(String(v.target).split(':')[0]);return {...v,white:g?.w||'',black:g?.b||''}});
 return response({...report,views});
 }catch{return response({error:'تعذر تحميل إحصائيات الاستخدام'},503)}
}
