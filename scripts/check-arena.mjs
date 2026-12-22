import {DatabaseSync} from 'node:sqlite';
import {Chess} from 'chess.js';
import fs from 'node:fs';
import ts from 'typescript';
import assert from 'node:assert/strict';
const sql=new DatabaseSync(':memory:');
for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())sql.exec(fs.readFileSync('drizzle/'+f,'utf8'));
const db={withSession:()=>db,prepare(query){return {bind(...values){
 const s=sql.prepare(query),args=query.includes('?1')?[Object.fromEntries(values.map((v,i)=>[String(i+1),v]))]:values;
 return {first:()=>s.get(...args),all:()=>({results:s.all(...args)}),run:()=>({meta:s.run(...args)})}
}}}};
const load=(file,deps={})=>{
 const out={};
 const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('exports','require',js)(out,k=>deps[k]);return out;
};
const grades=load('lib/game-review.ts',{'chess.js':{Chess}});
const lib=load('lib/arena.ts',{'./game-review':grades}),now=Date.now(),week=lib.monday(now),day=Math.floor(now/lib.DAY)*lib.DAY;
let uid='u1';
const api=load('app/api/arena/route.ts',{'cloudflare:workers':{env:{DB:db}},'../../player-auth':{getPlayerUser:()=>uid?{userId:uid}:null},'../../../lib/arena':lib,'../../../lib/community':{limited:()=>false,response:(body,status=200)=>({body,status})},'../../../lib/moderation':{accessRestriction:()=>false}});
const ids=Array.from({length:34},()=>crypto.randomUUID());
ids.forEach((pid,i)=>{
 const user='u'+i;
 sql.prepare('INSERT INTO social_profiles(user_id,public_id,seen) VALUES(?,?,0)').run(user,pid);
 sql.prepare('INSERT INTO player_profiles(user_id,display_name,created) VALUES(?,?,0)').run(user,'Player '+i);
 sql.prepare("INSERT INTO player_ratings(id,user_id,category,games) VALUES(?,?,'blitz',1)").run(user,user);
});
const c=new Chess();for(const m of ['e4','e5','Nf3','Nc6','Bc4','Nf6','Ng5','d5','exd5','Nxd5','Nxf7'])c.move(m);
const moves=c.history({verbose:true});
const review={moves:[{grade:'brilliant',color:'w',ply:11,loss:0}]};
sql.prepare('INSERT INTO rooms(id,state) VALUES(?,?)').run('room',JSON.stringify({visibility:'private'}));
function add(i,w,b,result,snap={},at=now-1){
 sql.prepare("INSERT INTO match_results(id,room_id,round,white_user_id,black_user_id,result,finished,snapshot,category,rating_nonce) VALUES(?,'room',?,?,?,?,?,?,'blitz',?)").run('g'+i,i,'u'+w,'u'+b,result,at,JSON.stringify({history:c.history(),...snap}),'n'+i)
}
add(1,1,2,'black-win');
for(let i=2;i<=21;i++)add(i,1,2,'white-win');
add(22,3,2,'agreement');add(23,1,4,'black-win',{bots:{b:true}});
const get=()=>lib.arena(db,uid,now);
let data=await get();
assert.equal(data.rows.find(p=>p.pid===ids[1]).points,60);
assert.equal(data.rows.find(p=>p.pid===ids[3]).points,1);
assert.equal(data.rows.length,3);
await lib.nominate(db,uid,moves,review,now);
assert.equal((await get()).entries.length,0);
sql.prepare('UPDATE rooms SET state=?').run(JSON.stringify({visibility:'public'}));
await lib.nominate(db,uid,moves,review,now);
await lib.nominate(db,uid,moves,review,now);
data=await get();
assert.equal(data.entries.length,1);
const id=data.entries[0].id;
const vote=async(origin='https://pharchess.com')=>(await api.POST(new Request('https://pharchess.com/api/arena',{method:'POST',headers:{Origin:origin},body:id}))).status;
assert.equal(await vote(),403);uid='';assert.equal(await vote(),401);uid='u2';
assert.equal(await vote('https://example.org'),403);
assert.equal(await vote(),200);assert.equal(await vote(),409);
assert.equal((await get()).entries[0].votes,1);assert.equal((await get()).voted,true);
assert.equal((await lib.arena(db,uid,week+lib.WEEK-1)).entries[0].id,id);
assert.equal((await lib.arena(db,uid,week+lib.WEEK)).champion.id,id);
assert.equal((await lib.highlights(db,week+lib.WEEK))[0].winner,true);
assert.equal((await lib.highlights(db,now))[0].winner,false);
add(24,5,6,'white-win',{bots:{b:{id:'bot'}}},week+1);
const cached={classifier:grades.assembleReview([], [{score:0}]).classifier,moves:moves.map((m,i)=>({ply:i+1,san:m.san,color:m.color,grade:i===10||i===8?'brilliant':'best'}))};
sql.prepare("INSERT INTO game_reviews(id,user_id,game_key,day,created,lease,result) VALUES('saved','u5','g','day',?,'lease',?)").run(now,JSON.stringify(cached));
await lib.recoverPicks(db,now);
await lib.recoverPicks(db,now);
assert.equal((await get()).entries.filter(e=>e.pid===ids[5]).length,2);
await lib.nominate(db,'u6',moves,{moves:[{grade:'brilliant',color:'b',ply:10}]},now);
assert.equal((await get()).entries.filter(e=>e.pid===ids[6]).length,0);
assert.equal((await get()).rows.some(e=>e.pid===ids[5]),false);
assert.equal((await lib.arena(db,uid,week+lib.WEEK)).entries.length,0);
await lib.nominate(db,'u5',moves,cached,week+lib.WEEK);
assert.equal((await lib.arena(db,uid,week+lib.WEEK)).entries.length,0);
const ranked=lib.rankWeeks([week,week+lib.WEEK].flatMap(week=>ids.map((pid,i)=>({pid,week,points:34-i,wins:1,games:10,first:i}))));
assert.equal(ranked.get(week).filter(p=>p.change===1).length,5);
assert.equal(ranked.get(week)[30].group,2);
assert.equal(ranked.get(week+lib.WEEK)[0].tier,1);
console.log('PASS scoring, cap, bot exclusion, private rooms, nominations, vote protections, weekly winner and saved bot-game nominations, weekly promotion, groups');
