import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import ts from 'typescript';
const source=ts.transpileModule(fs.readFileSync('components/community.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
let verified=0,requests=[];const exports={};
const jsx=(type,props)=>({type,...props});
const require=name=>name==='react'?{useRef:x=>({current:x}),useState:x=>[x,()=>{}],useEffect:()=>{}}:name==='react/jsx-runtime'?{jsx,jsxs:jsx}:name==='./i18n'?{useI18n:()=>({t:x=>x})}:{};
vm.runInNewContext(source,{exports,require,fetch:async(url,options)=>{requests.push(JSON.parse(options.body));return {ok:true,json:async()=>({started:Date.now()})}}});
const tree=exports.QuickPlay({search:{waiting:false,busy:false,error:'',elapsed:0,start:async(seconds,increment)=>{requests.push({action:'start',seconds,increment})},cancel:async()=>{}},signedIn:true,onVerify:async()=>{verified++;return true},onOpen:()=>{},onSignIn:()=>{throw Error('unexpected sign-in')},disabled:false});
const flatten=n=>!n?[]:Array.isArray(n)?n.flatMap(flatten):typeof n==='object'?[n,...flatten(n.children)]:[];
await flatten(tree).find(n=>n.type==='button'&&n.children==='ابحث عن لاعب').onClick();
assert.equal(verified,0,'authenticated search must not trigger session-check unmount');
assert.deepEqual(requests,[{action:'start',seconds:300,increment:0}]);
console.log('PASS: authenticated quick search starts without rechecking and unmounting the search component');

// Exercise selection through the same component callback used by the clock picker.
const states=[],refs=[];let cursor=0;
const clock={};
const hooks={
 useState(initial){const i=cursor++;if(!(i in states))states[i]=initial;return [states[i],next=>{states[i]=next}]},
 useRef(initial){const i=cursor++;return refs[i]??={current:initial}},
 useEffect(){}
};
const quick={};
vm.runInNewContext(source,{exports:quick,require:name=>name==='react'?hooks:name==='./clock-picker'?{QuickClock:clock}:require(name)});
const render=()=>{cursor=0;return flatten(quick.QuickPlay({dashboard:true,signedIn:true,disabled:false,search:{start:async(seconds,increment)=>requests.push({seconds,increment})}}))};
for(const [seconds,increment] of [[60,1],[180,2],[300,3],[600,5],[900,10],[420,17],[10800,60],[300,0]]){
 render().find(n=>n.type===clock).onPick(seconds,increment);
 await render().find(n=>n.type==='button'&&n.children==='ابحث عن لاعب').onClick();
 assert.deepEqual(requests.at(-1),{seconds,increment});
}
console.log('PASS: selected base and increment reach matchmaking together');
