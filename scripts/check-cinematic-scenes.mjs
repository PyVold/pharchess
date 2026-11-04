import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';import ts from 'typescript';
const logic={};vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/cinematic-scenes.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports:logic});
const {endingScene,scenesForUpdate}=logic;
for(const viewer of ['w','b']){const other=viewer==='w'?'b':'w',win=viewer==='w'?'white-win':'black-win',lose=viewer==='w'?'black-win':'white-win';
 for(const [result,kind,color] of [[lose+'-resign','resign',viewer],[lose,'queen',viewer],[win+'-resign','victory',viewer],[win,'victory',viewer]]){const s=endingScene(result,viewer);assert.equal(s.kind,kind);assert.equal(s.color,color)}
 const old={id:'room',round:1,version:1,result:null,history:[],last:null,clock:{initialMs:600000},sceneUntil:0,serverNow:1000};
 for(const mover of [viewer,other]){const next={...old,version:2,history:['Qxq'],last:{captured:'q',color:mover},sceneUntil:6200};const s=scenesForUpdate(old,next,viewer);assert.equal(s.length,1);assert.equal(s[0].kind,'vizier');assert.equal(s[0].color,mover==='w'?'b':'w');assert.equal(scenesForUpdate(next,next,viewer).length,0);assert.equal(scenesForUpdate(old,{...next,clock:{initialMs:300000}},viewer).length,0);const mate=scenesForUpdate(old,{...next,result:win},viewer);assert.equal(mate.length,2);assert.equal(mate[0].kind,'vizier');assert.equal(mate[1].kind,'victory')}
}
for(const result of ['draw','agreement','cancelled',null])assert.equal(endingScene(result,'w'),null);assert.equal(endingScene('white-win',null),null);
const render={};const jsx=(type,props)=>({type,props});vm.runInNewContext(ts.transpileModule(fs.readFileSync('components/cinematic.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports:render,require(name){if(name==='react')return {useState:v=>[v,()=>{}],useEffect(){}};if(name==='react/jsx-runtime')return {jsx,jsxs:jsx};if(name==='./i18n')return {useI18n:()=>({t:s=>s})};return {Piece:'actual-piece'}}});
function find(node,name){if(!node||typeof node!=='object')return null;if(node.props?.className===name)return node;for(const child of [node.props?.children].flat(Infinity)){const found=find(child,name);if(found)return found}return null}
for(const style of ['classic','sculpted','engraved','egyptian'])for(const color of ['w','b'])for(const kind of ['vizier','queen','victory','resign']){const tree=render.Cinematic({scene:{key:kind+color,kind,color,duration:5200},pieceStyle:style,onEnd(){}});assert.equal(tree.props['data-piece-style'],style);assert.equal(tree.props['data-scene-color'],color);const video=find(tree,'royal-movie'),movieKind=kind==='queen'?'defeat':kind==='vizier'?'capture':kind;assert.equal(video.props.src,`/cinematics/royal-${movieKind}-${color}-v4.mp4`);assert(fs.existsSync('public'+video.props.src),'movie asset exists');assert(video.props.autoPlay);assert(video.props.muted);assert(video.props.playsInline);assert.equal(find(tree,'scene-actor'),null);assert(find(tree,'royal-atlas-fallback'))}

for(const skin of ['gold','lapis','bronze']){const tree=render.Cinematic({scene:{key:skin,kind:'queen',color:'b',duration:5200},pieceStyle:'egyptian',rewardSkin:skin,onEnd(){}});assert.equal(tree.props['data-reward-skin'],skin);assert(find(tree,'royal-movie'))}
console.log('PASS: six requested outcomes for both seats, captured queen colors, resignation loser, checkmate winner/loser, capture then mate, 10-minute limit, duplicate suppression, all three piece sets and reward finishes.');

// Render actual pieces to check the shared character mapping, including the clip.
const classic={};vm.runInNewContext(ts.transpileModule(fs.readFileSync('components/classic-piece.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports:classic,require:name=>({jsx,jsxs:jsx})});
const rookPawn={};vm.runInNewContext(ts.transpileModule(fs.readFileSync('components/egyptian-rook-pawn.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports:rookPawn,require:name=>name==='react'?{useId:()=> 'swap-test'}:{jsx,jsxs:jsx}});
const pieces={};vm.runInNewContext(ts.transpileModule(fs.readFileSync('components/chess-pieces.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports:pieces,require(name){if(name==='./egyptian-rook-pawn')return rookPawn;if(name==='./dynastic-piece')return {DynasticPiece:'dynasty-piece'};if(name==='./classic-piece')return classic;if(name==='react')return {useId:()=> 'piece-test'};if(name==='react/jsx-runtime')return {jsx,jsxs:jsx};throw Error(name)}});
for(const color of ['w','b']){
 const king=pieces.Piece({type:'k',color}),queen=pieces.Piece({type:'q',color});
 assert.equal(king.props.className,'piece piece-k');assert.equal(queen.props.className,'piece piece-q');
 const kingArt=find(king,'piece-egyptian'),queenArt=find(queen,'piece-egyptian');
 assert(kingArt.props.viewBox.startsWith('302 '),'king uses Nefertiti silhouette');
 assert(queenArt.props.viewBox.startsWith('25 '),'queen uses Tutankhamun silhouette');
 const kingClip=kingArt.props.children[0].props.children.props.children.props.d;
 const queenClip=queenArt.props.children[0].props.children.props.children.props.d;
 assert(kingClip.startsWith('M310 '));assert(queenClip.startsWith('M35 '));
 assert.equal(find(king,'piece-sculpture').props.style.backgroundPosition,`80% ${color==='w'?0:100}%`);
 assert.equal(find(queen,'piece-sculpture').props.style.backgroundPosition,`100% ${color==='w'?0:100}%`);
}
console.log('PASS: Nefertiti king and Tutankhamun queen across both colors, correct sprite crop/clip and legacy sculptures.');

const actualCapture=scenesForUpdate({id:'r',version:1,result:null,history:[],last:null,clock:{initialMs:600000},sceneUntil:0,serverNow:1000},{id:'r',version:2,result:null,history:['Nxq'],last:{to:'d5',captured:'q',color:'w'},board:[{square:'d5',type:'n'}],clock:{initialMs:600000},sceneUntil:6200,serverNow:1000},'w');assert.equal(actualCapture[0].attacker,'n');
let ended=false,cleanup=false,effect;const timed={};vm.runInNewContext(ts.transpileModule(fs.readFileSync('components/cinematic.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports:timed,require(name){if(name==='react')return {useState:v=>[v,()=>{}],useEffect:fn=>effect=fn};if(name==='react/jsx-runtime')return {jsx,jsxs:jsx};if(name==='./i18n')return {useI18n:()=>({t:s=>s})};return {Piece:'actual-piece'}},matchMedia:()=>({matches:false}),setTimeout(fn,ms){assert.equal(ms,5200);fn();return 1},clearTimeout(id){assert.equal(id,1);cleanup=true}});timed.Cinematic({scene:{key:'timer',kind:'vizier',duration:5200},onEnd:()=>ended=true});effect()();assert(ended);assert(cleanup);console.log('PASS: real capturing piece, continuous action layers, scene deadline and timer cleanup.');
const names={};vm.runInNewContext(ts.transpileModule(fs.readFileSync('components/chess-types.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports:names});assert.equal(names.labels.k,'ملكة');assert.equal(names.labels.q,'ملك');
const guide=fs.readFileSync('app/home-client.tsx','utf8').split('{showGuide&&')[1];assert(guide);assert.equal((guide.match(/\['k',t\("الملكة"\),t\("نفرتيتي · مربع واحد في أي اتجاه"\)\]/g)||[]).length,3);assert.equal((guide.match(/\['q',t\("الملك"\),t\("توت عنخ آمون · مستقيم وقطري لأي مسافة"\)\]/g)||[]).length,3);assert(!guide.includes('وزير'));console.log('PASS: queen/king names and matching movement descriptions in all three piece guides.');

for(const flags of [[true,false],[false,true]]){let slot=0;const module={};vm.runInNewContext(ts.transpileModule(fs.readFileSync('components/cinematic.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports:module,require(name){if(name==='react')return {useState:()=>[flags[slot++],()=>{}],useEffect(){}};if(name==='react/jsx-runtime')return {jsx,jsxs:jsx};if(name==='./i18n')return {useI18n:()=>({t:s=>s})};return {Piece:'actual-piece'}}});const tree=module.Cinematic({scene:{key:'fallback',kind:'resign',color:'b',duration:5200},onEnd(){}});assert.equal(find(tree,'royal-movie'),null);assert(find(tree,'royal-atlas-fallback'))}
console.log('PASS: full-body movie assets, muted inline playback, distinct resignation, reduced-motion and failed-video atlas fallbacks.');
const resumed=render.Cinematic({scene:{key:'resumed-capture',kind:'vizier',color:'w',duration:1300},onEnd(){}}),resumedVideo={playbackRate:1,play:()=>Promise.resolve()};find(resumed,'royal-movie').props.onCanPlay({currentTarget:resumedVideo});assert(Math.abs(resumedVideo.playbackRate-5.208333/1.3)<0.001);assert(find(resumed,'royal-atlas-fallback').props.style.backgroundImage.includes('royal-capture-v4.png'));console.log('PASS: captured king uses the full-body movie and resumes within the remaining server deadline.');

const classicKing=classic.ClassicPiece({type:'k',color:'w'});function ankh(node){if(!node||typeof node!=='object')return false;if(node.props?.['data-symbol']==='ankh')return true;return [node.props?.children].flat(Infinity).some(ankh)}assert(ankh(classicKing),'classic king has an ankh');assert(!ankh(classic.ClassicPiece({type:'q',color:'w'})),'queen stays distinct');console.log('PASS: classic king uses the ankh, queen stays distinct.');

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
