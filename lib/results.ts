import {pendingDeadline,expirePendingGames} from './pending-games';
import {computerMove} from './pc-match';
import {engine,firstReplyDeadline,joined} from './game';
import {disconnectedPlayer,disconnectApplies,tournamentArrival} from './presence';
import {clockView,result,type Room} from './game';
import {glickoUpdate,ratingState,ratedScore,ratingCategory} from './rating';
type Database=Pick<D1DatabaseSession,'prepare'|'batch'>;
export type RoomRow={state:string;version:number};
export type ResultRow={id:string;room_id:string;round:number;white_user_id:string|null;black_user_id:string|null;result:string;finished:number;snapshot:string;category:string|null;rating_nonce:string|null;white_before:number|null;black_before:number|null;white_delta:number|null;black_delta:number|null;rating_system:string};
export type RatingRow={id:string;user_id:string;category:string;rating:number;games:number;wins:number;draws:number;losses:number;version:number;rd:number|null;last_rated_at:number};
export function resultStatement(db:Database,room:Room,version:number,expectedState:string,now=Date.now()){
 const ending=result(room,undefined,now);
 if(!joined(room)||ratedScore(ending)===null)return null;
 const snapshot=JSON.stringify({bots:room.bots,pc:room.pc,names:room.names,history:room.history,historyTimes:room.historyTimes,created:room.created,clock:room.clock,round:room.round||1});
 const category=!room.guestMatch&&room.rated&&room.history.length>=2?ratingCategory(room.clock):null;
 const clock=clockView(room,now),finished=clock?.running&&clock.remaining[clock.active]<=0&&room.clock?.since!=null?room.clock.since+room.clock.remaining[clock.active]:room.updated;
 return db.prepare(`INSERT OR IGNORE INTO match_results(id,room_id,round,white_user_id,black_user_id,result,finished,snapshot,category)
 SELECT ?,?,?,(SELECT user_id FROM player_rooms WHERE room_id=? AND color='w' LIMIT 1),(SELECT user_id FROM player_rooms WHERE room_id=? AND color='b' LIMIT 1),?,?,?,?
 WHERE EXISTS(SELECT 1 FROM rooms WHERE id=? AND version=? AND state=?)`).bind(room.id+':'+(room.round||1),room.id,room.round||1,room.id,room.id,ending,finished,snapshot,category,room.id,version,expectedState);
}
// Claim the result and update both players in the same transaction. Version
// predicates retry concurrent games; the unique nonce makes retries idempotent.
export async function settleRating(db:Database,id:string){
 for(let attempt=0;attempt<5;attempt++){
  const match=await db.prepare('SELECT * FROM match_results WHERE id=?').bind(id).first<ResultRow>();
  if(!match||match.rating_nonce||!match.category||!match.white_user_id||!match.black_user_id||match.white_user_id===match.black_user_id)return;
  const score=ratedScore(match.result);if(score===null)return;
  const whiteId=match.white_user_id+':'+match.category,blackId=match.black_user_id+':'+match.category;
  await db.batch([db.prepare('INSERT OR IGNORE INTO player_ratings(id,user_id,category) VALUES(?,?,?)').bind(whiteId,match.white_user_id,match.category),db.prepare('INSERT OR IGNORE INTO player_ratings(id,user_id,category) VALUES(?,?,?)').bind(blackId,match.black_user_id,match.category)]);
  const rows=await db.prepare('SELECT * FROM player_ratings WHERE id IN (?,?)').bind(whiteId,blackId).all<RatingRow>();
  const white=rows.results.find(r=>r.id===whiteId)!,black=rows.results.find(r=>r.id===blackId)!;
  const at=Math.max(match.finished,white.last_rated_at||0,black.last_rated_at||0);
  const w=ratingState(white,at),b=ratingState(black,at);
  // Both updates use the same pre-game ratings and uncertainties.
  const nextW=glickoUpdate(w,[{...b,score}]),nextB=glickoUpdate(b,[{...w,score:1-score}]);
  const whiteDelta=Math.round(nextW.rating)-white.rating,blackDelta=Math.round(nextB.rating)-black.rating,nonce=crypto.randomUUID();
  const claim=db.prepare("UPDATE match_results SET rating_nonce=?,white_before=?,black_before=?,white_delta=?,black_delta=?,rating_system='glicko-1' WHERE id=? AND rating_nonce IS NULL AND EXISTS(SELECT 1 FROM player_ratings WHERE id=? AND version=?) AND EXISTS(SELECT 1 FROM player_ratings WHERE id=? AND version=?)").bind(nonce,white.rating,black.rating,whiteDelta,blackDelta,id,whiteId,white.version,blackId,black.version);
  const update=(player:string,delta:number,s:number,rd:number)=>db.prepare('UPDATE player_ratings SET rating=rating+?,rd=?,last_rated_at=?,games=games+1,wins=wins+?,draws=draws+?,losses=losses+?,version=version+1 WHERE id=? AND EXISTS(SELECT 1 FROM match_results WHERE id=? AND rating_nonce=?)').bind(delta,rd,at,s===1?1:0,s===0.5?1:0,s===0?1:0,player,id,nonce);
  const results=await db.batch([claim,update(whiteId,whiteDelta,score,nextW.rd),update(blackId,blackDelta,1-score,nextB.rd)]);
  if(results[0].meta.changes)return;
 }
 throw new Error('Rating update busy');
}
export async function retryRatings(db:Database,userId:string){
 const pending=await db.prepare('SELECT id FROM match_results WHERE rating_nonce IS NULL AND category IS NOT NULL AND (white_user_id=? OR black_user_id=?) ORDER BY finished,id LIMIT 100').bind(userId,userId).all<{id:string}>();
 for(const row of pending.results)await settleRating(db,row.id);
}
// Also called by polling: flag fall is a durable result even without another move.
export async function finishRoom(db:Database,id:string,row:RoomRow,now=Date.now()):Promise<RoomRow>{
 const deadline=pendingDeadline(JSON.parse(row.state));if(deadline!==null&&now>=deadline){await expirePendingGames(db,now,id);row=await db.prepare('SELECT state,version FROM rooms WHERE id=?').bind(id).first<RoomRow>()||row;}
 // The clock intentionally waits for the first move. Bound unstarted short
 // games separately, including PC games and older clients without presence.
 const waiting:Room=JSON.parse(row.state);
 if(!waiting.ended&&!waiting.tournamentId&&!waiting.scheduledMatchId&&joined(waiting)&&!waiting.history.length&&!waiting.clock?.perMove&&(waiting.clock?.initialMs||0)<=3600000&&now>=Math.max(waiting.created,waiting.presenceStarted||waiting.updated)+600000){
  const next=JSON.stringify({...waiting,ended:'cancelled',cancelReason:'not-started',updated:now,clock:waiting.clock?{...waiting.clock,since:null}:undefined});
  await db.prepare('UPDATE rooms SET state=?,version=version+1 WHERE id=? AND version=?').bind(next,id,row.version).run();
  return await db.prepare('SELECT state,version FROM rooms WHERE id=?').bind(id).first<RoomRow>()||row;
 }
 const replyDeadline=firstReplyDeadline(waiting);
 if(!waiting.ended&&replyDeadline!==null&&now>=replyDeadline){engine(waiting);const next=JSON.stringify({...waiting,ended:'cancelled',cancelReason:'first-reply-timeout',updated:replyDeadline,draw:null,clock:waiting.clock?{...waiting.clock,since:null}:undefined});await db.prepare('UPDATE rooms SET state=?,version=version+1 WHERE id=? AND version=?').bind(next,id,row.version).run();return await db.prepare('SELECT state,version FROM rooms WHERE id=?').bind(id).first<RoomRow>()||row;}
 const original:Room=JSON.parse(row.state),moved=computerMove(original,now);if(moved){const encoded=JSON.stringify(moved),updated=await db.prepare('UPDATE rooms SET state=?,version=version+1 WHERE id=? AND version=?').bind(encoded,id,row.version).run();if(updated.meta.changes)row={state:encoded,version:row.version+1};else row=await db.prepare('SELECT state,version FROM rooms WHERE id=?').bind(id).first<RoomRow>()||row;}
 const room:Room=JSON.parse(row.state);let ending=result(room,undefined,now);
 const rows=(room.tournamentId||disconnectApplies(room))&&!room.ended&&joined(room)?(await db.prepare('SELECT color,seen FROM room_presence WHERE room_id=? AND round=?').bind(id,room.round||1).all<{color:'w'|'b';seen:number}>()).results:[];
 const arrival=room.tournamentId&&!room.ended?tournamentArrival(room,rows):null;
 const awaitingArrival=arrival&&(!arrival.w||!arrival.b);
 const timed=ending?.endsWith('-time')||ending==='timeout-material',clock=clockView(room,now);
 const clockDeadline=clock&&room.clock?.since!=null?room.clock.since+room.clock.remaining[clock.active]:Infinity;
 // An opening move must not run down the absent opponent's arrival window.
 if(awaitingArrival&&(!ending||timed))ending=null;
 const noShow=!!awaitingArrival&&arrival.w!==arrival.b&&now>=arrival.deadline;
 const candidate=awaitingArrival
  ?noShow?{color:arrival.w?'b':'w',seen:room.created,deadline:arrival.deadline}:null
  :disconnectedPlayer(room,rows,now);
 const disconnected=candidate&&(!ending||(timed&&candidate.deadline<clockDeadline))?candidate:null;
 if(disconnected)ending=(disconnected.color==='w'?'black':'white')+(noShow?'-win-no-show':'-win-disconnect');
 if(!joined(room)||ratedScore(ending)===null)return row;
 if(!room.ended){
  const cv=clockView(room,disconnected?.deadline??now);let finished=now;
  if(cv?.running&&cv.remaining[cv.active]<=0&&room.clock?.since!==null&&room.clock)finished=room.clock.since!+room.clock.remaining[cv.active];
  if(disconnected)finished=disconnected.deadline;
  room.ended=ending;room.updated=finished;
  if(noShow)room.rated=false;
  if(room.clock&&cv){room.clock.remaining=cv.remaining;room.clock.since=null}
  const next=JSON.stringify(room),statement=resultStatement(db,room,row.version+1,next,now)!;
  const update=disconnected?db.prepare('UPDATE rooms SET state=?,version=version+1 WHERE id=? AND version=? AND NOT EXISTS(SELECT 1 FROM room_presence WHERE room_id=? AND round=? AND color=? AND seen>?)').bind(next,id,row.version,id,room.round||1,disconnected.color,disconnected.seen):db.prepare('UPDATE rooms SET state=?,version=version+1 WHERE id=? AND version=?').bind(next,id,row.version);
  const written=await db.batch([update,statement]);
  if(!written[0].meta.changes)return await db.prepare('SELECT state,version FROM rooms WHERE id=?').bind(id).first<RoomRow>()||row;
  row={state:next,version:row.version+1};
 }else{
  const statement=resultStatement(db,room,row.version,row.state,now);if(statement)await statement.run();
 }
 await settleRating(db,id+':'+(room.round||1));
 return row;
}
