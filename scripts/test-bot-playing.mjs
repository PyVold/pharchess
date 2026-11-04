import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {Chess} from 'chess.js';
const compile=(file,require,clock=Date)=>{const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,require,Date:clock,Math});return exports};
const engine=compile('lib/chess-engine.ts',()=>({Chess}));
const bots=compile('lib/bot-playing.ts',()=>engine);
for(const opening of bots.openingRepertoire){const c=new Chess();for(const san of opening.line)assert(c.move(san),san+' must be legal')}
const identities=Array.from({length:100},(_,i)=>'pharchess-bot:'+String(i+1).padStart(3,'0'));
const styles=new Set(identities.map(id=>bots.playingProfile(1400,id).style));assert.equal(styles.size,4);
const firstMoves=new Set(identities.map(id=>bots.openingMove(new Chess(),[],id,1400,'one-game')));assert(firstMoves.size>=5,'different players have different opening choices');
const sameBotGames=new Set(Array.from({length:40},(_,i)=>bots.openingMove(new Chess(),[],'pharchess-bot:001',1400,'game-'+i)));assert(sameBotGames.size>=5,'a player varies openings between games');
const c=new Chess();c.move('e4');const replies=new Set(identities.map(id=>bots.openingMove(c,['e4'],id,1400,'same-game')));assert(replies.size>=5,'black has several defences to e4');
assert.equal(bots.openingMove(c,['e4'],'pharchess-bot:001',1400,'same-game'),bots.openingMove(c,['e4'],'pharchess-bot:001',1400,'same-game'),'retries keep the same book decision');
const offBook=new Chess();offBook.move('a3');assert.equal(bots.openingMove(offBook,['a3'],'pharchess-bot:001',2000,'test'),null);
const weak=bots.playingProfile(500,'one'),strong=bots.playingProfile(2200,'one');assert(weak.depth<strong.depth);assert(weak.budget<strong.budget);assert(weak.mistakeRate>strong.mistakeRate);assert(weak.tolerance>strong.tolerance);
const tactical=new Chess('4k3/8/8/8/3q4/8/3R4/4K3 w - - 0 1');let weakCaptures=0;
for(let i=0;i<40;i++){const san=bots.chooseComputerMove(tactical,[],'weak',500,'tactic-'+i);assert(tactical.moves().includes(san));if(san==='Rxd4')weakCaptures++}
for(let i=0;i<3;i++)assert.equal(bots.chooseComputerMove(tactical,[],'strong',2200,'tactic-'+i),'Rxd4','strong player takes a free queen');
assert.equal(weakCaptures,40,'even the weakest player takes an undefended queen');
const trap=new Chess('3qk3/8/8/8/3r4/8/3Q4/4K3 w - - 0 1');
for(let i=0;i<12;i++)assert.notEqual(bots.chooseComputerMove(trap,[],'weak',500,'trap-'+i),'Qxd4','weak player must consider the recapture');
assert.equal(engine.search(trap.fen(),6,0,{minimumDepth:2}).depth,2,'live bots keep a complete reply search even at the deadline');
const mate=new Chess();for(const san of ['f3','e5','g4'])mate.move(san);assert.equal(bots.chooseComputerMove(mate,['f3','e5','g4'],'strong',2200,'mate'),'Qh4#');
const frozenEngine=compile('lib/chess-engine.ts',()=>({Chess}),{now:()=>0});
const bounded=frozenEngine.search(new Chess().fen(),6,280,{minimumDepth:2,maxNodes:8500});
assert.equal(bounded.nodes,8500,'frozen Worker clock still enforces the hard search limit');
assert(bounded.depth>=2&&bounded.depth<6);
assert(new Chess().moves().includes(bounded.move));
const tinyBudget=engine.search(new Chess().fen(),4,0);assert.equal(tinyBudget.depth,1);assert.equal(tinyBudget.candidates.length,20,'even a tiny budget returns a complete first pass');assert(new Chess().moves().includes(tinyBudget.move));
console.log(`PASS: ${bots.openingRepertoire.length} legal opening lines, ${styles.size} styles, ${firstMoves.size} first moves, ${replies.size} defences, game variation, stable retries, six strength tiers, free-queen accuracy, recapture avoidance (${weakCaptures}/40 weak vs 3/3 strong), mate and low-budget fallback.`);

// Replay the rook ending from room 056cd1ec9340 after 85...Kg4.
const rookEnding=new Chess('5R2/8/8/8/6k1/8/K7/8 w - - 1 86');
const liveBots=compile('lib/bot-playing.ts',()=>frozenEngine);
for(let ply=0;ply<40&&!rookEnding.isGameOver();ply++){
 const fen=rookEnding.fen(),history=rookEnding.history();
 const san=liveBots.chooseComputerMove(rookEnding,history,rookEnding.turn(),1601,'056cd1ec9340');
 assert.equal(rookEnding.fen(),fen,'search restores the original board');
 assert.deepEqual(rookEnding.history(),history,'search preserves the played moves');
 assert(san);
 rookEnding.move(san);
}
assert(rookEnding.isCheckmate(),'1600+ bot converts the reported rook ending within 20 moves');
console.log('PASS: the reported rook ending reaches checkmate in '+rookEnding.history().length+' plies.');

const gameTactics=[
 ['r1b1kn2/pp1n1p2/4pb1p/qBpp4/3P4/1P2PN2/P1P2PPP/RN1QK1R1 w Qq - 2 13','c3','Qxb5'],
 ['1rb1kn2/1p4b1/pn2pp1p/3p4/1P1Pq1P1/NR2PN1P/P4PR1/2Q1K3 w - - 4 24','Qc7','Qxf3'],
];
for(const [fen,blunder,reply] of gameTactics){
 const position=new Chess(fen);
 const san=liveBots.chooseComputerMove(position,[],'sample',1601,'sample');
 assert(san);
 assert.notEqual(san,blunder,`1600+ bot avoids ${blunder} ${reply} from the reported match`);
}
console.log('PASS: the 1600+ bot avoids two material losses from the reported match.');
