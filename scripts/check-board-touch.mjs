import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import assert from 'node:assert/strict';
const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/board-touch.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports});
const listeners=new Map(),removed=[];const board={addEventListener(type,fn,options){assert.equal(options.passive,false);listeners.set(type,fn)},removeEventListener(type,fn){assert.equal(listeners.get(type),fn);removed.push(type)}};
const release=exports.containBoardTouch(board);let prevented=0;
for(const type of ['touchstart','touchmove']){listeners.get(type)({touches:[{}],cancelable:true,preventDefault(){prevented++}});listeners.get(type)({touches:[{},{}],cancelable:true,preventDefault(){throw Error('multitouch must remain available')}});listeners.get(type)({touches:[{}],cancelable:false,preventDefault(){throw Error('not cancelable')}})}
assert.equal(prevented,2);release();assert.equal(removed.length,2);
console.log('PASS: board-only non-passive touch containment, multi-touch preservation and listener cleanup.');
