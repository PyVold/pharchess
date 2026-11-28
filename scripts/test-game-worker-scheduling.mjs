import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const calls=[],output={};
const source=readFileSync('worker/index.ts','utf8').replaceAll('import.meta.env.DEV','false');
vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,{exports:output,Date,URL,console,require(name){if(name==='vinext/server/fetch-handler')return {fetch:async()=>new Response('ok')};if(name.includes('connector-context'))return {runWithConnectorBinding:(_,run)=>run()};return {runBotMaintenance:async()=>calls.push('bot'),runTournamentMaintenance:async()=>calls.push('tournament'),dailyBackup:async()=>{},processEmailQueue:async()=>{}}}});
const env={DB:{},BUCKET:{}},ctx={waitUntil(){}};
for(const path of ['/api/game','/api/game?room=123','/api/watch?room=123']){calls.length=0;assert.equal((await output.default.fetch(new Request('https://chess.test'+path),env,ctx)).status,200);assert.deepEqual(calls,[],'active play cannot launch unrelated maintenance')}
await output.default.fetch(new Request('https://chess.test/api/live'),env,ctx);assert(calls.includes('bot'),'live catalog retains exhibition progression');
await output.default.fetch(new Request('https://chess.test/api/tournaments'),env,ctx);assert(calls.includes('tournament'),'tournament maintenance remains available');
console.log('PASS: moves, heartbeats and streams skip unrelated maintenance while live catalog and tournament upkeep remain active.');
