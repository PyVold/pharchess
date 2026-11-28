import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/rating.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,Math,Number,Error});
const {glickoUpdate,ratingState}=exports;
// Published Glickman worked example: 1500/RD200 -> 1464.1/RD151.4.
const reference=glickoUpdate({rating:1500,rd:200},[{rating:1400,rd:30,score:1},{rating:1550,rd:100,score:0},{rating:1700,rd:300,score:0}]);
assert(Math.abs(reference.rating-1464.106)<.01);assert(Math.abs(reference.rd-151.399)<.01);
const stable={rating:1200,rd:53},fresh={rating:1200,rd:350};
assert.equal(Math.round(glickoUpdate(stable,[{...stable,score:1}]).rating)-1200,8);
assert.equal(Math.round(glickoUpdate(stable,[{...stable,score:0}]).rating)-1200,-8);
assert.equal(glickoUpdate(stable,[{...stable,score:.5}]).rating,1200);
let last=0;for(const gap of [-200,-100,-50,0,50,100,200]){const win=glickoUpdate(stable,[{rating:1200+gap,rd:53,score:1}]).rating-1200;assert(win>last);last=win}
const freshWin=glickoUpdate(fresh,[{...stable,score:1}]).rating-1200,stableLoss=glickoUpdate(stable,[{...fresh,score:0}]).rating-1200;
assert(freshWin>100);assert(Math.abs(stableLoss)<8);assert(Math.abs(freshWin+stableLoss)>100,'Glicko is not zero-sum');
assert(glickoUpdate(stable,[{rating:1400,rd:53,score:.5}]).rating>1200);
const now=1800000000000,row={rating:1560,games:100,rd:53,last_rated_at:now};
assert.equal(ratingState(row,now).rd,53);assert(ratingState(row,now+86400000*90).rd>53);assert.equal(ratingState(row,now+86400000*10000).rd,350);assert.equal(ratingState(row,now-86400000).rd,53);
assert.equal(ratingState({rating:1560,games:100},now).rating,1560);assert.equal(ratingState({rating:1200,games:0},now).rd,350);assert.equal(ratingState({rating:1200,games:0,user_id:'pharchess-bot:101'},now).rd,53);
let player=fresh;for(let i=0;i<80;i++)player=glickoUpdate(player,[{rating:1200,rd:53,score:.5}]);assert.equal(player.rd,53);
for(const score of [-1,2,NaN])assert.throws(()=>glickoUpdate(stable,[{...stable,score}]));
console.log('PASS: published Glicko-1 example, established ±8, rating gaps, draws, asymmetric deltas, new accounts, inactivity, legacy calibration and convergence.');
// Run the real upgrade over an existing Elo ledger and earned player rating.
const {DatabaseSync}=await import('node:sqlite');
const sqlite=new DatabaseSync(':memory:');
for(const file of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')&&f<'0031').sort())sqlite.exec(fs.readFileSync('drizzle/'+file,'utf8'));
sqlite.exec("INSERT INTO player_ratings(id,user_id,category,rating,games,wins) VALUES('old:rapid','old','rapid',1542,57,30); INSERT INTO match_results(id,room_id,round,white_user_id,black_user_id,result,finished,snapshot,category,rating_nonce,white_before,black_before,white_delta) VALUES('oldgame:1','oldgame',1,'other','old','black-win',12345,'{}','rapid','settled',1600,1530,-12)");
sqlite.exec(fs.readFileSync('drizzle/0031_glicko_ratings.sql','utf8'));
const old=sqlite.prepare("SELECT * FROM player_ratings WHERE user_id='old'").get(),game=sqlite.prepare('SELECT * FROM match_results').get();
assert.equal(old.rating,1542);assert.equal(old.games,57);assert.equal(old.wins,30);assert.equal(old.last_rated_at,12345);assert.equal(old.rd,null);assert.equal(game.white_delta,-12);assert.equal(game.black_delta,12);assert.equal(game.rating_system,'elo');assert.equal(game.black_before+game.black_delta,1542);
sqlite.close();console.log('PASS: real migration preserves earned ratings, records, old black deltas and last-rated timestamps without replaying games.');
