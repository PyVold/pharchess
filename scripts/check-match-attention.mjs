import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import assert from 'node:assert/strict';
const code=ts.transpileModule(fs.readFileSync('lib/match-attention.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function setup(){const effects=[],listeners=new Map(),requests=[];let releases=0;const document={title:'',hidden:false,addEventListener:(name,fn)=>listeners.set(name,fn),removeEventListener:(name)=>listeners.delete(name)};
 const exports={};vm.runInNewContext(code,{exports,document,navigator:{wakeLock:{request(){return new Promise(resolve=>requests.push(()=>resolve({released:false,release:async()=>{releases++},addEventListener(){}})))}}},require:()=>({useEffect:fn=>effects.push(fn)})});
 const start=options=>{exports.useMatchAttention({active:true,yourTurn:true,keepAwake:true,title:'Chess',turnTitle:'Your turn',...options});return effects.map(fn=>fn())};return {document,requests,listeners,start,get releases(){return releases}}}
let test=setup(),cleanups=test.start();assert.equal(test.document.title,'Your turn · Chess');assert.equal(test.requests.length,1);test.requests.shift()();await tick();cleanups.forEach(fn=>fn?.());assert.equal(test.releases,1);assert.equal(test.document.title,'Chess');assert.equal(test.listeners.size,0);
test=setup();cleanups=test.start();cleanups.forEach(fn=>fn?.());test.requests.shift()();await tick();assert.equal(test.releases,1,'a request resolving after leaving must be released');
test=setup();test.document.hidden=true;cleanups=test.start();assert.equal(test.requests.length,0);test.document.hidden=false;test.listeners.get('visibilitychange')();assert.equal(test.requests.length,1);cleanups.forEach(fn=>fn?.());test.requests.shift()();await tick();assert.equal(test.releases,1);
test=setup();test.start({active:false});assert.equal(test.requests.length,0);test=setup();test.start({keepAwake:false});assert.equal(test.requests.length,0);
console.log('PASS: turn title, screen-lock cleanup, late acquisition after unmount, visibility recovery, completed games and disabled preference.');
