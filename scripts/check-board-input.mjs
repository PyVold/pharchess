import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import assert from 'node:assert/strict';
let refs=[];
const react={useRef(value){const ref={current:value};refs.push(ref);return ref},useState(value){return [value,()=>{}]},useEffect(){},useId(){return 'board-test'}};
const jsx=(type,props)=>({type,props});
const code=ts.transpileModule(fs.readFileSync('components/chess-board.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
const exports={};vm.runInNewContext(code,{exports,require(name){if(name==='react')return react;if(name==='react/jsx-runtime')return {jsx,jsxs:jsx};if(name==='./i18n')return {useI18n:()=>({t:s=>s})};if(name==='./chess-types')return {labels:{n:'knight'},colorName:()=> 'white'};return {Piece(){}}},setTimeout:fn=>fn(),window:{}});
function run(flipped=false){
 refs=[];let dropped=null,picked=null,selected=null,active=false,captured=false,touches=0,picks=0,prevented=0;
 const game={id:'test',board:[{square:'g1',type:'n',color:'w'},{square:'f3',type:'p',color:'w'}],history:[],joined:true,turn:'b',last:{from:'e7',to:'e5'}};
 const tree=exports.Board({game,color:'w',selected:null,onPieceTouch:()=>touches++,flipped,onSquare:s=>{picked=s;picks++},onSelect:s=>selected=s,onDrop:(from,to)=>dropped={from,to},onDragActivity:x=>active=x,moveTargets:[{from:'g1',to:'f3'}]});
 const board={getBoundingClientRect:()=>({left:0,top:0,width:800,height:800}),setPointerCapture(){captured=true},hasPointerCapture:()=>captured,releasePointerCapture(){captured=false}};
 refs.find(r=>r===tree.props.ref).current=board;
 const squares=tree.props.children[0],source=squares.find(s=>s.props['data-square']==='g1');
 const point=sq=>({clientX:('abcdefgh'.indexOf(sq[0])*(flipped?-1:1)+(flipped?7:0))*100+50,clientY:((flipped?Number(sq[1])-1:8-Number(sq[1])))*100+50});
 const event=sq=>({...point(sq),pointerId:1,pointerType:'touch',button:0,preventDefault(){prevented++},stopPropagation(){}});
 source.props.onPointerDown({...event('g1'),button:2});assert.equal(touches,0,'right-click planning stays silent');source.props.onPointerDown(event('g1'));assert.equal(touches,1,'piece touch plays once');tree.props.onPointerUp(event('g1'));source.props.onClick();assert.equal(touches,1,'release and click do not duplicate selection sound');assert.equal(picked,'g1','touch tap still selects');assert.equal(captured,false);assert.equal(picks,1,'touch up and compatibility click select only once');assert(prevented>0,'touch cannot focus a native button or resize the viewport');const empty=squares.find(s=>s.props['data-square']==='e4');empty.props.onPointerDown(event('e4'));tree.props.onPointerUp(event('e4'));empty.props.onClick({detail:1});assert.equal(picks,2,'an empty destination tap is handled once');assert.equal(picked,'e4');empty.props.onPointerDown(event('e4'));tree.props.onPointerUp(event('e5'));assert.equal(picks,2,'a swipe starting on an empty square is not a tap');empty.props.onClick({detail:0});assert.equal(picks,3,'keyboard activation still works after a touch');
 source.props.onPointerDown(event('g1'));tree.props.onPointerMove(event('f3'));assert.equal(captured,true);assert.equal(selected,'g1');
 // Mobile transfers implicit pointer capture from the square to the board.
 tree.props.onLostPointerCapture({target:{}});tree.props.onPointerUp(event('f3'));assert.deepEqual(dropped,{from:'g1',to:'f3'},'touch drag queues a recapture onto a friendly occupied square on the opponent turn');assert.equal(active,false);
 assert(squares.find(s=>s.props['data-square']==='e7').props.className.includes(' last'));assert(squares.find(s=>s.props['data-square']==='e5').props.className.includes(' last'));
 dropped=null;source.props.onPointerDown(event('g1'));tree.props.onPointerMove(event('f3'));tree.props.onPointerCancel();tree.props.onPointerUp(event('f3'));assert.equal(dropped,null,'cancelled gesture must not move');
}
run();run(true);console.log('Passed: mobile tap, implicit touch capture transfer, drag premove in both orientations, pointer cancellation, last-move source and destination');
