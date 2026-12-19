import {opponentProfiles} from '../../../lib/profile-matches';
import {accessFor} from '../../../lib/admin-access';
import {ensureProfile} from '../../../lib/community';
import {recordActivity} from '../../../lib/moderation';
import {finishRoom,resultStatement,retryRatings,type ResultRow,type RatingRow} from '../../../lib/results';
import {env} from 'cloudflare:workers';
import {getPlayerUser} from '../../player-auth';
import {name,type Room,state} from '../../../lib/game';
import {exportPgn} from '../../../lib/pgn';
export const dynamic='force-dynamic';
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
export async function GET(request?:Request){
 const user=await getPlayerUser();if(!user)return json({user:null,matches:[]});
 const history=new URL(request?.url||'https://pharchess.com').searchParams.get('history');
 const offset=Number(history);
 if(history!==null&&(!Number.isSafeInteger(offset)||offset<0))return json({},400);
 const params=request?new URL(request.url).searchParams:null,dashboard=params?.has('dashboard')===true;
 try{
  if(!env.DB)throw Error();const db=env.DB.withSession('first-primary');if(params?.has('activity')){await recordActivity(db,user.userId);return json({ok:true})}if(!dashboard)await ensureProfile(db,user.userId,user.fullName||'Player');await recordActivity(db,user.userId);
  const profile=dashboard?null:await db.prepare('SELECT display_name FROM player_profiles WHERE user_id=?').bind(user.userId).first<{display_name:string}>();
  const rows=history!==null&&offset>0?{results:[]}:await db.prepare("SELECT r.id,r.state,r.version,p.color FROM rooms r JOIN player_rooms p ON p.room_id=r.id WHERE p.user_id=?"+(dashboard||history!==null?" AND json_extract(r.state,'$.ended') IS NULL":"")+" ORDER BY CASE WHEN json_extract(r.state,'$.ended') IS NULL THEN 0 ELSE 1 END,CAST(json_extract(r.state,'$.updated') AS INTEGER) DESC LIMIT 100").bind(user.userId).all<{id:string;state:string;version:number;color:'w'|'b'}>();
  const opponents=await opponentProfiles(db,user.userId);
  const invited=await db.prepare("SELECT i.room_id,p.display_name FROM invitations i JOIN player_profiles p ON p.user_id=i.recipient WHERE i.sender=? AND i.status='pending'").bind(user.userId).all<{room_id:string;display_name:string}>();const invitationNames=new Map(invited.results.map(i=>[i.room_id,i.display_name]));
  const historyCards=(rows:ResultRow[])=>{
   return rows.map(r=>{const snapshot=JSON.parse(r.snapshot);const g=state({...snapshot,id:r.room_id,secrets:{w:'archived',b:'archived'},ended:r.result,updated:r.finished,draw:null,rematch:[]},0);return {opponentId:opponents.get(r.room_id)||null,key:r.id,id:r.room_id,round:r.round,white:g.names.w,black:g.names.b,computers:g.computers,result:r.result,color:r.white_user_id===user.userId?'w' as const:'b' as const,updated:r.finished,pgn:exportPgn(g),ratingChange:r.rating_nonce?(r.white_user_id===user.userId?r.white_delta:(r.black_delta??-(r.white_delta||0))):null,category:r.category,ratingStatus:r.rating_nonce?'rated':r.category&&r.white_user_id&&r.black_user_id&&r.white_user_id!==r.black_user_id?'pending':'unrated'}});
  const ratingRows=await db.prepare('SELECT * FROM player_ratings WHERE user_id=?').bind(user.userId).all<RatingRow>();
  const ratings=['bullet','blitz','rapid'].map(category=>{const r=ratingRows.results.find(x=>x.category===category);return {category,rating:r?.rating??1200,games:r?.games??0,wins:r?.wins??0,draws:r?.draws??0,losses:r?.losses??0,provisional:(r?.games??0)<10}});
  }
  const active=[];
  for(const row of rows.results){
   const current=await finishRoom(db,row.id,row),room:Room=JSON.parse(current.state);
   const archived=(dashboard?[]:room.archives||[]).map(a=>resultStatement(db,{...room,...a,archives:[]},current.version,current.state)).filter((s):s is D1PreparedStatement=>!!s);
   if(archived.length)await db.batch(archived);
   const g=state(room,current.version);
   if(!g.result)active.push({incrementMs:room.clock?.incrementMs||0,initialMs:room.clock?.initialMs||0,opponentName:g.names[row.color==='w'?'b':'w']||invitationNames.get(g.id)||'',daily:!!room.clock?.perMove,joined:g.joined,turn:g.turn,opponentId:room.pc?null:opponents.get(g.id)||null,key:g.id+':'+g.round,id:g.id,round:g.round,white:g.names.w,black:g.names.b,computers:g.computers,result:null,updated:room.updated,pgn:dashboard?'':exportPgn(g),color:row.color});
  }
  if(history!==null){
   const page=await db.prepare('SELECT * FROM match_results WHERE white_user_id=? OR black_user_id=? ORDER BY finished DESC,id DESC LIMIT 21 OFFSET ?').bind(user.userId,user.userId,offset).all<ResultRow>();
   return json({user:true,matches:[...active,...historyCards(page.results.slice(0,20))],more:page.results.length>20});
  }
  if(!dashboard)await retryRatings(db,user.userId);
  const counts=await db.prepare(`SELECT
   COALESCE(SUM(CASE WHEN (white_user_id=? AND result LIKE 'white-win%') OR (black_user_id=? AND result LIKE 'black-win%') THEN 1 ELSE 0 END),0) wins,
   COALESCE(SUM(CASE WHEN result NOT LIKE '%-win%' THEN 1 ELSE 0 END),0) draws,
   COALESCE(SUM(CASE WHEN (white_user_id=? AND result LIKE 'black-win%') OR (black_user_id=? AND result LIKE 'white-win%') THEN 1 ELSE 0 END),0) losses
   FROM match_results WHERE white_user_id=? OR black_user_id=?`).bind(user.userId,user.userId,user.userId,user.userId,user.userId,user.userId).first<{wins:number;draws:number;losses:number}>();
  const records=dashboard?{results:[]}:await db.prepare('SELECT * FROM match_results WHERE white_user_id=? OR black_user_id=? ORDER BY finished DESC,id DESC LIMIT 40').bind(user.userId,user.userId).all<ResultRow>();
  const matches=historyCards(records.results);
  const timeControlRows=dashboard?await db.prepare("SELECT state FROM (SELECT r.state FROM rooms r JOIN player_rooms p ON p.room_id=r.id WHERE p.user_id=? ORDER BY CASE WHEN json_extract(r.state,'$.ended') IS NULL THEN 0 ELSE 1 END,CAST(json_extract(r.state,'$.updated') AS INTEGER) DESC LIMIT 100) WHERE json_array_length(json_extract(state,'$.history'))>0 AND CAST(json_extract(state,'$.clock.initialMs') AS INTEGER) BETWEEN 1 AND 86399999 LIMIT 1").bind(user.userId).all<{state:string}>():rows;
  const lastRoom=timeControlRows.results.map(row=>JSON.parse(row.state) as Room).find(room=>room.history.length>0&&room.clock&&room.clock.initialMs>0&&room.clock.initialMs<86400000);
  const lastTimeControl=lastRoom?.clock?{seconds:lastRoom.clock.initialMs/1000,increment:(lastRoom.clock.incrementMs||0)/1000}:null;
  if(dashboard)return json({lastTimeControl,matches:active,stats:counts||{wins:0,draws:0,losses:0},ratings});
  return json({lastTimeControl,user:{provider:user.provider,isAdmin:!!(await accessFor(user)),displayName:profile?.display_name||(user.fullName||'').slice(0,24)},matches:[...active,...matches].sort((a,b)=>Number(!!a.result)-Number(!!b.result)||b.updated-a.updated).slice(0,Math.max(40,active.length)),stats:counts||{wins:0,draws:0,losses:0},ratings});
 }catch{return json({error:'تعذر تحميل الحساب'},503)}
}
export async function POST(request:Request){
 if(request.headers.get('Origin')!==new URL(request.url).origin)return json({error:'طلب غير مسموح'},403);
 const user=await getPlayerUser();if(!user)return json({error:'سجّل الدخول الأول'},401);
 let displayName:string;
 try{const raw=await request.text();if(raw.length>512)return json({error:'الطلب كبير'},413);displayName=name(JSON.parse(raw)?.displayName)}catch(e){return json({error:e instanceof SyntaxError?'الطلب غير صحيح':e instanceof Error?e.message:'الطلب غير صحيح'},400)}
 try{if(!env.DB)throw Error();await env.DB.prepare('INSERT INTO player_profiles(user_id,display_name,created) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET display_name=excluded.display_name').bind(user.userId,displayName,Date.now()).run();return json({user:{displayName,provider:user.provider,isAdmin:!!(await accessFor(user))}})}catch{return json({error:'تعذر حفظ الحساب، حاول مرة تانية'},503)}
}
