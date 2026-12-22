import type {Database} from './community';
import {parseReviewGame,refreshGrades,type GameReview} from './game-review';
import type {Move} from 'chess.js';

export const DAY=86400000,WEEK=7*DAY,launch=Date.UTC(2026,11,14);
export const monday=(now:number)=>launch+Math.floor((now-launch)/WEEK)*WEEK;
export type Standing={pid:string;name:string;points:number;games:number;wins:number;first:number;week:number;tier:number;group:number;rank:number;change:number};
export type Entry={pid:string;name:string;id:string;day:number;fen:string;san:string;votes:number;tier:number;chosen:boolean};
export type ArenaData={week:number;day:number;me:string;rows:Standing[];previous:Standing[];entries:Entry[];champion:Entry|null;voted:boolean;canVote:boolean};
const human=`m.category IS NOT NULL AND m.rating_nonce IS NOT NULL AND m.white_user_id<>m.black_user_id
 AND json_extract(m.snapshot,'$.bots') IS NULL AND json_extract(m.snapshot,'$.pc') IS NULL
 AND NOT EXISTS(SELECT 1 FROM bot_players b WHERE b.user_id IN (m.white_user_id,m.black_user_id))
 AND m.white_user_id NOT LIKE 'pharchess-bot:%' AND m.black_user_id NOT LIKE 'pharchess-bot:%'
 AND m.white_user_id NOT LIKE 'b07b0000-0000-4000-8000-%' AND m.black_user_id NOT LIKE 'b07b0000-0000-4000-8000-%'`;
export const scoreSQL=`WITH matches AS (
 SELECT m.id,m.finished,?1+CAST((m.finished-?1)/604800000 AS INTEGER)*604800000 week,
 w.public_id w,b.public_id b,m.result
 FROM match_results m JOIN social_profiles w ON w.user_id=m.white_user_id JOIN social_profiles b ON b.user_id=m.black_user_id
 WHERE m.finished>=?1 AND m.finished<?2 AND ${human}
), scores AS (
 SELECT id,week,finished,w pid,CASE WHEN result LIKE 'white-win%' THEN 3 WHEN result LIKE 'black-win%' THEN 0 ELSE 1 END pts FROM matches
 UNION ALL SELECT id,week,finished,b,CASE WHEN result LIKE 'black-win%' THEN 3 WHEN result LIKE 'white-win%' THEN 0 ELSE 1 END FROM matches
), ordered AS (
 SELECT *,row_number() OVER(PARTITION BY week,pid ORDER BY pts DESC,finished,id) pos,min(finished) OVER(PARTITION BY week,pid) first FROM scores
)
SELECT week,pid,first,p.display_name name,sum(pts) points,count(*) games,sum(pts=3) wins FROM ordered
 JOIN social_profiles s ON s.public_id=pid JOIN player_profiles p ON p.user_id=s.user_id
 WHERE pos<=20 GROUP BY week,pid ORDER BY week,first,pid`;
export function rankWeeks(rows:Standing[]){
 const tiers=new Map<string,number>(),weeks=new Map<number,Standing[]>();
 for(const r of rows){const a=weeks.get(r.week)??[];a.push(r);weeks.set(r.week,a)}
 for(const players of weeks.values()){
  const groups=new Map<number,Standing[][]>();
  for(const p of players){
   p.tier=tiers.get(p.pid)??0;
   const pool=groups.get(p.tier)??[];
   if(!pool.length||pool[pool.length-1].length===30)pool.push([]);
   p.group=pool.length;pool[p.group-1].push(p);groups.set(p.tier,pool);
  }
  for(const pool of groups.values())for(const group of pool){
   group.sort((a,b)=>b.points-a.points||b.wins-a.wins||a.games-b.games||a.first-b.first||a.pid.localeCompare(b.pid));
   group.forEach((p,i)=>{
    p.rank=i+1;
    p.change=group.length<10?0:i<5&&p.tier<6?1:i>=group.length-5&&p.tier>0?-1:0;
    tiers.set(p.pid,p.tier+p.change);
   });
  }
 }
 return weeks;
}

// Store only the position and the move. Never publish a PGN, account ID or room token.
export async function nominate(db:Database,uid:string,moves:Move[],review:GameReview,now:number){
 if(!review.moves.some(m=>m.grade==='brilliant')||moves[0]?.before!=='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')return;
 const week=monday(now);
 const row=await db.prepare(`SELECT m.finished,s.public_id pid,CASE WHEN m.white_user_id=?1 THEN 'w' ELSE 'b' END color
 FROM match_results m JOIN rooms r ON r.id=m.room_id JOIN social_profiles s ON s.user_id=?1
 LEFT JOIN tournaments t ON t.id=json_extract(r.state,'$.tournamentId')
 WHERE ?1 IN (m.white_user_id,m.black_user_id) AND m.finished>=?2 AND m.finished<=?3 AND m.category IS NOT NULL AND m.rating_nonce IS NOT NULL
 AND m.white_user_id<>m.black_user_id AND json_extract(m.snapshot,'$.pc') IS NULL
 AND NOT EXISTS(SELECT 1 FROM bot_players b WHERE b.user_id=?1)
 AND ?1 NOT LIKE 'pharchess-bot:%' AND ?1 NOT LIKE 'b07b0000-0000-4000-8000-%'
 AND json_extract(m.snapshot,CASE WHEN m.white_user_id=?1 THEN '$.bots.w' ELSE '$.bots.b' END) IS NULL
 AND json_extract(r.state,'$.lock') IS NULL AND coalesce(json_extract(r.state,'$.visibility'),'public')='public'
 AND (json_extract(r.state,'$.tournamentId') IS NULL OR (json_extract(t.state,'$.visibility')='public' AND json_extract(t.state,'$.status')<>'draft'))
 AND json_extract(m.snapshot,'$.history')=?4 ORDER BY m.finished DESC LIMIT 1`).bind(uid,week,now,JSON.stringify(moves.map(m=>m.san))).first<{finished:number;pid:string;color:string}>();
 if(!row)return;
 const day=Math.floor(row.finished/DAY)*DAY;
 for(const best of review.moves){
  if(best.color!==row.color||best.grade!=='brilliant')continue;
  const m=moves[best.ply-1];
  if(!m||m.color!==row.color)continue;
  const id=crypto.randomUUID(),value=JSON.stringify({id,pid:row.pid,day,fen:m.before,san:m.san});
  // Stable across analysis depths. Preserve IDs and votes on pre-weekly picks.
  const key='arena:move:'+day+':'+row.pid+':'+m.before+':'+m.san;
  await db.prepare(`INSERT OR IGNORE INTO platform_settings(key,value,updated)
   SELECT ?,?,? WHERE NOT EXISTS(SELECT 1 FROM platform_settings WHERE key=?
   AND json_extract(value,'$.fen')=? AND json_extract(value,'$.san')=?)`)
   .bind(key,value,now,'arena:move:'+day+':'+row.pid,m.before,m.san).run();
 }
}

// Derive missing nominations from saved reviews in small, resumable batches.
// Only verified public matches can reach the gallery via nominate().
export async function recoverPicks(db:Database,now:number){
 const week=monday(now),key='arena:weekly-index:1:'+week;
 const cursor=await db.prepare('SELECT value FROM platform_settings WHERE key=?').bind(key).first<{value:string}>();
 if(cursor?.value==='done')return;
 const rows=(await db.prepare(`SELECT rowid seq,user_id,result FROM game_reviews
  WHERE rowid>? AND created>=? AND created<=? AND result IS NOT NULL ORDER BY rowid LIMIT 2`)
  .bind(Number(cursor?.value||0),week,now).all<{seq:number;user_id:string;result:string}>()).results;
 for(const row of rows){
  let game,review;
  try{
   const saved:GameReview=JSON.parse(row.result);
   game=parseReviewGame(saved.moves.map(m=>m.san).join(' ')+' *');
   review=refreshGrades(saved,game);
  }catch{continue}
  await nominate(db,row.user_id,game.moves,review,now);
 }
 const next=rows.length<2?'done':String(rows[1].seq);
 await db.prepare(`INSERT INTO platform_settings(key,value,updated) VALUES(?,?,?)
  ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated=excluded.updated WHERE platform_settings.value=?`)
  .bind(key,next,now,cursor?.value||'').run();
}

export const movesSQL=`WITH picks AS (
 SELECT json_extract(k.value,'$.id') id,s.public_id pid,p.display_name name,json_extract(k.value,'$.day') day,
 json_extract(k.value,'$.fen') fen,json_extract(k.value,'$.san') san,k.updated
 FROM platform_settings k JOIN social_profiles s ON s.public_id=json_extract(k.value,'$.pid')
 JOIN player_profiles p ON p.user_id=s.user_id WHERE k.key >= 'arena:move:'||CAST(?1 AS INTEGER) AND k.key < 'arena:move;' AND k.updated>=?1
), ballots AS (
 SELECT v.value id,s.public_id voter,row_number() OVER(PARTITION BY s.public_id,v.updated>=?2 ORDER BY v.updated,v.key) n
 FROM platform_settings v JOIN social_profiles s ON s.public_id=substr(v.key,-36)
 WHERE v.key >= 'arena:vote:'||CAST(?1 AS INTEGER) AND v.key < 'arena:vote;' AND v.updated>=?1
), votes AS (
 SELECT id,count(*) votes,max(voter=?3) chosen FROM ballots WHERE n=1 GROUP BY id
)
SELECT picks.*,coalesce(votes,0) votes,coalesce(chosen,0) chosen FROM picks LEFT JOIN votes USING(id)
 ORDER BY votes DESC,updated,id`;

export async function arena(db:Database,uid:string,now:number):Promise<ArenaData>{
 const day=Math.floor(now/DAY)*DAY,week=monday(now);
 const [scores,viewer]=await Promise.all([
  db.prepare(scoreSQL).bind(launch,now+1).all<Standing>(),
  db.prepare('SELECT public_id pid,EXISTS(SELECT 1 FROM player_ratings WHERE user_id=?1 AND games>0) eligible FROM social_profiles WHERE user_id=?1').bind(uid).first<{pid:string;eligible:number}>()
 ]);
 const me=viewer?.pid||'',weeks=rankWeeks(scores.results);
 const candidates=(await db.prepare(movesSQL).bind(week-WEEK,week,me).all<Entry>()).results;
 const entries=candidates.map(({pid,name,id,day,fen,san,votes,chosen})=>({pid,name,id,day,fen,san,votes,chosen:!!chosen,tier:weeks.get(monday(day))?.find(p=>p.pid===pid)?.tier??0}));
 const current=entries.filter(e=>e.day>=week);
 const champion=entries.find(e=>e.day<week&&e.votes>0)??null;
 return {week,day,me,canVote:!!viewer?.eligible,rows:weeks.get(week)??[],previous:weeks.get(week-WEEK)??[],entries:current,champion,voted:current.some(e=>e.chosen)};
}

export async function highlights(db:Database,now:number){
 const week=monday(now);
 const rows=(await db.prepare(movesSQL).bind(week-WEEK,week,'').all<Entry>()).results;
 const champion=rows.find(e=>e.day<week&&e.votes>0);
 return rows.filter(e=>e.day>=week||e===champion)
  .map(({pid,name,id,day,votes})=>({pid,name,id,day,votes,winner:day<week}));
}
