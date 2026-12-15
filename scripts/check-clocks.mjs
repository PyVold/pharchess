import assert from 'node:assert/strict';
import {apply,clockView,newClock,result,state,engine,timeControl} from '../lib/game.ts';
const start=100000;
const room=()=>({id:'123456789abc',names:{w:'A',b:'B'},secrets:{w:'a',b:'b'},history:[],created:start,updated:start,ended:null,draw:null,rematch:[],clock:newClock(60)});
let r=room();assert.equal(clockView(r,start+200000).remaining.w,60000);assert.equal(clockView(r).running,false);
r.history=['Nf3','Nf6'];r.clock.since=start;
assert.equal(clockView(r,start+12000).remaining.w,48000);assert.equal(clockView(r,start+12000).remaining.b,60000);
r=apply(r,'w','move',{from:'e2',to:'e4'},start+12000);assert.equal(r.clock.remaining.w,48000);assert.equal(r.clock.since,start+12000);
r=apply(r,'b','move',{from:'e7',to:'e5'},start+18000);assert.equal(r.clock.remaining.b,54000);assert.equal(clockView(r,start+20000).remaining.w,46000);
assert.equal(result(r,undefined,start+70000),'black-win-time');const late=apply(r,'w','move',{from:'d2',to:'d4'},start+70000);assert.equal(late.history.length,4);assert.equal(late.ended,'black-win-time');assert.equal(late.clock.remaining.w,0);
const frozen=apply(r,'w','resign',{},start+22000);assert.equal(frozen.clock.remaining.w,44000);assert.equal(frozen.clock.since,null);assert.deepEqual(clockView(frozen,start+99999).remaining,frozen.clock.remaining);
const draw=apply(apply(r,'w','draw',{},start+20000),'b','draw',{},start+22000);assert.equal(draw.ended,'agreement');assert.equal(draw.clock.remaining.w,44000);
let next=apply(late,'w','rematch',{},start+100000);next=apply(next,'b','rematch',{},start+100001);assert.equal(next.clock.remaining.w,60000);assert.equal(next.clock.remaining.b,60000);assert.equal(next.clock.since,null);
let capture=room();capture.clock=newClock(600);capture.clock.since=start;let now=start;
for(const san of ['e4','e5','Qh5','Nc6','Qxe5+','Nxe5']){now+=1000;const c=engine(capture),m=c.moves({verbose:true}).find(m=>m.san===san);capture=apply(capture,c.turn(),'move',{from:m.from,to:m.to},now)}
assert.equal(capture.sceneUntil,0);assert.equal(capture.clock.since,now);const remaining=clockView(capture,now).remaining.w;assert.equal(clockView(capture,now+5000).remaining.w,remaining-5000);
assert.equal(apply(capture,'w','move',{from:'d2',to:'d4'},now+1000).history.length,7);
assert.equal(state(capture,1,now).last.captured,'q');assert.equal(state(capture,1,now).clock.delayMs,0);
const legacy=room();delete legacy.clock;assert.equal(state(legacy,0).clock,null);
assert.equal(timeControl(undefined),600);assert.equal(timeControl(0),0);assert.throws(()=>timeControl(-1));assert.throws(()=>timeControl(59));assert.throws(()=>timeControl(10801));
console.log('Passed: waiting clocks, authoritative elapsed time, turn changes, timeout rejection, frozen end clock, draw, rematch reset, cinematic pause, legacy rooms, time controls');
const waiting=room();waiting.secrets.b='';const closed=apply(waiting,'w','cancel',{},start);assert.equal(closed.ended,'cancelled');assert.throws(()=>apply(room(),'w','cancel',{},start),/إغلاق/);assert.equal(next.round,2);
console.log('Passed: waiting-room cancellation, protection against cancelling a live game, round numbering');
const withIncrement=room();withIncrement.clock=newClock(60,2);withIncrement.clock.since=start;const movedInc=apply(withIncrement,'w','move',{from:'e2',to:'e4'},start+10000);assert.equal(movedInc.clock.remaining.w,62000);assert.equal(movedInc.clock.remaining.b,60000);assert.equal(clockView(movedInc,start+11000).incrementMs,2000);assert.equal(result(withIncrement,undefined,start+60000),null);
console.log('Passed: increment awarded only after an accepted move, opponent clock preserved, late move cannot gain increment');

const unopened=room();unopened.clock.since=start;assert.equal(clockView(unopened,start+86400000).running,false);assert.equal(clockView(unopened,start+86400000).remaining.w,60000);assert.equal(result(unopened,undefined,start+86400000),null,'legacy empty rooms cannot flag before first move');assert.throws(()=>apply(unopened,'w','move',{from:'e2',to:'e5'},start+90000));assert.equal(clockView(unopened,start+90000).running,false,'illegal moves do not start the clock');const opened=apply(unopened,'w','move',{from:'e2',to:'e4'},start+120000);assert.equal(opened.clock.remaining.w,60000);assert.equal(clockView(opened,start+125000).remaining.b,55000);assert.equal(clockView(opened,start+125000).remaining.w,60000);assert.equal(clockView(next,start+999999).running,false,'rematches also wait for their first move');assert.equal(clockView(apply(next,'w','move',{from:'d2',to:'d4'},start+999999),start+1000999).remaining.b,59000);
console.log('Passed: friend, quick-play and tournament clocks remain paused before the first legal move, including legacy rooms and rematches; normal elapsed time resumes afterwards.');

for(const seconds of [60,180,300,599,600,900]){let r=room();r.clock=newClock(seconds);let now=start;for(const san of ['e4','e5','Qh5','Nc6','Qxe5+','Nxe5']){now+=1000;const c=engine(r),m=c.moves({verbose:true}).find(m=>m.san===san);r=apply(r,c.turn(),'move',{from:m.from,to:m.to},now)}const before=clockView(r,now).remaining;assert.equal(r.sceneUntil,0);const later=clockView(r,now+3000).remaining;assert.equal(later.w,before.w-3000);assert.equal(later.b,before.b);assert.equal(apply(r,'w','move',{from:'d2',to:'d4'},now+1000).history.length,7)}
console.log('PASS: queen capture never pauses either clock or blocks the reply at any time control.');


let first=room();assert.deepEqual(state(first,0,start).canAbort,{w:true,b:true});assert.equal(apply(first,'b','abort',{},start+1).ended,'cancelled');first=apply(first,'w','move',{from:'e2',to:'e4'},start+1000);assert.equal(state(first,1,start+1000).canAbort.w,false);assert.equal(state(first,1,start+1000).canAbort.b,true);assert.throws(()=>apply(first,'w','abort',{},start+2000));assert.equal(apply(first,'b','abort',{},start+2000).ended,'cancelled');assert.equal(result(first,undefined,start+30999),null);assert.equal(result(first,undefined,start+31000),'cancelled');assert.equal(apply(first,'b','move',{from:'e7',to:'e5'},start+31000).ended,'cancelled');
first=apply(first,'b','move',{from:'e7',to:'e5'},start+3000);assert.deepEqual(state(first,2,start+3000).canAbort,{w:false,b:false});assert.equal(state(first,2,start+31000).firstReplyDeadline,null);
let series=apply(first,'b','resign',{},start+4000);assert.deepEqual(state(series,3,start+4000).seriesScore,{w:1,b:0});series=apply(apply(series,'w','rematch',{},start+5000),'b','rematch',{},start+5001);assert.deepEqual(state(series,4,start+5001).seriesScore,{w:0,b:1});assert.equal(series.names.b,'A');series=apply(series,'w','resign',{},start+6000);assert.deepEqual(state(series,5,start+6000).seriesScore,{w:0,b:2});series=apply(apply(series,'w','rematch',{},start+7000),'b','rematch',{},start+7001);assert.deepEqual(state(series,6,start+7001).seriesScore,{w:2,b:0});series=apply(series,'b','abort',{},start+8000);assert.deepEqual(state(series,7,start+8000).seriesScore,{w:2,b:0});series.series.closed=true;series=apply(apply(series,'w','rematch',{},start+9000),'b','rematch',{},start+9001);assert.deepEqual(state(series,8,start+9001).seriesScore,{w:0,b:0});assert.equal(series.series.epoch,2);
console.log('PASS: per-player abort rights, 30-second reply boundary, cumulative player scores through color swaps, aborted rounds excluded and new series reset.');
