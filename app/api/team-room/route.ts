import {env} from 'cloudflare:workers';
import {getPlayerUser, type PlayerUser} from '../../player-auth';
import {accessRestriction} from '../../../lib/moderation';
import {blocked, limited} from '../../../lib/community';
import {hash, name} from '../../../lib/game';
import {guestToken, guestPlayerId, newGuestToken, guestSessionCookie} from '../../../lib/room-access';
import {createTeamRoom, isTeamSeat, playTeamTurn, seatFor, teamSeats, teamTimes, teamView, type TeamRoom} from '../../../lib/team-room';

import {createSecretKingRoom, isSecretKing, playSecretKingTurn, secretKingSeats, secretKingView, type SecretKingRoom} from '../../../lib/secret-king';

type PrivateRoom = TeamRoom|SecretKingRoom;

export const dynamic = 'force-dynamic';
const json = (value:unknown, status=200) => Response.json(value, {status, headers:{'Cache-Control':'no-store'}});
const fail = (error:string, status=400) => json({error}, status);
const validId = (id:unknown):id is string => typeof id === 'string' && /^[a-f0-9]{32}$/.test(id);
const readRoom = (db:D1DatabaseSession, id:string) => db.prepare('SELECT state, version FROM team_rooms WHERE id=?').bind(id).first<{state:string; version:number}>();
async function player(db:D1DatabaseSession, account:PlayerUser) {
  const profile = await db.prepare('SELECT display_name FROM player_profiles WHERE user_id=?')
    .bind(account.userId).first<{display_name:string}>();
  const name = profile?.display_name || account.fullName || 'Player';
  return {id:account.userId, name:name.slice(0, 24), readKey:crypto.randomUUID()};
}

function respond(room:PrivateRoom, version:number, id:string) {
  const seat = seatFor(room, id);
  const view = isSecretKing(room) ? secretKingView(room, version, id) : teamView(room, version, id);
  return json({...view, readKey:seat ? room.seats[seat]?.readKey : undefined});
}

async function hiddenChatMembers(db:D1DatabaseSession, room:TeamRoom, id:string) {
  const members = Object.values(room.seats).filter(member=>member.id!==id);
  const hidden = await Promise.all(members.map(async member=>await blocked(db,id,member.id)?member.id:null));
  return hidden.filter(member=>member!==null);
}

export async function GET(request:Request) {
  const id = new URL(request.url).searchParams.get('room');
  if (!validId(id)) return fail('رابط الغرفة غير صحيح');
  const token = request.headers.get('Authorization');
  try {
    const account = token ? null : await getPlayerUser();
    const cookie = !account && !token ? guestToken(request) : null;
    const db = env.DB!.withSession('first-primary');
    const row = await readRoom(db, id);
    if (!row) return fail('الغرفة مش موجودة', 404);
    const room:PrivateRoom = JSON.parse(row.state);
    const identity = account?.userId ?? Object.values(room.seats).find(seat => 'Bearer '+seat.readKey === token)?.id;
    if (token && !identity) return fail('سجّل الدخول', 401);
    const viewer = identity ?? (cookie ? await guestPlayerId(cookie) : '');
    if (new URL(request.url).searchParams.has('chat')) {
      if (!room.game.secrets.w || !seatFor(room, viewer)) return fail('الدردشة متاحة للاعبي المباراة فقط',403);
      const hidden = await hiddenChatMembers(db,room,viewer);
      const rows = await db.prepare('SELECT id,color,body,created FROM room_messages WHERE room_id=? ORDER BY created DESC,id DESC LIMIT 40')
        .bind(id).all<{id:string;color:string;body:string;created:number}>();
      return json({messages:rows.results.reverse().flatMap(message=>{
        const slot = seatFor(room,message.color);
        return slot && !hidden.includes(message.color) ? [{...message,color:slot}] : [];
      })});
    }
    return respond(room, row.version, viewer);
  } catch {
    return fail('تعذر الاتصال. جرّب تاني', 503);
  }
}

export async function POST(request:Request) {
  if (request.headers.get('Origin') !== new URL(request.url).origin) return fail('طلب غير مسموح', 403);
  let data:Record<string,unknown>;
  try {
    const raw = await request.text();
    if (raw.length > 2048) return fail('طلب غير صحيح', 413);
    data = JSON.parse(raw);
    if (!data || typeof data !== 'object' || Array.isArray(data)) return fail('طلب غير صحيح');
  } catch {
    return fail('طلب غير صحيح');
  }
  try {
    const account = await getPlayerUser();
    const joiningGuest = !account && data.action === 'sit';
    const cookie = account ? null : guestToken(request);
    if (!account && (data.action === 'create' || !cookie && !joiningGuest)) return fail('سجّل الدخول', 401);
    const entryCookie = joiningGuest ? cookie || newGuestToken() : cookie;
    const db = env.DB!.withSession('first-primary');
    const id = account?.userId ?? await guestPlayerId(entryCookie!);
    const rateKey = joiningGuest ? 'invite:'+await hash(request.headers.get('CF-Connecting-IP') || 'unknown') : id;
    if (await limited(db, 'team-room:'+rateKey, 90)) return fail('طلبات كتير. استنى دقيقة', 429);
    if (data.action === 'create' || data.action === 'sit' || data.action === 'start' || data.action === 'rematch') {
      const restriction = await accessRestriction(db, id, 'play');
      if (restriction) return fail(restriction, 403);
    }
    if (data.action === 'create' && account) {
      if (data.variant !== undefined && data.variant !== 'secret-king') return fail('طلب غير صحيح');
      if (typeof data.seconds !== 'number' || !teamTimes.includes(data.seconds)) return fail('اختار وقت الفريق');
      if (await limited(db, 'team-create:'+id, 10)) return fail('وصلت لحد إنشاء الغرف. استنى دقيقة', 429);
      const roomId = crypto.randomUUID().replaceAll('-', '');
      const increment=data.increment===undefined?0:data.increment;
      if(typeof increment!=='number'||!Number.isInteger(increment)||increment<0||increment>60)return fail('زيادة الوقت من صفر لـ٦٠ ثانية');
      const create = data.variant === 'secret-king' ? createSecretKingRoom : createTeamRoom;
      const room = create(roomId, await player(db, account), data.seconds, Date.now(), increment);
      await db.prepare('INSERT INTO team_rooms (id,state) VALUES (?,?)').bind(roomId, JSON.stringify(room)).run();
      return respond(room, 0, id);
    }
    if (!validId(data.room)) return fail('رابط الغرفة غير صحيح');
    const row = await readRoom(db, data.room);
    if (!row) return fail('الغرفة مش موجودة', 404);
    const room:PrivateRoom = JSON.parse(row.state);
    if (room.game.scheduledMatchId && data.action === 'rematch') return fail('الماتش المجدول انتهى', 409);
    if (data.action === 'chat') {
      if (!room.game.secrets.w || !seatFor(room,id)) return fail('الدردشة متاحة للاعبي المباراة فقط',403);
      if ((await hiddenChatMembers(db,room,id)).length) return fail('الدردشة مقفولة بسبب الحظر',403);
      const restriction = await accessRestriction(db,id,'chat');
      if (restriction) return fail(restriction,403);
      const body = typeof data.body==='string' ? data.body.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').trim() : '';
      if (!body || body.length>280) return fail('الرسالة من حرف لـ٢٨٠ حرف');
      const now = Date.now();
      const sent = await db.prepare('INSERT INTO room_messages (id,room_id,color,body,created) SELECT ?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM room_messages WHERE room_id=? AND color=? AND created>?)')
        .bind(crypto.randomUUID(),room.game.id,id,body,now,room.game.id,id,now-1000).run();
      return sent.meta.changes ? json({ok:true}) : fail('استنى لحظة قبل الرسالة اللي بعدها',429);
    }
    // The two players can lock in their selections at the same time.
    if (data.action === 'select-pawn' && isSecretKing(room)) {
      if (!seatFor(room, id)) return fail('اختار مكانك الأول', 403);
      for (let attempt=0; attempt<3; attempt++) {
        const latest = attempt === 0 ? row : await readRoom(db, data.room);
        if (!latest) return fail('الغرفة مش موجودة', 404);
        const next:SecretKingRoom = JSON.parse(latest.state);
        try {
          playSecretKingTurn(next, id, data, Date.now());
        } catch (error) {
          return fail(error instanceof Error ? error.message : 'طلب غير صحيح', 409);
        }
        if (await saveRoom(db, data.room, latest.version, next)) return respond(next, latest.version+1, id);
      }
      return fail('الغرفة اتحدثت. جرّب تاني', 409);
    }
    const slots = isSecretKing(room) ? secretKingSeats : teamSeats;
    if (data.version !== row.version) return fail('الغرفة اتحدثت. جرّب تاني', 409);
    const current = seatFor(room, id);
    if (room.game.ended === 'cancelled') return fail('الغرفة اتقفلت', 409);
    if (data.action === 'sit' || data.action === 'leave' || data.action === 'exit') {
      if (room.game.secrets.w) return fail('الأدوار ثابتة بعد بداية المباراة', 409);
      if (data.action === 'exit' && current && room.host === id) {
        room.game.ended = 'cancelled';
        room.game.updated = Date.now();
      } else if (data.action === 'leave' || data.action === 'exit') {
        if (!current || room.host === id) return fail('صاحب الغرفة لازم يفضل في فريق');
        delete room.seats[current];
      } else {
        if (!isTeamSeat(data.seat) || !slots.some(slot=>slot===data.seat) || (room.seats[data.seat] && current !== data.seat)) return fail('المكان ده مش متاح', 409);
        for (const seat of Object.values(room.seats)) {
          if (seat.id !== id && await blocked(db, id, seat.id)) return fail('اللعب مع اللاعب ده غير متاح', 403);
        }
        let member = current ? room.seats[current]! : account ? await player(db, account) : null;
        if (!member) {
          try {
            member = {id, name:name(data.name), readKey:crypto.randomUUID()};
          } catch (error) {
            return fail(error instanceof Error ? error.message : 'طلب غير صحيح');
          }
        }
        if (current) delete room.seats[current];
        room.seats[data.seat] = member;
      }
    } else {
      if (!current) return fail('اختار مكان في الفريق الأول', 403);
      if (data.action === 'start' || data.action === 'rematch' && room.ready.length === slots.length-1) {
        for (const seat of slots) {
          const member = room.seats[seat];
          if (member && await accessRestriction(db, member.id, 'play', false)) return fail('أحد اللاعبين مش متاح للعب دلوقتي', 403);
        }
      }
      try {
        if (isSecretKing(room)) playSecretKingTurn(room, id, data, Date.now());
        else playTeamTurn(room, id, data, Date.now());
      } catch (error) {
        return fail(error instanceof Error ? error.message : 'طلب غير صحيح', 409);
      }
    }
    if (!await saveRoom(db, data.room, row.version, room)) return fail('الغرفة اتحدثت. جرّب تاني', 409);
    if (data.action === 'sit' && account) {
      try {
        await db.prepare("UPDATE invitations SET status='accepted' WHERE room_id=? AND recipient=? AND status='pending'")
          .bind(data.room,id).run();
      } catch {
        console.error('Unable to mark room invitation accepted');
      }
    }
    const response = respond(room, row.version+1, id);
    if (joiningGuest && !cookie) response.headers.set('Set-Cookie', guestSessionCookie(entryCookie!));
    return response;
  } catch {
    console.error('Team room request failed');
    return fail('تعذر الاتصال. جرّب تاني', 503);
  }
}

async function saveRoom(db:D1DatabaseSession, id:string, version:number, room:PrivateRoom) {
  const updated = await db.prepare('UPDATE team_rooms SET state=?, version=version+1 WHERE id=? AND version=?')
    .bind(JSON.stringify(room), id, version).run();
  return updated.meta.changes > 0;
}
