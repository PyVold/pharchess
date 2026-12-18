import {Chess, DEFAULT_POSITION, type Move, type Square} from 'chess.js';
import {clockView, newClock, positionState, type Color, type LastMove} from './game';
import {archiveVariantStart,createTeamRoom, seatFor, type TeamPlayer, type TeamRoom} from './team-room';

export const secretKingSeats = ['w-move', 'b-move'] as const;
type Frame = {fen:string; last:LastMove; revealed:Square|null};
export type SecretKingRoom = TeamRoom & {
  secretKing:{pawns:Partial<Record<Color, Square|null>>; frames:Frame[]};
};

export function isSecretKing(room:TeamRoom|SecretKingRoom):room is SecretKingRoom {
  return 'secretKing' in room;
}

export function createSecretKingRoom(id:string, host:TeamPlayer, seconds:number, now:number, increment=0):SecretKingRoom {
  return {...createTeamRoom(id, host, seconds, now, increment), seats:{'w-move':host}, secretKing:{pawns:{}, frames:[]}};
}

function choosing(room:SecretKingRoom) {
  return !!room.game.secrets.w && !room.game.ended && room.game.clock?.since === null
    && !room.secretKing.frames.length;
}

function position(room:SecretKingRoom) {
  return new Chess(room.secretKing.frames.at(-1)?.fen ?? DEFAULT_POSITION);
}

// Hidden pieces exert ordinary pawn attacks until their owner reveals them.
function choices(chess:Chess, square:Square|null|undefined) {
  const normal = chess.moves({verbose:true}).filter(move => move.from !== square || !move.promotion || move.promotion === 'q');
  if (!square) return {normal, extra:[] as Move[]};
  const projected = new Chess(chess.fen());
  projected.put({type:'q', color:chess.turn()}, square);
  const extra = projected.moves({square, verbose:true}).filter(move => move.captured !== 'k'
    && !normal.some(pawnMove => pawnMove.from === square && pawnMove.to === move.to));
  return {normal, extra};
}

function ending(room:SecretKingRoom, chess:Chess, hasMoves:boolean, now:number) {
  if (room.game.ended || choosing(room) || !room.game.secrets.w) return room.game.ended;
  if (!hasMoves) return chess.isCheck() ? (chess.turn() === 'w' ? 'black-win' : 'white-win') : 'stalemate';
  if (chess.isInsufficientMaterial()) return 'material';
  if (chess.isDrawByFiftyMoves()) return 'fifty';
  const key = (fen:string) => fen.split(' ').slice(0,4).join(' ');
  const current = key(chess.fen());
  const repetitions = room.secretKing.frames.filter(frame=>key(frame.fen) === current).length
    + Number(key(DEFAULT_POSITION) === current);
  if (repetitions >= 3) return 'repetition';
  const clock = clockView(room.game, now);
  if (!clock?.running || clock.remaining[clock.active] > 0) return null;
  const winner = clock.active === 'w' ? 'b' : 'w';
  if (!chess.board().flat().some(piece=>piece && piece.color === winner && piece.type !== 'k')) return 'timeout-material';
  return winner === 'w' ? 'white-win-time' : 'black-win-time';
}

export function secretKingView(room:SecretKingRoom, version:number, id:string, now=Date.now()) {
  const game = room.game;
  const {pawns, frames} = room.secretKing;
  const chess = position(room);
  const seat = seatFor(room, id) ?? null;
  const color = seat?.startsWith('b') ? 'b' : 'w';
  const setup = choosing(room);
  const active = !!game.secrets.w && !setup && !game.ended;
  const options = active ? choices(chess, pawns[chess.turn()]) : {normal:[], extra:[]};
  const legal = [...options.normal, ...options.extra];
  const result = ending(room, chess, legal.length > 0, now);
  const moves = !result && active && seat && chess.turn() === color
    ? legal.map(move=>({from:move.from,to:move.to,promotion:move.promotion ?? null})) : [];
  return {
    game:positionState(game, version, now, chess, result, moves, frames.at(-1)?.last ?? null, ''),
    seats:secretKingSeats.map(slot=>({slot,name:room.seats[slot]?.name ?? null})),
    seat, host:room.host === id, ready:room.ready, swapRoles:false, chosen:null, types:[],
    variant:'secret-king' as const, setup, ownPawn:seat ? pawns[color] ?? null : null, frames,
  };
}

function start(room:SecretKingRoom, now:number) {
  const game = room.game;
  game.names = {w:room.seats['w-move']!.name, b:room.seats['b-move']!.name};
  game.secrets = {w:'team', b:'team'};
  game.history = [];
  game.historyTimes = [];
  game.ended = null;
  game.updated = now;
  game.clock = newClock(game.clock!.initialMs / 1000,(game.clock!.incrementMs??0)/1000);
  room.ready = [];
  room.secretKing = {pawns:{}, frames:[]};
}

function settle(room:SecretKingRoom, result:string, now:number) {
  room.game.clock!.remaining = clockView(room.game, now)!.remaining;
  room.game.clock!.since = null;
  room.game.ended = result;
}

export function playSecretKingTurn(room:SecretKingRoom, id:string, data:Record<string,unknown>, now:number) {
  const seat = seatFor(room, id);
  if (!seat) throw Error('اختار مكانك الأول');
  const {game, secretKing:{pawns, frames}} = room;
  const color:Color = seat.startsWith('w') ? 'w' : 'b';
  const action = data.action;
  if (action === 'start') {
    if (room.host !== id || game.secrets.w || !secretKingSeats.every(slot=>room.seats[slot])) {
      throw Error('صاحب الغرفة يقدر يبدأ لما الاتنين يكونوا موجودين');
    }
    start(room, now);
    return;
  }
  if (!game.secrets.w) throw Error('المباراة لسه مبدأتش');
  if (data.round !== game.round) throw Error('الغرفة اتحدثت. جرّب تاني');
  const setup = choosing(room);
  if (action === 'select-pawn' && !game.ended && !frames.length) {
    const square = data.square;
    const rank = color === 'w' ? '2' : '7';
    if (typeof square !== 'string' || square.length !== 2 || !/^[a-h]/.test(square) || square[1] !== rank) {
      throw Error('اختار بيدق من صفك');
    }
    if (pawns[color] === square) return;
    if (!setup || pawns[color]) throw Error('اختيارك اتأكد');
    pawns[color] = square as Square;
    if (pawns.w && pawns.b) game.clock!.since = now;
    game.updated = now;
    return;
  }

  const chess = position(room);
  const {normal, extra} = setup || game.ended ? {normal:[], extra:[]} : choices(chess, pawns[chess.turn()]);
  const result = ending(room, chess, normal.length + extra.length > 0, now);
  if (action === 'rematch') {
    if (!result) throw Error('المباراة لسه شغالة');
    if (!room.ready.includes(seat)) room.ready.push(seat);
    if (room.ready.length === 2) {
      room.seats = {'w-move':room.seats['b-move'], 'b-move':room.seats['w-move']};
      archiveVariantStart(room,now);
      game.round = (game.round ?? 1) + 1;
      start(room, now);
    }
    return;
  }
  if (result) throw Error('المباراة خلصت');
  if (action === 'resign') {
    settle(room, color === 'w' ? 'black-win-resign' : 'white-win-resign', now);
    game.updated = now;
    return;
  }
  if (setup) throw Error('استنى لما كل لاعب يختار بيدقه');
  if (action !== 'move' || chess.turn() !== color) throw Error('استنى دورك');

  const matches = (move:Move) => move.from === data.from && move.to === data.to
    && (move.promotion ?? null) === (data.promotion ?? null);
  const pawnOrStandard = normal.find(matches);
  const selected = pawnOrStandard ?? extra.find(matches);
  if (!selected) throw Error('النقلة دي مش قانونية');

  const ownPawn = pawns[color];
  const opponent = color === 'w' ? 'b' : 'w';
  if (!pawnOrStandard) chess.put({type:'q', color}, selected.from);
  const move = chess.move({from:selected.from, to:selected.to, promotion:selected.promotion});
  if (move.captured && pawns[opponent] === (move.isEnPassant() ? move.to[0]+move.from[1] : move.to)) {
    pawns[opponent] = null;
  }
  let revealed:Square|null = null;
  if (ownPawn) {
    const square = ownPawn === move.from ? move.to : ownPawn;
    const alreadyQueen = chess.get(square)?.type === 'q';
    const projected = alreadyQueen ? chess : new Chess(chess.fen());
    if (!alreadyQueen) projected.put({type:'q', color}, square);
    const king = chess.board().flat().find(piece=>piece?.color === opponent && piece.type === 'k');
    if (alreadyQueen || king && projected.attackers(king.square, color).includes(square)) {
      revealed = square;
      pawns[color] = null;
      if (!alreadyQueen) chess.load(projected.fen());
    } else {
      pawns[color] = square;
    }
  }

  game.clock!.remaining = clockView(game, now)!.remaining;
  game.clock!.remaining[color] += game.clock!.incrementMs??0;
  game.clock!.since = now;
  const next = choices(chess, pawns[opponent]);
  const hasMoves = next.normal.length + next.extra.length > 0;
  const san = move.san.replace(/[+#]$/, '') + (chess.isCheck() ? hasMoves ? '+' : '#' : '');
  if (!game.history.length) game.historyTimes ??= [];
  game.history.push(san);
  game.historyTimes?.push(now);
  frames.push({fen:chess.fen(), last:{from:move.from,to:move.to,captured:move.captured ?? null,color}, revealed});
  const outcome = ending(room, chess, hasMoves, now);
  if (outcome) settle(room, outcome, now);
  game.updated = now;
}
