import {assembleReview,bookMove,classifyMove,parseReviewGame,sacrifice,type PositionReview} from './game-review';
export function parseEngineInfo(line:string,turn:'w'|'b'):PositionReview|null{
 if(!line.startsWith('info ')||/\b(?:lowerbound|upperbound)\b/.test(line))return null;
 const depth=line.match(/\bdepth (\d+)/),score=line.match(/\bscore (cp|mate) (-?\d+)/),pv=line.match(/\bpv (.+)/);if(!depth||!score)return null;
 const value=Number(score[2]),sign=turn==='w'?1:-1,mate=score[1]==='mate'?value*sign:null;
 return {depth:Number(depth[1]),mate,score:mate===null?value*sign:(mate===0?-sign:Math.sign(mate))*(100000-Math.abs(mate)*100),best:pv?.[1].split(' ')[0]||null,pv:pv?.[1].split(' ').slice(0,12)||[]};
}
export class ReviewEngine{
 private worker:Worker;private receive:((line:string)=>void)|null=null;private fail:((error:Error)=>void)|null=null;
 constructor(){this.worker=new Worker('/engines/stockfish-19-lite-single.js');this.worker.onmessage=e=>this.receive?.(String(e.data));this.worker.onerror=()=>this.fail?.(Error('تعذر تشغيل محرك التحليل'))}
 private wait(command:string,done:(line:string)=>boolean,onLine?:(line:string)=>void,timeout=30000){return new Promise<void>((resolve,reject)=>{const timer=setTimeout(()=>{this.receive=null;reject(Error('انتهت مهلة محرك التحليل'))},timeout);const clear=()=>{clearTimeout(timer);this.fail=null;this.receive=null};this.fail=error=>{clear();reject(error)};this.receive=line=>{onLine?.(line);if(done(line)){clear();resolve()}};this.worker.postMessage(command)})}
 async ready(){await this.wait('uci',l=>l==='uciok');this.worker.postMessage('setoption name Hash value 32');this.worker.postMessage('setoption name Threads value 1');await this.wait('isready',l=>l==='readyok')}
 private async search(fen:string,depth:number,movetime:number){
  const turn=fen.split(' ')[1] as 'w'|'b';
  this.worker.postMessage('position fen '+fen);
  const result:{latest:PositionReview|null}={latest:null};
  await this.wait(`go depth ${depth} movetime ${movetime}`,line=>line.startsWith('bestmove '),line=>{
   const info=parseEngineInfo(line,turn);
   if(info&&(!result.latest||info.depth>=result.latest.depth))result.latest=info;
  });
  if(!result.latest)throw Error('تعذر تقييم إحدى النقلات');
  return result.latest;
 }
 async analyze(pgn:string,onProgress:(done:number,total:number)=>void){
  const {moves,fens}=parseReviewGame(pgn),positions:PositionReview[]=[];
  const maxDeepPositions=Math.min(24,fens.length);
  const total=fens.length+maxDeepPositions;
  this.worker.postMessage('ucinewgame');
  for(const fen of fens){
   positions.push(await this.search(fen,20,900));
   onProgress(positions.length,total);
  }

  // Check sacrifices first, then revisit the largest evaluation losses.
  const candidates=moves.flatMap((move,i)=>{
   if(bookMove(moves,i+1))return [];
   const {grade,loss}=classifyMove(move,positions[i],positions[i+1],false);
   const isSacrifice=sacrifice(move);
   return isSacrifice||grade==='blunder'||grade==='mistake'?[{i,isSacrifice,loss}]:[];
  }).sort((a,b)=>Number(b.isSacrifice)-Number(a.isSacrifice)||b.loss-a.loss);
  const deepPositions=new Set<number>();
  for(const {i} of candidates){
   const pair=[i,i+1].filter(index=>!deepPositions.has(index));
   if(deepPositions.size+pair.length>maxDeepPositions)continue;
   for(const index of pair)deepPositions.add(index);
  }

  let done=fens.length;
  for(const index of deepPositions){
   const deeper=await this.search(fens[index],24,2000);
   if(deeper.depth>=positions[index].depth)positions[index]=deeper;
   onProgress(++done,total);
  }
  onProgress(total,total);
  return assembleReview(moves,positions);
 }
 terminate(){this.fail?.(Error('تم إيقاف التحليل'));this.worker.terminate()}
}
