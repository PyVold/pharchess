import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {Chess} from 'chess.js';
import assert from 'node:assert/strict';
const audioModule={};vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/move-audio.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:audioModule,require:()=>({})});
const ActionDialog=()=>null,DialogFrame=()=>null,PromotionDialog=()=>null;
const Board=()=>null,jsx=(type,props)=>({type,props});
function fixture(history=[],human='w'){
 let slots=[],cursor=0,pending=[],dirty=false,tree,worker;
 const sounds=[],haptics=[],same=(a,b)=>a&&b&&a.length===b.length&&a.every((v,i)=>Object.is(v,b[i]));
 const react={useContext:()=> 'classic',useState(initial){const i=cursor++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;return [slots[i],next=>{const value=typeof next==='function'?next(slots[i]):next;if(!Object.is(value,slots[i])){slots[i]=value;dirty=true}}]},useRef(value){const i=cursor++;return slots[i]??(slots[i]={current:value})},useMemo(fn,deps){const i=cursor++;if(!slots[i]||!same(slots[i].deps,deps))slots[i]={deps,value:fn()};return slots[i].value},useEffect(fn,deps){const i=cursor++;if(!slots[i]||!same(slots[i].deps,deps)){const old=slots[i];slots[i]={deps};pending.push(()=>{old?.cleanup?.();slots[i].cleanup=fn()})}}};
 const exports={},source=fs.readFileSync('components/training.tsx','utf8').replace(/import engineWorkerUrl from [^;]+;/,"const engineWorkerUrl='test-worker';");
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(code,{exports,require(name){if(name==='./action-dialog')return {ActionDialog,DialogFrame};if(name==='./promotion-dialog')return {PromotionDialog};if(name==='./platform-panels')return {Captures:()=>null};if(name==='./chess-pieces')return {Piece:()=>null,PieceStyleContext:{Provider:'provider'}};if(name==='./chess-types')return {labels:{q:'queen',r:'rook',b:'bishop',n:'knight'}};if(name==='react')return react;if(name==='react/jsx-runtime')return {jsx,jsxs:jsx};if(name==='chess.js')return {Chess};if(name==='./chess-board')return {Board};if(name==='./i18n')return {useI18n:()=>({t:s=>s})};if(name==='../lib/move-audio')return audioModule;throw Error(name)},localStorage:{getItem:()=>JSON.stringify({history,human}),setItem(){}},Worker:class{constructor(){worker=this}postMessage(value){this.request=value}terminate(){}},Date});
 const onSound=kind=>sounds.push(kind);
 function render(){let turns=0;do{dirty=false;cursor=0;pending=[];tree=exports.Training({onSound,onMove:()=>haptics.push(true)});for(const effect of pending)effect();assert(++turns<20,'render settles')}while(dirty);return tree}
 function find(node){if(!node||typeof node!=='object')return;if(node.type===Board)return node;for(const child of [node.props?.children].flat(Infinity)){const found=find(child);if(found)return found}}
 function findNode(node,predicate){if(!node||typeof node!=='object')return;if(predicate(node))return node;for(const child of [node.props?.children].flat(Infinity)){const found=findNode(child,predicate);if(found)return found}}
 render();return {sounds,haptics,practicePgn:exports.practicePgn,board:()=>find(tree).props,button:label=>findNode(tree,n=>n.type==='button'&&[n.props.children].flat(Infinity).join('')===label)?.props,promotion:()=>findNode(tree,n=>n.type===PromotionDialog)?.props,confirmation:()=>findNode(tree,n=>n.type===ActionDialog)?.props,render,reply(move){worker.onmessage({data:{move,score:0,depth:2}});render()}};
}
const normal=fixture();assert.deepEqual(normal.sounds,[],'restoring practice does not replay old sounds');
normal.board().onPieceTouch();assert.deepEqual(normal.sounds,['select']);
normal.board().onDrop('e2','e5');normal.render();assert.deepEqual(normal.sounds,['select','invalid'],'illegal move gives feedback without changing the position');
normal.board().onSquare('e2');normal.render();normal.board().onSquare('e4');normal.render();assert.deepEqual(normal.sounds,['select','invalid','move']);
normal.reply('e5');assert.deepEqual(normal.sounds,['select','invalid','move','move'],'computer reply has its own sound');normal.render();assert.equal(normal.sounds.length,4,'rerenders do not repeat sounds');
const capture=fixture(['e4','d5']);capture.board().onDrop('e4','d5');capture.render();assert.deepEqual(capture.sounds,['capture']);
const check=fixture(['f3','e5','g4'],'b');check.board().onDrop('d8','h4');check.render();assert.deepEqual(check.sounds,['win']);assert.equal(check.board().game.result,'black-win');
console.log('PASS: practice selection, legal human move, computer reply, capture, checkmate, silent restore, illegal move and duplicate-render suppression.');

const checking=fixture(['e4','e5','Bc4','Nc6']);checking.board().onDrop('c4','f7');checking.render();assert.deepEqual(checking.sounds,['check']);const castle=fixture(['e4','e5','Nf3','Nc6','Bc4','Nf6']);castle.board().onDrop('e1','g1');castle.render();assert.deepEqual(castle.sounds,['castle']);

const restart=fixture(['e4','e5']);restart.button('مباراة جديدة').onClick();restart.render();assert.equal(restart.board().game.history.length,2,'restart asks before deleting practice');assert(restart.confirmation());restart.confirmation().onCancel();restart.render();assert.equal(restart.board().game.history.length,2);restart.button('مباراة جديدة').onClick();restart.render();restart.confirmation().onConfirm();restart.render();assert.equal(restart.board().game.history.length,0);

assert.equal(normal.haptics.length,2,'human move and computer reply each trigger haptics, without duplicate rerenders');
assert.equal(capture.haptics.length,1,'capture gets one tactile cue');
assert.equal(check.haptics.length,1,'checkmate still gets a tactile cue');
assert.equal(restart.haptics.length,0,'restoring and restarting do not trigger move haptics');

const review=fixture(['e4','e5','Nf3','Nc6']);
const initialReviewFen=review.board().game.fen;
review.button('1. e4').onClick();review.render();
assert.equal(review.board().game.history.length,1);
assert.equal(review.board().locked,true);
assert.equal(review.board().animateLastMove,false);
review.board().onDrop('e2','e4');review.render();
review.button('رجوع للرقعة').onClick();review.render();
assert.equal(review.board().game.fen,initialReviewFen);
assert.deepEqual(review.sounds,[],'reviewing does not emit a move sound');
for(const [choice,san] of [['q','bxa8=Q'],['r','bxa8=R'],['b','bxa8=B'],['n','bxa8=N']]){
 const pawn=fixture(['a4','h5','a5','h4','a6','h3','axb7','hxg2']);
 pawn.board().onDrop('b7','a8');pawn.render();
 assert(pawn.promotion());
 assert.equal(pawn.board().game.history.length,8);
 pawn.promotion().onChoose(choice);pawn.render();
 assert.equal(pawn.board().game.history.at(-1),san);
 assert.equal(pawn.promotion(),undefined);
}
console.log('PASS: practice history is read-only and restores live play; all four promotion choices apply exactly one move.');
const timeline=fixture(['e4','d5','exd5','Qxd5']);
for(let i=3;i>=0;i--){
 timeline.button('النقلة السابقة').onClick();timeline.render();
 assert.equal(timeline.board().game.history.length,i);
 assert(timeline.board().locked);
}
for(let i=1;i<=4;i++){
 timeline.button('النقلة التالية').onClick();timeline.render();
 assert.equal(timeline.board().game.history.length,i);
}
assert(!timeline.board().locked);
assert.deepEqual(timeline.sounds,[]);
console.log('PASS: silent practice navigation from the latest position to the start and back.');
for(const [line,result] of [[['e4','c5'],'*'],[['f3','e5','g4','Qh4#'],'0-1'],[['e4','e5','Bc4','Nc6','Qh5','Nf6','Qxf7#'],'1-0']]){
 const saved=timeline.practicePgn(line,'b');
 const loaded=new Chess();loaded.loadPgn(saved);
 assert.equal(loaded.getHeaders().Black,'Player');
 assert.equal(loaded.getHeaders().Result,result);
 assert.deepEqual(loaded.history(),line);
 assert(saved.trim().endsWith(result));
}
console.log('PASS: exported PGNs reload with both decisive results and an unfinished game.');
