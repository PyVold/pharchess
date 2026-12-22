import {Chess,type Move} from 'chess.js';
export const reviewVersion='stockfish19-v5';
export const reviewEngines={full:'Stockfish 19 Full',quick:'Stockfish 19 Lite'} as const;
export const reviewEngine=reviewEngines.full;
export const maxReviewDepth=24;
export const reviewDepths=[7,12,16,20,maxReviewDepth] as const;
export type ReviewDepth=typeof reviewDepths[number];
export type ReviewEngineMode=keyof typeof reviewEngines;
export type ReviewSettings={mode:ReviewEngineMode;depth:ReviewDepth};
export const defaultReviewSettings:ReviewSettings={mode:'full',depth:16};
export type MoveGrade='book'|'brilliant'|'great'|'tricky'|'best'|'excellent'|'good'|'inaccuracy'|'mistake'|'miss'|'blunder';
export const gradeSymbols:Record<MoveGrade,string>={book:'B',brilliant:'!!',great:'!',tricky:'!?',best:'★',excellent:'✓',good:'✓',inaccuracy:'?!',mistake:'?',miss:'×',blunder:'??'};
export const gradeLabels:Record<MoveGrade,string>={book:'Book',brilliant:'Brilliant',great:'Great',tricky:'Tricky',best:'Best',excellent:'Excellent',good:'Good',inaccuracy:'Inaccuracy',mistake:'Mistake',miss:'Miss',blunder:'Blunder'};
export type PositionReview={score:number;mate:number|null;depth:number;best:string|null;pv:string[];alternativeScore?:number};
type ReviewRatings=Partial<Record<'w'|'b',number>>;
export type MoveReview={trick?:Trick;forcedFork?:"q"|"r";ply:number;san:string;from:string;to:string;color:'w'|'b';grade:MoveGrade;loss:number;accuracy:number;best:string|null;bestSan:string|null;before:PositionReview;after:PositionReview};
export type GameReview={classifier?:string;version:string;engine:string;moves:MoveReview[];initial:PositionReview;accuracy:{w:number;b:number}};
// Only exact prefixes in this small opening repertoire qualify as Book.
const lines=[
'e4 e5 Nf3 Nc6 Nc3 Nf6 Bc4 Nxe4',
'e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 Bb4 O-O O-O d3 d6',
'e4 e5 Nf3 Nc6 Nc3 Nf6 d4 exd4 Nxd4 Bb4',
'e4 e5 Nf3 Nc6 Nc3 Bc5 Bc4 Nf6',
'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 c3 d6',
'e4 e5 Nf3 Nc6 Bc4 Bc5 d3 Nf6 O-O d6',
'e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5',
'e4 e5 Nc3 Nf6 f4 d5',
'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6',
'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e5 Nb5 d6',
'd4 d5 c4 dxc4 Nf3 Nf6 e3 e6',
'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O',
'd4 d5 Bf4 Nf6 e3 c5',
'e4 e5 Bc4 Nc6 Nf3 Bc5',
'e4 e5 Bc4 Nf6 d3 c6',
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
 // Rook for bishop is 170cp, rook for knight is 180cp.
 if(offered-gained>=values.r-values.b)return true;
 const [first,reply]=recentMoves;
 // A recapture can continue an earlier investment on the same square.
 return offered>0&&!!move.captured&&!!first?.captured&&!!reply?.captured
  &&first.to===move.to&&reply.to===move.to
  &&offered-gained+values[reply.captured]-values[first.captured]>=180;
}
export type Trick='fork'|'mate'|'sacrifice';
function motif(move:Move):Trick|undefined{
 const board=new Chess(move.after);
 const targets=board.board().flat().filter(p=>p&&p.color!==move.color&&p.type!=='p'&&board.attackers(p.square,move.color).includes(move.to));
 if(targets.length>=2)return 'fork';
 if(sacrifice(move))return 'sacrifice';
 function threatensMate(fen:string){
  const fields=fen.split(' ');fields[1]=move.color;fields[3]='-';
  return new Chess(fields.join(' ')).moves().some(san=>san.endsWith('#'));
 }
 if(!board.isCheck()&&!board.isGameOver()&&threatensMate(move.after)&&!threatensMate(move.before))return 'mate';
}
function trickyThreat(move:Move,best:string|null,previous?:Move){
 if(!best||move.san.endsWith('#')||move.captured&&previous?.to===move.to&&previous.captured)return;
 if((Number(move.to[1])-Number(move.from[1]))*(move.color==='w'?1:-1)<0)return;
 const threat=motif(move);
 if(!threat)return;
 try{
  const alternative=new Chess(move.before).move({from:best.slice(0,2),to:best.slice(2,4),promotion:best[4]});
  if(motif(alternative)!==threat)return threat;
 }catch{return}
}
// Look for a material offer away from the destination. The engine's best
// reply can accept it (tempo on the queen, check), or decline a forcing check
// by the piece just moved. Never infer intent from the opponent's actual play.
function indirectOffer(move:Move,after:PositionReview){
 if(!after.best||move.promotion||move.san.endsWith('#'))return false;
 const board=new Chess(move.after);
 const gained=move.captured?values[move.captured]:0;
 for(const capture of board.moves({verbose:true})){
  if(!capture.captured||capture.to===move.to||values[capture.captured]-gained<180)continue;
  const accepted=capture.lan===after.best;
  if(!accepted&&values[capture.captured]<500)continue;
  const line=new Chess(capture.after);
  if(values[capture.captured]-gained-exchangeGain(line,capture.to)<180)continue;
  // A forcing continuation must survive a legal capture. Check the actual
  // principal variation for a tempo, or a new direct/discovered check.
  for(const follow of line.moves({verbose:true})){
   const inPV=accepted&&after.pv[0]===capture.lan&&after.pv[1]===follow.lan;
   if(inPV&&capture.piece==='q'&&new Chess(follow.after).attackers(capture.to,move.color).includes(follow.to))return true;
   if(!/[+#]$/.test(follow.san))continue;
   if(inPV||follow.from===move.to)return true;
   const check=new Chess(follow.after);
   const king=check.findPiece({type:'k',color:capture.color})[0];
   if(king&&check.attackers(king,move.color).includes(move.to))return true;
  }
 }
 return false;
}
const classifier='expected-7';
export function refreshGrades(review:GameReview,game:ReturnType<typeof parseReviewGame>){
 if(review.moves.length!==game.moves.length||review.classifier===classifier)return review;
 return {...assembleReview(game.moves,[review.initial,...review.moves.map(item=>item.after)],reviewRatings(game.headers)),engine:review.engine};
}
export function gamePerformance(review:GameReview,color:'w'|'b',elo?:string){
 const moves=review.moves.filter(m=>m.color===color&&m.grade!=='book');
 if(!moves.length)return null;
 const quality=moves.reduce((sum,m)=>sum+m.accuracy,0)/moves.length;
 const base=reviewRatings({WhiteElo:elo}).w??1500;
 const expected=Math.min(96,55+base/70);
 const adjustment=(quality-expected)*32*Math.min(1,Math.sqrt(moves.length/12));
 return Math.max(100,Math.min(4000,Math.round((base+adjustment)/50)*50));
}

export function reviewRatings(headers:Partial<Record<string,string>>):ReviewRatings{
 const elo=(value?:string)=>value&&/^\d{1,4}$/.test(value)&&Number(value)>=100&&Number(value)<=4000?Number(value):undefined;
 return {w:elo(headers.WhiteElo),b:elo(headers.BlackElo)};
}
function chance(score:number,rating=1500){
 // Scale the local expected score curve so lower-rated players need a larger lead.
 const scale=250*Math.max(.7,Math.min(1.35,1+(1500-rating)/3500));
 return 100/(1+Math.exp(-Math.max(-2000,Math.min(2000,score))/scale));
}
function gradeByExpectedLoss(loss:number):MoveGrade{
 if(loss>=20)return 'blunder';
 if(loss>=10)return 'mistake';
 if(loss>=5)return 'inaccuracy';
 if(loss>=2)return 'good';
 return 'excellent';
}
function missedWin(color:'w'|'b',before:PositionReview,after:PositionReview,previous?:PositionReview,rating?:number){
 const sign=color==='w'?1:-1;
 if(!before.best||after.mate!==null)return false;
 const start=before.score*sign,end=after.score*sign,prior=previous&&previous.score*sign;
 if((before.mate??0)*sign>0)return end<250;
 if(prior===undefined)return start>=300&&end<=100;
 const gain=start-prior,drop=start-end;
 if(drop<100)return false;
 // The opponent allowed a recovery from a lost position, then we gave it straight back.
 if(prior<=-250&&start>=-100&&end<=-250)return true;
 if(start<150||end< -100)return false;
 // A new advantage, or an immediate tactical opening in a position already ahead.
 if(gain>=100&&end<=prior+50&&chance(start,rating)-chance(end,rating)>=7)return true;
 if(gain>=50&&start>=180&&end<=50&&prior<=150)return true;
 return gain>=120&&drop>=200&&end<300;

}
export function addMissesToSavedReview(review:GameReview,ratings:ReviewRatings={}):GameReview{
 const moves=review.moves.map((move,i)=>{
  if(move.forcedFork)return move;
  if((move.grade==='mistake'||move.grade==='blunder')&&missedWin(move.color,move.before,move.after,review.moves[i-2]?.after??(i===1?review.initial:undefined),ratings[move.color])){
   return {...move,grade:'miss' as const};
  }
  return move;
 });
 return {...review,moves};
}
// Confirm a checking fork against every legal evasion, including captures
// of the attacker and interpositions. Credit material won on the original move.
function forcedForkLoss(move:Move,after:PositionReview){
 if(!after.best)return;
 const board=new Chess(move.after);
 const check=board.moves({verbose:true}).find(m=>m.lan===after.best&&m.san.endsWith('+'));
 if(!check)return;
 board.move(check);
 const defenses=board.moves({verbose:true});
 if(!defenses.length)return;
 const credit=move.captured?values[move.captured]:0;
 for(const type of ['q','r'] as const){
  for(const square of board.findPiece({type,color:move.color})){
   if(!board.attackers(square,check.color).includes(check.to))continue;
   if(defenses.every(reply=>{
    if(reply.from===square||reply.to===check.to)return false;
    const line=new Chess(reply.after);
    if(!line.moves({verbose:true}).some(m=>m.from===check.to&&m.to===square))return false;
    const won=reply.captured?values[reply.captured]:0;
    return exchangeGain(line,square)-credit-won>=180;
   }))return type;
  }
 }
}
export function classifyMove(m:Move,before:PositionReview,after:PositionReview,isBook:boolean,previous?:PositionReview,recentMoves:readonly Move[]=[],rating?:number):{grade:MoveGrade;trick?:Trick;forcedFork?:"q"|"r";loss:number;accuracy:number}{
 const sign=m.color==='w'?1:-1,cpLoss=Math.max(0,(before.score-after.score)*sign);
 const afterChance=chance(after.score*sign,rating);
 const loss=Math.max(0,chance(before.score*sign,rating)-afterChance);
 const accuracyLoss=before.best===m.from+m.to+(m.promotion||'')?0:loss;
 const accuracy=Math.max(0,Math.min(100,103.1668*Math.exp(-0.04354*accuracyLoss)-3.1668));
 if(isBook)return {grade:'book',loss:cpLoss,accuracy};
 const uci=m.from+m.to+(m.promotion||''),best=before.best===uci;
 // A checking fork with real material loss outweighs club-level leniency.
 if(!best&&loss>=20&&cpLoss>=200&&before.mate===null&&after.mate===null&&after.best){
  const forcedFork=forcedForkLoss(m,after);
  if(forcedFork)return {grade:'blunder',forcedFork,loss:cpLoss,accuracy};
 }
 // Brilliant requires a sound non-pawn sacrifice, a real choice and sufficient search depth.
 const alternativeChance=before.alternativeScore===undefined?undefined:chance(before.alternativeScore*sign,rating);
 const sound=before.depth>=10&&after.depth>=10&&after.score*sign>=-50;
 const experience=Math.max(-1,Math.min(1,((rating??1500)-1500)/700));
 const nearlyBest=loss<3-experience||best&&cpLoss<=35;
 const competitive=alternativeChance===undefined?before.score*sign<500:alternativeChance<85;
 const candidate=!!before.best&&sound&&nearlyBest;
 // Use only the position and best defence, never the reply played in the game.
 // A large gap to the runner-up can matter even when both win probabilities saturate.
 const clearAdvantage=best&&cpLoss<=100&&before.mate===null&&after.mate===null&&
  before.alternativeScore!==undefined&&Math.min(before.score*sign,after.score*sign)-before.alternativeScore*sign>=values.n;
 const direct=candidate&&(competitive||clearAdvantage)&&cpLoss<=150&&sacrifice(m,recentMoves);
 // In a forced mating attack the king can take an undefended piece instead
 // of fleeing. Mate against best defence covers every legal king capture.
 const kingOffer=candidate&&best&&m.san.endsWith('+')&&after.mate!==null&&after.mate*sign>0&&
  new Chess(m.after).moves({verbose:true}).some(reply=>reply.piece==='k'&&reply.captured&&reply.to!==m.to&&
   values[reply.captured]-(m.captured?values[m.captured]:0)>=180);
 // In winning positions require a concrete tactical follow-up and a small
 // evaluation gap. Don't let a saturated win probability hide a big loss.
 const indirect=candidate&&!direct&&(best||cpLoss<=150)&&
  (before.mate===null||after.mate!==null)&&indirectOffer(m,after);
 const brilliant=(direct||kingOffer||indirect)&&new Chess(m.before).moves().length>1;
 const last=recentMoves.at(-1);
 const recapture=!!m.captured&&last?.to===m.to&&!!last.captured;
 const alternative=before.alternativeScore===undefined?undefined:before.alternativeScore*sign;
 const margin=alternative===undefined?0:after.score*sign-alternative;
 const critical=alternative!==undefined&&alternativeChance!==undefined&&(afterChance-alternativeChance>=16+experience*4
  ||after.score*sign>=250&&alternative<250&&margin>=80
  ||after.score*sign>=-100&&alternative< -120&&margin>=50);
 const conversion=m.captured&&before.score*sign>=250&&after.score*sign>=250;
 const onlyDefense=alternative!==undefined&&alternative<=-350&&margin>=200&&after.score*sign>=-200;
 const great=best&&!recapture&&!conversion&&before.depth>=10&&after.depth>=10&&loss<2&&(onlyDefense||after.score*sign>=-100&&critical);
 // A decisive transition is more serious than a similar change in an already lost position.
 const decisive=before.score*sign> -100&&after.score*sign<=-250&&loss>=14;
 // In a lost position the probability curve flattens. A free piece still merits feedback.
 const dropsPiece=!best&&cpLoss>=200&&after.mate===null&&after.score*sign<0&&after.best?.slice(2,4)===m.to&&sacrifice(m);
 // A check fork can leave a winning capture on the next turn even when the evaluation was already high.
 const own=recentMoves.at(-2);
 const forkMiss=!best&&own?.san.endsWith('+')&&before.best?.slice(0,2)===own.to
  &&before.score*sign>=200&&Math.abs(after.score)<=100&&after.mate===null&&!!before.best
  &&values[new Chess(m.before).get(before.best.slice(2,4) as Move['to'])?.type||'k']>=320;
 const missed=forkMiss||missedWin(m.color,before,after,previous,rating);
 // Distinguish giving up a lead from losing the game outright at club level.
 const collapsed=cpLoss>=500&&after.score*sign<=100;
 const lostLead=!collapsed&&rating!==undefined&&rating<1500&&before.score*sign>=250&&after.score*sign>=0&&after.mate===null;
 const worsening=before.score*sign<=-250&&cpLoss>=125&&after.mate===null&&before.mate===null;
 const grade:MoveGrade=brilliant?'brilliant':great?'great':best?'best':missed?'miss':
  lostLead&&loss>=20?'mistake':decisive||loss>=20?'blunder':dropsPiece||worsening?'mistake':gradeByExpectedLoss(loss);
 if((grade==='good'||grade==='inaccuracy')&&after.score*sign>=-200&&before.depth>=10&&after.depth>=10){
  const trick=trickyThreat(m,before.best,last);
  if(trick)return {grade:'tricky',trick,loss:cpLoss,accuracy};
 }
 return {grade,loss:cpLoss,accuracy};
}
export function assembleReview(moves:Move[],positions:PositionReview[],ratings:ReviewRatings={}):GameReview{
 if(positions.length!==moves.length+1)throw Error('Incomplete review');
 const reviewed=moves.map((m,i)=>{
  const before=positions[i],after=positions[i+1];
  let bestSan:string|null=null;
  if(before.best)try{bestSan=new Chess(m.before).move({from:before.best.slice(0,2),to:before.best.slice(2,4),promotion:before.best[4]}).san}catch{}
  const classification=classifyMove(m,before,after,bookMove(moves,i+1),positions[i-1],moves.slice(Math.max(0,i-2),i),ratings[m.color]);
  return {ply:i+1,san:m.san,from:m.from,to:m.to,color:m.color,...classification,best:before.best,bestSan,before,after};
 });
 const accuracy=(color:'w'|'b')=>{const selected=reviewed.filter(m=>m.color===color);return selected.length?Math.round(selected.reduce((n,m)=>n+m.accuracy,0)/selected.length):100};
 return {classifier,version:reviewVersion,engine:reviewEngine,initial:positions[0],moves:reviewed,accuracy:{w:accuracy('w'),b:accuracy('b')}};
}
export function reviewDay(now=Date.now()){return new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Brussels',year:'numeric',month:'2-digit',day:'2-digit'}).format(now)}
export function reviewReset(now=Date.now()){let low=now,high=now+27*3600000;const day=reviewDay(now);while(high-low>1000){const mid=Math.floor((low+high)/2);if(reviewDay(mid)===day)low=mid;else high=mid}return high}

// Practice only a legal engine alternative, never a repetition of the played move.
export function practiceMoves(items:MoveReview[],side?:'w'|'b'){
 return items.filter(m=>(!side||m.color===side)&&['miss','mistake','blunder','inaccuracy'].includes(m.grade)
  &&m.best&&m.bestSan&&m.bestSan!==m.san);
}
