import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';import ts from 'typescript';
import * as actualSceneConfig from '../lib/game.ts';
function loadSceneLogic(config){const logic={};vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/cinematic-scenes.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports:logic,require(name){assert.equal(name,'./game.ts');return config}});return logic;}
const logic=loadSceneLogic({QUEEN_CAPTURE_SCENE_ENABLED:true}),liveLogic=loadSceneLogic(actualSceneConfig);
const {endingScene,scenesForUpdate}=logic;
for(const viewer of ['w','b']){const other=viewer==='w'?'b':'w',win=viewer==='w'?'white-win':'black-win',lose=viewer==='w'?'black-win':'white-win';
 for(const [result,kind,color] of [[lose+'-resign','resign',viewer],[lose,'queen',viewer],[win+'-resign','victory',viewer],[win,'victory',viewer]]){const s=endingScene(result,viewer);assert.equal(s.kind,kind);assert.equal(s.color,color)}
 const old={id:'room',round:1,version:1,result:null,history:[],last:null,clock:{initialMs:600000},sceneUntil:0,serverNow:1000};
 for(const mover of [viewer,other]){const next={...old,version:2,history:['Qxq'],last:{captured:'q',color:mover},sceneUntil:6200};const s=scenesForUpdate(old,next,viewer);assert.equal(s.length,1);assert.equal(s[0].kind,'vizier');assert.equal(s[0].color,mover==='w'?'b':'w');assert.equal(scenesForUpdate(next,next,viewer).length,0);assert.equal(scenesForUpdate(old,{...next,clock:{initialMs:300000}},viewer).length,0);const mate=scenesForUpdate(old,{...next,result:win},viewer);assert.equal(mate.length,2);assert.equal(mate[0].kind,'vizier');assert.equal(mate[1].kind,'victory')}
}
for(const result of ['draw','agreement','cancelled',null])assert.equal(endingScene(result,'w'),null);assert.equal(endingScene('white-win',null),null);
const jsx=(type,props)=>({type,props});
const source=ts.transpileModule(fs.readFileSync('components/cinematic.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
function find(node,name){if(!node||typeof node!=='object')return null;if(node.props?.className===name)return node;for(const child of [node.props?.children].flat(Infinity)){const found=find(child,name);if(found)return found}return null}
function mount(props,{states=[false,false],now=1000,refs=[]}={}){
 const exports={},effects=[],changes=[],timers=[],cleared=[];let stateIndex=0,refIndex=0;
 vm.runInNewContext(source,{exports,require(name){if(name==='react')return {useState:initial=>{const slot=stateIndex++;return [states[slot]??initial,value=>changes.push({slot,value})]},useRef:initial=>refs[refIndex++]??(refs[refIndex-1]={current:initial}),useEffect:(fn,deps)=>effects.push({fn,deps})};if(name==='react/jsx-runtime')return {jsx,jsxs:jsx};if(name==='./i18n')return {useI18n:()=>({t:s=>s})};throw Error(name)},matchMedia:()=>({matches:states[0]}),Date:{now:()=>now},setTimeout(fn,ms){timers.push({fn,ms});return timers.length},clearTimeout:id=>cleared.push(id)});
 return {tree:exports.Cinematic(props),effects,changes,timers,cleared,exports,refs};
}
const styles=['classic','sculpted','engraved','egyptian','ramesside','amarna','theban','ottoman'];
for(const style of styles)for(const color of ['w','b'])for(const kind of ['vizier','queen','victory','resign']){
 const {tree}=mount({scene:{key:style+kind+color,kind,color,duration:5200},pieceStyle:style,onEnd(){}});
 assert.equal(tree.props['data-piece-style'],style);assert.equal(tree.props['data-scene-color'],color);
 const video=find(tree,'royal-movie'),outcome=kind==='queen'?'defeat':kind==='vizier'?'capture':kind,stem=`/cinematics/sets-v5/${style}/${outcome}-${color}`;
 assert.equal(video.props.src,stem+'.mp4');assert.equal(video.props.poster,stem+'.jpg');assert.equal(find(tree,'royal-scene-poster').props.src,stem+'.jpg');
 assert(video.props.autoPlay);assert(video.props.muted);assert(video.props.playsInline);assert.equal(video.props.loop,undefined);assert.equal(find(tree,'scene-actor'),null);
 assert(!tree.props['aria-label'].includes('توت'),'captions do not name the wrong collection');
 if(kind==='vizier'){assert.equal(find(tree,'cinematic-caption').props.children[0].props.children[0],style==='classic'?'أُخذت الملكة':'أُخذ الملك','capture caption follows the collection role mapping');assert.equal(tree.props['aria-label'],'أخذ القطعة من الرقعة','capture description covers every capture departure');}
 if(process.argv.includes('--assets'))for(const path of [video.props.src,video.props.poster])assert(fs.statSync('public'+path).size>0,'nonempty generated media asset '+path);
}
for(const skin of ['gold','lapis','bronze']){const {tree}=mount({scene:{key:skin,kind:'queen',color:'b',duration:5200},pieceStyle:'egyptian',rewardSkin:skin,onEnd(){}});assert.equal(tree.props['data-reward-skin'],skin);assert(find(tree,'royal-movie'))}
console.log('PASS: all 64 full-motion movie/poster routes, both colors, four outcomes, correct capture titles and inline muted playback.');

// Render actual pieces to check the shared character mapping, including the clip.
const classic={};vm.runInNewContext(ts.transpileModule(fs.readFileSync('components/classic-piece.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports:classic,require:name=>({jsx,jsxs:jsx})});
const rookPawn={};vm.runInNewContext(ts.transpileModule(fs.readFileSync('components/egyptian-rook-pawn.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports:rookPawn,require:name=>name==='react'?{useId:()=> 'swap-test'}:{jsx,jsxs:jsx}});
const pieces={};vm.runInNewContext(ts.transpileModule(fs.readFileSync('components/chess-pieces.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports:pieces,require(name){if(name==='./egyptian-rook-pawn')return rookPawn;if(name==='./dynastic-piece')return {DynasticPiece:'dynasty-piece'};if(name==='./classic-piece')return classic;if(name==='../lib/preferences')return {defaultRoyalAppearance:{king:'original',queen:'original'}};if(name==='react')return {useId:()=> 'piece-test',createContext:value=>value,useContext:value=>value};if(name==='react/jsx-runtime')return {jsx,jsxs:jsx};throw Error(name)}});
for(const color of ['w','b']){
 const king=pieces.Piece({type:'k',color}),queen=pieces.Piece({type:'q',color});
 assert.equal(king.props.className,'piece piece-k');assert.equal(queen.props.className,'piece piece-q');
 const kingArt=find(king,'piece-egyptian'),queenArt=find(queen,'piece-egyptian');
 assert(kingArt.props.viewBox.startsWith('302 '),'king uses Nefertiti silhouette');
 assert(queenArt.props.viewBox.startsWith('25 '),'queen uses Tutankhamun silhouette');
 const preset={king:'ramesside',queen:'amarna',preset:'king-queen'};
 const presetKing=pieces.Piece({type:'k',color,royalAppearance:preset});
 const presetQueen=pieces.Piece({type:'q',color,royalAppearance:preset});
 assert(find(presetKing,'piece-egyptian').props.viewBox.startsWith('25 '),'preset King is Tutankhamun');
 assert(find(presetQueen,'piece-egyptian').props.viewBox.startsWith('302 '),'preset Queen is Nefertiti');
 assert.equal(find(presetKing,'piece-sculpture').props.style.backgroundPosition,find(king,'piece-sculpture').props.style.backgroundPosition,'other themes stay unchanged');
 const kingClip=kingArt.props.children[0].props.children.props.children.props.d;
 const queenClip=queenArt.props.children[0].props.children.props.children.props.d;
 assert(kingClip.startsWith('M310 '));assert(queenClip.startsWith('M35 '));
 assert.equal(find(king,'piece-sculpture').props.style.backgroundPosition,`80% ${color==='w'?0:100}%`);
 for(const [type,asset] of [['k','k-ramesses'],['q','q-fit']]){
  const portrait=pieces.Piece({type,color,royalAppearance:{king:'ramesside',queen:'amarna'}});
  const art=find(portrait,'piece-egyptian piece-royal-choice');
  assert.equal(art.props.children.props.href,'/pieces/royal-choices/'+color+asset+'.webp');
  assert(fs.existsSync('public'+art.props.children.props.href));
  assert.equal(art.props.children.props.transform,type==='k'?'translate(-9.6 0) scale(1.12 1)':undefined,'only the alternate king is widened, centered in its square');
  assert.equal(art.props.children.props.y,type==='k'?4:0,'only the alternate king baseline is aligned');
  assert.equal(find(portrait,'piece-sculpture').props.style.backgroundPosition,find(type==='k'?king:queen,'piece-sculpture').props.style.backgroundPosition,'other themes keep their own art');
 }
 assert.equal(find(queen,'piece-sculpture').props.style.backgroundPosition,`100% ${color==='w'?0:100}%`);
}
console.log('PASS: Nefertiti king and Tutankhamun queen across both colors, correct sprite crop/clip and legacy sculptures.');

const actualCapture=scenesForUpdate({id:'r',version:1,result:null,history:[],last:null,clock:{initialMs:600000},sceneUntil:0,serverNow:1000},{id:'r',version:2,result:null,history:['Nxq'],last:{to:'d5',captured:'q',color:'w'},board:[{square:'d5',type:'n'}],clock:{initialMs:600000},sceneUntil:6200,serverNow:1000},'w');assert.equal(actualCapture[0].attacker,'n');
let ended=false;const timed=mount({scene:{key:'timer',kind:'vizier',duration:5200},onEnd:()=>ended=true});
const timerEffect=timed.effects[1];assert.deepEqual([...timerEffect.deps],['timer',5200]);const cleanup=timerEffect.fn();assert.equal(timed.timers.length,1);assert.equal(timed.timers[0].ms,5200);assert.equal(timed.refs[1].current,6200);timed.timers[0].fn();assert(ended);cleanup();assert.deepEqual(timed.cleared,[1]);
// Updating a callback uses the same ref, without adding it to the deadline effect's dependencies.
let latest=false;const updated=mount({scene:{key:'timer',kind:'vizier',duration:5200},onEnd:()=>latest=true},{refs:timed.refs});assert.deepEqual([...updated.effects[1].deps],[...timerEffect.deps]);timed.timers[0].fn();assert(latest);
const short=mount({scene:{key:'short',kind:'vizier',duration:100},onEnd(){}});short.effects[1].fn();assert.equal(short.timers[0].ms,600);
console.log('PASS: authoritative deadlines, timer cleanup, callback changes and minimum remaining duration.');
const names={};vm.runInNewContext(ts.transpileModule(fs.readFileSync('components/chess-types.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports:names});assert.equal(names.labels.k,'ملكة');assert.equal(names.labels.q,'ملك');
const guide=fs.readFileSync('app/home-client.tsx','utf8').split('{showGuide&&')[1];assert(guide);
assert.equal((guide.match(/\['k',t\("الملكة"\),t\("نفرتيتي · مربع واحد في أي اتجاه"\)\]/g)||[]).length,2);
assert.equal((guide.match(/\['q',t\("الملك"\),t\("توت عنخ آمون · مستقيم وقطري لأي مسافة"\)\]/g)||[]).length,2);
assert(guide.includes('egyptian:[[\'k\',t("الملك")')&&guide.includes('[\'q\',t("وزير"),t(preferences.royalAppearance.preset'));
console.log('PASS: role labels and selected art in the Egyptian guide; legacy sets and sculptures unchanged.');

for(const style of styles)for(const flags of [[true,false],[false,true]]){const {tree}=mount({scene:{key:'fallback',kind:'resign',color:'b',duration:5200},pieceStyle:style,onEnd(){}},{states:flags});assert.equal(find(tree,'royal-movie'),null);assert.equal(find(tree,'royal-scene-poster').props.src,`/cinematics/sets-v5/${style}/resign-b.jpg`)}
const resumed=mount({scene:{key:'resumed-capture',kind:'vizier',color:'w',duration:1300},pieceStyle:'ottoman',onEnd(){}}),resumedVideo={currentTime:0,playbackRate:1,play:()=>Promise.resolve()};find(resumed.tree,'royal-movie').props.onCanPlay({currentTarget:resumedVideo});assert(Math.abs(resumedVideo.playbackRate-5.03125/1.3)<0.001);
find(resumed.tree,'royal-movie').props.onError();assert(resumed.changes.some(c=>c.slot===1&&c.value===true));
const rejected=mount({scene:{key:'play-rejection',kind:'victory',duration:5200},onEnd(){}});find(rejected.tree,'royal-movie').props.onCanPlay({currentTarget:{currentTime:0,play:()=>Promise.reject(Error('autoplay blocked'))}});await Promise.resolve();assert(rejected.changes.some(c=>c.slot===1&&c.value===true));
let dismissed=false;find(mount({scene:{key:'close',kind:'victory',duration:5200},onEnd:()=>dismissed=true}).tree,'cinematic-close').props.onClick();assert(dismissed);
console.log('PASS: every set keeps its same-scene poster for reduced motion/playback failures, shortened capture playback and manual dismissal.');

function pieceSymbols(node){
 if(!node||typeof node!=='object')return [];
 const symbol=node.props?.['data-symbol'];
 return symbol?[symbol]:[node.props?.children].flat(Infinity).flatMap(pieceSymbols);
}
for(const color of ['w','b']){
 assert.deepEqual(pieceSymbols(classic.ClassicPiece({type:'k',color})),['diamond']);
 for(const type of ['q','r','b','n','p'])assert.deepEqual(pieceSymbols(classic.ClassicPiece({type,color})),[]);
}
console.log('PASS: only the classic king uses the diamond in both colors.');

for(const type of ['r','p'])for(const color of ['w','b']){const sprite=rookPawn.EgyptianRookPawn({type,color});assert(sprite.props.className.includes('piece-egyptian-v3'));const image=sprite.props.children[1];assert.equal(image.props.href,'/pieces/egyptian-rook-pawn-v3.png');assert(fs.existsSync('public'+image.props.href));assert(image.props.clipPath.startsWith('url(#royal-v3-'));assert.equal(sprite.props.children[0].props.children.props.children.props.transform===undefined,color==='w')}
console.log('PASS: approved tower/ram sprites for both colors, isolated silhouettes, versioned asset and unchanged royal role mapping.');

const broadcastOld={id:'broadcast',round:1,version:0,result:null,history:['e4'],last:null,clock:null,cinematicInitialMs:600000,sceneUntil:0,serverNow:100000};
const broadcastCapture={...broadcastOld,history:['e4','Qxq'],last:{captured:'q',color:'w'},spectatorDelayed:true};
const visibleScenes=logic.broadcastScenesForUpdate(broadcastOld,broadcastCapture);
assert.equal(visibleScenes.length,1);assert.equal(visibleScenes[0].kind,'vizier');assert.equal(visibleScenes[0].color,'b');
assert.equal(logic.broadcastScenesForUpdate(broadcastCapture,broadcastCapture).length,0,'polling the same visible position does not replay the movie');
assert.equal(logic.broadcastScenesForUpdate(null,broadcastCapture).length,0,'joining a delayed stream does not replay an old capture');
assert.equal(logic.broadcastScenesForUpdate(broadcastOld,{...broadcastCapture,cinematicInitialMs:300000}).length,0,'short games retain the capture animation limit');
for(const result of ['white-win-resign','black-win-resign','white-win','black-win']){const scenes=logic.broadcastScenesForUpdate(broadcastOld,{...broadcastOld,result});assert.equal(scenes.length,1);assert.equal(scenes[0].kind,result.endsWith('resign')?'resign':'queen');assert.equal(scenes[0].color,result.startsWith('white')?'b':'w')}
assert.equal(logic.broadcastScenesForUpdate(broadcastOld,{...broadcastOld,result:'draw'}).length,0);
assert.equal(logic.broadcastScenesForUpdate(broadcastOld,{...broadcastCapture,round:2}).length,0);
console.log('PASS: broadcast visible-position capture, delayed streams, polling deduplication, both resignation colors, checkmate, draws and round isolation.');

assert.equal(actualSceneConfig.QUEEN_CAPTURE_SCENE_ENABLED,false);
for(const mover of ['w','b']){
 const next={...broadcastCapture,last:{captured:'q',color:mover},clock:{initialMs:900000},sceneUntil:105000};
 assert.equal(liveLogic.broadcastScenesForUpdate(broadcastOld,next).length,0);
 assert.equal(liveLogic.broadcastScenesForUpdate(null,next).length,0);
 assert.equal(liveLogic.scenesForUpdate(broadcastOld,next,mover).length,0);
 assert.equal(liveLogic.scenesForUpdate(null,next,mover).length,0);
 assert.deepEqual(Array.from(liveLogic.scenesForUpdate(broadcastOld,{...next,result:mover==='w'?'white-win':'black-win'},mover),s=>s.kind),['victory']);
}
console.log('PASS: no queen-capture scene in active play, reconnect or broadcasts; ending scenes unchanged.');
