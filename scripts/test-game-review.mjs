import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import ts from 'typescript';
const require=createRequire(import.meta.url),compile=p=>ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const review={};vm.runInNewContext(compile('lib/game-review.ts'),{exports:review,require,Intl,Date,console});
const stockfish={},engineContext={exports:stockfish,require:p=>p==='./game-review'?review:require(p),console,setTimeout,clearTimeout};vm.runInNewContext(compile('lib/stockfish-review.ts'),engineContext);
const {Chess}=require('chess.js');
const position=(score,best=null,depth=16)=>({score,best,depth,mate:null,pv:best?[best]:[]});
const initial=new Chess(),first=initial.move('e4');
assert.equal(review.classifyMove(first,position(20,'e2e4'),position(20),true).grade,'book');
assert.equal(review.classifyMove(first,position(20,'e2e4'),position(20),false).grade,'best');
assert.equal(review.classifyMove(first,position(20,'d2d4'),position(15),false).grade,'excellent');
assert.equal(review.classifyMove(first,position(20,'d2d4'),position(-20),false).grade,'good');
assert.equal(review.classifyMove(first,position(20,'d2d4'),position(-70),false).grade,'inaccuracy');
assert.equal(review.classifyMove(first,position(20,'d2d4'),position(-150),false).grade,'mistake');
assert.equal(review.classifyMove(first,position(20,'d2d4'),position(-400),false).grade,'blunder');
const blackGame=new Chess();blackGame.move('e4');const blackMove=blackGame.move('e5');assert.equal(review.classifyMove(blackMove,position(-20,'c7c5'),position(400),false).grade,'blunder','black score perspective');
const sacGame=new Chess('6k1/5ppp/8/8/8/8/5PPP/3Q2K1 w - - 0 1'),sac=sacGame.move('Qd8+');assert.equal(review.sacrifice(sac),false,'checking alone is not brilliant');
const hanging=new Chess('6k1/5ppp/8/4p3/8/8/5PPP/3Q2K1 w - - 0 1'),sacrifice=hanging.move('Qd4');assert(review.sacrifice(sacrifice),'queen offered to pawn');assert.equal(review.classifyMove(sacrifice,position(0,'d1d4'),position(0),false).grade,'brilliant');assert.notEqual(review.classifyMove(sacrifice,position(0,'d1d4',4),position(0,null,4),false).grade,'brilliant','shallow search never brilliant');
const opening=new Chess();for(const m of ['e4','e5','Nf3','Nc6','Bb5'])opening.move(m);assert(review.bookMove(opening.history({verbose:true}),5));opening.move('a5');assert(!review.bookMove(opening.history({verbose:true}),6));
assert.equal(stockfish.parseEngineInfo('info depth 15 score cp 123 pv e7e5 g1f3','b').score,-123);assert.equal(stockfish.parseEngineInfo('info depth 15 score mate 2 pv a1a8','b').mate,-2);assert.equal(stockfish.parseEngineInfo('info depth 12 score cp 50 lowerbound pv a1a2','w'),null);
assert.equal(review.reviewDay(Date.parse('2026-11-01T22:59:59Z')),'2026-11-01');assert.equal(review.reviewDay(Date.parse('2026-11-01T23:00:00Z')),'2026-11-02');
for(const timestamp of ['2026-03-29T00:00:00Z','2026-10-25T00:00:00Z']){const now=Date.parse(timestamp),reset=review.reviewReset(now);assert.notEqual(review.reviewDay(reset),review.reviewDay(now));assert.equal(review.reviewDay(reset-1000),review.reviewDay(now),'DST midnight boundary')}
console.log('PASS: all eight move classes, black perspective, real sacrifice/depth guard, exact book prefixes, UCI signs and Belgium/DST reset.');
const sql=new DatabaseSync(':memory:');for(const file of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())sql.exec(fs.readFileSync('drizzle/'+file,'utf8'));
const db={withSession(){return this},prepare(query){return {args:[],bind(...args){this.args=args;return this},async first(){return sql.prepare(query).get(...this.args)||null},async all(){return {results:sql.prepare(query).all(...this.args)}},async run(){return {meta:{changes:Number(sql.prepare(query).run(...this.args).changes)}}}}}};
const catalog={};vm.runInNewContext(compile('lib/benefit-catalog.ts'),{exports:catalog,structuredClone});
const emblems={};vm.runInNewContext(compile('lib/winner-emblems.ts'),{exports:emblems,Date});
const titleCatalogModule={};vm.runInNewContext(compile('lib/title-catalog.ts'),{exports:titleCatalogModule,structuredClone,Date});
const benefitLib={};vm.runInNewContext(compile('lib/benefits.ts'),{exports:benefitLib,require:p=>p==='./title-catalog'?titleCatalogModule:p==='./winner-emblems'?emblems:p==='./benefit-catalog'?catalog:p==='./rewards'?{tournamentRewards:()=>[]}:require(p),structuredClone,Date,console});
let uid='a';const api={};vm.runInNewContext(compile('app/api/game-review/route.ts'),{exports:api,require(p){if(p==='cloudflare:workers')return {env:{DB:db}};if(p.endsWith('player-auth'))return {getPlayerUser:async()=>uid?{userId:uid}:null};if(p.endsWith('community'))return {response:(x,status=200)=>Response.json(x,{status}),limited:async()=>false};if(p.endsWith('game-review'))return review;if(p.endsWith('benefits'))return benefitLib;throw Error(p)},crypto,TextEncoder,Date,Intl,Request,Response,URL,console});
const pgn=(id=0)=>`[Event "Test ${id}"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 1-0`;
async function call(action,extra={},origin='https://test.site'){const r=await api.POST(new Request('https://test.site/api/game-review',{method:'POST',headers:{Origin:origin},body:JSON.stringify({action,pgn:pgn(),...extra})}));return {status:r.status,...await r.json()}}
uid=null;assert.equal((await api.GET()).status,401);assert.equal((await call('start')).status,401);uid='a';assert.equal((await call('start',{},'https://bad.site')).status,403);assert.equal((await call('start',{pgn:'1. e4 *'})).status,400);
let claim=await call('start');assert.equal(claim.status,200);assert.equal(claim.remaining,2);assert.equal((await call('start')).status,409);
let releases=await call('release',{id:claim.id,lease:'wrong'});assert.equal(releases.remaining,2);uid='b';assert.equal((await call('release',{id:claim.id,lease:claim.lease})).remaining,3);uid='a';assert.equal((await (await api.GET()).json()).remaining,2);
assert.equal((await call('release',{id:claim.id,lease:claim.lease})).remaining,3,'failure refund');
const parallel=await Promise.all(Array.from({length:5},(_,i)=>call('start',{pgn:pgn(i)})));assert.equal(parallel.filter(r=>r.status===200).length,3);assert.equal(parallel.filter(r=>r.status===429).length,2,'atomic across tabs');
claim=parallel[0];assert.equal((await call('complete',{lease:claim.lease,review:{version:review.reviewVersion,moves:[]}})).status,400);
const parsed=review.parseReviewGame(pgn()),positions=parsed.fens.map(()=>position(0,'a2a3')),complete=review.assembleReview(parsed.moves,positions);
let done=await call('complete',{lease:claim.lease,review:complete});assert.equal(done.status,200);assert.equal(done.remaining,0);assert.equal((await call('start')).status,200,'saved review can reopen at zero quota');assert.equal((await call('lookup')).review.moves.length,4);
assert.equal((await call('release',{id:claim.id,lease:claim.lease})).remaining,0,'completed reviews cannot be refunded');uid='b';assert.equal((await call('lookup')).review,null,'saved reviews isolated by user');assert.equal((await (await api.GET()).json()).remaining,3);
uid='a';sql.prepare('UPDATE game_reviews SET created=? WHERE result IS NULL').run(Date.now()-16*60000);assert.equal((await (await api.GET()).json()).remaining,2,'abandoned leases expire');assert.equal((await call('start',{pgn:pgn(4)})).status,200);
console.log('PASS: auth/origin, finished games only, atomic 3/day quota, isolated accounts, active lease protection, failure refund, saved review reuse and expired-lease recovery.');
const historic=JSON.parse(fs.readFileSync('data/historic-games.json','utf8'))[0].pgn;
uid='spectator';const historicalClaim=await call('start',{pgn:historic});assert.equal(historicalClaim.status,200);assert.equal(historicalClaim.remaining,2,'spectator pays from own quota');
const historicParsed=review.parseReviewGame(historic),historicReview=review.assembleReview(historicParsed.moves,historicParsed.fens.map(()=>position(0,null)));
const historicalDone=await call('complete',{pgn:historic,lease:historicalClaim.lease,review:historicReview});assert.equal(historicalDone.status,200);assert.equal(historicalDone.review.moves.length,historicParsed.moves.length);
assert.equal((await call('start',{pgn:historic})).remaining,2,'saved historical analysis opens without another charge');uid='other-spectator';assert.equal((await call('lookup',{pgn:historic})).review,null);assert.equal((await (await api.GET()).json()).remaining,3,'other viewers retain their own credits');
console.log('PASS: complete real historical PGN review, spectator-owned quota, saved historical reuse without charge and separate viewer balances.');
sql.close();
// Exercise the actual distributed WASM engine, including terminal positions.
const child=spawn(process.execPath,['node_modules/stockfish/bin/stockfish-19-lite-single.js'],{stdio:['pipe','pipe','pipe']});let buffer='',receive=null;child.stdout.on('data',chunk=>{buffer+=chunk;for(;;){const at=buffer.indexOf('\n');if(at<0)break;const line=buffer.slice(0,at).trim();buffer=buffer.slice(at+1);receive?.(line)}});let errors='';child.stderr.on('data',x=>errors+=x);
function command(text,done,onLine){return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{child.kill();reject(Error('Stockfish timeout: '+errors))},15000);receive=line=>{onLine?.(line);if(done(line)){clearTimeout(timer);receive=null;resolve()}};child.stdin.write(text+'\n')})}
try{await command('uci',l=>l==='uciok');await command('isready',l=>l==='readyok');for(const fen of [new Chess().fen(),'7k/6Q1/5K2/8/8/8/8/8 b - - 0 1','7k/5K2/6Q1/8/8/8/8/8 b - - 0 1']){child.stdin.write('position fen '+fen+'\n');let evaluation=null;await command('go depth 12 movetime 250',l=>l.startsWith('bestmove'),l=>{const info=stockfish.parseEngineInfo(l,fen.split(' ')[1]);if(info)evaluation=info});assert(evaluation,'engine emits usable evaluation for '+fen)}
 const searches=[],progress=[];
 engineContext.Worker=class{
  constructor(){receive=line=>this.onmessage?.({data:line})}
  postMessage(command){if(command.startsWith('go '))searches.push(command);child.stdin.write(command+'\n')}
  terminate(){}
 };
 const engine=new stockfish.ReviewEngine();
 await engine.ready();
 const result=await engine.analyze('[SetUp "1"]\n[FEN "6k1/5ppp/8/4p3/8/8/5PPP/3Q2K1 w - - 0 1"]\n\n1. Qd4 *',(done,total)=>progress.push(done/total));
 engine.terminate();
 assert.deepEqual(searches,['go depth 20 movetime 900','go depth 20 movetime 900','go depth 24 movetime 2000','go depth 24 movetime 2000'],'the review searches both sides of a potential sacrifice more deeply');
 assert.equal(result.moves[0].san,'Qd4');
 assert(progress.every((value,i)=>!i||value>=progress[i-1]));
 assert.equal(progress.at(-1),1);
}finally{child.stdin.end('quit\n');child.kill()}
console.log('PASS: real Stockfish 19 WASM loads and evaluates normal, checkmate and stalemate positions, and runs the deeper review pass.');
