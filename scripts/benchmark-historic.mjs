import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import ts from 'typescript';
const require=createRequire(import.meta.url),compile=p=>ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const review={};vm.runInNewContext(compile('lib/game-review.ts'),{exports:review,require,Intl,Date,console});
const stockfish={},engineContext={exports:stockfish,require:p=>p==='./game-review'?review:require(p),console,setTimeout,clearTimeout};vm.runInNewContext(compile('lib/stockfish-review.ts'),engineContext);
// Run from the project root. Optional zero-based shard and shard count.
const archive=JSON.parse(fs.readFileSync('data/historic-games.json','utf8'));
const [part=0,count=1]=process.argv.slice(2).map(Number);
const deep=process.env.DEEP==='1',classics=process.env.CLASSICS==='1';
const child=spawn(process.execPath,['node_modules/stockfish/bin/stockfish-19-'+(deep?'':'lite-')+'single.js'],{stdio:['pipe','pipe','inherit']});
let receive,buffer='';
child.stdout.on('data',chunk=>{
 buffer+=chunk;
 for(;;){
  const at=buffer.indexOf('\n');if(at<0)break;
  const line=buffer.slice(0,at).trim();buffer=buffer.slice(at+1);receive?.(line);
 }
});
engineContext.Worker=class{
 constructor(){receive=line=>this.onmessage?.({data:line})}
 postMessage(command){child.stdin.write(command+'\n')}
 terminate(){}
};
const engine=new stockfish.ReviewEngine(deep?'full':'quick');
try{
 await engine.ready();
 const pool=archive.map((game,i)=>({game,i})).filter(({i})=>![0,2,3,11,166,242].includes(i));
 const cases=deep?Array.from({length:48},(_,k)=>pool[Math.floor(k*pool.length/48)]):archive.map((game,i)=>({game,i}));
 for(const [index,{game,i}] of cases.entries()){
  if(index%count!==part||classics&&i>=20)continue;
  const {moves,headers}=review.parseReviewGame(game.pgn);
  if(!deep){
   const result=await engine.analyze(game.pgn,()=>{},classics?12:7);
   assert.equal(result.moves.length,moves.length);
   assert(result.moves.every(m=>m.accuracy>=0&&m.accuracy<=100&&review.gradeLabels[m.grade]));
   console.log(JSON.stringify({i,n:moves.length,accuracy:result.accuracy,brilliant:result.moves.filter(m=>m.grade==='brilliant').map(m=>[m.ply,m.san])}));
   continue;
  }
  // Sample a non-opening decision from each game. Compare standalone
  // depth 16 with a fresh depth 18 search, no access to the actual reply.
  const ply=Math.floor(moves.length*(.35+.4*((index*17)%47)/47));
  const move=moves[ply],rating=review.reviewRatings(headers)[move.color];
  const output={i,ply:ply+1,san:move.san};
  for(const d of [16,18]){
   child.stdin.write('ucinewgame\n');
   const start=performance.now();
   const a=await engine.search(move.before,d),b=await engine.search(move.after,d);
   const item=review.classifyMove(move,a,b,false,undefined,moves.slice(Math.max(0,ply-2),ply),rating);
   output[d]={grade:item.grade,accuracy:item.accuracy,ms:Math.round(performance.now()-start),
    selected:!!stockfish.reviewPriorities([move],[a,b]).length};
  }
  console.log(JSON.stringify(output));
 }
}finally{child.stdin.end('quit\n');child.kill()}
