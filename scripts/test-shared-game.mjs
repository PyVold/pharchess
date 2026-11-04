import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {createRequire} from 'node:module';
import {DatabaseSync} from 'node:sqlite';
const require=createRequire(import.meta.url),{Chess}=require('chess.js');
const compile=p=>ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const shared={};vm.runInNewContext(compile('lib/shared-game.ts'),{exports:shared,require});
const pgn='[Event "Test game"]\n[White "A"]\n[Black "B"]\n[Result "1-0"]\n[Secret "never share"]\n\n1. e4 {private annotation} e5 2. Nf3 Nc6 1-0';
const cleaned=shared.publicGamePgn(pgn);assert(!cleaned.includes('Secret'));assert(!cleaned.includes('annotation'));const c=new Chess();c.loadPgn(cleaned);assert.equal(c.history().length,4);
assert(shared.publicGamePgn(pgn.replace('[White \"A\"]','[White \"A\"]\n[WhiteType \"program\"]')).includes('[WhiteType \"program\"]'),'computer disclosure survives sharing');
assert.throws(()=>shared.publicGamePgn('1. e4 *'));assert.throws(()=>shared.publicGamePgn('invalid'));assert(shared.validShare('a'.repeat(32)));assert(!shared.validShare('../secret'));assert(shared.validClassic('historic-03'));assert(shared.validClassic('b'.repeat(16)));assert(!shared.validClassic('javascript:alert(1)'));
const sql=new DatabaseSync(':memory:');sql.exec(fs.readFileSync('drizzle/0023_lying_matthew_murdock.sql','utf8'));let user='owner',rateLimited=false;
const db={withSession(){return this},prepare(query){return {args:[],bind(...args){this.args=args;return this},async first(){return sql.prepare(query).get(...this.args)||null},async run(){return {meta:{changes:Number(sql.prepare(query).run(...this.args).changes)}}}}}};
const api={};vm.runInNewContext(compile('app/api/shared-game/route.ts'),{exports:api,require(p){if(p==='cloudflare:workers')return {env:{DB:db}};if(p.endsWith('player-auth'))return {getPlayerUser:async()=>user?{userId:user}:null};if(p.endsWith('community'))return {response:(v,status=200)=>Response.json(v,{status}),limited:async()=>rateLimited};if(p.endsWith('shared-game'))return shared;throw Error(p)},crypto,TextEncoder,Date,URL,Response,Request,console});
async function post(body={pgn},origin='https://site.test'){const r=await api.POST(new Request('https://site.test/api/shared-game',{method:'POST',headers:{Origin:origin},body:JSON.stringify(body)}));return {status:r.status,...await r.json()}}
async function get(id){const r=await api.GET(new Request('https://site.test/api/shared-game?id='+id));return {status:r.status,...await r.json()}}
user=null;assert.equal((await post()).status,401);assert.equal((await get('invalid')).status,404);user='owner';assert.equal((await post({pgn},'https://bad.site')).status,403);assert.equal((await post({pgn:'1. e4 *'})).status,400);
const made=await post();assert.equal(made.status,200);assert(shared.validShare(made.id));assert.equal((await post()).id,made.id,'repeated sharing reuses stable snapshot');
user=null;const opened=await get(made.id);assert.equal(opened.status,200,'recipient can replay without login');assert.equal(opened.pgn,cleaned);assert.equal(opened.owner,undefined);assert(!JSON.stringify(opened).includes('never share'));
user='other';const other=await post();assert.notEqual(other.id,made.id,'separate user publication');assert.equal((await get('f'.repeat(32))).status,404);rateLimited=true;assert.equal((await post()).status,429);
const nav={};vm.runInNewContext(compile('lib/app-navigation.ts'),{exports:nav,URLSearchParams});const classicUrl=nav.appRoute('classics','','','','',{classic:'historic-18'});assert(classicUrl.includes('classic=historic-18'));const sharedUrl=nav.appRoute('shared','','','','',{share:made.id});assert(sharedUrl.includes('share='+made.id));assert.equal(nav.parseAppRoute(sharedUrl.split('?')[1]).section,'shared');assert(!nav.appRoute('home','','','','',{share:made.id}).includes('share='));
sql.close();console.log('PASS: finished PGN validation, annotation/metadata stripping, auth/origin, stable links, anonymous replay, no owner/secret leakage, rate limit and historic/shared deep links.');
