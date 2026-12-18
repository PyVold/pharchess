import type { PieceSymbol } from 'chess.js';
import {apply, clockView, engine, newClock, result, state, type Room} from './game';

export const teamSeats = ['w-choose', 'w-move', 'b-choose', 'b-move'] as const;
export type TeamSeat = typeof teamSeats[number];
export type TeamPlayer = {id:string; name:string; readKey:string};
export type TeamRoom = {
  host:string;
  seats:Partial<Record<TeamSeat, TeamPlayer>>;
  game:Room;
  chosen:PieceSymbol|null;
  ready:TeamSeat[];
  swapRoles:boolean;
  previousStarts?:{ historyTimes:[number]; created:number; updated:number }[];
};

export const teamTimes = [180, 300, 600, 900, 1800];
const pieces:PieceSymbol[] = ['p', 'n', 'b', 'r', 'k', 'q'];

export function isTeamSeat(value:unknown):value is TeamSeat {
  return teamSeats.some(seat => seat === value);
}

export function createTeamRoom(id:string, host:TeamPlayer, seconds:number, now:number, increment=0):TeamRoom {
  return {
    host:host.id, seats:{'w-choose':host}, chosen:null, ready:[], swapRoles:false,
    game:{
      id, variant:'team', names:{w:'', b:''}, secrets:{w:'', b:''}, history:[],
      created:now, updated:now, ended:null, draw:null, rematch:[], round:1,
      visibility:'private', rated:false, clock:newClock(seconds,increment),
    },
  };
}

export function seatFor(room:TeamRoom, id:string) {
  return teamSeats.find(seat => room.seats[seat]?.id === id);
}

export function teamView(room:TeamRoom, version:number, id:string, now=Date.now()) {
  const game = state(room.game, version, now);
  const seat = seatFor(room, id) ?? null;
  const active = seat?.startsWith(game.turn) && game.joined && !game.result;
  const allowed = game.legal.filter(move => game.board.some(piece =>
    piece.square === move.from && piece.type === room.chosen));
  return {
    game:{...game, legal:active && seat?.endsWith('-move') ? allowed : []},
    seats:teamSeats.map(slot => ({slot, name:room.seats[slot]?.name ?? null})),
    seat, host:room.host === id, ready:room.ready, swapRoles:room.swapRoles,
    chosen:active ? room.chosen : null,
    types:active && seat?.endsWith('-choose') && !room.chosen
      ? pieces.filter(type => game.legal.some(move => game.board.some(piece => piece.square === move.from && piece.type === type)))
      : [],
  };
}
export type TeamView = ReturnType<typeof teamView>;

// Preserve first-move timestamps of variant rematches within the reporting window.
export function archiveVariantStart(room:TeamRoom, now:number) {
  const {game} = room;
  const earliest = now - 7*86_400_000;
  const starts = (room.previousStarts ?? []).filter(entry=>entry.historyTimes[0]>=earliest);
  const firstMove = game.historyTimes?.[0];
  if (firstMove !== undefined && firstMove >= earliest) {
    starts.push({historyTimes:[firstMove],created:game.created,updated:now});
  }
  room.previousStarts = starts;
}

function start(room:TeamRoom, now:number) {
  const game = room.game;
  const seconds = game.clock!.initialMs / 1000;
  game.names = {
    w:room.seats['w-choose']!.name + ' / ' + room.seats['w-move']!.name,
    b:room.seats['b-choose']!.name + ' / ' + room.seats['b-move']!.name,
  };
  game.secrets = {w:'team', b:'team'};
  game.history = [];
  game.historyTimes = [];
  game.ended = null;
  game.sceneUntil = 0;
  game.updated = now;
  game.clock = {...newClock(seconds,(game.clock!.incrementMs??0)/1000), since:now};
  room.chosen = null;
  room.ready = [];
}

export function playTeamTurn(room:TeamRoom, id:string, data:Record<string,unknown>, now:number) {
  const seat = seatFor(room, id);
  const game = room.game;
  const action = data.action;
  if (!seat) throw Error('اختار مكان في الفريق الأول');
  if (action === 'start') {
    if (room.host !== id || game.secrets.w || !teamSeats.every(slot => room.seats[slot])) {
      throw Error('صاحب الغرفة يقدر يبدأ لما الأربع أماكن تتملي');
    }
    start(room, now);
    return;
  }
  if (!game.secrets.w) throw Error('المباراة لسه مبدأتش');
  const ending = result(game, undefined, now);
  if (action === 'rematch') {
    if (!ending) throw Error('المباراة لسه شغالة');
    if (room.host === id && !room.ready.includes(seat)) room.swapRoles = data.swapRoles === true;
    if (!room.ready.includes(seat)) room.ready.push(seat);
    if (room.ready.length === 4) {
      const oldSeats = room.seats;
      room.seats = room.swapRoles
        ? {'w-choose':oldSeats['b-move'], 'w-move':oldSeats['b-choose'], 'b-choose':oldSeats['w-move'], 'b-move':oldSeats['w-choose']}
        : {'w-choose':oldSeats['b-choose'], 'w-move':oldSeats['b-move'], 'b-choose':oldSeats['w-choose'], 'b-move':oldSeats['w-move']};
      archiveVariantStart(room,now);
      game.round = (game.round ?? 1) + 1;
      room.swapRoles = false;
      start(room, now);
    }
    return;
  }
  if (ending) throw Error('المباراة خلصت');
  const color = seat.startsWith('w') ? 'w' : 'b';
  if (action === 'resign') {
    game.clock!.remaining = clockView(game, now)!.remaining;
    game.clock!.since = null;
    game.ended = color === 'w' ? 'black-win-resign' : 'white-win-resign';
    return;
  }
  const chess = engine(game);
  if (chess.turn() !== color) throw Error('استنى دورك');
  const legal = chess.moves({verbose:true});
  if (action === 'choose' && seat.endsWith('-choose') && !room.chosen) {
    const type = pieces.find(piece => piece === data.piece && legal.some(move => move.piece === piece));
    if (!type) throw Error('النوع ده ملوش نقلة قانونية');
    room.chosen = type;
    return;
  }
  if (action === 'move' && seat.endsWith('-move') && room.chosen) {
    if (!legal.some(move => move.piece === room.chosen && move.from === data.from
      && move.to === data.to && (move.promotion ?? null) === (data.promotion ?? null))) {
      throw Error('حرّك قطعة من النوع اللي زميلك اختاره');
    }
    if (!game.history.length) game.historyTimes ??= [];
    room.game = apply(game, color, 'move', data, now);
    room.chosen = null;
    return;
  }
  throw Error('الخطوة دي مش متاحة لدورك');
}
