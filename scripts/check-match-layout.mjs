import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

// Exercise the real sizing effect with the hidden SVG ornament that caused
// offsetHeight to become undefined in desktop landscape mode.
const source=fs.readFileSync('app/home-client.tsx','utf8');
const body=source.slice(source.indexOf('  window.scrollTo({top:0'),source.indexOf('  return()=>{cancelAnimationFrame(raf)'));
const script=ts.transpileModule(body,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
for(const [width,height,frameWidth,sidePlayers] of [[1704,975,1188,false],[1440,900,940,false],[1366,768,820,false],[844,390,520,true],[390,844,390,false],[320,568,320,false]]){
 const properties={},queue=[];let scroll=0,resize;const visual={height,scale:1,addEventListener(name,fn){resize=fn}};
 const child=(height,player=false)=>({offsetHeight:height,getBoundingClientRect:()=>({height}),classList:{contains:name=>player&&name==='player-bar'}});
 const viewport=child(350),ornament=child(0);delete ornament.offsetHeight;
 const playerHeight=width<=720?56:52;
 const toolbar={getBoundingClientRect:()=>({height:60,top:height-60})};
 const frame={clientWidth:frameWidth,offsetHeight:350+playerHeight*2,children:[child(playerHeight,true),ornament,viewport,child(playerHeight,true)],style:{removeProperty:key=>delete properties[key],setProperty:(key,value)=>properties[key]=value},parentElement:{querySelector:()=>toolbar,style:{setProperty(){}}},getBoundingClientRect:()=>({height:350+playerHeight*2,top:56-scroll}),querySelector:()=>viewport,querySelectorAll:()=>[]};
 vm.runInNewContext(script,{frame,window:{innerWidth:width,innerHeight:height,visualViewport:visual,get scrollY(){return scroll},scrollTo(){},addEventListener(){}},document:{querySelector:()=>({getBoundingClientRect:()=>({height:60})}),querySelectorAll:()=>[]},getComputedStyle:()=>({paddingLeft:'0px',paddingRight:'0px'}),requestAnimationFrame:fn=>(queue.push(fn),1),cancelAnimationFrame(){},ResizeObserver:class{observe(){}}});
 assert.equal(queue.length,0,"initial fit must precede paint");
 const size=Number.parseFloat(properties['--match-board-size']);
 const expected=Math.max(80,Math.floor(Math.min(frameWidth-(sidePlayers?136:0),height-56-(sidePlayers?0:playerHeight*2)-(width<=720?60:0)-12)));
 if(width<=720){
  const space=properties['--match-mobile-space'];
  visual.height=height-40;resize();queue.pop()();
  if(width===390)assert.equal(properties['--match-mobile-space'],space,'mobile browser bars must not recenter a board that fits');
  visual.height=height;
  scroll=42;resize();queue.pop()();
  assert.equal(parseFloat(properties['--match-board-size']),size,'Safari scroll must not resize the board');
  visual.scale=2;visual.height=height/2;resize();queue.pop()();
  assert.equal(parseFloat(properties['--match-board-size']),size,'pinch zoom must not shrink the board');
 }
 assert(Number.isFinite(size),'board size must remain finite with an SVG ornament');
 assert.equal(size,expected,`${width}×${height}`);
}
console.log('Passed: finite board sizes at wide desktop, laptop, short landscape and mobile sizes, including hidden SVG ornament.');
const replaySource=source.slice(source.indexOf(' function replayMove('),source.indexOf('  function moveSound('));
const animate=source.match(/game=\{reviewGame\|\|optimistic\|\|plannedGame\} animateLastMove=\{([^}]+)\}/)[1];
const game={id:'match',round:1,history:['e4','e5','Nf3','Nc6']};
const context={game,plannedGame:game,optimistic:null,reviewPly:null,staticReplay:null,soundForMove:()=> 'forward',playSound(){},
 setStaticReplay(value){context.staticReplay=value},setReviewPly(value){context.reviewPly=value}};
vm.createContext(context);
vm.runInContext(ts.transpileModule(replaySource,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,context);
const slides=()=>vm.runInContext(animate,context);
for(const [target,expected] of [[3,false],[2,false],[3,true],[null,true],[0,false],[null,false]]){
 context.replayMove(target);
 assert.equal(context.reviewPly,target);
 assert.equal(slides(),expected,'slide only on a single forward step');
}
game.history.push('Bb5');
assert.equal(slides(),true,'resume normal animation on the next live move');

import {Chess} from 'chess.js';
context.Chess=Chess;
context.useMemo=fn=>fn();
const snapshot=source.slice(source.indexOf(' const highlightedPly='),source.indexOf(' useEffect(()=>{const keys=',source.indexOf(' const highlightedPly=')));
const readReview=vm.runInContext(ts.transpileModule('(()=>{'+snapshot+';return {highlightedPly,reviewGame}})',{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,context);
function checkStep(ply,back,highlight){
 context.replayMove(ply,back);
 const {highlightedPly,reviewGame}=readReview();
 assert.equal(highlightedPly,highlight);
 const expected=new Chess(),moves=game.history.map(san=>expected.move(san));
 while(expected.history().length>ply)expected.undo();
 assert.equal(reviewGame.fen,expected.fen());
 assert.equal(reviewGame.history.length,ply);
 assert.equal(reviewGame.last?.from,moves[highlight-1]?.from);
 assert.equal(reviewGame.last?.to,moves[highlight-1]?.to);
 if(back)assert.equal(slides(),false);
}
checkStep(4,true,5);checkStep(3,true,4);checkStep(3,false,3);
checkStep(2,true,3);checkStep(1,true,2);checkStep(0,true,1);
checkStep(0,false,0);checkStep(1,false,1);
for(const line of [['e4','d5','exd5'],['e4','a6','e5','d5','exd6'],['e4','e5','Nf3','Nc6','Bc4','Nf6','O-O']]){
 game.history=line;context.reviewPly=null;
 checkStep(line.length-1,true,line.length);
}
console.log('PASS: backward highlights match the undone move, including move one, captures, en passant and castling.');
