import assert from 'node:assert/strict';
import {Chess} from 'chess.js';
import {premoveMoves,resolvePremove,projectPremoves} from '../lib/premove.ts';
const snapshot=c=>({id:'queue-test',round:1,fen:c.fen(),board:c.board().flat().filter(Boolean),history:c.history(),joined:true,turn:c.turn(),result:null,sceneUntil:0,serverNow:1000,legal:c.moves({verbose:true}).map(m=>({from:m.from,to:m.to,promotion:m.promotion||null}))});
function plan(g,color,steps){const queue=[];for(const [from,to,promotion] of steps){const projected=projectPremoves(g,queue);assert(premoveMoves(projected,color).some(m=>m.from===from&&m.to===to&&(m.promotion||undefined)===promotion),from+'-'+to);const piece=projected.board.find(p=>p.square===from&&p.color===color);queue.push({room:g.id,round:g.round,color,piece:piece.type,from,to,promotion,ply:g.history.length+(g.turn===color?0:1)+queue.length*2})}return queue}
for(const color of ['w','b']){
 const c=new Chess();if(color==='w')c.move('e4');const g=snapshot(c),original=JSON.stringify(g);
 const q=plan(g,color,color==='w'?[['g1','f3'],['f3','g5'],['b1','c3']]:[['g8','f6'],['f6','g4'],['b8','c6']]);
 assert.equal(JSON.stringify(g),original,'planning never mutates the server position');
 assert.equal(projectPremoves(g,q).board.find(p=>p.square===(color==='w'?'g5':'g4')).type,'n');
 for(const reply of color==='w'?['e5','a6','b6']:['e4','a3','b3']){
  assert.equal(resolvePremove(snapshot(c),q[0],color),'wait');c.move(reply);assert.equal(resolvePremove(snapshot(c),q[0],color),'ready');
  const consumed=q.shift();if(q.length)assert.equal(resolvePremove(snapshot(c),q[0],color),'wait','tail waits even while the previous request is in flight');
  c.move({from:consumed.from,to:consumed.to,promotion:consumed.promotion});
  assert.equal(resolvePremove(snapshot(c),consumed,color),'cancel','duplicate/stale snapshot cannot replay a consumed move');
 }
 assert.equal(q.length,0);
}
const c=new Chess('7k/8/8/3p4/4P3/5N2/8/6K1 b - - 0 1'),g=snapshot(c),q=plan(g,'w',[['f3','e5'],['e5','c6']]);
c.move('d4');assert.equal(resolvePremove(snapshot(c),q[0],'w'),'ready');c.move({from:'f3',to:'e5'});q.shift();c.move('d3');assert.equal(resolvePremove(snapshot(c),q[0],'w'),'ready');
const promotion=new Chess('7k/P7/8/8/8/8/8/4K3 b - - 0 1'),pg=snapshot(promotion),pq=plan(pg,'w',[['a7','a8','r'],['a8','a6']]);
assert.equal(pq[1].piece,'r');promotion.move('Kh7');assert.equal(resolvePremove(snapshot(promotion),pq[0],'w'),'ready');promotion.move({from:'a7',to:'a8',promotion:'r'});pq.shift();promotion.move('Kg6');assert.equal(resolvePremove(snapshot(promotion),pq[0],'w'),'ready');
const castle=new Chess('r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1'),cg=snapshot(castle),cq=plan(cg,'w',[['e1','g1'],['f1','f3']]);
assert.equal(cq[1].piece,'r');assert.equal(projectPremoves(cg,cq).board.find(p=>p.square==='f3').type,'r');
const blocked=new Chess();blocked.move('e4');const bq=plan(snapshot(blocked),'w',[['g1','f3'],['f3','e5']]);blocked.move('e5');blocked.move('Nf3');bq.shift();blocked.move('Nc6');assert.equal(resolvePremove(snapshot(blocked),bq[0],'w'),'ready');
for(const override of [{round:2},{id:'new-room'},{result:'agreement'}])assert.equal(resolvePremove({...snapshot(blocked),...override},bq[0],'w'),'cancel');
const check=new Chess('4k3/8/8/8/8/8/r7/4K2N b - - 0 1'),checkQ=plan(snapshot(check),'w',[['h1','f2'],['f2','d3']]);check.move('Re2+');assert.equal(resolvePremove(snapshot(check),checkQ[0],'w'),'cancel','illegal head cancels the rest of its dependent chain');
console.log('Passed: multi-premove projection, repeated pieces, both colors, alternating authoritative execution, duplicate prevention, promotion chains, castling rook, and invalidation.');

const recapture=new Chess('6k1/8/8/3p4/4P3/5B2/8/6K1 b - - 0 1'),rq=plan(snapshot(recapture),'w',[['f3','e4'],['e4','c6']]);
recapture.move('dxe4');assert.equal(resolvePremove(snapshot(recapture),rq[0],'w'),'ready');recapture.move(rq.shift());recapture.move('Kh8');assert.equal(resolvePremove(snapshot(recapture),rq[0],'w'),'ready');recapture.move(rq.shift());assert.equal(recapture.get('c6').type,'b');
console.log('Passed: conditional recapture followed by another premove with the same piece.');
