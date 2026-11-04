import {env} from 'cloudflare:workers';
import {getPlayerUser} from '../../player-auth';
import {response,limited,type Database} from '../../../lib/community';
import {assembleReview,parseReviewGame,reviewDay,reviewReset,reviewVersion,type PositionReview} from '../../../lib/game-review';
import {benefits,reviewLeaseMs} from '../../../lib/benefits';
export const dynamic='force-dynamic';
const leaseMs=reviewLeaseMs;
type ReviewRow={id:string;user_id:string;game_key:string;day:string;created:number;lease:string;result:string|null};
async function quota(db:Database,uid:string,now:number){const value=await benefits(db,uid,now),dailyLimit=value.tier.daily;const row=await db.prepare("SELECT COUNT(*) n FROM game_reviews WHERE user_id=? AND day=? AND source='daily' AND (result IS NOT NULL OR created>?)").bind(uid,reviewDay(now),now-leaseMs).first<{n:number}>();const dailyRemaining=Math.max(0,dailyLimit-(row?.n||0));return {limit:dailyLimit,remaining:dailyRemaining+value.bonus,dailyRemaining,bonus:value.bonus,tier:value.tier.name,resetsAt:reviewReset(now),timezone:'Europe/Brussels'}}
export async function GET(){const user=await getPlayerUser();if(!user)return response({error:'سجّل الدخول عشان تحلل المباراة'},401);try{return response(await quota(env.DB!.withSession('first-primary'),user.userId,Date.now()))}catch{return response({error:'تعذر تحميل رصيد التحليل'},503)}}
export async function POST(request:Request){
 if(request.headers.get('Origin')!==new URL(request.url).origin)return response({error:'طلب غير مسموح'},403);
 const user=await getPlayerUser();if(!user)return response({error:'سجّل الدخول عشان تحلل المباراة'},401);
 try{
  const text=await request.text();if(text.length>500000)return response({error:'الطلب كبير'},413);const data=JSON.parse(text);const db=env.DB!.withSession('first-primary'),now=Date.now(),uid=user.userId;
  if(await limited(db,'game-review:'+uid,40))return response({error:'طلبات كتير. استنى دقيقة'},429);
  if(data.action==='release'){
   await db.prepare('DELETE FROM game_reviews WHERE id=? AND user_id=? AND lease=? AND result IS NULL').bind(String(data.id),uid,String(data.lease)).run();return response(await quota(db,uid,now));
  }
  if(typeof data.pgn!=='string'||data.pgn.length>60000)throw Error('ملف المباراة غير صالح');const game=parseReviewGame(data.pgn);
  if(!['1-0','0-1','1/2-1/2'].includes(game.headers.Result))throw Error('التحليل متاح للمباريات المنتهية فقط');
  const canonical=JSON.stringify({initial:game.initial,moves:game.moves.map(m=>m.from+m.to+(m.promotion||'')),headers:Object.entries(game.headers).sort(([a],[b])=>a.localeCompare(b)),version:reviewVersion});
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical)),key=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join(''),id=uid+':'+key;
  let row=await db.prepare('SELECT * FROM game_reviews WHERE id=? AND user_id=?').bind(id,uid).first<ReviewRow>();
  if(data.action==='lookup')return response({...(await quota(db,uid,now)),review:row?.result?JSON.parse(row.result):null});
  if(data.action==='start'){
   if(row?.result)return response({...(await quota(db,uid,now)),review:JSON.parse(row.result)});
   if(row&&row.created>now-leaseMs)return response({error:'تحليل نفس المباراة شغال بالفعل. استنى لما يخلص'},409);
   if(row)await db.prepare('DELETE FROM game_reviews WHERE id=? AND user_id=? AND result IS NULL AND created<=?').bind(id,uid,now-leaseMs).run();
   const lease=crypto.randomUUID();
   // One conditional INSERT makes the quota atomic across tabs and devices.
   const value=await benefits(db,uid,now),dailyLimit=value.tier.daily;
   let claimed=await db.prepare("INSERT INTO game_reviews(id,user_id,game_key,day,source,created,lease) SELECT ?,?,?,?,'daily',?,? WHERE (SELECT COUNT(*) FROM game_reviews WHERE user_id=? AND day=? AND source='daily' AND (result IS NOT NULL OR created>?))<? ON CONFLICT(id) DO NOTHING RETURNING id").bind(id,uid,key,reviewDay(now),now,lease,uid,reviewDay(now),now-leaseMs,dailyLimit).first<{id:string}>();
   if(!claimed)for(const grant of value.grants.filter(g=>g.kind==='analysis'&&!g.revoked&&(!g.expires||g.expires>now))){
    // Reservations and completed analyses both count. Expired/failed leases free the credit.
    const manual=!grant.id.endsWith(':analysis');
    claimed=await db.prepare("INSERT INTO game_reviews(id,user_id,game_key,day,source,created,lease) SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM game_reviews WHERE user_id=? AND source=? AND (result IS NOT NULL OR created>?))<? AND NOT EXISTS(SELECT 1 FROM benefit_grants WHERE id=? AND user_id=? AND revoked=1) AND (?=0 OR EXISTS(SELECT 1 FROM benefit_grants WHERE id=? AND user_id=? AND revoked=0 AND (expires=0 OR expires>?))) ON CONFLICT(id) DO NOTHING RETURNING id").bind(id,uid,key,reviewDay(now),'grant:'+grant.id,now,lease,uid,'grant:'+grant.id,now-leaseMs,grant.amount,grant.id,uid,manual?1:0,grant.id,uid,now).first<{id:string}>();if(claimed)break;
   }
   if(!claimed)return response({error:'رصيد التحليل خلص. تقدر تفتح تحليلاتك المحفوظة.',...(await quota(db,uid,now))},429);
   return response({id,lease,...await quota(db,uid,now)});
  }
  if(data.action==='complete'){
   if(row?.result)return response({review:JSON.parse(row.result),...await quota(db,uid,now)});
   if(!row||row.lease!==data.lease||row.created<=now-leaseMs)throw Error('جلسة التحليل انتهت. حاول تاني');
   const supplied=data.review;if(!supplied||supplied.version!==reviewVersion||!Array.isArray(supplied.moves)||supplied.moves.length!==game.moves.length)throw Error('التحليل غير مكتمل');
   const rawPositions=[supplied.initial,...supplied.moves.map((m:{after:PositionReview})=>m.after)];
   const positions:PositionReview[]=rawPositions.map((p,i)=>{if(!p||!Number.isFinite(p.score)||Math.abs(p.score)>100000||!Number.isInteger(p.depth)||p.depth<0||p.depth>100||p.mate!==null&&(!Number.isInteger(p.mate)||Math.abs(p.mate)>1000)||p.best!==null&&(typeof p.best!=='string'||! /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(p.best))||!Array.isArray(p.pv)||p.pv.length>12||p.pv.some((s:unknown)=>typeof s!=='string'||! /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(s)))throw Error('بيانات المحرك غير صالحة');return {score:p.score,mate:p.mate,depth:p.depth,best:p.best,pv:p.pv}});
   const review=assembleReview(game.moves,positions);
   const written=await db.prepare('UPDATE game_reviews SET result=? WHERE id=? AND user_id=? AND lease=? AND result IS NULL AND created>?').bind(JSON.stringify(review),id,uid,data.lease,now-leaseMs).run();if(!written.meta.changes)return response({error:'جلسة التحليل اتغيرت. حاول تاني'},409);
   return response({review,...await quota(db,uid,now)});
  }
  throw Error('الإجراء غير معروف');
 }catch(error){return response({error:error instanceof Error?error.message:'تعذر تحليل المباراة'},400)}
}
