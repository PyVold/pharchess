import {env} from 'cloudflare:workers';
import {getPlayerUser} from '../../player-auth';
import {accessFor, can} from '../../../lib/admin-access';
import {auditStatement} from '../../../lib/admin-console';
import {limited, response} from '../../../lib/community';
import {bannerImageMax} from '../../../lib/home-banners';
import {imageMime} from '../../../lib/news';
import {readLimitedBody} from '../../../lib/read-limited-body';
import {scheduledModes, scheduledRoles, scheduledTimes, validScheduledId, type ScheduledMode} from '../../../lib/scheduled-match-types';
import {checkInScheduledMatch, readScheduledMatch, scheduledKey, scheduledMatches, scheduledMatchView, scheduledNotice, ScheduleError, validateScheduledPlayers, type ScheduledMatch} from '../../../lib/scheduled-matches';

export const dynamic = 'force-dynamic';
const session = () => env.DB!.withSession('first-primary');
const fail = (message: string, status = 400) => response({error: message}, status);

export async function GET(request: Request) {
 const params = new URL(request.url).searchParams;
 try {
  const db = session();
  if (params.has('live')) return response({matches: await scheduledMatches(db, 'live')});
  if (params.has('upcoming')) return response({matches: await scheduledMatches(db, 'upcoming')});
  if (params.has('admin')) {
   if (!can(await accessFor(await getPlayerUser()), 'tournaments')) return fail('الصلاحية غير متاحة لحسابك', 403);
   if (params.has('q')) {
    const query = params.get('q')!.trim().slice(0, 60);
    if (!query) return response({players: []});
    const rows = await db.prepare(`SELECT s.public_id AS pid, p.display_name AS name, s.friend_code AS code
     FROM social_profiles s JOIN player_profiles p ON p.user_id=s.user_id
     WHERE (s.friend_code=? COLLATE NOCASE OR s.public_id=? OR instr(lower(p.display_name),lower(?))>0)
     AND NOT EXISTS(SELECT 1 FROM bot_players b WHERE b.user_id=s.user_id)
     ORDER BY (s.friend_code=? COLLATE NOCASE OR s.public_id=?) DESC,p.display_name LIMIT 20`).bind(query, query, query, query, query)
     .all<{pid: string; name: string; code: string | null}>();
    return response({players: rows.results});
   }
   return response({matches: await scheduledMatches(db, 'admin')});
  }
  const id = params.get('id');
  if (id === null) return response({matches: await scheduledMatches(db, 'public')});
  if (!validScheduledId(id)) return fail('الماتش مش موجود', 404);
  const match = await scheduledMatchView(db, id, (await getPlayerUser())?.userId);
  return match ? response({match}) : fail('الماتش مش موجود', 404);
 } catch {
  return fail('تعذر تحميل الماتشات المجدولة', 503);
 }
}

export async function POST(request: Request) {
 if (request.headers.get('Origin') !== new URL(request.url).origin) return fail('طلب غير مسموح', 403);
 let uploaded: string | null = null, committed = false;
 try {
  const account = await getPlayerUser();
  if (!account) return fail('سجّل الدخول', 401);
  const db = session(), uid = account.userId;
  if (await limited(db, 'scheduled-matches:' + uid, 30)) return fail('طلبات كتير. استنى دقيقة', 429);
  if (new URL(request.url).searchParams.has('check-in')) {
   const bytes = await readLimitedBody(request, 1024);
   const id: unknown = bytes && JSON.parse(new TextDecoder().decode(bytes))?.id;
   if (!validScheduledId(id)) return fail('الماتش مش موجود', 404);
   await checkInScheduledMatch(db, id, uid);
   return response({match: await scheduledMatchView(db, id, uid)});
  }

  const access = await accessFor(account);
  if (!can(access, 'tournaments')) return fail('الصلاحية غير متاحة لحسابك', 403);
  const bytes = await readLimitedBody(request, bannerImageMax + 16_384);
  if (!bytes) return fail('اختار صورة حتى 2 ميجابايت', 413);
  const form = await new Response(bytes, {headers: {'Content-Type': request.headers.get('Content-Type') || ''}}).formData();
  const id = form.get('id'), action = form.get('action'), now = Date.now();
  if (id && !validScheduledId(id)) return fail('الماتش مش موجود', 404);
  const old = id ? await readScheduledMatch(db, String(id)) : null;
  if (id && !old) return fail('الماتش مش موجود', 404);
  if (old && (old.revision !== form.get('revision') || old.room || old.cancelled)) return fail('الماتش اتحدّث أو بدأ بالفعل', 409);
  const revision = crypto.randomUUID();
  let next: ScheduledMatch;
  if (action === 'cancel' && old) {
   next = {...old, revision, cancelled: true};
  } else if (action === 'save') {
   const title = String(form.get('title') || '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
   const mode = form.get('mode') as ScheduledMode;
   const startAt = Number(form.get('startAt')), seconds = Number(form.get('seconds')), increment = Number(form.get('increment'));
   if (!title || title.length > 100 || !Object.hasOwn(scheduledModes, mode)) return fail('راجع اسم الماتش والمود');
   if (!Number.isSafeInteger(startAt) || startAt <= now || startAt > now + 366 * 86_400_000) return fail('اختار موعد في المستقبل خلال سنة');
   if (!scheduledTimes.includes(seconds) || (mode !== 'classic' && (seconds === 60 || increment !== 0))
    || !Number.isInteger(increment) || increment < 0 || increment > 60) return fail('اختار نظام وقت صحيح');
   const pids = form.getAll('player');
   if (pids.length !== scheduledRoles[mode].length || new Set(pids).size !== pids.length
    || pids.some(pid => typeof pid !== 'string' || !/^[a-f0-9-]{36}$/.test(pid))) return fail('اختار لاعب مختلف لكل مقعد');
   const rows = await db.prepare(`SELECT s.user_id AS uid, s.public_id AS pid, p.display_name AS name
    FROM social_profiles s JOIN player_profiles p ON p.user_id=s.user_id
    WHERE s.public_id IN (SELECT value FROM json_each(?))
    AND NOT EXISTS(SELECT 1 FROM bot_players b WHERE b.user_id=s.user_id)`).bind(JSON.stringify(pids)).all<ScheduledMatch['players'][number]>();
   if (rows.results.length !== pids.length) return fail('اختار لاعبين مسجلين');
   const players = pids.map(pid => rows.results.find(player => player.pid === pid)!);
   await validateScheduledPlayers(db, players);
   const promote = form.get('promote') === 'true';
   if (promote && !can(access, 'settings')) return fail('تفعيل البانر يحتاج صلاحية إعدادات الموقع', 403);
   const bannerStart = Number(form.get('bannerStart'));
   if (promote && (!Number.isSafeInteger(bannerStart) || bannerStart <= 0 || bannerStart >= startAt)) return fail('موعد ظهور البانر لازم يكون قبل موعد الماتش');
   let image = form.get('removeImage') === 'true' ? null : old?.banner?.image ?? null;
   const file = form.get('image');
   if (promote && file instanceof File && file.size) {
    if (file.size > bannerImageMax) return fail('اختار صورة حتى 2 ميجابايت');
    const buffer = await file.arrayBuffer(), mime = imageMime(new Uint8Array(buffer));
    if (!mime) return fail('صيغة الصورة غير مدعومة');
    uploaded = crypto.randomUUID().replaceAll('-', '');
    await env.BUCKET!.put('home-banners/' + uploaded, buffer, {httpMetadata: {contentType: mime}});
    image = uploaded;
   }
   next = {id: old?.id ?? crypto.randomUUID().replaceAll('-', ''), revision, title, mode, startAt, seconds, increment,
    players, checked: [], room: null, cancelled: false, banner: promote ? {image, start: bannerStart} : null};
  } else {
   return fail('طلب غير صحيح');
  }

  const key = scheduledKey(next.id), encoded = JSON.stringify(next);
  const write = old ? db.prepare("UPDATE platform_settings SET value=?,updated=? WHERE key=? AND json_extract(value,'$.revision')=?").bind(encoded, now, key, old.revision)
   : db.prepare('INSERT INTO platform_settings(key,value,updated) VALUES(?,?,?)').bind(key, encoded, now);
  const kind = next.cancelled ? 'cancelled' : old ? 'updated' : 'created';
  const noticePlayers = new Set([...next.players, ...(old?.players ?? [])].map(player => player.uid));
  const result = await db.batch([write, ...Array.from(noticePlayers, player =>
   scheduledNotice(db, next, player, next.players.some(member => member.uid === player) ? kind : 'cancelled', now))]);
  if (!result[0].meta.changes) return fail('الماتش اتحدّث أو بدأ بالفعل', 409);
  committed = true;
  if (old?.banner?.image && !next.cancelled && old.banner.image !== next.banner?.image) {
   await env.BUCKET!.delete('home-banners/' + old.banner.image).catch(() => console.error('Scheduled banner cleanup failed'));
  }
  try {
   await auditStatement(db, uid, 'scheduled_match_' + kind, next.id, {title: next.title, mode: next.mode}).run();
  } catch {
   console.error('Scheduled match audit failed');
  }
  return response({match: await scheduledMatchView(db, next.id, uid)});
 } catch (error) {
  if (error instanceof ScheduleError) return fail(error.message, error.status);
  if (error instanceof SyntaxError || error instanceof TypeError && !committed) return fail('طلب غير صحيح');
  console.error('Scheduled match request failed', error);
  return fail('تعذر حفظ الماتش المجدول', 503);
 } finally {
  if (uploaded && !committed) await env.BUCKET!.delete('home-banners/' + uploaded).catch(() => {});
 }
}
