import assert from 'node:assert/strict';
import {activeGameCards,loadDashboardAccount} from '../lib/active-games.ts';
const base={id:'live',white:'Me',black:'Opponent',color:'w',turn:'w',joined:true,result:null,updated:1,initialMs:600000,incrementMs:5000};
const cards=activeGameCards([{...base,id:'day',daily:true,initialMs:86400000},{...base,id:'finished',result:'white-win'},{...base,id:'pending',joined:false,black:'',opponentName:'Invited friend'},base],[{id:'invite',room_id:'incoming',name:'Challenger',initialMs:300000,incrementMs:3000,mode:"secret-king"},{id:'duplicate',room_id:'live',name:'Stale invitation'}]);
assert.equal(cards[0].incrementMs,5000);assert.equal(cards[1].incrementMs,3000);assert.equal(cards[1].mode,"secret-king");assert.equal(cards.length,4);assert.equal(cards[0].id,'live');assert.equal(cards[0].opponent,'Opponent');assert(cards[0].yourTurn);assert.equal(cards[1].id,'incoming');assert(cards[1].incoming);assert.equal(cards.find(c=>c.id==='pending').opponent,'Invited friend');assert(cards.find(c=>c.id==='day').daily);assert(!cards.some(c=>c.id==='finished'));assert.equal(activeGameCards([{...base,color:'b',turn:'w'}],[])[0].opponent,'Me');assert.equal(activeGameCards([{...base,color:'b',turn:'w'}],[])[0].yourTurn,false);
console.log('PASS: ongoing live/daily/waiting games, incoming challenges, duplicate suppression, finished-game exclusion and opponent/turn labels.');

const originalFetch=globalThis.fetch;
try{
 let requests=0;
 globalThis.fetch=async url=>{assert.equal(url,'/api/account?dashboard=1');requests++;return Response.json({matches:[base]})};
 const first=loadDashboardAccount(),second=loadDashboardAccount();
 assert.equal(first,second,'homepage widgets share the pending request');
 assert.deepEqual((await first).matches,[base]);
 assert.equal(requests,1);
 await loadDashboardAccount();
 assert.equal(requests,2,'later refresh can see new state');
}finally{globalThis.fetch=originalFetch}
