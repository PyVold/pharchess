import {Chess,type Move} from 'chess.js';
import {assembleReview,bookMove,classifyMove,parseReviewGame,defaultReviewSettings,reviewEngines,reviewRatings,type PositionReview,type ReviewDepth,type ReviewEngineMode} from './game-review';
export function parseEngineInfo(line:string,turn:'w'|'b'):PositionReview|null{
 if(!line.startsWith('info ')||/\b(?:lowerbound|upperbound)\b/.test(line))return null;
 const depth=line.match(/\bdepth (\d+)/),score=line.match(/\bscore (cp|mate) (-?\d+)/),pv=line.match(/\bpv (.+)/);if(!depth||!score)return null;
 const value=Number(score[2]),sign=turn==='w'?1:-1,mate=score[1]==='mate'?value*sign:null;
 return {depth:Number(depth[1]),mate,score:mate===null?value*sign:(mate===0?-sign:Math.sign(mate))*(100000-Math.abs(mate)*100),best:pv?.[1].split(' ')[0]||null,pv:pv?.[1].split(' ').slice(0,12)||[]};
}
export class ReviewEngine{
 private worker:Worker;private receive:((line:string)=>void)|null=null;private fail:((error:Error)=>void)|null=null;
 constructor(private mode:ReviewEngineMode=defaultReviewSettings.mode){this.worker=new Worker(mode==='quick'?'/engines/stockfish-19-lite-single.js':'/engines/stockfish-full-worker.js');this.worker.onmessage=e=>this.receive?.(String(e.data));this.worker.onerror=()=>this.fail?.(Error('تعذر تشغيل محرك التحليل'))}
 private wait(command:string,done:(line:string)=>boolean,onLine?:(line:string)=>void,timeout=30000){return new Promise<void>((resolve,reject)=>{const timer=setTimeout(()=>{this.receive=null;reject(Error('انتهت مهلة محرك التحليل'))},timeout);const clear=()=>{clearTimeout(timer);this.fail=null;this.receive=null};this.fail=error=>{clear();reject(error)};this.receive=line=>{onLine?.(line);if(done(line)){clear();resolve()}};this.worker.postMessage(command)})}
 async ready(){await this.wait('uci',l=>l==='uciok',undefined,this.mode==='quick'?30000:180000);this.worker.postMessage('setoption name Hash value '+(this.mode==='quick'?8:32));this.worker.postMessage('setoption name Threads value 1');await this.wait('isready',l=>l==='readyok')}
 private async search(fen:string,depth:number,movetime?:number,rootMoves?:string[]){
  const turn=fen.split(' ')[1] as 'w'|'b';
  this.worker.postMessage('position fen '+fen);
  const result:{latest:PositionReview|null}={latest:null};
  const restriction=rootMoves?` searchmoves ${rootMoves.join(' ')}`:'';
  await this.wait(`go depth ${depth}${movetime?' movetime '+movetime:''}${restriction}`,line=>line.startsWith('bestmove '),line=>{
   const info=parseEngineInfo(line,turn);
   if(info&&(!result.latest||info.depth>=result.latest.depth))result.latest=info;
  },movetime?30000:600000);
  if(result.latest&&!movetime&&result.latest.depth<depth&&new Chess(fen).moves().length)throw Error('تعذر تقييم إحدى النقلات');
  if(!result.latest)throw Error('تعذر تقييم إحدى النقلات');
  return result.latest;
 }
 // Sample both sides across the game to keep the result summary responsive.
 async summarize(pgn:string){
  const {moves,fens}=parseReviewGame(pgn);
  const summary:Partial<Record<'w'|'b',number>>={};
  const positions=new Map<number,PositionReview>();
  for(const color of ['w','b'] as const){
   const indexes=moves.flatMap((move,index)=>move.color===color?[index]:[]);
   if(!indexes.length)continue;
   const count=Math.min(4,indexes.length);
   let accuracy=0;
   for(let sample=0;sample<count;sample++){
    const index=indexes[Math.floor((sample+.5)*indexes.length/count)];
    for(const ply of [index,index+1]){
     if(!positions.has(ply))positions.set(ply,await this.search(fens[ply],7,30));
    }
    accuracy+=classifyMove(moves[index],positions.get(index)!,positions.get(index+1)!,false).accuracy;
   }
   summary[color]=Math.round(accuracy/count);
  }
  return summary;
 }
 async analyzeTrial(move:Move,depth:ReviewDepth){
  const before=await this.search(move.before,depth);
  const after=await this.search(move.after,depth);
  return assembleReview([move],[before,after]).moves[0];
 }
 async analyze(pgn:string,onProgress:(done:number,total:number)=>void,depth:ReviewDepth=defaultReviewSettings.depth){
  const {moves,fens,headers}=parseReviewGame(pgn),positions:PositionReview[]=[];
  const ratings=reviewRatings(headers);
  const maxAlternatives=depth>=12?moves.length:0;
  const total=fens.length+maxAlternatives;
  this.worker.postMessage('ucinewgame');
  for(const fen of fens){
   positions.push(await this.search(fen,depth));
   onProgress(positions.length,total);
  }
  // Compare promising moves against the best legal alternative from the same position.
  for(let i=0;i<maxAlternatives;i++){
   onProgress(fens.length+i,total);
   const move=moves[i],before=positions[i],after=positions[i+1];
   if(before.depth<10||after.depth<10||bookMove(moves,i+1))continue;
   const {grade}=classifyMove(move,before,after,false,positions[i-1],moves.slice(Math.max(0,i-2),i),ratings[move.color]);
   if(grade!=='best'&&grade!=='brilliant')continue;
   const played=move.from+move.to+(move.promotion||'');
   const rootMoves=new Chess(move.before).moves({verbose:true})
    .map(candidate=>candidate.from+candidate.to+(candidate.promotion||''))
    .filter(candidate=>candidate!==played);
   if(!rootMoves.length)continue;
   const targetDepth=depth;
   const alternative=await this.search(move.before,targetDepth,undefined,rootMoves);
   if(alternative.depth>=targetDepth&&alternative.best&&rootMoves.includes(alternative.best)){
    before.alternativeScore=alternative.score;
   }

  }
  onProgress(total,total);
  return {...assembleReview(moves,positions,ratings),engine:reviewEngines[this.mode]};
 }
 terminate(){this.fail?.(Error('تم إيقاف التحليل'));this.worker.terminate()}
}
