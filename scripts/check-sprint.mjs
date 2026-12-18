import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {createRequire} from 'node:module';
import ts from 'typescript';
import {Chess} from 'chess.js';

const file=new URL('../app/sprint/race.ts',import.meta.url);
const {outputText}=ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{esModuleInterop:true,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
const api={};
new Function('require','exports',outputText)(createRequire(file),api);
const sets=createRequire(file)('../daily/positions.json');
for(const fen of sets.flat())assert(new Chess(fen).moves().some(s=>s.endsWith('#')),fen);
for(const seed of [0,1,42,4294967295]){
 const splits=[0,20,105,599];
 const race=api.decode(api.encode(seed,splits));
 assert.deepEqual(race,{seed,splits});
 const deck=api.course(seed);
 assert.deepEqual(deck,api.course(race.seed));
 assert.equal(new Set(deck).size,63);
 assert(!sets[seed%sets.length].some(f=>deck.includes(f)));
}
for(const bad of ['','-1','1-zz','1-b-a','123-','4294967296','2'+'-1'.repeat(61)])assert.equal(api.decode(bad),null);
console.log('PASS: all mates, repeatable race order, replay timing and invalid links');
