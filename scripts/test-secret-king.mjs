import assert from 'node:assert/strict';
import {AsyncLocalStorage} from 'node:async_hooks';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import vm from 'node:vm';
import ts from 'typescript';
import * as chess from 'chess.js';
import {premoveMoves,premoveOption,projectPremoves,projectSecretPawn,resolvePremove} from '../lib/premove.ts';
import React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import {renderToStaticMarkup} from 'react-dom/server';

function load(file, dependencies) {
  const exports = {};
  const {outputText} = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions:{target:ts.ScriptTarget.ES2022, module:ts.ModuleKind.CommonJS, jsx:ts.JsxEmit.ReactJSX},
  });
  vm.runInNewContext(outputText, {exports, require:name=>dependencies[name], structuredClone, crypto, URL, Response, Error});
  return exports;
}

const game = load('lib/game.ts', {'chess.js':chess});
const team = load('lib/team-room.ts', {'./game':game});
const secret = load('lib/secret-king.ts', {
  'chess.js':chess, './game':game, './team-room':team,
});
const {createSecretKingRoom, playSecretKingTurn, secretKingView} = secret;
const player = id => ({id,name:id,readKey:'private-'+id});
function match(white='d2', black='a7') {
  const room = createSecretKingRoom('room', player('white'), 300, 0);
  room.seats['b-move'] = player('black');
  let now = 1000;
  const act = (id, action, data={}) => playSecretKingTurn(room, id, {action,round:room.game.round,...data}, now+=1000);
  const view = id => secretKingView(room, 0, id, now);
  const move = (id, from, to, promotion=null) => act(id, 'move', {from,to,promotion});
  act('white', 'start');
  assert(view('white').setup);
  assert.equal(view('white').game.clock.running, false);
  assert.throws(()=>move('white','d2','d4'));
  assert.throws(()=>act('white','select-pawn',{square:'d7'}));
  act('white','select-pawn',{square:white});
  assert.throws(()=>act('white','select-pawn',{square:white==='h2'?'g2':'h2'}));
  assert.equal(view('white').ownPawn,white);
  assert.equal(view('black').ownPawn,null);
  assert.equal(view('spectator').ownPawn,null);
  act('black','select-pawn',{square:black});
  assert.equal(view('white').setup,false);
  assert.equal(view('white').game.clock.running,true);
  assert.equal(view('black').ownPawn,black);
  assert.equal(view('black').game.legal.length,0);
  assert(!JSON.stringify(view('spectator')).includes('private-'));
  return {room,act,view,move};
}

{
  const {room,act,view,move} = match();
  assert(!view('white').game.rated);
  move('white','d2','d4');
  assert.equal(view('white').ownPawn,'d4');
  assert(view('black').game.board.some(piece=>piece.square==='d4' && piece.type==='p'));
  assert(!('pawns' in view('black')));
  assert.throws(()=>move('white','d4','h4'));
  move('black','h7','h6');
  assert(view('white').game.legal.some(move=>move.from==='d4' && move.to==='h4'));
  move('white','d4','h4');
  assert.equal(view('white').ownPawn,null);
  assert.equal(view('black').frames.at(-1).revealed,'h4');
  assert(view('black').game.board.some(piece=>piece.square==='h4' && piece.type==='q'));
  assert.equal(view('spectator').game.legal.length,0);
  act('black','resign');
  act('white','rematch');
  act('black','rematch');
  assert.equal(room.game.round,2);
  assert.equal(view('white').seat,'b-move');
  assert.equal(view('white').ownPawn,null);
  assert(view('white').setup);
  assert.throws(()=>act('white','select-pawn',{square:'e7',round:1}));
}

{
  const {view,move} = match();
  move('white','d2','d4');
  move('black','h7','h5');
  move('white','d4','h4');
  move('black','a7','a6');
  move('white','h4','h5');
  const {game,frames} = view('black');
  const {Captures} = load('components/platform-panels.tsx', {
    'react':React, 'react/jsx-runtime':jsxRuntime, 'chess.js':chess,
    './i18n':{useI18n:()=>({t:value=>value})},
    './chess-types':{labels:{p:'بيدق'}},
    './chess-pieces':{Piece:()=>null},
    '../lib/preferences':{}, '../lib/pgn':{},
  });
  const render = (props) => renderToStaticMarkup(React.createElement(Captures,props));
  assert.throws(()=>render({game,by:'w'}),/Invalid move/);
  assert.match(render({game,frames,by:'w'}),/بيدق × 1/);
  assert.doesNotMatch(render({game,frames,by:'b'}),/بيدق × 1/);
  assert.doesNotMatch(render({game:{...game,history:game.history.slice(0,3)},frames,by:'w'}),/بيدق × 1/);
  assert.match(render({game:{...game,history:['e4','d5','exd5']},by:'w'}),/بيدق × 1/);
}

{
  const {room,view,move} = match('e2','h7');
  room.secretKing.frames.push({
    fen:'4k3/8/8/8/8/4B3/4P3/4K3 w - - 0 1',
    last:{from:'d8',to:'e8',color:'b',captured:null}, revealed:null,
  });
  room.secretKing.pawns.b = null;
  move('white','e3','d4');
  assert.equal(view('black').game.check,true);
  assert.equal(view('black').frames.at(-1).revealed,'e2');
  assert.equal(view('white').ownPawn,null);
  assert(view('black').game.history[0].endsWith('+'));
}

{
  const {view,move} = match('e2','d7');
  move('white','e2','e4');
  move('black','d7','d5');
  move('white','e4','d5');
  assert.equal(view('black').ownPawn,null);
  assert.equal(view('white').ownPawn,'d5');
  assert.equal(view('white').game.last.captured,'p');
}

{
  const {view,move} = match('a2','d7');
  move('white','e2','e4');
  move('black','h7','h6');
  move('white','e4','e5');
  move('black','d7','d5');
  move('white','e5','d6');
  assert.equal(view('black').ownPawn,null);
  assert.equal(view('white').game.last.captured,'p');
}

{
  const {room,view,move} = match('e2','h7');
  room.secretKing.frames.push({
    fen:'7k/4P3/8/8/8/8/8/4K3 w - - 0 1',
    last:{from:'h7',to:'h8',color:'b',captured:null}, revealed:null,
  });
  room.secretKing.pawns = {w:'e7',b:null};
  const promotions = view('white').game.legal.filter(move=>move.from==='e7' && move.to==='e8');
  assert.equal(promotions.length,1);
  assert.equal(promotions[0].promotion,'q');
  move('white','e7','e8','q');
  assert.equal(view('black').frames.at(-1).revealed,'e8');
}

{
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(readFileSync('drizzle/0005_glorious_baron_strucker.sql','utf8'));
  sqlite.exec(readFileSync('drizzle/0030_nifty_wonder_man.sql','utf8'));
  sqlite.exec('CREATE TABLE player_profiles (user_id TEXT PRIMARY KEY, display_name TEXT)');
  let staleWrites = 0;
  const db = {prepare(sql){return {bind(...args){return {
    async first(){return sqlite.prepare(sql).get(...args) ?? null;},
    async run(){
      const changes = Number(sqlite.prepare(sql).run(...args).changes);
      if (sql.startsWith('UPDATE team_rooms') && !changes) staleWrites++;
      return {meta:{changes}};
    },
  };}};}};
  const identity = new AsyncLocalStorage();
  const api = load('app/api/team-room/route.ts', {
    'cloudflare:workers':{env:{DB:{withSession:()=>db}}},
    '../../player-auth':{getPlayerUser:async()=>({userId:identity.getStore(),fullName:identity.getStore()})},
    '../../../lib/moderation':{accessRestriction:async()=>null},
    '../../../lib/community':{blocked:async()=>false,limited:async()=>false},
    '../../../lib/team-room':team,
    '../../../lib/secret-king':secret,
  });
  const origin = 'https://example.test';
  const endpoint = origin+'/api/team-room';
  function post(id, data) {
    return identity.run(id, ()=>api.POST(new Request(endpoint, {method:'POST',headers:{Origin:origin},body:JSON.stringify(data)})));
  }
  async function success(response) {
    const body = await response.json();
    assert.equal(response.status,200,JSON.stringify(body));
    return body;
  }
  const created = await success(await post('white',{action:'create',variant:'secret-king',seconds:300}));
  const room = created.game.id;
  assert.equal(created.variant,'secret-king');
  assert.equal(created.seats.length,2);
  const joined = await success(await post('black',{action:'sit',room,version:0,seat:'b-move'}));
  const started = await success(await post('white',{action:'start',room,version:joined.game.version}));
  const select = {action:'select-pawn',room,version:started.game.version,round:started.game.round};
  const [white,black] = await Promise.all([
    post('white',{...select,square:'d2'}).then(success),
    post('black',{...select,square:'a7'}).then(success),
  ]);
  assert(staleWrites>0,'the second selection must survive a stale write');
  assert.equal(white.ownPawn,'d2');
  assert.equal(black.ownPawn,'a7');
  const read = async key => success(await api.GET(new Request(endpoint+'?room='+room,{headers:{Authorization:'Bearer '+key}})));
  const [currentWhite,currentBlack] = await Promise.all([read(white.readKey),read(black.readKey)]);
  assert.equal(currentWhite.setup,false);
  assert.equal(currentWhite.ownPawn,'d2');
  assert.equal(currentBlack.ownPawn,'a7');
  assert(!JSON.stringify(currentWhite).includes(black.readKey));
  assert(!JSON.stringify(currentBlack).includes(white.readKey));
  assert(!('pawns' in currentWhite) && !('secretKing' in currentBlack));
  sqlite.close();
}

{
  const {view,move} = match();
  move('white','g1','f3');
  const initial = view('white');
  const queue=[];
  for(const [from,to] of [['d2','d4'],['d4','h4'],['h4','h6']]){
    const position=projectPremoves(initial.game,queue);
    const secret=projectSecretPawn(initial.ownPawn,queue);
    const target=premoveMoves(position,'w',secret).find(move=>move.from===from&&move.to===to);
    assert(target,'the secret pawn and its projected reveal can both be queued');
    queue.push({...target,promotion:target.promotion??undefined,room:initial.game.id,round:1,color:'w',
      piece:position.board.find(piece=>piece.square===from).type,secret:from===secret,ply:2+queue.length*2});
  }
  assert.equal(queue[1].reveal,true);
  assert.equal(queue[2].piece,'q');
  assert.equal(projectSecretPawn(initial.ownPawn,queue),null);
  for(const [from,to] of [['h7','h6'],['a7','a6'],['b7','b6']]){
    assert.equal(resolvePremove(view('white').game,queue[0],'w'),'wait');
    move('black',from,to);
    const snapshot=view('white').game;
    assert.equal(resolvePremove(snapshot,queue[0],'w'),'ready',JSON.stringify({head:queue[0],history:snapshot.history,legal:snapshot.legal.filter(m=>m.from===queue[0].from)}));
    const option=premoveOption(snapshot,queue.shift());
    move('white',option.from,option.to,option.promotion);
  }
  assert.equal(view('black').game.last.captured,'p');
  assert(view('black').game.board.some(piece=>piece.square==='h6'&&piece.type==='q'));
}

{
  const room=team.createTeamRoom('premove-team',player('wc'),300,0);
  room.seats['w-move']=player('wm');
  room.seats['b-choose']=player('bc');
  room.seats['b-move']=player('bm');
  team.playTeamTurn(room,'wc',{action:'start'},1000);
  const queued={room:'premove-team',round:1,color:'w',piece:'p',from:'e2',to:'e4',ply:0};
  const game=()=>team.teamView(room,0,'wm',1500).game;
  assert.equal(resolvePremove(game(),queued,'w',true),'wait');
  team.playTeamTurn(room,'wc',{action:'choose',piece:'n'},2000);
  assert.equal(resolvePremove(game(),queued,'w',false),'cancel');
  const knight={...queued,piece:'n',from:'g1',to:'f3'};
  assert.equal(resolvePremove(game(),knight,'w',false),'ready');
  assert.equal(team.teamView(room,0,'wc',1500).game.legal.length,0,'the chooser cannot move');
  team.playTeamTurn(room,'wm',{action:'move',...premoveOption(game(),knight)},2200);
  assert.equal(room.game.history[0],'Nf3');
  assert.equal(resolvePremove(game(),knight,'w',true),'cancel','a consumed premove cannot be replayed');
}
console.log('PASS: Secret King premove reveal and chained capture, team chooser gating, and duplicate prevention.');

console.log('PASS: private selections, setup clock, secret moves, reveal on check, captures and rematches.');
