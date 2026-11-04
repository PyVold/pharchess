import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,writeFileSync,mkdtempSync,readdirSync,rmSync,mkdirSync,existsSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setImmediate as nextTurn} from 'node:timers/promises';
import ts from 'typescript';

const temp=mkdtempSync(resolve('.live-moves-test-'));
const realNow=Date.now,realTimeout=globalThis.setTimeout,realClear=globalThis.clearTimeout;
let now=realNow(),user=null,authCalls=0,timerId=0,sessionCalls=0;
const timers=new Map();
try{
 const sqlite=new DatabaseSync(':memory:');
 for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())sqlite.exec(readFileSync('drizzle/'+file,'utf8'));
 const db={prepare(sql){return {args:[],bind(...args){this.args=args;return this},async first(){return sqlite.prepare(sql).get(...this.args)||null},async all(){return {results:sqlite.prepare(sql).all(...this.args)}},async run(){const r=sqlite.prepare(sql).run(...this.args);return {meta:{changes:Number(r.changes)}}}}},async batch(statements){sqlite.exec('BEGIN');try{const rows=[];for(const statement of statements)rows.push(await statement.run());sqlite.exec('COMMIT');return rows}catch(error){sqlite.exec('ROLLBACK');throw error}},withSession(){sessionCalls++;return this}};
 globalThis.__liveMovesTest={env:{DB:db},user:()=>{authCalls++;return user}};
 const emit=(file,source)=>{const path=join(temp,file+'.mjs');mkdirSync(dirname(path),{recursive:true});writeFileSync(path,source)};
 emit('env','export const env=globalThis.__liveMovesTest.env');
 emit('app/player-auth','export async function getPlayerUser(){return globalThis.__liveMovesTest.user()}');
 const copied=new Set(['app/player-auth']);
 function copy(file){if(copied.has(file))return;copied.add(file);let source=readFileSync(file+'.ts','utf8');source=source.replace(/from ['"](\.{1,2}\/[^'"]+)['"]/g,(_,path)=>{const child=resolve(dirname(file),path).slice(process.cwd().length+1).replace(/\.ts$/,'');if(existsSync(child+'.ts'))copy(child);return `from '${path.replace(/\.ts$/,'')}.mjs'`}).replace(/from 'cloudflare:workers'/g,`from '${pathToFileURL(join(temp,'env.mjs'))}'`);emit(file,ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText)}
 for(const file of ['app/api/watch/route','app/api/game/route','lib/pc-match'])copy(file);
 const load=file=>import(pathToFileURL(join(temp,file+'.mjs')));
 const watch=await load('app/api/watch/route'),gameRoute=await load('app/api/game/route'),game=await load('lib/game'),pc=await load('lib/pc-match');
 Date.now=()=>now;
 globalThis.setTimeout=(callback,delay)=>{const id=++timerId;timers.set(id,{callback,delay});return id};
 globalThis.clearTimeout=id=>timers.delete(id);
 const seed=(id,extra={})=>{const room={id,names:{w:'White',b:'Black'},secrets:{w:'white-secret',b:'black-secret'},history:['e4'],historyTimes:[now],created:now-10000,updated:now,ended:null,draw:null,rematch:[],round:1,clock:{...game.newClock(600),since:now},visibility:'public',...extra};sqlite.prepare('INSERT INTO rooms VALUES(?,?,0)').run(id,JSON.stringify(room));return room};
 const post=(room,move)=>gameRoute.POST(new Request('https://chess.test/api/game',{method:'POST',headers:{Origin:'https://chess.test'},body:JSON.stringify({action:'move',room,version:0,...move})}));
 const settle=async()=>{for(let i=0;i<100&&!timers.size;i++)await nextTurn();assert(timers.size,'stream must schedule its next tick')};
 const tick=async advance=>{await settle();now+=advance;const [id,timer]=timers.entries().next().value;timers.delete(id);await timer.callback();await settle()};
 const readEvent=async reader=>{const text=new TextDecoder().decode((await reader.read()).value);return text.startsWith('data: ')?JSON.parse(text.slice(6).trim()):text};
 async function open(id){const abort=new AbortController();const response=await watch.GET(new Request('https://chess.test/api/watch?room='+id,{signal:abort.signal}));assert.equal(response.status,200);const reader=response.body.getReader();assert.equal(await readEvent(reader),'retry: 800\n\n');const first=await readEvent(reader);await settle();return {reader,first,close:()=>abort.abort()}}

 // A computer reply is committed by the stream, with no fallback GET request.
 const bot=seed('111111111111',{pc:{color:'b',rating:800}});
 assert(!pc.computerMoveDue(bot,now+649));assert(pc.computerMoveDue(bot,now+650));
 assert(!pc.computerMoveDue({...bot,ended:'cancelled'},now+5000));
 assert(!pc.computerMoveDue({...bot,sceneUntil:now+5200},now+1000));
 assert(!pc.computerMoveDue({...bot,pc:{color:'w',rating:800}},now+5000));
 const pooled={...bot,pc:undefined,bots:{b:{id:'bot',strength:800}}};
 assert(!pc.computerMoveDue(pooled,now+1199));assert(pc.computerMoveDue(pooled,now+1200));
 const computer=await open(bot.id);assert.equal(sessionCalls,0,'live ticks use fresh primary reads');assert.equal(authCalls,0,'public stream needs no account-service round trip');assert.equal(computer.first.history.length,1);
 await tick(650);const reply=await readEvent(computer.reader);assert.equal(reply.history.length,2);assert.equal(reply.turn,'w');assert.equal(reply.version,1);assert(!JSON.stringify(reply).includes('black-secret'));computer.close();assert.equal(timers.size,0,'abort cleans up stream tick');

 // A second human sees a committed move on the next stream tick.
 const human=seed('222222222222');sqlite.prepare('INSERT INTO player_rooms VALUES(?,?,?,?)').run('black:'+human.id,'black',human.id,'b');
 const live=await open(human.id);assert.equal(live.first.history.length,1);
 user={userId:'black',email:'black@example.test',provider:'google'};
 const moved=await post(human.id,{from:'e7',to:'e5'});assert.equal(moved.status,200,await moved.clone().text());assert.equal((await moved.json()).state.history.length,2);
 const duplicate=await post(human.id,{from:'e7',to:'e5'});assert.equal(duplicate.status,409,'same version cannot commit a second move');
 user=null;await tick(450);const event=await readEvent(live.reader);assert.deepEqual(event.history,['e4','e5']);assert.equal(event.turn,'w');live.close();
 const resumed=await open(human.id);assert.deepEqual(resumed.first.history,['e4','e5'],'reconnect sends the committed position');assert.equal(resumed.first.version,1);resumed.close();
 const before=authCalls;const polled=await gameRoute.GET(new Request('https://chess.test/api/game?room='+human.id));assert.equal(polled.status,200);assert.equal((await polled.json()).history.length,2);assert.equal(authCalls,before,'public fallback also skips external account verification');
 assert.equal((await post(human.id,{from:'g1',to:'f3'})).status,401,'guest cannot submit a move');

 // Public read shortcut must not allow a password-protected room.
 const locked=seed('333333333333',{lock:{salt:'salt',digest:'digest'}});
 assert.equal((await watch.GET(new Request('https://chess.test/api/watch?room='+locked.id))).status,403);
 assert.equal((await gameRoute.GET(new Request('https://chess.test/api/game?room='+locked.id))).status,403);
 assert.equal(timers.size,0,'rejected requests leave no timers');
 const {grantCookie}=await load('lib/room-access');
 const cookie=(await grantCookie(locked.id,locked.lock.digest)).split(';')[0];
 const beforeGrant=authCalls;
 const granted=await watch.GET(new Request('https://chess.test/api/watch?room='+locked.id,{headers:{Cookie:cookie}}));
 assert.equal(granted.status,200);
 await granted.body.cancel();
 assert.equal((await gameRoute.GET(new Request('https://chess.test/api/game?room='+locked.id,{headers:{Cookie:cookie}}))).status,200);
 assert.equal(authCalls,beforeGrant,'signed room grant avoids repeat identity checks for private read access');
 console.log('PASS: stream-driven computer reply, human move delivery, primary reads, public read latency, secret filtering, authenticated moves, locked rooms and stream cleanup.');
}finally{
 Date.now=realNow;globalThis.setTimeout=realTimeout;globalThis.clearTimeout=realClear;
 delete globalThis.__liveMovesTest;rmSync(temp,{recursive:true,force:true});
}
