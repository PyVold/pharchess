export const BOT_WAIT_MS = 10_000;
import { Chess } from 'chess.js';
// Keep capture assets for a future release, but do not pause live games.
export const QUEEN_CAPTURE_SCENE_ENABLED: boolean = false;
export type Color = 'w' | 'b';
export type Clock = {perMove?:boolean;initialMs:number;incrementMs?:number;remaining:{w:number;b:number};since:number|null};
export type ArchivedRound = {bots?:Partial<Record<Color,BotSeat>>;round:number;names:{w:string;b:string};history:string[];historyTimes?:number[];created:number;updated:number;ended:string;clock?:Clock};
export type RoomLock={salt:string;digest:string};
export type BotSeat={id:string;strength:number};
export type Room = {variant?:'team';scheduledMatchId?:string;guestMatch?:boolean;bots?:Partial<Record<Color,BotSeat>>;series?:{w?:number;b?:number;closed?:boolean;epoch?:number};cancelReason?:string;pc?:{color:Color;rating:number};creatorColor?:Color;lock?:RoomLock;tournamentId?:string;tournamentTitle?:string;tournamentRound?:number;spectatorDelayMs?:number;historyTimes?:number[];id:string; names:{w:string;b:string}; secrets:{w:string;b:string}; history:string[]; created:number; updated:number; ended:string|null; draw:Color|null; rematch:Color[];clock?:Clock;sceneUntil?:number;visibility?:'private'|'public';round?:number;archives?:ArchivedRound[];disconnectEnabled?:boolean;presenceStarted?:number;ratingEnabled?:boolean;rated?:boolean};
export const isGuestPlayer=(id:string)=>id.startsWith('guest:');
export function allowsPrivateRoomGuests(room:Room){return room.visibility==='private'&&!!room.creatorColor&&!room.tournamentId&&!room.pc&&!room.bots}
export function joined(room:Room){return !!room.secrets.w&&!!room.secrets.b}
export function randomColor():Color{return (crypto.getRandomValues(new Uint8Array(1))[0]&1)?'b':'w'}
function replay(room:Room){const c=new Chess();let last:ReturnType<Chess['move']>|null=null;for(const move of room.history)last=c.move(move,{strict:true});return {c,last}}
// Only read paths share this bounded cache. Every mutable engine is independent.
const positions=new Map<string,{history:string;position:ReturnType<typeof replay>;pgn?:string}>();
function readPosition(room:Room){
 const key=room.id+':'+(room.round||1),history=JSON.stringify(room.history),existing=positions.get(key);
 if(existing?.history===history)return existing;
 const value:{history:string;position:ReturnType<typeof replay>;pgn?:string}={history,position:replay(room)};positions.delete(key);
 if(positions.size>=8)positions.delete(positions.keys().next().value!);
 positions.set(key,value);return value;
}
export function engine(room:Room){return replay(room).c}
export function timeControl(value:unknown){if(value===undefined)return 600;const n=Number(value);if(!Number.isInteger(n)||n<0||(n>10800&&![86400,259200,604800].includes(n))||(n!==0&&n<60))throw Error('اختار وقتا من دقيقة لـ١٨٠ دقيقة، أو ١ أو ٣ أو ٧ أيام لكل نقلة، أو بدون وقت');return n}
export function incrementControl(value:unknown){const n=value===undefined?0:Number(value);if(!Number.isInteger(n)||n<0||n>60)throw Error('زيادة الوقت من صفر لـ٦٠ ثانية');return n}
export function newClock(seconds:number,increment=0):Clock{return {perMove:seconds>=86400,initialMs:seconds*1000,incrementMs:seconds>0&&seconds<86400?increment*1000:0,remaining:{w:seconds*1000,b:seconds*1000},since:null}}
export function tournamentArrivalDeadline(room:Room){return (room.presenceStarted||room.created)+60000}
export function clockView(room:Room,now=Date.now()){
 const clock=room.clock;if(!clock||clock.initialMs===0)return null;
 const active:Color=room.history.length%2===0?'w':'b',remaining={...clock.remaining},started=(room.variant==='team'||!!room.scheduledMatchId||room.history.length>0||!!clock.perMove&&joined(room))&&clock.since!==null;
 // A short time control still gives the second player the full arrival window.
 if(started&&!room.ended&&room.tournamentId&&room.history.length===1)remaining.b=Math.max(remaining.b,tournamentArrivalDeadline(room)-clock.since!);
 if(started&&!room.ended)remaining[active]=Math.max(0,remaining[active]-Math.max(0,now-clock.since!));
 return {perMove:!!clock.perMove,initialMs:clock.initialMs,incrementMs:clock.incrementMs||0,remaining,active,delayMs:!started?0:Math.max(0,clock.since!-now),running:joined(room)&&started&&!room.ended};
}
export function canAbort(room:Pick<Room,'history'|'ended'|'tournamentId'|'scheduledMatchId'>,color:Color){return !room.tournamentId&&!room.scheduledMatchId&&!room.ended&&room.history.length<(color==='w'?1:2)}
export function firstReplyDeadline(room:Room){return !room.tournamentId&&!room.scheduledMatchId&&room.variant!=='team'&&joined(room)&&room.history.length===1&&!room.clock?.perMove?(room.historyTimes?.[0]||room.clock?.since||room.updated)+30000:null}
export function seriesScore(room:Room,ending=room.ended){
 if(room.series?.closed)return {w:0,b:0};
 const score={w:room.series?.w||0,b:room.series?.b||0};
 // Recover earlier series from rooms created before cumulative scores existed.
 if(!room.series)for(const archived of room.archives||[]){const swapped=((room.round||1)-archived.round)%2===1;const outcome=archived.ended;const win=outcome.startsWith('white-win')?'w':outcome.startsWith('black-win')?'b':null;if(win)score[swapped?(win==='w'?'b':'w'):win]++;else if(outcome!=='cancelled'){score.w+=.5;score.b+=.5}}
 if(ending?.startsWith('white-win'))score.w++;else if(ending?.startsWith('black-win'))score.b++;else if(ending&&ending!=='cancelled'){score.w+=.5;score.b+=.5}
 return score;
}
export function result(room:Room,c?:Chess,now=Date.now()):string|null {
 if(room.ended)return room.ended;
 c??=readPosition(room).position.c;
 const firstReply=firstReplyDeadline(room);if(firstReply!==null&&now>=firstReply)return 'cancelled';
 if(c.isCheckmate())return c.turn()==='w'?'black-win':'white-win';
 if(c.isStalemate())return 'stalemate';
 if(c.isThreefoldRepetition())return 'repetition';
 if(c.isInsufficientMaterial())return 'material';
 if(c.isDrawByFiftyMoves())return 'fifty';
 const clock=clockView(room,now);
 if(clock?.running&&clock.remaining[clock.active]<=0){
  const winner=clock.active==='w'?'b':'w';
  if(!c.board().flat().some(p=>p&&p.color===winner&&p.type!=='k'))return 'timeout-material';
  return winner==='w'?'white-win-time':'black-win-time';
 }
 return null;
}
export type LastMove = {from:string;to:string;captured:string|null;color:Color};
export type LegalMove = {from:string;to:string;promotion:string|null};

export function positionState(room:Room,version:number,now:number,c:Chess,ending:string|null,legal:LegalMove[],last:LastMove|null,pgn:string){
 const clock=clockView(room,now);
 return {guestMatch:room.guestMatch,guestJoin:allowsPrivateRoomGuests(room),seriesScore:seriesScore(room,ending),seriesEpoch:room.series?.epoch||1,firstReplyDeadline:!ending?firstReplyDeadline(room):null,canAbort:{w:!ending&&canAbort(room,'w'),b:!ending&&canAbort(room,'b')},pc:room.pc,computers:{w:!!room.bots?.w||room.pc?.color==='w',b:!!room.bots?.b||room.pc?.color==='b'},scheduledMatchId:room.scheduledMatchId,tournamentId:room.tournamentId,tournamentTitle:room.tournamentTitle,tournamentRound:room.tournamentRound,id:room.id,created:room.created,visibility:room.visibility||'private',rated:!!room.rated,round:room.round||1,names:room.names,creatorColor:room.creatorColor||'w',joined:joined(room),history:room.history,version,fen:c.fen(),board:c.board().flat().filter((p):p is NonNullable<typeof p>=>p!==null),turn:c.turn(),check:c.isCheck(),result:ending,draw:room.draw,rematch:room.rematch,legal,pgn,last,serverNow:now,sceneUntil:room.sceneUntil||0,clock:clock?{...clock,running:clock.running&&!ending}:null};
}
export function state(room:Room,version:number,now=Date.now()){
 const cached=readPosition(room),{c,last}=cached.position,ending=result(room,c,now);
 const legal=ending?[]:c.moves({verbose:true}).map(m=>({from:m.from,to:m.to,promotion:m.promotion||null}));
 return positionState(room,version,now,c,ending,legal,last?{from:last.from,to:last.to,captured:last.captured||null,color:last.color}:null,cached.pgn??(cached.pgn=c.pgn()));
}
export function apply(room:Room,color:Color,action:string,data:Record<string,unknown>,now=Date.now()){
 const r=structuredClone(room),c=engine(r),ended=result(r,c,now);
 if(action==='cancel'){if(color!==(r.creatorColor||'w')||joined(r))throw Error('إغلاق الغرفة متاح لصاحبها قبل دخول الخصم');r.ended='cancelled';r.updated=now;return r}
 if(!joined(r))throw Error('استنى صاحبك يدخل الغرفة الأول');
 if(room.tournamentId&&['rematch','decline-rematch','cancel-rematch'].includes(action))throw Error('الجولات الجديدة بتتحدد من صفحة البطولة');
 if(room.scheduledMatchId&&['rematch','decline-rematch','cancel-rematch'].includes(action))throw Error('الماتش المجدول انتهى');
 if(action==='decline-rematch'||action==='cancel-rematch'){if(!ended)throw Error('المباراة لسه شغالة');r.rematch=r.rematch.filter(c=>action==='cancel-rematch'?c!==color:c===color);r.updated=now;return r}
 if(action==='rematch'){
  if(!ended)throw Error('المباراة لسه شغالة');
  if(!r.rematch.includes(color))r.rematch.push(color);
  if(r.rematch.length===2){const score=seriesScore(r,ended);r.series={w:score.b,b:score.w,epoch:(r.series?.epoch||1)+(r.series?.closed?1:0)};r.archives=[...(r.archives||[]),{round:r.round||1,names:{...r.names},history:[...r.history],historyTimes:r.historyTimes?.slice(0,1),bots:r.bots?structuredClone(r.bots):undefined,created:r.created,updated:now,ended,clock:r.clock?structuredClone(r.clock):undefined}].slice(-40);r.names={w:r.names.b,b:r.names.w};if(r.bots)r.bots={w:r.bots.b,b:r.bots.w};r.secrets={w:r.secrets.b,b:r.secrets.w};r.creatorColor=(r.creatorColor||'w')==='w'?'b':'w';r.round=(r.round||1)+1;r.created=now;r.presenceStarted=now;r.history=[];if(r.historyTimes)r.historyTimes=[];r.ended=null;r.draw=null;r.rematch=[];r.sceneUntil=0;if(r.clock){r.clock=newClock(r.clock.initialMs/1000,(r.clock.incrementMs||0)/1000);if(r.clock.perMove)r.clock.since=now}}
 }else{
  if(ended){if(ended==='cancelled'||ended.includes('-time')||ended==='timeout-material'){const cv=clockView(r,now);if(cv&&r.clock){r.clock.remaining=cv.remaining;r.clock.since=null}r.ended=ended;r.updated=now;return r}throw Error('المباراة خلصت')}
  if(action==='abort'){if(!canAbort(r,color))throw Error('بعد أول نقلة ليك تقدر تنسحب فقط');r.ended='cancelled';r.cancelReason='player-abort';r.draw=null;r.rematch=[];}else if(action==='move'){
   if((r.sceneUntil||0)>now)throw Error('استنى المشهد يخلص والرقعة ترجع');
   if(c.turn()!==color)throw Error('استنى دورك');
   if(typeof data.from!=='string'||typeof data.to!=='string')throw Error('نقلة غير صحيحة');
   let san:string,captured:string|undefined;try{const move=c.move({from:data.from,to:data.to,promotion:typeof data.promotion==='string'?data.promotion:undefined});san=move.san;captured=move.captured}catch{throw Error('النقلة دي مش قانونية')}
   const cv=clockView(r,now);if(cv&&r.clock){r.clock.remaining=cv.remaining;if(r.clock.perMove)r.clock.remaining[color]=r.clock.initialMs;else r.clock.remaining[color]+=r.clock.incrementMs||0;r.clock.since=now}
   r.history.push(san);if(r.historyTimes)r.historyTimes.push(now);r.draw=null;const captureScene=QUEEN_CAPTURE_SCENE_ENABLED&&r.variant!=='team'&&captured==='q'&&(r.clock?.initialMs||0)>=600000;r.sceneUntil=captureScene?now+5200:0;if(captureScene&&r.clock)r.clock.since=r.sceneUntil;
  }else if(action==='resign')r.ended=color==='w'?'black-win-resign':'white-win-resign';
  else if(action==='draw'){if(r.draw&&r.draw!==color){r.ended='agreement';r.draw=null}else r.draw=color}
  else if(action==='decline')r.draw=null;
  else throw Error('طلب غير صحيح');
  const ending=result(r,c,now);if(c.isCheckmate())r.sceneUntil=now+5200;
  if(ending&&r.clock){
   // Settle only the active clock. A move already settled the mover above.
   const cv=action==='move'?clockView(r,now):clockView(room,now);if(cv)r.clock.remaining=cv.remaining;r.clock.since=null;
  }
  if(ending)r.ended=ending;
 }
 r.updated=now;return r;
}
export async function hash(token:string){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')}
export function name(value:unknown){if(typeof value!=='string')throw Error('اكتب اسمك الأول');const v=value.trim().replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'');if(v.length<2||v.length>24)throw Error('الاسم من حرفين لـ٢٤ حرف');return v}
