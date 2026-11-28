import assert from 'node:assert/strict';
import {Chess} from 'chess.js';
import {premoveMoves,resolvePremove} from '../lib/premove.ts';
import {apply,state,newClock} from '../lib/game.ts';
function snapshot(c=new Chess(),overrides={}){return {id:'abcdef123456',round:1,fen:c.fen(),board:c.board().flat().filter(Boolean),joined:true,turn:c.turn(),result:c.isCheckmate()?'black-win':null,sceneUntil:0,serverNow:1000,legal:c.moves({verbose:true}).map(m=>({from:m.from,to:m.to,promotion:m.promotion||null})),...overrides}}
function queued(g,from,to,promotion){const piece=g.board.find(p=>p.square===from);return {room:g.id,round:g.round||1,color:piece.color,piece:piece.type,from,to,...(promotion?{promotion}:{})}}
function possible(g,color,from,to){return premoveMoves(g,color).some(m=>m.from===from&&m.to===to)}
const start=snapshot(),before=JSON.stringify(start),white=queued(start,'e2','e4'),black=queued(start,'e7','e5');
assert(possible(start,'w','e2','e4'));assert(possible(start,'b','e7','e5'));
assert(!possible(start,'w','a1','a4'),'own pawn blocks the rook');
assert(!possible(start,'w','b1','d3'),'a knight cannot move two squares diagonally');
assert(!possible(start,'w','e2','e5'),'pawn cannot jump three squares');
assert(!possible(start,'w','e2','f4'),'pawn cannot jump diagonally');
assert(!possible(start,'w','e1','g1'),'own pieces block castling');
assert.equal(resolvePremove({...start,joined:false},white,'w'),'wait');
assert.equal(resolvePremove(start,white,'w'),'ready');
assert.equal(resolvePremove(start,black,'b'),'wait');
assert.equal(JSON.stringify(start),before,'planning does not mutate board, history or clock');
const room={id:start.id,names:{w:'Alice',b:'Bob'},secrets:{w:'a',b:'b'},history:[],created:1000,updated:1000,ended:null,draw:null,rematch:[],round:1,clock:newClock(300)};
room.clock.since=1000;
const afterWhite=apply(room,'w','move',{from:'e2',to:'e4'},1100),g=state(afterWhite,1,1100);
assert.equal(resolvePremove(g,black,'b'),'ready');
const afterBlack=apply(afterWhite,'b','move',{from:black.from,to:black.to},1150);
assert.deepEqual(afterBlack.history,['e4','e5']);
assert.equal(afterBlack.clock.remaining.b,299950,'server still charges real elapsed time');
assert.equal(resolvePremove(state(afterBlack,2,1150),black,'b'),'cancel','source moved, stale duplicate cannot replay');
assert.equal(resolvePremove({...g,id:'fedcba654321'},black,'b'),'cancel');
assert.equal(resolvePremove({...g,round:2},black,'b'),'cancel');
assert.equal(resolvePremove(g,black,'w'),'cancel');
assert.equal(resolvePremove({...g,result:'agreement'},black,'b'),'cancel');
assert.equal(resolvePremove({...g,sceneUntil:2000,serverNow:1500},black,'b'),'wait');
assert.equal(resolvePremove({...g,sceneUntil:2000,serverNow:2001},black,'b'),'ready');
const ep=new Chess();for(const m of ['e4','a6','e5'])ep.move(m);const epBefore=snapshot(ep),epPlan=queued(epBefore,'e5','d6');
assert(possible(epBefore,'w','e5','d6'),'plan a future en passant capture');
ep.move('d5');assert.equal(resolvePremove(snapshot(ep),epPlan,'w'),'ready');
const noEp=new Chess(epBefore.fen);noEp.move('e6');assert.equal(resolvePremove(snapshot(noEp),epPlan,'w'),'cancel');
const castle=new Chess('r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1'),castleBefore=snapshot(castle),castlePlan=queued(castleBefore,'e1','g1');
assert(possible(castleBefore,'w','e1','g1'));castle.move('Ra6');assert.equal(resolvePremove(snapshot(castle),castlePlan,'w'),'ready');
const noRights=snapshot(new Chess('r3k2r/8/8/8/8/8/8/R3K2R b - - 0 1'));assert(!possible(noRights,'w','e1','g1'));
const check=new Chess('4k3/8/8/8/8/8/r7/4K2N b - - 0 1'),checkBefore=snapshot(check),knightPlan=queued(checkBefore,'h1','f2');assert(possible(checkBefore,'w','h1','f2'));check.move('Re2+');assert.equal(resolvePremove(snapshot(check),knightPlan,'w'),'cancel','a premove must answer check');
const capture=new Chess('4k3/8/8/8/8/8/7r/4K2N b - - 0 1'),captureBefore=snapshot(capture),capturedPlan=queued(captureBefore,'h1','f2');capture.move('Rxh1+');assert.equal(resolvePremove(snapshot(capture),capturedPlan,'w'),'cancel');
const line=new Chess('4k3/8/8/8/b7/8/8/R3K3 b - - 0 1'),lineBefore=snapshot(line),rookPlan=queued(lineBefore,'a1','a7');assert(possible(lineBefore,'w','a1','a7'),'opponent can vacate an intervening square');line.move('Bb5');assert.equal(resolvePremove(snapshot(line),rookPlan,'w'),'ready');
const promo=new Chess('7k/P7/8/8/8/8/8/4K3 b - - 0 1'),promoBefore=snapshot(promo);assert.equal(premoveMoves(promoBefore,'w').filter(m=>m.from==='a7'&&m.to==='a8').length,4);const promote=queued(promoBefore,'a7','a8','n');promo.move('Kh7');assert.equal(resolvePremove(snapshot(promo),promote,'w'),'ready');assert.equal(resolvePremove(snapshot(promo),{...promote,promotion:undefined},'w'),'cancel','promotion choice must be explicit');
console.log('Passed: planning before join and out of turn, unchanged pieces and clocks, authoritative execution, stale duplicate rejection, castling, en passant, selected promotion, invalidation by check/capture/result/room/round, and cinematic pause');

// A recapture destination is friendly now and hostile after the opponent captures.
const recaptures=[
 ['6k1/8/8/3p4/4P3/5B2/8/6K1 b - - 0 1','w','f3','e4','dxe4'],
 ['6k1/8/3p4/4P3/8/5N2/8/6K1 b - - 0 1','w','f3','e5','dxe5'],
 ['6k1/8/8/3p4/4P3/8/8/4R1K1 b - - 0 1','w','e1','e4','dxe4'],
 ['6k1/8/8/8/8/3p4/4P3/3Q2K1 b - - 0 1','w','d1','e2','dxe2'],
 ['6k1/8/8/3p4/4P3/5K2/8/8 b - - 0 1','w','f3','e4','dxe4+'],
 ['6k1/8/8/3p4/4P3/5P2/8/6K1 b - - 0 1','w','f3','e4','dxe4'],
 ['6k1/8/5b2/4p3/3P4/8/8/6K1 w - - 0 1','b','f6','e5','dxe5'],
];
for(const [fen,color,from,to,captureMove] of recaptures){const c=new Chess(fen),before=snapshot(c),plan=queued(before,from,to);assert.equal(c.get(to).color,color);assert(possible(before,color,from,to),from+' can plan to recapture on a friendly square');assert.equal(resolvePremove(before,plan,color),'wait');c.move(captureMove);const ready=snapshot(c);assert.equal(resolvePremove(ready,plan,color),'ready');const accepted=c.move({from,to});assert(accepted.captured,'the planned move really captures the opponent');assert.equal(c.get(to).color,color)}
const declined=new Chess(recaptures[0][0]),declinedPlan=queued(snapshot(declined),'f3','e4');declined.move('Kh8');assert.equal(resolvePremove(snapshot(declined),declinedPlan,'w'),'cancel','cancel if the opponent does not capture');
assert(possible(start,'w','e1','e2'),'king may plan a pawn recapture if legal afterwards');
assert(!possible(start,'w','d1','e1'),'never target the friendly king');
assert(possible(start,'w','b1','d2'),'a knight can prepare a recapture on a friendly pawn');
assert(possible(start,'w','e1','d1'),'a king can plan to recapture a queen if legal afterwards');
const forwardBlocked=snapshot(new Chess('6k1/8/8/8/4N3/4P3/8/6K1 b - - 0 1'));assert(!possible(forwardBlocked,'w','e3','e4'),'a pawn cannot recapture straight forward');
const recapturePromo=new Chess('R1r5/1P5k/8/8/8/8/8/7K b - - 0 1'),promoPlan=queued(snapshot(recapturePromo),'b7','a8','n');assert(possible(snapshot(recapturePromo),'w','b7','a8'));recapturePromo.move('Rxa8');assert.equal(resolvePremove(snapshot(recapturePromo),promoPlan,'w'),'ready');recapturePromo.move({from:'b7',to:'a8',promotion:'n'});assert.equal(recapturePromo.get('a8').type,'n');
const recaptureRoom={...room,history:['e4','d5','Nc3'],clock:newClock(300)};recaptureRoom.clock.since=1000;const serverPlan=queued(state(recaptureRoom,3,1000),'c3','e4');assert(possible(state(recaptureRoom,3,1000),'w','c3','e4'));const opponentCapture=apply(recaptureRoom,'b','move',{from:'d5',to:'e4'},1100);assert.equal(resolvePremove(state(opponentCapture,4,1100),serverPlan,'w'),'ready');const serverRecapture=apply(opponentCapture,'w','move',{from:'c3',to:'e4'},1120);assert.equal(serverRecapture.history.at(-1),'Nxe4');assert.equal(resolvePremove(state(serverRecapture,5,1120),serverPlan,'w'),'cancel','consume the premove only once');
console.log('Passed: conditional recaptures with every piece, both colors, capture promotion, mobile friendly-square drag, declined-capture cancellation and authoritative execution.');

// Choosing a piece without a destination survives the opponent's reply.
const {retainSelection}=await import('../lib/board-selection.ts');
for(const color of ['w','b']){
 const c=new Chess();if(color==='w')c.move('e4');
 const selected=color==='w'?'g1':'g8',previous=snapshot(c);
 c.move(color==='w'?'e5':'e4');const next=snapshot(c);
 assert.equal(retainSelection(selected,previous,next,color),selected);
 assert(next.legal.some(m=>m.from===selected),'new legal destinations are available for the retained piece');
 assert.equal(retainSelection(selected,previous,{...next,version:99,draw:color},color),selected,'metadata refresh keeps the selection');
 assert.equal(retainSelection(selected,previous,{...next,id:'another-room'},color),null);
 assert.equal(retainSelection(selected,previous,{...next,round:2},color),null);
 assert.equal(retainSelection(selected,previous,{...next,result:'agreement'},color),null);
 assert.equal(retainSelection(selected,previous,next,null),null);
}
const chosenCapture=new Chess('4k3/8/8/8/8/8/7r/4K2N b - - 0 1'),beforeCapture=snapshot(chosenCapture);
chosenCapture.move('Rxh1+');assert.equal(retainSelection('h1',beforeCapture,snapshot(chosenCapture),'w'),null,'captured selected piece clears');
assert.equal(retainSelection('h1',beforeCapture,{...beforeCapture,board:beforeCapture.board.filter(p=>p.square!=='h1')},'w'),null);
const checked=new Chess('4k3/8/8/8/8/8/r7/4K2N b - - 0 1'),beforeCheck=snapshot(checked);
checked.move('Re2+');const afterCheck=snapshot(checked);
assert.equal(retainSelection('h1',beforeCheck,afterCheck,'w'),'h1','check keeps selection while authoritative legal moves restrict destinations');
assert(!afterCheck.legal.some(m=>m.from==='h1'));
const {readFileSync}=await import('node:fs');
assert(readFileSync('app/home-client.tsx','utf8').includes('setSelected(current=>retainSelection(current,old?projectPremoves(old,premoveRef.current):null,projectPremoves(g,premoveRef.current),seatRef.current?.color||null))'),'live snapshots reconcile selection rather than unconditionally clearing it');
console.log('Passed: selected piece survives opponent moves for both colors and metadata updates, clears on capture/end/room/round changes, and obeys new legal moves in check.');
