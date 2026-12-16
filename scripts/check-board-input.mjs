import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import assert from 'node:assert/strict';
let refs=[],hooks=null,hookIndex=0;
function hook(create){if(!hooks)return create();const index=hookIndex++;return hooks[index]??(hooks[index]=create())}
const react={useRef(value){const ref=hook(()=>({current:value}));refs.push(ref);return ref},useState(value){const slot=hook(()=>[value]);return [slot[0],next=>{slot[0]=typeof next==='function'?next(slot[0]):next}]},useEffect(){},useId(){return 'board-test'}};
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

function cancelledDragDoesNotReplay(pointerType,from,flipped){
 hooks=[];let captured=false,drops=0;
 const props={game:{id:'match',round:1,board:[{square:'f3',type:'n',color:'w'},{square:'b1',type:'n',color:'w'}],joined:true,turn:'b',history:['Nf3'],last:{from:'g1',to:'f3'}},color:'w',selected:null,flipped,onSquare:()=>{},onDrop:()=>drops++};
 const render=()=>{hookIndex=0;refs=[];return exports.Board(props)};
 const rect={left:0,top:0,width:800,height:800};
 const point=(sq,dx=0)=>({clientX:('abcdefgh'.indexOf(sq[0])*(flipped?-1:1)+(flipped?7:0))*100+50+dx,clientY:((flipped?Number(sq[1])-1:8-Number(sq[1])))*100+50,pointerId:1,pointerType,button:0,preventDefault(){},stopPropagation(){}});
 const square=(tree,sq)=>tree.props.children[0].find(s=>s.props['data-square']===sq);
 const moving=(tree,sq)=>square(tree,sq).props.children.props.children[0].props.className==='piece-moving';
 let tree=render();
 tree.props.ref.current={getBoundingClientRect:()=>rect,setPointerCapture(){captured=true},hasPointerCapture:()=>captured,releasePointerCapture(){captured=false}};
 assert(moving(tree,'f3'),'a fresh move still animates');
 square(tree,from).props.onPointerDown(point(from));
 tree.props.onPointerMove(point(from,12));
 tree=render();
 assert(square(tree,from).props.className.includes('drag-source'),'the piece really entered drag state');
 tree.props.onPointerUp(point(from));
 tree=render();
 assert.equal(drops,0,'dropping on the starting square is not a move');
 assert(!moving(tree,'f3'),'returning a lifted piece to its square must not replay the previous move');
 assert(square(tree,'f3').props.className.includes(' last'),'last-move square remains highlighted');
 props.game={...props.game,board:[...props.game.board,{square:'e5',type:'p',color:'b'}],history:['Nf3','e5'],last:{from:'e7',to:'e5'}};
 assert(moving(render(),'e5'),'a genuinely new move still animates');
 props.game={...props.game,round:2,board:[{square:'f3',type:'n',color:'w'}],history:['Nf3'],last:{from:'g1',to:'f3'}};
 assert(moving(render(),'f3'),'a new round does not inherit suppression');
 hooks=null;
}
cancelledDragDoesNotReplay('mouse','b1',false);
cancelledDragDoesNotReplay('mouse','f3',false);
cancelledDragDoesNotReplay('touch','f3',true);
console.log('Passed: returning mouse or touch drag to its source never replays the prior move; new moves and rounds still animate.');
for(const flipped of [true,false])for(const rank of ['1','8'])for(const short of [true,false]){
 const to=(short?'g':'c')+rank,rook=(short?'f':'d')+rank,color=rank==='1'?'w':'b';
 const game={id:'castling',board:[{square:to,type:'k',color},{square:rook,type:'r',color}],history:['castle'],last:{from:'e'+rank,to}};
 const tree=exports.Board({game,color,flipped,onSquare(){}});
 const motion=sq=>tree.props.children[0].find(s=>s.props['data-square']===sq).props.children.props.children[0].props.style;
 assert.equal(motion(to)['--piece-from-x'],(short?-200:200)*(flipped?-1:1)+'%');
 assert.equal(motion(rook)['--piece-from-x'],(short?200:-300)*(flipped?-1:1)+'%');
 assert.equal(motion(to)['--slide-duration'],motion(rook)['--slide-duration']);
}
console.log('Passed synchronized castling for both sides, ranks and orientations');
