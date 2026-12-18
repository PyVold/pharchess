import type {HomeBanner} from './home-banners';
import {appRoute} from './app-navigation';
import {blocked, type Database} from './community';
import {hash, newClock, result, type Room} from './game';
import {accessRestriction} from './moderation';
import {ratingCategory} from './rating';
import {createSecretKingRoom, isSecretKing, playSecretKingTurn, secretKingSeats, secretKingView} from './secret-king';
import {createTeamRoom, playTeamTurn, teamSeats, type TeamRoom} from './team-room';
import {scheduledHref, type ScheduledMatchView, type ScheduledPlayer} from './scheduled-match-types';

type AssignedPlayer = ScheduledPlayer & {uid: string};
export type ScheduledMatch = Pick<ScheduledMatchView, 'id' | 'title' | 'mode' | 'startAt' | 'seconds' | 'increment' | 'banner' | 'revision'> & {
 players: AssignedPlayer[];
 checked: string[];
 room: string | null;
 cancelled: boolean;
};

const prefix = 'scheduled-match:';
export const scheduledKey = (id: string) => prefix + id;

export async function readScheduledMatch(db: Database, id: string) {
 const row = await db.prepare('SELECT value FROM platform_settings WHERE key=?').bind(scheduledKey(id)).first<{value: string}>();
 return row ? JSON.parse(row.value) as ScheduledMatch : null;
}

type MatchRow = {value: string; classic: string | null; variant: string | null; avatars: string; ratings: string};
const withRoom = `SELECT p.value, r.state AS classic, t.state AS variant,
 (SELECT json_group_object(s.public_id, s.avatar) FROM social_profiles s
  WHERE s.public_id IN (SELECT json_extract(value,'$.pid') FROM json_each(p.value,'$.players'))) AS avatars,
 (SELECT json_group_object(json_extract(sp.value,'$.pid') || ':' || pr.category, pr.rating)
  FROM json_each(p.value,'$.players') sp
  JOIN player_ratings pr ON pr.user_id=json_extract(sp.value,'$.uid')
  WHERE pr.games>0) AS ratings
 FROM platform_settings p
 LEFT JOIN rooms r ON r.id=json_extract(p.value,'$.room') AND json_extract(p.value,'$.mode')='classic'
 LEFT JOIN team_rooms t ON t.id=json_extract(p.value,'$.room') AND json_extract(p.value,'$.mode')<>'classic'`;
const range = "p.key>='scheduled-match:' AND p.key<'scheduled-match;'";
const start = "CAST(json_extract(p.value,'$.startAt') AS INTEGER)";

export async function scheduledMatchView(db: Database, id: string, uid?: string) {
 const row = await db.prepare(withRoom + ' WHERE p.key=?').bind(scheduledKey(id)).first<MatchRow>();
 return row ? view(row, Date.now(), uid) : null;
}

export async function scheduledMatches(db: Database, scope: 'live' | 'upcoming' | 'public' | 'admin', now = Date.now()) {
 const condition = scope === 'admin' ? ''
  : scope === 'upcoming' ? ` AND json_extract(p.value,'$.cancelled')=0 AND ${start}>?
     AND json_extract(p.value,'$.room') IS NULL`
  : scope === 'public' ? " AND json_extract(p.value,'$.cancelled')=0"
  : ` AND (json_extract(r.state,'$.ended') IS NULL OR r.state IS NULL)
      AND (json_extract(t.state,'$.game.ended') IS NULL OR t.state IS NULL)
      AND COALESCE(json_extract(r.state,'$.clock.since'),json_extract(t.state,'$.game.clock.since')) IS NOT NULL`;
 const order = scope === 'public' ? `(${start}<?), CASE WHEN ${start}>=? THEN ${start} ELSE -${start} END`
  : scope === 'upcoming' ? start + ' ASC' : start + ' DESC';
 const limit = scope === 'upcoming' ? 3 : scope === 'live' ? 30 : 100;
 const statement = db.prepare(withRoom + ' WHERE ' + range + condition + ' ORDER BY ' + order + ' LIMIT ' + limit);
 const rows = await (scope === 'public' ? statement.bind(now, now) : scope === 'upcoming' ? statement.bind(now) : statement).all<MatchRow>();
 const matches = rows.results.map(row => view(row, now));
 return scope === 'live' ? matches.filter(match => match.status === 'live') : matches;
}

function view(row: MatchRow, now: number, uid?: string): ScheduledMatchView {
 const match: ScheduledMatch = JSON.parse(row.value);
 const variant: TeamRoom | null = row.variant ? JSON.parse(row.variant) : null;
 const classic: Room | null = row.classic ? JSON.parse(row.classic) : null;
 const game = variant?.game ?? classic;
 // Reuse the variant's result logic, including clock expiry, without returning its private state.
 const outcome = variant && isSecretKing(variant) ? secretKingView(variant, 0, '', now).game.result : game ? result(game, undefined, now) : null;
 const viewer = !uid ? 'guest' : match.checked.includes(uid) ? 'ready' : match.players.some(player => player.uid === uid) ? 'player' : 'visitor';
 const status = match.cancelled || outcome === 'cancelled' ? 'cancelled' : outcome ? 'finished'
  : game?.clock?.since != null ? 'live' : game ? 'setup' : now < match.startAt ? 'upcoming' : 'waiting';
 const canOpen = status === 'live' || status === 'finished' || (status === 'setup' && viewer === 'ready');
 const avatars: Record<string, string> = JSON.parse(row.avatars);
 const category = ratingCategory({initialMs: match.seconds * 1000, incrementMs: match.increment * 1000});
 const ratings: Record<string, number> = JSON.parse(row.ratings);
 return {
  id: match.id, title: match.title, mode: match.mode, startAt: match.startAt, seconds: match.seconds,
  increment: match.increment,
  players: match.players.map(({pid, name}) => ({
   pid, name, avatar: avatars[pid], rating: category ? ratings[pid + ':' + category] ?? null : null,
  })),
  status, result: outcome,
  checked: match.checked.length, viewer,
  roomHref: canOpen && match.room
   ? match.mode === 'classic' ? appRoute('play', match.room) : appRoute('team-room', '', '', '', '', {team: match.room})
   : null,
  banner: match.banner, revision: match.revision,
 };
}

export class ScheduleError extends Error {
 constructor(message: string, readonly status: number) {super(message)}
}

export async function validateScheduledPlayers(db: Database, players: AssignedPlayer[]) {
 for (const [index, player] of players.entries()) {
  if (await accessRestriction(db, player.uid, 'play', false)) throw new ScheduleError('أحد اللاعبين مش متاح للعب دلوقتي', 409);
  for (const teammate of players.slice(index + 1)) {
   if (await blocked(db, player.uid, teammate.uid)) throw new ScheduleError('فيه حظر بين لاعبين في الماتش', 409);
  }
 }
}

export function scheduledNotice(db: Database, match: ScheduledMatch, uid: string, kind: 'created' | 'updated' | 'cancelled' | 'starting', now: number) {
 const titles = {created: 'عندك ماتش مجدول', updated: 'موعد الماتش اتعدّل', cancelled: 'الماتش المجدول اتلغى', starting: 'حان موعد الماتش المجدول'};
 const key = scheduledKey(match.id);
 return db.prepare(`INSERT OR IGNORE INTO tournament_notices(id,user_id,payload,created)
  SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM platform_settings WHERE key=? AND json_extract(value,'$.revision')=?)`)
  .bind(key + ':' + kind + ':' + (kind === 'starting' ? match.startAt : match.revision) + ':' + uid, uid,
   JSON.stringify({title: titles[kind], body: match.title, url: scheduledHref(match.id), tag: key}), now, key, match.revision);
}

export async function queueScheduledStarts(db: Database, now = Date.now()) {
 const rows = await db.prepare(`SELECT p.value FROM platform_settings p WHERE ${range}
  AND json_extract(p.value,'$.cancelled')=0 AND json_extract(p.value,'$.room') IS NULL
  AND ${start} BETWEEN ? AND ? ORDER BY ${start} LIMIT 30`).bind(now - 15 * 60_000, now).all<{value: string}>();
 for (const row of rows.results) {
  const match: ScheduledMatch = JSON.parse(row.value);
  await db.batch(match.players.map(player => scheduledNotice(db, match, player.uid, 'starting', now)));
 }
}

export async function checkInScheduledMatch(db: Database, id: string, uid: string) {
 for (let attempt = 0; attempt < 5; attempt++) {
  const match = await readScheduledMatch(db, id);
  if (!match) throw new ScheduleError('الماتش مش موجود', 404);
  if (!match.players.some(player => player.uid === uid)) throw new ScheduleError('الدخول للّعيبة المحددين', 403);
  const now = Date.now();
  if (match.cancelled || now < match.startAt) throw new ScheduleError('الماتش لسه مش متاح للدخول', 409);
  if (match.checked.includes(uid)) return;
  await validateScheduledPlayers(db, match.players);
  const next = {...match, checked: [...match.checked, uid], revision: crypto.randomUUID()};
  const ready = next.checked.length === match.players.length;
  if (ready) next.room = crypto.randomUUID().replaceAll('-', '').slice(0, match.mode === 'classic' ? 12 : 32);
  const encoded = JSON.stringify(next), key = scheduledKey(id);
  const statements = [db.prepare("UPDATE platform_settings SET value=?,updated=? WHERE key=? AND json_extract(value,'$.revision')=?")
   .bind(encoded, now, key, match.revision)];
  if (next.room) {
   const roomId = next.room;
   const guard = "EXISTS(SELECT 1 FROM platform_settings WHERE key=? AND json_extract(value,'$.revision')=?)";
   if (match.mode === 'classic') {
    const [white, black] = match.players;
    const room: Room = {
     id: roomId, scheduledMatchId: id, names: {w: white.name, b: black.name},
     secrets: {w: await hash(crypto.randomUUID()), b: await hash(crypto.randomUUID())},
     clock: {...newClock(match.seconds, match.increment), since: now},
     visibility: 'public', rated: false, round: 1, rematch: [], history: [], historyTimes: [],
     created: now, updated: now, ended: null, draw: null,
    };
    statements.push(db.prepare('INSERT INTO rooms(id,state,version) SELECT ?,?,0 WHERE ' + guard).bind(roomId, JSON.stringify(room), key, next.revision));
    for (const [player, color] of [[white, 'w'], [black, 'b']] as const) {
     statements.push(db.prepare('INSERT INTO player_rooms(id,user_id,room_id,color) SELECT ?,?,?,? WHERE ' + guard)
      .bind(player.uid + ':' + roomId, player.uid, roomId, color, key, next.revision));
    }
   } else {
    const seats = match.players.map(player => ({id: player.uid, name: player.name, readKey: crypto.randomUUID()}));
    const secret = match.mode === 'secret-king';
    const slots = secret ? secretKingSeats : teamSeats;
    const room = secret ? createSecretKingRoom(roomId, seats[0], match.seconds, now, match.increment) : createTeamRoom(roomId, seats[0], match.seconds, now, match.increment);
    room.seats = Object.fromEntries(slots.map((slot, index) => [slot, seats[index]]));
    room.game.scheduledMatchId = id;
    if (isSecretKing(room)) playSecretKingTurn(room, room.host, {action: 'start'}, now);
    else playTeamTurn(room, room.host, {action: 'start'}, now);
    statements.push(db.prepare('INSERT INTO team_rooms(id,state,version) SELECT ?,?,0 WHERE ' + guard).bind(roomId, JSON.stringify(room), key, next.revision));
   }
  }
  if ((await db.batch(statements))[0].meta.changes) return;
 }
 throw new ScheduleError('الجدولة اتحدّثت. جرّب تاني', 409);
}

export async function scheduledBanners(db: Database, now: number): Promise<HomeBanner[]> {
 const rows = await db.prepare(`SELECT p.value FROM platform_settings p WHERE ${range}
  AND json_extract(p.value,'$.cancelled')=0 AND json_extract(p.value,'$.banner') IS NOT NULL
  AND ${start}>? AND CAST(json_extract(p.value,'$.banner.start') AS INTEGER)<=?
  ORDER BY ${start} LIMIT 30`).bind(now - 60_000, now + 60_000).all<{value: string}>();
 return rows.results.map(({value}) => {
  const match: ScheduledMatch = JSON.parse(value);
  return {
   id: 'match-' + match.id, title: match.title, href: scheduledHref(match.id),
   enabled: true, weight: 100, start: match.banner!.start, end: match.startAt, image: match.banner!.image ?? '',
   scheduled: {mode: match.mode, startAt: match.startAt, players: match.players.map(player => player.name)},
  };
 });
}
