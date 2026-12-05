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
const missedTactic=review.classifyMove(first,position(300,'d2d4'),position(10),false,position(0));
assert.equal(missedTactic.grade,'miss');
assert.equal(review.classifyMove(first,position(300,'d2d4'),position(10),false,position(285)).grade,'blunder','squandering a pre-existing advantage is not a new missed opportunity');
assert.equal(review.classifyMove(first,{...position(99900,'d2d4'),mate:1},position(60),false).grade,'miss');
assert.equal(review.classifyMove(first,position(300,'d2d4'),{...position(-99900),mate:-1},false).grade,'blunder','allowing forced mate takes precedence');
assert.equal(review.defaultReviewSettings.depth,16);
const blackGame=new Chess();blackGame.move('e4');const blackMove=blackGame.move('e5');assert.equal(review.classifyMove(blackMove,position(-20,'c7c5'),position(400),false).grade,'blunder','black score perspective');
const sacGame=new Chess('6k1/5ppp/8/8/8/8/5PPP/3Q2K1 w - - 0 1'),sac=sacGame.move('Qd8+');assert.equal(review.sacrifice(sac),false,'checking alone is not brilliant');
const hanging=new Chess('6k1/5ppp/8/4p3/8/8/5PPP/3Q2K1 w - - 0 1'),sacrifice=hanging.move('Qd4');assert(review.sacrifice(sacrifice),'queen offered to pawn');assert.equal(review.classifyMove(sacrifice,position(0,'d1d4'),position(0),false).grade,'brilliant');assert.notEqual(review.classifyMove(sacrifice,position(0,'d1d4',4),position(0,null,4),false).grade,'brilliant','shallow search never brilliant');
const explanations={};vm.runInNewContext(compile('lib/review-explanation.ts'),{exports:explanations,require});
const mateTrap=new Chess();
for(const san of ['f3','e5'])mateTrap.move(san);
const mistake=mateTrap.move('g4');
const mateReply=explanations.reviewLine(mistake.after,['d8h4','a1a8']);
assert.deepEqual(Array.from(mateReply,move=>move.san),['Qh4#'],'a variation stops at the first illegal move');
assert.equal(explanations.reviewMoveExplanation(mistake,{grade:'blunder',before:position(0),after:{...position(-99900),mate:-1}},mateReply[0]).san,'Qh4#');
assert.equal(explanations.reviewScoreText({...position(-100000),mate:0}),'−M0');
const alternative=explanations.reviewLine(mistake.before,['g2g3','b8c6']);
assert.deepEqual(Array.from(alternative,move=>move.san),['g3','Nc6'],'the best alternative starts before the played move');
const captureGame=new Chess();
for(const san of ['e4','d5'])captureGame.move(san);
const pawnLeft=captureGame.move('Nf3');
const [capture]=explanations.reviewLine(pawnLeft.after,['d5e4']);
assert.equal(explanations.reviewMoveExplanation(pawnLeft,{grade:'mistake',before:position(50),after:position(-150)},capture).san,'dxe4');
const translations=JSON.parse(fs.readFileSync('components/translations.json','utf8'));
const immediateMate=explanations.reviewMoveExplanation(mistake,{grade:'blunder',before:position(0),after:{...position(-99900),mate:-1}},mateReply[0]);
for(const locale of ['en','fr'])assert.match(translations[immediateMate.message][locale],/\{move\}/);
const opening=new Chess();for(const m of ['e4','e5','Nf3','Nc6','Bb5'])opening.move(m);assert(review.bookMove(opening.history({verbose:true}),5));opening.move('a5');assert(!review.bookMove(opening.history({verbose:true}),6));
assert.equal(stockfish.parseEngineInfo('info depth 15 score cp 123 pv e7e5 g1f3','b').score,-123);assert.equal(stockfish.parseEngineInfo('info depth 15 score mate 2 pv a1a8','b').mate,-2);assert.equal(stockfish.parseEngineInfo('info depth 12 score cp 50 lowerbound pv a1a2','w'),null);
assert.equal(review.reviewDay(Date.parse('2026-11-01T22:59:59Z')),'2026-11-01');assert.equal(review.reviewDay(Date.parse('2026-11-01T23:00:00Z')),'2026-11-02');
for(const timestamp of ['2026-03-29T00:00:00Z','2026-10-25T00:00:00Z']){const now=Date.parse(timestamp),reset=review.reviewReset(now);assert.notEqual(review.reviewDay(reset),review.reviewDay(now));assert.equal(review.reviewDay(reset-1000),review.reviewDay(now),'DST midnight boundary')}
console.log('PASS: all eight move classes, black perspective, real sacrifice/depth guard, exact book prefixes, UCI signs and Belgium/DST reset.');
const sql=new DatabaseSync(':memory:');for(const file of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())sql.exec(fs.readFileSync('drizzle/'+file,'utf8'));
const db={withSession(){return this},prepare(query){return {args:[],bind(...args){this.args=args;return this},async first(){return sql.prepare(query).get(...this.args)||null},async all(){return {results:sql.prepare(query).all(...this.args)}},async run(){return {meta:{changes:Number(sql.prepare(query).run(...this.args).changes)}}}}}};
const preferences={},appearance={},catalog={};
vm.runInNewContext(compile('lib/preferences.ts'),{exports:preferences});
vm.runInNewContext(compile('lib/review-appearance.ts'),{exports:appearance,require:()=>preferences});
vm.runInNewContext(compile('lib/benefit-catalog.ts'),{exports:catalog,require:p=>p==='./preferences'?preferences:appearance,structuredClone});
const emblems={};vm.runInNewContext(compile('lib/winner-emblems.ts'),{exports:emblems,Date});
const titleCatalogModule={};vm.runInNewContext(compile('lib/title-catalog.ts'),{exports:titleCatalogModule,structuredClone,Date});
const benefitLib={};vm.runInNewContext(compile('lib/benefits.ts'),{exports:benefitLib,require:p=>p==='./title-catalog'?titleCatalogModule:p==='./winner-emblems'?emblems:p==='./benefit-catalog'?catalog:p==='./review-appearance'?appearance:p==='./rewards'?{tournamentRewards:()=>[]}:require(p),structuredClone,Date,console});
let uid='a';const api={};vm.runInNewContext(compile('app/api/game-review/route.ts'),{exports:api,require(p){if(p==='cloudflare:workers')return {env:{DB:db}};if(p.endsWith('player-auth'))return {getPlayerUser:async()=>uid?{userId:uid}:null};if(p.endsWith('community'))return {response:(x,status=200)=>Response.json(x,{status}),limited:async()=>false};if(p.endsWith('game-review'))return review;if(p.endsWith('benefits'))return benefitLib;throw Error(p)},crypto,TextEncoder,Date,Intl,Request,Response,URL,console});
const pgn=(id=0)=>`[Event "Test ${id}"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 1-0`;
const browserPgn=(termination,result='1-0')=>`[White "Alice"]\n[Black "Bob"]\n[Result "${result}"]\n[Termination "${termination}"]\n\n1. e4 e5 ${result}`;
for(const [termination,reason] of [['Alice won by resignation','resign'],['Alice won on time','time'],['Time forfeit','time'],['Normal',null],['Alice won by checkmate','mate']]){
 const outcome=review.parseReviewGame(browserPgn(termination)).outcome;
 assert.equal(outcome.winner,'w');
 assert.equal(outcome.result,'1-0');
 assert.equal(outcome.reason,reason);
}
assert.equal(review.parseReviewGame(browserPgn('Draw by agreement','1/2-1/2')).outcome.reason,'agreement');
const mateOutcome=review.parseReviewGame('1. f3 e5 2. g4 Qh4# 0-1').outcome;
assert.equal(mateOutcome.reason,'mate');
assert.equal(mateOutcome.winner,'b');
assert.equal(review.parseReviewGame('1. e4 *').outcome,null);
const nativePgn='[PharChessTermination "white-win-resign"]\n'+pgn();
assert.equal(review.parseReviewGame(nativePgn).outcome.reason,'resign');
async function call(action,extra={},origin='https://test.site'){const r=await api.POST(new Request('https://test.site/api/game-review',{method:'POST',headers:{Origin:origin},body:JSON.stringify({action,pgn:pgn(),...extra})}));return {status:r.status,...await r.json()}}
uid=null;assert.equal((await api.GET()).status,401);assert.equal((await call('start')).status,401);uid='a';assert.equal((await call('start',{},'https://bad.site')).status,403);assert.equal((await call('start',{pgn:'1. e4 *'})).status,400);
assert.equal((await (await api.GET()).json()).unlimited,true);
assert.equal((await (await api.GET(new Request('https://test.site/api/game-review?offer=1'))).json()).daily,null);
const sameGame=await Promise.all([call('start'),call('start')]);
assert.deepEqual(sameGame.map(r=>r.status).sort(),[200,409]);
let claim=sameGame.find(r=>r.status===200);
await call('release',{id:claim.id,lease:'wrong'});
uid='b';await call('release',{id:claim.id,lease:claim.lease});
uid='a';assert.equal((await call('start')).status,409,'only the owning account with the matching lease can release');
await call('release',{id:claim.id,lease:claim.lease});
const parallel=await Promise.all(Array.from({length:5},(_,i)=>call('start',{pgn:pgn(i)})));
assert(parallel.every(r=>r.status===200),'distinct games do not share a quota');
claim=parallel[0];assert.equal((await call('complete',{lease:claim.lease,review:{version:review.reviewVersion,moves:[]}})).status,400);
const parsed=review.parseReviewGame(pgn()),positions=parsed.fens.map(()=>position(0,'a2a3')),complete=review.assembleReview(parsed.moves,positions);
const done=await call('complete',{lease:claim.lease,review:complete});
assert.equal(done.status,200);
sql.prepare("UPDATE game_reviews SET source='daily' WHERE id=?").run(claim.id);
await call('release',{id:claim.id,lease:claim.lease});
assert.equal((await call('start')).review.moves.length,4,'saved legacy reviews still reopen');
assert.equal((await call('lookup',{pgn:nativePgn})).review.moves.length,4,'additional outcome metadata reuses the stored review');
const lite12={mode:'quick',depth:12},full12={mode:'full',depth:12},lite24={mode:'quick',depth:24};
assert.equal((await call('lookup',{settings:review.defaultReviewSettings})).review.engine,'Stockfish 19 Full');
assert.equal((await call('lookup',{settings:lite12})).review,null);
const liteClaim=await call('start',{settings:lite12});
assert.equal(liteClaim.status,200);
assert.equal((await call('complete',{settings:full12,lease:liteClaim.lease,review:complete})).status,400);
assert.equal((await call('complete',{settings:lite12,lease:liteClaim.lease,review:complete})).review.engine,'Stockfish 19 Lite');
assert.equal((await call('lookup',{settings:lite12})).review.engine,'Stockfish 19 Lite');
assert.equal((await call('lookup',{settings:full12})).review,null);
assert.equal((await call('lookup',{settings:lite24})).review,null);
const full24={mode:'full',depth:24};
const maxClaim=await call('start',{settings:full24});
assert.equal(maxClaim.status,200,'depth 24 keeps a separate cache from the new default');
const tactics=review.parseReviewGame('1. f3 e5 2. g4 Nf6 *');
const tacticalPositions=[position(0),position(0),position(0),{...position(-99900,'d8h4'),mate:-1},position(-50)];
const freshTactics=review.assembleReview(tactics.moves,tacticalPositions);
assert.equal(freshTactics.moves[3].grade,'miss');
assert.equal(freshTactics.moves[3].bestSan,'Qh4#');
const cachedReview={...complete,moves:[
 {...complete.moves[0],grade:'best'},
 {...complete.moves[1],grade:'blunder',before:position(-300,'c7c5'),after:position(0)},
 ...complete.moves.slice(2)
]};
sql.prepare('UPDATE game_reviews SET result=? WHERE id=?').run(JSON.stringify(cachedReview),claim.id);
assert.equal((await call('lookup')).review.moves[1].grade,'miss','cached reviews recover missed opportunities from saved engine evaluations');
assert.equal((await call('start',{settings:{mode:'full',depth:999}})).status,400);
uid='b';assert.equal((await call('lookup')).review,null,'saved reviews are isolated by user');
uid='a';sql.prepare('UPDATE game_reviews SET created=? WHERE result IS NULL').run(Date.now()-16*60000);
const reclaimed=await call('start',{pgn:pgn(4)});
assert.equal(reclaimed.status,200);assert.notEqual(reclaimed.lease,parallel[4].lease);
console.log('PASS: auth, finished games, unlimited access, single lease per game, private stored reviews and lease recovery.');
const importLibrary={};
vm.runInNewContext(compile('lib/imported-pgn.ts'),{exports:importLibrary,require:p=>p==='./game-review'?review:require(p)});
const source='\uFEFF[Event "Imported"]\r\n[White "Player One"]\r\n[Black "لاعب"]\r\n[Result "1-0"]\r\n\r\n1. e4 {Ignore fake 0-1} (1. d4 d5) e5 1-0';
const imported=importLibrary.importPgnGames(source+'\n\n'+pgn(77)+'\n\n1. c4 *');
assert.equal(imported.length,3);
assert.equal(imported[0].white,'Player One');
assert.equal(imported[0].black,'لاعب');
assert.equal(imported[0].moves,2);
assert.equal(imported[1].moves,4);
assert.equal(imported[2],null);
assert.equal(importLibrary.importPgnGames('[Variant "Atomic"]\n'+pgn())[0],null);
assert.throws(()=>importLibrary.importPgnGames(Array(51).fill(pgn()).join('\n\n')),/٥٠/);
sql.prepare('INSERT INTO player_profiles(user_id,display_name,created) VALUES (?,?,?)').run('new-player','New',Date.parse('2026-11-15T23:00:00Z'));
sql.prepare('INSERT INTO player_profiles(user_id,display_name,created) VALUES (?,?,?)').run('old-player','Old',Date.parse('2026-11-15T22:59:59Z'));
for(const account of ['new-player','old-player']){
 uid=account;
 assert.equal((await (await api.GET()).json()).unlimited,true);
 const starts=await Promise.all(Array.from({length:12},(_,i)=>call('start',{pgn:i===0?imported[0].pgn:pgn(100+i)})));
 assert(starts.every(r=>r.status===200),'new and existing members can exceed the former daily allowance');
}
console.log('PASS: PGN import and unlimited analysis for new and existing members.');
const historic=JSON.parse(fs.readFileSync('data/historic-games.json','utf8'))[0].pgn;
uid='spectator';const historicalClaim=await call('start',{pgn:historic});assert.equal(historicalClaim.status,200);
const historicParsed=review.parseReviewGame(historic),historicReview=review.assembleReview(historicParsed.moves,historicParsed.fens.map(()=>position(0,null)));
const historicalDone=await call('complete',{pgn:historic,lease:historicalClaim.lease,review:historicReview});assert.equal(historicalDone.status,200);assert.equal(historicalDone.review.moves.length,historicParsed.moves.length);
assert.equal((await call('start',{pgn:historic})).review.moves.length,historicParsed.moves.length);
uid='other-spectator';assert.equal((await call('lookup',{pgn:historic})).review,null);
console.log('PASS: historic PGN review, reuse and account isolation.');
sql.close();
// Exercise the actual distributed WASM engine, including terminal positions.
const child=spawn(process.execPath,['node_modules/stockfish/bin/stockfish-19-single.js'],{stdio:['pipe','pipe','pipe']});let buffer='',receive=null;child.stdout.on('data',chunk=>{buffer+=chunk;for(;;){const at=buffer.indexOf('\n');if(at<0)break;const line=buffer.slice(0,at).trim();buffer=buffer.slice(at+1);receive?.(line)}});let errors='';child.stderr.on('data',x=>errors+=x);
function command(text,done,onLine){return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{child.kill();reject(Error('Stockfish timeout: '+errors))},15000);receive=line=>{onLine?.(line);if(done(line)){clearTimeout(timer);receive=null;resolve()}};child.stdin.write(text+'\n')})}
try{await command('uci',l=>l==='uciok');await command('isready',l=>l==='readyok');for(const fen of [new Chess().fen(),'7k/6Q1/5K2/8/8/8/8/8 b - - 0 1','7k/5K2/6Q1/8/8/8/8/8 b - - 0 1']){child.stdin.write('position fen '+fen+'\n');let evaluation=null;await command('go depth 12 movetime 250',l=>l.startsWith('bestmove'),l=>{const info=stockfish.parseEngineInfo(l,fen.split(' ')[1]);if(info)evaluation=info});assert(evaluation,'engine emits usable evaluation for '+fen)}
 const searches=[],progress=[],workerUrls=[];
 engineContext.Worker=class{
  constructor(url){workerUrls.push(url);receive=line=>this.onmessage?.({data:line})}
  postMessage(command){if(command.startsWith('go '))searches.push(command);child.stdin.write(command+'\n')}
  terminate(){}
 };
 const engine=new stockfish.ReviewEngine();
 await engine.ready();
 const result=await engine.analyze('[SetUp "1"]\n[FEN "6k1/5ppp/8/4p3/8/8/5PPP/3Q2K1 w - - 0 1"]\n\n1. Qd4 *',(done,total)=>progress.push(done/total),review.maxReviewDepth);
 engine.terminate();
 assert.deepEqual(searches,['go depth 20 movetime 900','go depth 20 movetime 900','go depth 24 movetime 2000','go depth 24 movetime 2000'],'the review searches both sides of a potential sacrifice more deeply');
 assert.equal(result.moves[0].san,'Qd4');
 assert.equal(result.engine,'Stockfish 19 Full');
 assert(progress.every((value,i)=>!i||value>=progress[i-1]));
 assert.equal(progress.at(-1),1);
 searches.length=0;
 const lite=new stockfish.ReviewEngine('quick');
 await lite.ready();
 const liteResult=await lite.analyze('1. e4 1-0',()=>{},12);
 lite.terminate();
 assert.deepEqual(workerUrls,['/engines/stockfish-full-worker.js','/engines/stockfish-19-lite-single.js']);
 assert.deepEqual(searches,['go depth 12 movetime 200','go depth 12 movetime 200']);
 assert.equal(liteResult.engine,'Stockfish 19 Lite');
 searches.length=0;
 const trialEngine=new stockfish.ReviewEngine('quick');
 await trialEngine.ready();
 const trialReview=await trialEngine.analyzeTrial(mistake,12);
 trialEngine.terminate();
 assert.deepEqual(searches,['go depth 12 movetime 200','go depth 12 movetime 200']);
 assert.equal(trialReview.san,'g4');
 assert.equal(trialReview.after.mate,-1,'testing a move analyzes the new position');
 assert.equal(trialReview.after.pv[0],'d8h4');

}finally{child.stdin.end('quit\n');child.kill()}
console.log('PASS: real Stockfish 19 WASM loads and evaluates normal, checkmate and stalemate positions, and runs the deeper review pass.');
