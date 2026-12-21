import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),compile=p=>ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
function load(path,imports={},globals={}){const exports={};vm.runInNewContext(compile(path),{exports,require:p=>Object.hasOwn(imports,p)?imports[p]:require(p),Date,console,...globals});return exports}
const layout=load('lib/review-layout.ts');
for(const [width,height,top,bottom,chrome,rail] of [[358,844,78,74,112,22],[398,720,80,74,112,22],[335,568,72,68,108,22],[798,390,72,68,106,22],[1010,1080,94,0,116,28],[680,768,94,0,116,28],[1800,1440,94,0,116,28]]){
 const fitted=layout.reviewColumnSize({width,height,top,bottom,chrome,rail});assert(fitted.width<=width,'fits the available grid column');const entireBoard=fitted.width-rail+chrome;assert(entireBoard+top+bottom<=height,'names, board and controls fit before navigation');
}
for(const width of [215,360,900]) {
 const fitted=layout.reviewColumnSize({width,height:936,top:1072,bottom:74,chrome:112,rail:22,minWidth:240});
 assert.equal(fitted.width,Math.min(width,240),'embedded admin replays keep a visible board below tall controls');
}
const fullHD=layout.reviewColumnSize({width:1200,height:1080,top:90,bottom:0,chrome:110,rail:28}),large=layout.reviewColumnSize({width:1800,height:1440,top:90,bottom:0,chrome:110,rail:28});assert(fullHD.width>850,'full-HD review takes the available screen height');assert(large.width>1200,'large desktop grows beyond old board cap');
const React=require('react'),{renderToStaticMarkup}=require('react-dom/server'),preferences=load('lib/preferences.ts'),appearance=load('lib/review-appearance.ts',{'./preferences':preferences}),review=load('lib/game-review.ts');
const summary=load('components/review-summary.tsx',{'./review-summary.css':{},'../lib/game-review':review,'../lib/review-explanation':load('lib/review-explanation.ts'),'./i18n':{useI18n:()=>({language:'en'})}});
const diagram=renderToStaticMarkup(React.createElement(summary.ReviewSummary,{analysis:{accuracy:{w:95,b:70},moves:[{grade:'tricky',color:'w',accuracy:95,ply:1},{grade:'miss',color:'b',accuracy:70,ply:2}]},headers:{White:'Alice',Black:'Bob'}}));
assert.equal(diagram.match(/pc-move-row/g).length,11);
assert.match(diagram,/White · Tricky · 1/);
assert.match(diagram,/Black · Miss · 1/);
assert.match(diagram,/Game Rating/);
assert.match(diagram,/Start Review/);
const drill=load('components/review-practice.tsx',{'./review-practice.css':{},'./training':{},'./board-sound':{},'./chess-board':{},'./i18n':{useI18n:()=>({language:'en'})},'../lib/game-review':review,'../lib/review-explanation':load('lib/review-explanation.ts')});
const item={ply:1,grade:'miss',best:'e2e4',bestSan:'e4',color:'w',san:'a3'};
assert.match(renderToStaticMarkup(React.createElement(drill.PracticeButton,{items:[item]})),/Practice mistakes/);
assert.equal(renderToStaticMarkup(React.createElement(drill.PracticeButton,{items:[{...item,best:null}]})),'');
const boardImports={'./review-practice':drill,'./board-sound':{useBoardSound:()=>()=>{}},'./review-summary':summary,'./bot-badge':{BotBadge:()=>null},'./chess-pieces':{Piece:()=>null,PieceStyleContext:React.createContext('kyoto')},'../lib/benefit-catalog':load('lib/benefit-catalog.ts',{'./preferences':preferences,'./review-appearance':appearance}),'./chess-types':{labels:{}},
 '../lib/review-appearance':appearance,'./benefit-settings':{BoardAccess:React.createContext({theme:'green',boards:['antique','green'],sets:['classic','kyoto']})},'./share-game':{ShareGameButton:()=>React.createElement('button',null,'Share')},'./chess-board':{Board:({locked,color,onDrop})=>React.createElement('div',{'data-test-board':'true','data-test-interactive':String(!locked&&!!color&&typeof onDrop==='function')})},'./training':{position:c=>({fen:c.fen(),turn:c.turn()})},'./i18n':{useI18n:()=>({t:s=>s,language:'en'})},'../lib/game-review':review,'../lib/review-layout':layout,'../lib/review-explanation':load('lib/review-explanation.ts'),'../lib/stockfish-review':{ReviewEngine:class{constructor(){throw Error('analysis must be user initiated')}}},'../lib/annotations':{center:()=>({x:0,y:0})}
};
const component=load('components/game-review.tsx',boardImports);
const pgn=JSON.parse(fs.readFileSync('data/historic-games.json','utf8'))[0].pgn;
for(const historical of [true,false]){const html=renderToStaticMarkup(React.createElement(component.GameReviewBoard,{pgn,historical,onClose(){},details:React.createElement('div',{'data-test-metadata':'true'},'Tournament metadata')}));assert.match(html,/data-board-theme="green"/);
assert.match(html,/data-piece-style="kyoto"/);
assert.match(html,/value="green" selected/);
assert.match(html,/value="kyoto" selected/);
assert.doesNotMatch(html,/value="ottoman"|value="ivory"/);
const board=html.indexOf('data-test-board'),sidebar=html.indexOf('<aside'),metadata=html.indexOf('data-test-metadata'),selector=html.indexOf('review-appearance');assert(board>=0&&sidebar>board&&metadata>sidebar&&selector>sidebar,'board renders before metadata and options in reading order');const fixed=html.indexOf('review-board-fixed'),nearBoard=html.indexOf('review-near-board');
assert(fixed<board&&board<sidebar&&sidebar<nearBoard,'analysis is outside the board sizing wrapper and inside the sidebar');
const analyze=html.indexOf('ابدأ التحليل');assert(html.includes('data-test-interactive="true"')&&!html.includes('جرّب نقلات'),'board accepts clicks and drags directly in every replay');assert(sidebar<html.indexOf('replay-controls')&&nearBoard<analyze&&analyze<metadata,'replay and analysis controls share the sidebar and precede the details');}
console.log('PASS: phone portrait/landscape, short screens, fixed navigation, large desktop scaling, and rendered board-before-details order in historical and regular reviews.');

const importedPgn=load('lib/imported-pgn.ts',{'./game-review':review});
const {ImportGame}=load('components/import-game.tsx',{
 '../lib/imported-pgn':importedPgn,
 '../lib/game-review':review,
 './game-review':component,
 './i18n':{useI18n:()=>({t:s=>s})},
});
const renderImport=(signedIn,checking)=>renderToStaticMarkup(React.createElement(ImportGame,{signedIn,checking,onSignIn(){}}));
const picker=renderImport(true,false);
assert.match(picker,/type="file"/);
assert.match(picker,/<option value="full" selected="">Stockfish 19 Full<\/option>/);
assert.match(picker,/<option value="quick">Stockfish 19 Lite<\/option>/);
assert.match(picker,/<option value="16" selected="">16<\/option>/);
assert.match(picker,/<option value="24">24 · أقصى عمق<\/option>/);
assert(picker.includes('تحليل مجاني بلا حدود'));
assert(renderImport(false,false).includes('التحليل مجاني وبلا حدود لكل الأعضاء المسجّلين.'));
assert.doesNotMatch(renderImport(false,false),/type="file"/);
assert.equal(renderImport(true,true),picker,'focusing the browser after choosing a PGN must keep the signed-in picker rendered during the session recheck');
assert.doesNotMatch(renderImport(false,true),/type="file"/,'initial checks still require authentication');
console.log('PASS: PGN file picker stays mounted while an existing session is rechecked.');

// Exercise the actual JSX handlers with an in-memory saved review.
const game=review.parseReviewGame(pgn);
const saved=review.assembleReview(game.moves,game.fens.map(()=>({depth:16,score:0,best:null,mate:null,pv:[]})));
for(const m of saved.moves)m.grade=m.ply===25?'brilliant':[8,15,20].includes(m.ply)?'mistake':'good';
const state=[];
let cursor=0,keyDown;
const hooks={
 useState(value){
  const i=cursor++;
  if(!(i in state))state[i]=value;
  return [state[i],next=>{state[i]=typeof next==='function'?next(state[i]):next}];
 },
 useContext:ctx=>ctx===boardImports["./benefit-settings"].BoardAccess?{theme:"green",boards:["antique","green"],sets:["classic","kyoto"]}:"kyoto",useRef:current=>({current}),useMemo:fn=>fn(),
 useEffect:fn=>{if(fn.toString().includes('keydown'))fn()}
};
const env={window:{addEventListener:(name,fn)=>{if(name==='keydown')keyDown=fn}},document:{querySelector:()=>null}};
const replay=load('components/game-review.tsx',{...boardImports,react:hooks},env);
const report=load('components/review-summary.tsx',{'./review-summary.css':{},'../lib/game-review':review,'../lib/review-explanation':load('lib/review-explanation.ts'),'./i18n':boardImports['./i18n'],react:hooks});
function nodes(tree){
 if(Array.isArray(tree))return tree.flatMap(nodes);
 if(!tree?.props)return [];
 return [tree,...nodes(tree.props.children)];
}
function renderBoard(){
 cursor=0;
 return nodes(replay.GameReviewBoard({pgn,onClose(){}}));
}
// Seed the review and loading hooks without making an API request.
state[2]=saved;state[4]=false;
const byClass=(tree,cls)=>tree.find(n=>n.props.className===cls);
function checkPly(n){
 const tree=renderBoard();
 assert.equal(byClass(tree,'review-slider').props.value,n);
 const list=byClass(tree,'review-moves').props.children;
 assert.equal(list.filter(m=>!m.props.hidden).length,game.moves.length);
 if(n)assert.equal(list[n-1].props['aria-current'],'step');
}
function pick(label){
 const popup=renderBoard().find(n=>n.type===summary.ReviewSummary);
 nodes(report.ReviewSummary(popup.props)).find(n=>n.props['aria-label']===label).props.onClick();
}
const arrow=i=>nodes(byClass(renderBoard(),'replay-controls')).filter(n=>n.type==='button')[i].props.onClick();
const key=k=>keyDown({key:k,preventDefault(){}});
pick('White · Brilliant · 1');checkPly(25);
const appearanceMenus=()=>nodes(byClass(renderBoard(),'review-appearance')).filter(n=>n.type==='select');
appearanceMenus()[0].props.onChange({target:{value:'antique'}});
appearanceMenus()[1].props.onChange({target:{value:'classic'}});
assert.deepEqual(appearanceMenus().map(n=>n.props.value),['antique','classic']);
checkPly(25);
renderBoard().find(n=>n.props.children==='المظهر الافتراضي').props.onClick();
assert.deepEqual(appearanceMenus().map(n=>n.props.value),['green','kyoto']);
checkPly(25);
arrow(2);checkPly(26);arrow(1);checkPly(25);
key('ArrowLeft');checkPly(24);
byClass(renderBoard(),'ghost-btn pc-open-report').props.onClick();
pick('Black · Mistake · 2');checkPly(8);
key('ArrowRight');checkPly(9);
byClass(renderBoard(),'grade-count grade-mistake').props.onClick();checkPly(15);
byClass(renderBoard(),'review-moves').props.children[11].props.onClick();checkPly(12);
arrow(2);checkPly(13);key('End');checkPly(game.moves.length);key('Home');checkPly(0);
console.log('PASS: report, grade and move shortcuts keep keyboard and replay buttons on the full timeline.');
