import {Chess,type Move} from 'chess.js';
export const reviewVersion='stockfish19-v3';
export const reviewEngines={full:'Stockfish 19 Full',quick:'Stockfish 19 Lite'} as const;
export const reviewEngine=reviewEngines.full;
export const maxReviewDepth=24;
export const reviewDepths=[7,12,16,20,maxReviewDepth] as const;
export type ReviewDepth=typeof reviewDepths[number];
export type ReviewEngineMode=keyof typeof reviewEngines;
export type ReviewSettings={mode:ReviewEngineMode;depth:ReviewDepth};
export const defaultReviewSettings:ReviewSettings={mode:'full',depth:16};
export type MoveGrade='book'|'brilliant'|'best'|'excellent'|'good'|'inaccuracy'|'mistake'|'miss'|'blunder';
export const gradeSymbols:Record<MoveGrade,string>={book:'B',brilliant:'!!',best:'★',excellent:'!',good:'✓',inaccuracy:'?!',mistake:'?',miss:'×',blunder:'??'};
export const gradeLabels:Record<MoveGrade,string>={book:'Book',brilliant:'Brilliant',best:'Best',excellent:'Excellent',good:'Good',inaccuracy:'Inaccuracy',mistake:'Mistake',miss:'Miss',blunder:'Blunder'};
export type PositionReview={score:number;mate:number|null;depth:number;best:string|null;pv:string[]};
export type MoveReview={ply:number;san:string;from:string;to:string;color:'w'|'b';grade:MoveGrade;loss:number;accuracy:number;best:string|null;bestSan:string|null;before:PositionReview;after:PositionReview};
export type GameReview={version:string;engine:string;moves:MoveReview[];initial:PositionReview;accuracy:{w:number;b:number}};
// Only exact prefixes in this small opening repertoire qualify as Book.
const lines=[
'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6',
'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+',
'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5',
'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nc3',
'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5',
'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6',
'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6 Be3 Bg7',
'e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6',
'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5',
'e4 c6 d4 d5 exd5 cxd5 Bd3',
'e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7',
'e4 e6 d4 d5 e5 c5 c3 Nc6',
'e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7',
'e4 d5 exd5 Qxd5 Nc3 Qa5',
'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O',
'd4 d5 c4 c6 Nf3 Nf6 Nc3 e6',
'd4 d5 c4 dxc4 Nf3 Nf6 e3 e6',
'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O',
'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O',
'd4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5',
'd4 Nf6 Nf3 d5 Bf4 e6 e3 Bd6',
'c4 e5 Nc3 Nf6 g3 d5',
'Nf3 d5 g3 Nf6 Bg2 g6 O-O Bg7'
].map(s=>s.split(' '));
type OutcomeReason='mate'|'resign'|'time'|'timeout-material'|'disconnect'|'stalemate'|'repetition'|'material'|'fifty'|'agreement'|'abandoned'|'rules'|'adjudication';
const pharChessReasons:Record<string,OutcomeReason>={
 'white-win':'mate','black-win':'mate','white-win-resign':'resign','black-win-resign':'resign',
 'white-win-no-show':'adjudication','black-win-no-show':'adjudication',
 'white-win-time':'time','black-win-time':'time','white-win-disconnect':'disconnect','black-win-disconnect':'disconnect',
 'timeout-material':'timeout-material',stalemate:'stalemate',repetition:'repetition',material:'material',fifty:'fifty',agreement:'agreement',
};
const terminationPatterns:Array<[RegExp,OutcomeReason]>=[
 [/time(?:out| (?:forfeit|expired|limit))|(?:won|wins|lost|loses) on time|ran out of time|flag fell/i,'time'],
 [/(?:resignation|resign(?:ed|s)?)$/i,'resign'],
 [/checkmate$/i,'mate'],
 [/stalemate$/i,'stalemate'],
 [/repetition$/i,'repetition'],
 [/insufficient (?:mating )?material$/i,'material'],
 [/(?:50|fifty)[ -]move rule$/i,'fifty'],
 [/agreement$|agreed draw$/i,'agreement'],
 [/disconnected$|disconnect(?:ion)?$/i,'disconnect'],
 [/abandoned$|abandonment$/i,'abandoned'],
 [/rules infraction$|disqualification$/i,'rules'],
 [/adjudicat(?:ion|ed)$/i,'adjudication'],
];

function gameOutcome(chess:Chess,headers:Record<string,string>){
 const result=headers.Result;
 if(result!=='1-0'&&result!=='0-1'&&result!=='1/2-1/2')return null;
 const winner=result==='1-0'?'w':result==='0-1'?'b':null;
 const termination=headers.Termination?.trim();
 const nativeReason=Object.hasOwn(pharChessReasons,headers.PharChessTermination)?pharChessReasons[headers.PharChessTermination]:undefined;
 const reason=nativeReason??terminationPatterns.find(([pattern])=>pattern.test(termination||''))?.[1]
  ??(winner&&chess.isCheckmate()?'mate':!winner&&chess.isStalemate()?'stalemate'
  :!winner&&chess.isThreefoldRepetition()?'repetition':!winner&&chess.isInsufficientMaterial()?'material'
  :!winner&&chess.isDrawByFiftyMoves()?'fifty':null);
 const unspecified=/^(?:normal|unknown|unterminated|\?|-)$/i;
 return {result,winner,reason,detail:!reason&&termination&&!unspecified.test(termination)?termination.slice(0,160):null} as const;
}
export function parseReviewGame(pgn:string){
 const chess=new Chess();
 chess.loadPgn(pgn);
 const moves=chess.history({verbose:true}),headers=chess.getHeaders();
 if(!moves.length||moves.length>600)throw Error('المباراة لازم تحتوي من ١ إلى ٦٠٠ نقلة');
 const initial=moves[0].before;
 return {headers,moves,initial,fens:[initial,...moves.map(m=>m.after)],outcome:gameOutcome(chess,headers)};
}
export function bookMove(moves:Move[],ply:number){return moves[0]?.before===new Chess().fen()&&lines.some(line=>ply<=line.length&&moves.slice(0,ply).every((m,i)=>m.san===line[i]))}
const values:Record<string,number>={p:100,n:320,b:330,r:500,q:900,k:0};

function exchangeGain(chess:Chess,square:Move['to']):number{
 let best=0;
 for(const capture of chess.moves({verbose:true})){
  if(capture.to!==square||!capture.captured)continue;
  const promotionGain=capture.promotion?values[capture.promotion]-values.p:0;
  chess.move(capture);
  best=Math.max(best,values[capture.captured]+promotionGain-exchangeGain(chess,square));
  chess.undo();
 }
 return best;
}

export function sacrifice(move:Move,recentMoves:readonly Move[]=[]){
 if(move.piece==='k'||move.piece==='p'||move.promotion)return false;
 const offered=exchangeGain(new Chess(move.after),move.to);
 const gained=move.captured?values[move.captured]:0;
 if(offered-gained>=180)return true;
 const [first,reply]=recentMoves;
 // A recapture can continue an earlier investment on the same square.
 return offered>0&&!!move.captured&&!!first?.captured&&!!reply?.captured
  &&first.to===move.to&&reply.to===move.to
  &&offered-gained+values[reply.captured]-values[first.captured]>=180;
}
const chance=(score:number)=>100/(1+Math.exp(-Math.max(-2000,Math.min(2000,score))/250));
function gradeByExpectedLoss(loss:number):MoveGrade{
 if(loss>=20)return 'blunder';
 if(loss>=10)return 'mistake';
 if(loss>=5)return 'inaccuracy';
 if(loss>=2)return 'good';
 return 'excellent';
}
function missedWin(color:'w'|'b',before:PositionReview,after:PositionReview,previous?:PositionReview){
 const sign=color==='w'?1:-1;
 if(!before.best||after.mate!==null||after.score*sign>100)return false;
 return (before.mate??0)*sign>0
  || before.score*sign>=250&&(!previous||previous.score*sign<=100);
}
export function addMissesToSavedReview(review:GameReview):GameReview{
 const moves=review.moves.map((move,i)=>{
  if((move.grade==='mistake'||move.grade==='blunder')&&missedWin(move.color,move.before,move.after,review.moves[i-2]?.after??(i===1?review.initial:undefined))){
   return {...move,grade:'miss' as const};
  }
  return move;
 });
 return {...review,moves};
}
export function classifyMove(m:Move,before:PositionReview,after:PositionReview,isBook:boolean,previous?:PositionReview,recentMoves:readonly Move[]=[]):{grade:MoveGrade;loss:number;accuracy:number}{
 const sign=m.color==='w'?1:-1,cpLoss=Math.max(0,(before.score-after.score)*sign),loss=Math.max(0,chance(before.score*sign)-chance(after.score*sign));
 const accuracy=Math.max(0,Math.min(100,103.1668*Math.exp(-0.04354*loss)-3.1668));
 if(isBook)return {grade:'book',loss:cpLoss,accuracy};
 const uci=m.from+m.to+(m.promotion||''),best=before.best===uci;
 // Brilliant requires a sound non-pawn sacrifice, a real choice and sufficient search depth.
 const brilliant=best&&before.depth>=10&&after.depth>=10&&cpLoss<=25&&after.score*sign>=-50&&before.score*sign<500&&new Chess(m.before).moves().length>1&&sacrifice(m,recentMoves);
 const grade:MoveGrade=brilliant?'brilliant':best?'best':missedWin(m.color,before,after,previous)?'miss':gradeByExpectedLoss(loss);
 return {grade,loss:cpLoss,accuracy};
}
export function assembleReview(moves:Move[],positions:PositionReview[]):GameReview{
 if(positions.length!==moves.length+1)throw Error('Incomplete review');
 const reviewed=moves.map((m,i)=>{
  const before=positions[i],after=positions[i+1];
  let bestSan:string|null=null;
  if(before.best)try{bestSan=new Chess(m.before).move({from:before.best.slice(0,2),to:before.best.slice(2,4),promotion:before.best[4]}).san}catch{}
  const classification=classifyMove(m,before,after,bookMove(moves,i+1),positions[i-1],moves.slice(Math.max(0,i-2),i));
  return {ply:i+1,san:m.san,from:m.from,to:m.to,color:m.color,...classification,best:before.best,bestSan,before,after};
 });
 const accuracy=(color:'w'|'b')=>{const selected=reviewed.filter(m=>m.color===color);return selected.length?Math.round(selected.reduce((n,m)=>n+m.accuracy,0)/selected.length):100};
 return {version:reviewVersion,engine:reviewEngine,initial:positions[0],moves:reviewed,accuracy:{w:accuracy('w'),b:accuracy('b')}};
}
export function reviewDay(now=Date.now()){return new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Brussels',year:'numeric',month:'2-digit',day:'2-digit'}).format(now)}
export function reviewReset(now=Date.now()){let low=now,high=now+27*3600000;const day=reviewDay(now);while(high-low>1000){const mid=Math.floor((low+high)/2);if(reviewDay(mid)===day)low=mid;else high=mid}return high}
