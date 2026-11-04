import {Chess,type PieceSymbol} from 'chess.js';
const values:Record<string,number>={p:100,n:320,b:330,r:500,q:900,k:0};
export function evaluate(c:Chess,checkStalemate=true){
 if(c.isCheckmate())return c.turn()==='w'?-100000:100000;if(c.isInsufficientMaterial()||c.isThreefoldRepetition()||c.isDrawByFiftyMoves()||checkStalemate&&c.isStalemate())return 0;
 let score=0;for(const row of c.board())for(const p of row)if(p){const file=p.square.charCodeAt(0)-97,rank=Number(p.square[1])-1,advance=p.color==='w'?rank:7-rank,center=3.5-Math.abs(file-3.5)+3.5-Math.abs(rank-3.5);score+=(p.color==='w'?1:-1)*(values[p.type]+(p.type==='p'?advance*8:p.type==='n'||p.type==='b'?center*6:0))}return score;
}
function matingEndgame(c:Chess){
 const pieces=c.board().flat().filter(p=>p!==null);
 if(pieces.length!==3)return 0;
 const major=pieces.find(p=>p.type==='q'||p.type==='r');
 if(!major)return 0;
 const attacker=pieces.find(p=>p.type==='k'&&p.color===major.color)!;
 const defender=pieces.find(p=>p.type==='k'&&p.color!==major.color)!;
 const file=defender.square.charCodeAt(0)-97,rank=Number(defender.square[1])-1;
 const kingDistance=Math.max(Math.abs(attacker.square.charCodeAt(0)-defender.square.charCodeAt(0)),Math.abs(Number(attacker.square[1])-Number(defender.square[1])));
 const edgeDistance=Math.min(file,7-file,rank,7-rank);
 const rookFile=major.square.charCodeAt(0)-97,rookRank=Number(major.square[1])-1;
 const width=file<rookFile?rookFile:file>rookFile?7-rookFile:8;
 const height=rank<rookRank?rookRank:rank>rookRank?7-rookRank:8;
 return (major.color==='w'?1:-1)*(200-4*width*height-14*edgeDistance-12*kingDistance);
}
// chess.js is pinned to 1.4.0. Search uses its legal move representation
// so only the root produces SAN and move objects with before/after FENs.
type SearchMove={from:number;to:number;piece:PieceSymbol;captured?:PieceSymbol;promotion?:PieceSymbol};
type SearchBoard={
 _moves():SearchMove[];
 _moveToSan(move:SearchMove,moves:SearchMove[]):string;
 _makeMove(move:SearchMove):void;
 _undoMove():void;
 _hash:bigint;
 _incPositionCount():void;
 _decPositionCount(hash:bigint):void;
};
export type EngineResult={move:string|null;score:number;depth:number;nodes:number;candidates:{move:string;score:number}[]};
export function search(position:string|Chess,depth=2,budget=1500,{minimumDepth=1,candidateMargin=0,maxNodes=Infinity,tacticalDepth=0}={}):EngineResult{
 const c=typeof position==='string'?new Chess(position):position,deadline=Date.now()+budget;let nodes=0,aborted=false,enforceBudget=false;
 const board=c as unknown as SearchBoard;
 const useMatingEval=tacticalDepth>0&&c.board().flat().filter(Boolean).length===3;
 function priority(m:SearchMove){return (m.captured?10*values[m.captured]-values[m.piece]:0)+(m.promotion?values[m.promotion]:0)}
 function sorted(){return board._moves().sort((a,b)=>priority(b)-priority(a))}
 function make(move:SearchMove){board._makeMove(move);board._incPositionCount()}
 function undo(){const hash=board._hash;board._undoMove();board._decPositionCount(hash)}
 function walk(d:number,alpha:number,beta:number,ply:number,extension:number):number{
 // Worker clocks only advance after I/O. Enforce the node budget even
 // while completing the minimum search depth.
 if(nodes>=maxNodes){aborted=true;return 0}
 nodes++;
 if(enforceBudget&&nodes%16===0&&Date.now()>deadline){aborted=true;return 0}
 if(!d&&!tacticalDepth)return evaluate(c,false);
 const moves=sorted(),white=c.turn()==='w',inCheck=c.inCheck();
 if(!moves.length)return inCheck?(white?-100000+ply:100000-ply):0;
 if(c.isInsufficientMaterial()||c.isThreefoldRepetition()||c.isDrawByFiftyMoves())return 0;
 let best=white?-Infinity:Infinity;
 let candidates=moves;
 if(!d){
  const score=evaluate(c,false)+(useMatingEval?matingEndgame(c):0);
  if(!extension)return score;
  if(!inCheck){
   best=score;
   if(white)alpha=Math.max(alpha,best);else beta=Math.min(beta,best);
   if(beta<=alpha)return best;
   candidates=moves.filter(move=>move.captured||move.promotion);
  }
 }
 for(const m of candidates){
  make(m);
  const score=walk(Math.max(0,d-1),alpha,beta,ply+1,d?extension:extension-1);
  undo();
  best=white?Math.max(best,score):Math.min(best,score);
  if(white)alpha=Math.max(alpha,best);else beta=Math.min(beta,best);
  if(beta<=alpha||aborted)break;
 }
 return best;
 }
 let result:EngineResult={move:null,score:evaluate(c),depth:0,nodes,candidates:[]};
 if(c.isGameOver())return result;
 const legal=sorted(),rootMoves=legal.map(move=>({move,san:board._moveToSan(move,legal)}));
 for(let d=1;d<=Math.min(6,Math.max(minimumDepth,depth));d++){
  enforceBudget=d>minimumDepth;
  if(enforceBudget&&Date.now()>=deadline)break;
  const candidates:EngineResult['candidates']=[];
  const white=c.turn()==='w',root=[...rootMoves];
  let best=white?-Infinity:Infinity,move:string|null=null;
  if(result.move)root.sort((a,b)=>Number(b.san===result.move)-Number(a.san===result.move));
  for(const m of root){
   const bound=white?best-candidateMargin:best+candidateMargin;
   make(m.move);
   const score=walk(d-1,white?bound:-Infinity,white?Infinity:bound,1,tacticalDepth);
   undo();
   if(aborted)break;
   // A move that crosses the root bound has an exact score.
   if(d===1||move===null||(white?score>bound:score<bound))candidates.push({move:m.san,score});
   if(move===null||(white?score>best:score<best)){best=score;move=m.san}
  }
  if(aborted)break;
  result={move,score:best,depth:d,nodes,candidates:candidates.sort((a,b)=>white?b.score-a.score:a.score-b.score)};
 }
 return {...result,nodes};
}
