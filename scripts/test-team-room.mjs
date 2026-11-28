import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {Chess} from 'chess.js';

function load(file, dependencies) {
  const exports = {};
  const {outputText} = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions:{target:ts.ScriptTarget.ES2022, module:ts.ModuleKind.CommonJS},
  });
  vm.runInNewContext(outputText, {exports, require:name=>dependencies[name], structuredClone});
  return exports;
}
const game = load('lib/game.ts', {'chess.js':{Chess}});
const {createTeamRoom, playTeamTurn, teamView, teamSeats} = load('lib/team-room.ts', {'./game':game});
const member = id => ({id, name:id, readKey:'secret-'+id});
const room = createTeamRoom('test', member('a'), 180, 0);
const act = (id, action, extra={}, now=1000) => playTeamTurn(room, id, {action, ...extra}, now);
const view = (id, now=1000) => teamView(room, 0, id, now);
assert.throws(()=>act('a', 'start'), /الأربع أماكن/);
for (const [slot,id] of teamSeats.slice(1).map((slot,index)=>[slot,'bcd'[index]])) room.seats[slot] = member(id);
assert.throws(()=>act('b', 'start'), /صاحب الغرفة/);
act('a', 'start');
assert.equal(view('a').types.join(','), 'p,n');
assert.equal(view('b').types.length, 0);
assert.throws(()=>act('b', 'move', {from:'e2',to:'e4'}));
assert.throws(()=>act('b', 'choose', {piece:'p'}));
assert.throws(()=>act('a', 'choose', {piece:'r'}));
act('a', 'choose', {piece:'n'}, 2000);
assert.equal(view('b', 2500).chosen, 'n');
assert.equal(view('c', 2500).chosen, null);
assert.equal(view('a', 2500).types.length, 0);
assert.equal(view('b', 2500).game.clock.remaining.w, 178500);
assert.equal(view('b', 2500).game.legal.length, 4);
assert(!JSON.stringify(view('outsider')).includes('secret-'));
assert.throws(()=>act('a', 'choose', {piece:'p'}, 2500));
assert.throws(()=>act('a', 'move', {from:'b1',to:'c3'}, 2500));
assert.throws(()=>act('b', 'move', {from:'e2',to:'e4'}, 2500));
act('b', 'move', {from:'b1',to:'c3'}, 3000);
assert.equal(view('b', 35000).game.result, null);
assert.equal(view('c', 35000).game.clock.remaining.w, 178000);
assert.equal(view('c', 35000).game.clock.remaining.b, 148000);
assert.equal(view('c', 35000).types.join(','), 'p,n');
assert.equal(view('a', 183000).game.result, 'white-win-time');
for (const id of 'bcda') act(id, 'rematch', {swapRoles:true}, 184000);
assert.equal(view('a', 184000).seat, 'b-move');
assert.equal(view('d', 184000).seat, 'w-choose');
assert.equal(view('d', 184000).types.join(','), 'p,n');
assert.equal(view('a', 184000).game.history.length, 0);

// In check, only piece types with a legal escape are offered.
room.game.history = ['f3', 'e5', 'g4', 'Qh4#'];
assert.equal(view('d', 184100).game.result, 'black-win');
room.game.history = ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qe5+'];
assert.equal(view('d', 184100).game.check, true);
assert(!view('d', 184100).types.includes('r'));
console.log('PASS: four seats, legal types, role permissions, filtered moves, shared clock, check, checkmate and role-swapping rematches.');
