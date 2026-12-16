import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {createRequire} from 'node:module';
import {DatabaseSync} from 'node:sqlite';
const require=createRequire(import.meta.url),{Chess}=require('chess.js'),seed=JSON.parse(fs.readFileSync('data/historic-games.json','utf8'));
const total=278;assert.equal(seed.length,total);assert.equal(new Set(seed.map(g=>g.id)).size,total);
for(const g of seed){const c=new Chess();c.loadPgn(g.pgn);assert(c.history().length>0);assert(['1-0','0-1','1/2-1/2'].includes(c.getHeaders().Result));assert(!c.getComments().length);for(const language of ['ar','en','fr']){assert(g.title[language].trim());assert(g.description[language].trim())}const moves=c.history({verbose:true});for(const move of moves){const position=new Chess(move.before);position.move(move.san);assert.equal(position.fen(),move.after)}}
const opera=seed.find(g=>g.id==='historic-03'),century=seed.find(g=>g.id==='historic-12');for(const g of [opera,century]){const c=new Chess();c.loadPgn(g.pgn);assert(c.isCheckmate(),'recorded final mate replays correctly')}
console.log('PASS: 278 unique historic games, all moves legal, all outcomes and multilingual titles, no copied annotations, Opera and Game of the Century mates.');
const compile=p=>ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
const helpers={};vm.runInNewContext(compile('lib/historic-game-data.ts'),{exports:helpers,require,crypto,URL});
const historic={};vm.runInNewContext(compile('lib/historic-games.ts'),{exports:historic,require:p=>p.endsWith('.json')?seed:p==='./historic-game-data'?helpers:require(p),crypto,URL,structuredClone});
assert.equal(historic.historicMetadata(opera.pgn).whiteElo,'');assert.equal(historic.historicMetadata(seed.find(g=>g.id==='historic-18').pgn).whiteElo,'2812');
const catalog=historic.readHistoric(null);catalog.games.pop();assert.equal(historic.readHistoric(null).games.length,total,'default reads cannot mutate seed');
assert.throws(()=>historic.validateHistoric({pgn:'invalid',title:'Bad'}));assert.throws(()=>historic.validateHistoric({pgn:opera.pgn,title:'Good',source:'javascript:alert(1)'}));
const sql=new DatabaseSync(':memory:');sql.exec('CREATE TABLE platform_settings(key TEXT PRIMARY KEY,value TEXT,updated INTEGER)');
let allowed=true,owner='admin',forceRace=false,audits=0;
const db={withSession(){return this},prepare(query){return {args:[],bind(...args){this.args=args;return this},async first(){return sql.prepare(query).get(...this.args)||null},async run(){if(forceRace)return {meta:{changes:0}};return {meta:{changes:Number(sql.prepare(query).run(...this.args).changes)}}}}}};
const route={};vm.runInNewContext(compile('app/api/historic-games/route.ts'),{exports:route,require(p){if(p==='cloudflare:workers')return {env:{DB:db}};if(p.endsWith('admin-access'))return {getAdminAccess:async()=>allowed?{user:{userId:owner}}:null,can:a=>!!a};if(p.endsWith('community'))return {response:(x,status=200)=>Response.json(x,{status}),limited:async()=>false};if(p.endsWith('admin-console'))return {auditStatement:()=>({run:async()=>{audits++}})};if(p.endsWith('historic-games'))return historic;throw Error(p)},Response,Request,URL,Date,crypto,console});
async function get(){const r=await route.GET();return {status:r.status,...await r.json()}}
async function post(body,origin='https://site.test'){const r=await route.POST(new Request('https://site.test/api/historic-games',{method:'POST',headers:{Origin:origin},body:JSON.stringify(body)}));return {status:r.status,...await r.json()}}
allowed=false;let current=await get();assert.equal(current.status,200);assert.equal(current.manager,false);assert.equal(current.games.length,total);assert.equal((await post({action:'delete'})).status,403);allowed=true;
assert.equal((await post({action:'add'},'https://other.site')).status,403);
const validPgn='[Event "Admin test"]\n[White "A"]\n[Black "B"]\n[WhiteElo "2400"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 1-0';
assert.equal((await post({action:'add',revision:'stale',title:'A',pgn:validPgn})).status,409);assert.equal((await post({action:'add',revision:'',title:'A',pgn:'1. e4 *'})).status,400);
current=await post({action:'add',revision:'',title:{ar:'Test',en:'English',fr:'Français'},description:'Original note',pgn:validPgn,source:'https://example.org/game'});assert.equal(current.status,200);assert.equal(current.games.length,total+1);assert.equal(audits,1);assert.equal((await get()).games.length,total+1,'addition persists');
assert.equal((await post({action:'add',revision:current.revision,title:'duplicate',pgn:validPgn})).status,400);
let added=current.games.find(g=>g.title.ar==='Test');assert(added);assert.equal((await post({action:'delete',revision:current.revision,id:added.id,confirmTitle:'wrong'})).status,400);
forceRace=true;assert.equal((await post({action:'delete',revision:current.revision,id:added.id,confirmTitle:'Test'})).status,409);forceRace=false;assert.equal((await get()).games.length,total+1);
current=await post({action:'delete',revision:current.revision,id:added.id,confirmTitle:'Test'});assert.equal(current.status,200);assert.equal(current.games.length,total);assert.equal(audits,2);
// Deleting a bundled game must not make it reappear on the next request.
const first=current.games[0];current=await post({action:'delete',revision:current.revision,id:first.id,confirmTitle:first.title.ar});assert.equal(current.games.length,total-1);assert(!(await get()).games.some(g=>g.id===first.id));
sql.prepare('UPDATE platform_settings SET value=?').run(JSON.stringify({revision:'empty',games:[],bundledIds:seed.map(g=>g.id)}));assert.equal((await get()).games.length,0,'intentionally empty collection stays empty');
// Existing catalog preserves original deletions and custom additions while receiving new seeds once.
const legacy={revision:'legacy',games:[seed[1],{...seed[2],id:'a'.repeat(16)}]};
const migrated=historic.readHistoric(JSON.stringify(legacy));
assert(!migrated.games.some(g=>g.id==='historic-01'));
assert(migrated.games.some(g=>g.id==='a'.repeat(16)));
assert.equal(migrated.games.length,total-20+2);
assert.equal(historic.readHistoric(JSON.stringify(migrated)).games.length,migrated.games.length);
const expanded=migrated.games.find(g=>!/^historic-/.test(g.id)&&g.id!=='a'.repeat(16));
migrated.games=migrated.games.filter(g=>g.id!==expanded.id);
assert(!historic.readHistoric(JSON.stringify(migrated)).games.some(g=>g.id===expanded.id));
const identities=new Set();
for(const game of seed){const c=new Chess();c.loadPgn(game.pgn);assert.equal(historic.historicMetadata(game.pgn).moves,Math.ceil(c.history().length/2));const identity=c.history({verbose:true}).map(m=>m.from+m.to+(m.promotion||'')).join(' ');assert(!identities.has(identity),'no duplicate scores under different names');identities.add(identity)}
assert.equal(historic.historicIdentity(opera.pgn),historic.historicIdentity(opera.pgn.replace('Morphy, Paul','Different header')));
sql.close();console.log('PASS: missing ratings stay blank, admin-only writes, PGN/source validation, duplicate guard, durable add/delete, audit, stale-edit conflict and deleted seeds stay deleted.');

assert.equal(helpers.historicMetadata('[Date "Sat Dec 05 2020"]').year,'2020');
for(const game of seed)assert.match(helpers.historicMetadata(game.pgn).year,/^\d{4}$/,game.id);
console.log('PASS: all catalog years can be searched and sorted.');
