import {env} from 'cloudflare:workers';
import {getPlayerUser} from '../../player-auth';
import {response,limited} from '../../../lib/community';
import {refreshGrades,addMissesToSavedReview,assembleReview,defaultReviewSettings,maxReviewDepth,parseReviewGame,reviewDay,reviewDepths,reviewEngines,reviewRatings,reviewVersion,type PositionReview} from '../../../lib/game-review';
import {reviewLeaseMs} from '../../../lib/benefits';
export const dynamic='force-dynamic';
const leaseMs=reviewLeaseMs;
type ReviewRow={id:string;user_id:string;game_key:string;day:string;created:number;lease:string;result:string|null};
export async function GET(request?:Request){
 if(request&&new URL(request.url).searchParams.get('offer')==='1')return response({daily:null});
 try{
  const user=await getPlayerUser();
  if(!user)return response({error:'سجّل الدخول عشان تحلل المباراة'},401);
  return response({unlimited:true});
 }catch{return response({error:'تعذر تحليل المباراة'},503)}
}
export async function POST(request:Request){
 if(request.headers.get('Origin')!==new URL(request.url).origin)return response({error:'طلب غير مسموح'},403);
 const user=await getPlayerUser();if(!user)return response({error:'سجّل الدخول عشان تحلل المباراة'},401);
 try{
  const text=await request.text();if(text.length>500000)return response({error:'الطلب كبير'},413);const data=JSON.parse(text);const db=env.DB!.withSession('first-primary'),now=Date.now(),uid=user.userId;
  if(await limited(db,'game-review:'+uid,40))return response({error:'طلبات كتير. استنى دقيقة'},429);
  if(data.action==='renew'){
   const renewed=await db.prepare('UPDATE game_reviews SET created=? WHERE id=? AND user_id=? AND lease=? AND result IS NULL AND created>?').bind(now,String(data.id),uid,String(data.lease),now-leaseMs).run();
   return response({ok:!!renewed.meta.changes});
  }
  if(data.action==='release'){
   await db.prepare('DELETE FROM game_reviews WHERE id=? AND user_id=? AND lease=? AND result IS NULL').bind(String(data.id),uid,String(data.lease)).run();return response({ok:true});
  }
  if(typeof data.pgn!=='string'||data.pgn.length>60000)throw Error('ملف المباراة غير صالح');const game=parseReviewGame(data.pgn);
  if(!['1-0','0-1','1/2-1/2'].includes(game.headers.Result))throw Error('التحليل متاح للمباريات المنتهية فقط');
  const ratings=reviewRatings(game.headers);
  const {mode,depth}:{mode?:unknown;depth?:unknown}=data.settings===undefined?defaultReviewSettings:(data.settings??{});
  if((mode!=='full'&&mode!=='quick')||!reviewDepths.some(value=>value===depth))throw Error('إعدادات التحليل غير صالحة');
  // Keep existing results addressable for the original Full/maximum search.
  const settings=mode==='full'&&depth===maxReviewDepth?undefined:{mode,depth};
  const canonical=JSON.stringify({initial:game.initial,moves:game.moves.map(m=>m.from+m.to+(m.promotion||'')),headers:Object.entries(game.headers).filter(([name])=>name!=='PharChessTermination').sort(([a],[b])=>a.localeCompare(b)),version:reviewVersion,settings});
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical)),key=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join(''),id=uid+':'+key;
  const row=await db.prepare('SELECT * FROM game_reviews WHERE id=? AND user_id=?').bind(id,uid).first<ReviewRow>();
  async function fromSaved(result:string){
   const review=refreshGrades(addMissesToSavedReview(JSON.parse(result),ratings),game);
   if(review.moves.some(m=>m.grade==='brilliant')){
    try{const {nominate}=await import('../../../lib/arena');await nominate(db,uid,game.moves,review,now)}catch{console.warn('Arena nomination unavailable')}
   }
   return review;
  }
  if(data.action==='lookup')return response({review:row?.result?await fromSaved(row.result):null});
  if(data.action==='start'){
   if(row?.result)return response({review:await fromSaved(row.result)});
   if(row&&row.created>now-leaseMs)return response({error:'تحليل نفس المباراة شغال بالفعل. استنى لما يخلص'},409);
   if(row)await db.prepare('DELETE FROM game_reviews WHERE id=? AND user_id=? AND result IS NULL AND created<=?').bind(id,uid,now-leaseMs).run();
   const lease=crypto.randomUUID();
   const claimed=await db.prepare(
    "INSERT INTO game_reviews(id,user_id,game_key,day,source,created,lease) VALUES (?,?,?,?,'unlimited',?,?) ON CONFLICT(id) DO NOTHING RETURNING id"
   ).bind(id,uid,key,reviewDay(now),now,lease).first<{id:string}>();
   if(!claimed){
    const existing=await db.prepare('SELECT result FROM game_reviews WHERE id=? AND user_id=?').bind(id,uid).first<{result:string|null}>();
    if(existing?.result)return response({review:await fromSaved(existing.result)});
    return response({error:'تحليل نفس المباراة شغال بالفعل. استنى لما يخلص'},409);
   }
   return response({id,lease});
  }
  if(data.action==='complete'){
   if(row?.result)return response({review:await fromSaved(row.result)});
   if(!row||row.lease!==data.lease||row.created<=now-leaseMs)throw Error('جلسة التحليل انتهت. حاول تاني');
   const supplied=data.review;if(!supplied||supplied.version!==reviewVersion||!Array.isArray(supplied.moves)||supplied.moves.length!==game.moves.length)throw Error('التحليل غير مكتمل');
   const rawPositions=[supplied.initial,...supplied.moves.map((m:{after:PositionReview})=>m.after)];
   const positions:PositionReview[]=rawPositions.map((p:PositionReview)=>{if(!p||!Number.isFinite(p.score)||Math.abs(p.score)>100000||!Number.isInteger(p.depth)||p.depth<0||p.depth>100||p.mate!==null&&(!Number.isInteger(p.mate)||Math.abs(p.mate)>1000)||p.best!==null&&(typeof p.best!=='string'||! /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(p.best))||p.alternativeScore!==undefined&&(!Number.isFinite(p.alternativeScore)||Math.abs(p.alternativeScore)>100000)||!Array.isArray(p.pv)||p.pv.length>12||p.pv.some((s:unknown)=>typeof s!=='string'||! /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(s)))throw Error('بيانات المحرك غير صالحة');return {score:p.score,mate:p.mate,depth:p.depth,best:p.best,pv:p.pv,alternativeScore:p.alternativeScore}});
   if(positions.some((p,i)=>p.depth<Number(depth)&&(i<game.moves.length||p.best!==null||!['mate','stalemate'].includes(game.outcome?.reason||''))))throw Error('التحليل غير مكتمل');
   const review=assembleReview(game.moves,positions,ratings);
   review.engine=reviewEngines[mode];
   const written=await db.prepare('UPDATE game_reviews SET result=? WHERE id=? AND user_id=? AND lease=? AND result IS NULL AND created>?').bind(JSON.stringify(review),id,uid,data.lease,now-leaseMs).run();if(!written.meta.changes)return response({error:'جلسة التحليل اتغيرت. حاول تاني'},409);
   if(review.moves.some(m=>m.grade==='brilliant')){
    try{const {nominate}=await import('../../../lib/arena');await nominate(db,uid,game.moves,review,now)}catch{console.warn('Arena nomination unavailable')}
   }
   return response({review});
  }
  throw Error('الإجراء غير معروف');
 }catch(error){return response({error:error instanceof Error?error.message:'تعذر تحليل المباراة'},400)}
}
