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
 const properties={},queue=[];
 const child=(height,player=false)=>({offsetHeight:height,getBoundingClientRect:()=>({height}),classList:{contains:name=>player&&name==='player-bar'}});
 const viewport=child(350),ornament=child(0);delete ornament.offsetHeight;
 const frame={clientWidth:frameWidth,offsetHeight:454,children:[child(52,true),ornament,viewport,child(52,true)],style:{setProperty:(key,value)=>properties[key]=value},parentElement:{style:{setProperty(){}}},getBoundingClientRect:()=>({top:56}),querySelector:()=>viewport,querySelectorAll:()=>[]};
 vm.runInNewContext(script,{frame,window:{innerWidth:width,innerHeight:height,visualViewport:{height,addEventListener(){}},scrollTo(){},addEventListener(){}},document:{querySelector:()=>({getBoundingClientRect:()=>({height:60})}),querySelectorAll:()=>[]},getComputedStyle:()=>({paddingLeft:'0px',paddingRight:'0px'}),requestAnimationFrame:fn=>(queue.push(fn),1),cancelAnimationFrame(){},ResizeObserver:class{observe(){}}});
 queue.pop()();
 const size=Number.parseFloat(properties['--match-board-size']);
 const expected=Math.max(80,Math.floor(Math.min(frameWidth-(sidePlayers?136:0),height-56-(sidePlayers?0:104)-(width<=720?60:0)-12)));
 assert(Number.isFinite(size),'board size must remain finite with an SVG ornament');
 assert.equal(size,expected,`${width}×${height}`);
}
console.log('Passed: finite board sizes at wide desktop, laptop, short landscape and mobile sizes, including hidden SVG ornament.');
