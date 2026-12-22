import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {Chess} from 'chess.js';
let replays=0;
class ObservedChess extends Chess {move(...args){replays++;return super.move(...args)}}
const loaded={};
vm.runInNewContext(ts.transpileModule(readFileSync('lib/game.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,{exports:loaded,require:()=>({Chess:ObservedChess}),structuredClone,crypto,TextEncoder});
const {state,result,engine,apply,newClock}=loaded;
const make=(id,history)=>({id,names:{w:'White',b:'Black'},secrets:{w:'w',b:'b'},history,created:0,updated:1000,ended:null,draw:null,rematch:[],round:1,clock:newClock(600)});
function verify(room){const expected=new Chess();let last=null;for(const san of room.history)last=expected.move(san);const value=state(room,1,2000);assert.equal(value.fen,expected.fen());assert.equal(value.pgn,expected.pgn());assert.deepEqual(JSON.parse(JSON.stringify(value.last)),last?{from:last.from,to:last.to,captured:last.captured||null,color:last.color}:null);assert.equal(value.turn,expected.turn());return value}
const room=make('cache',['e4','e5','Nf3','Nc6','Bb5','a6']);
verify(room);const before=replays;verify(room);result(room,undefined,2000);assert.equal(replays,before,'unchanged reads never replay SAN');
engine(room).move('Ba4');verify(room);assert.equal(state(room,1,2000).history.length,6,'mutable engine cannot poison cached position');
verify({...room,history:['d4','d5','Nf3','Nc6','Bf4','a6']});verify(room);
verify({...room,round:2,history:['d4']});
const ended={...room,ended:'white-win-resign',history:['invalid']};assert.equal(result(ended),'white-win-resign','settled result never parses history');
const repetition=make('repeat',['Nf3','Nf6','Ng1','Ng8','Nf3','Nf6','Ng1','Ng8']);verify(repetition);assert.equal(result(repetition,undefined,2000),'repetition');
const capture=make('capture',['e4','d5','exd5','Qxd5','Nc3','Qd8','Nf3','e5','Nxe5','Qe7','d4','Qxe5+']);verify(capture);
const moved=apply(room,'w','move',{from:'b5',to:'a4'},2000);verify(moved);verify(room);
// Exercise eviction and a long game without relying on timing thresholds.
for(let i=0;i<12;i++)verify(make('evict'+i,['d4','Nf6']));verify(repetition);
let seed=17;const long=new Chess(),history=[];for(let i=0;i<160&&!long.isGameOver();i++){const moves=long.moves();seed=(Math.imul(seed,1664525)+1013904223)>>>0;const san=moves[seed%moves.length];long.move(san);history.push(san)}verify(make('long',history));
console.log('PASS: repeated reads, independent mutable engines, same-length branches, rematches, ended games, repetition, captures, cache eviction and long-game PGN.');

// Different move sequences can repeat the initial position. Persist without a clock too.
const cycle=make('cycle',['Nf3','Nf6','Ng1','Ng8','Nc3','Nc6','Nb1']);
assert.equal(result(cycle,undefined,2000),null);
for(const clock of [undefined,newClock(0),newClock(300)]){
 const drawn=apply({...cycle,clock},'b','move',{from:'c6',to:'b8'},2000);
 assert.equal(drawn.ended,'repetition');
 assert.equal(state(drawn,1,2000).legal.length,0);
 assert.throws(()=>apply(drawn,'w','move',{from:'e2',to:'e4'},2001));
}
// The same piece placement after moving both kings has different castling rights.
const kings=make('kings',['e4','e5','Ke2','Ke7','Ke1','Ke8','Ke2','Ke7','Ke1','Ke8']);
assert.equal(result(kings,undefined,2000),null);
const boundary=make('boundary',[]);
const at99=new Chess('7k/8/8/8/8/8/P4r2/K2R4 w - - 99 51');
assert.equal(result(boundary,at99,2000),null);
at99.move('Kb1');
assert.equal(result(boundary,at99,2000),'fifty');
at99.undo();at99.move('a3');
assert.equal(result(boundary,at99,2000),null);
const takes=new Chess('7k/8/8/8/8/8/P7/K2R1r2 w - - 99 51');
takes.move('Rxf1');
assert.equal(result(boundary,takes,2000),null);
assert.equal(result(boundary,new Chess('7k/8/8/8/8/8/8/K7 w - - 12 7'),2000),'material');
console.log('PASS: automatic repetition with and without clocks, castling rights, 50-move threshold, pawn and capture resets, bare kings.');
