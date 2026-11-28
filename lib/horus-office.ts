import type {Database} from './community';
import {usageTrackingKey} from './usage';

const day = 86_400_000;
const reportKey = 'horus_office_latest';
const lease = 300_000;
export type OfficePeriod = '24h' | '7d';

const matchStarts = `
WITH rounds(state, last_seen, variant) AS (
  SELECT snapshot, finished, 0 FROM match_results WHERE finished >= ?1
  UNION ALL
  SELECT state, json_extract(state,'$.updated'), 0
  FROM rooms r WHERE json_extract(state,'$.updated') >= ?1
    AND NOT EXISTS (
      SELECT 1 FROM match_results m WHERE m.id=r.id||':'||COALESCE(json_extract(r.state,'$.round'),1)
    )
  UNION ALL
  SELECT a.value, json_extract(a.value,'$.updated'), 0
  FROM rooms r, json_each(r.state,'$.archives') a
  WHERE json_extract(r.state,'$.updated') >= ?1
    AND json_extract(a.value,'$.updated') >= ?1
    AND NOT EXISTS (SELECT 1 FROM match_results m WHERE m.id=r.id||':'||json_extract(a.value,'$.round'))
  UNION ALL
  SELECT json_extract(state,'$.game'), json_extract(state,'$.game.updated'), 1
  FROM team_rooms WHERE json_extract(state,'$.game.updated') >= ?1
  UNION ALL
  SELECT a.value, json_extract(a.value,'$.updated'), 1
  FROM team_rooms r, json_each(r.state,'$.previousStarts') a
  WHERE json_extract(a.value,'$.updated') >= ?1
), classified AS (
  SELECT json_extract(state,'$.historyTimes[0]') AS first_move, variant,
    CASE
      WHEN json_extract(state,'$.pc.color') IS NOT NULL THEN 'pc'
      WHEN json_extract(state,'$.bots.w.id') IS NOT NULL AND json_extract(state,'$.bots.b.id') IS NOT NULL THEN 'bots'
      WHEN coalesce(json_extract(state,'$.bots.w.id'),json_extract(state,'$.bots.b.id')) IS NOT NULL THEN 'pool'
      ELSE 'people'
    END AS kind
  FROM rounds
  WHERE last_seen >= ?1 AND json_extract(state,'$.created') < ?2
    AND (json_array_length(state,'$.history') > 0 OR json_extract(state,'$.historyTimes[0]') IS NOT NULL)
)
SELECT count(first_move) FILTER (WHERE first_move >= ?1 AND first_move < ?2) AS started,
  count(*) FILTER (WHERE first_move IS NULL) AS missing,
  min(first_move) FILTER (WHERE variant=1 AND first_move >= ?1 AND first_move < ?2) AS variantSince,
  count(*) FILTER (WHERE first_move >= ?1 AND first_move < ?2 AND kind='people') AS people,
  count(*) FILTER (WHERE first_move >= ?1 AND first_move < ?2 AND kind='pool') AS pool,
  count(*) FILTER (WHERE first_move >= ?1 AND first_move < ?2 AND kind='pc') AS pc,
  count(*) FILTER (WHERE first_move >= ?1 AND first_move < ?2 AND kind='bots') AS bots
FROM classified`;

async function operations(db:Database, from:number, to:number) {
  const matches = await db.prepare(matchStarts).bind(from,to).first<{
    started:number; missing:number; variantSince:number|null; people:number; pool:number; pc:number; bots:number
  }>();
  const searches = await db.prepare(`
    SELECT count(*) FILTER (WHERE status='cancelled') AS cancelled,
      count(*) FILTER (WHERE status='expired') AS expired,
      count(*) FILTER (WHERE status='abandoned') AS abandoned
    FROM usage_searches WHERE finished >= ? AND finished < ?
  `).bind(from,to).first<{cancelled:number; expired:number; abandoned:number}>();
  return {matches:matches!, searches:searches!};
}

async function matchmaking(db:Database, from:number, to:number) {
  const wait = await db.prepare(`
    WITH samples AS (
      SELECT finished-started AS ms,
        row_number() OVER (ORDER BY finished-started) AS rank, count(*) OVER () AS n
      FROM usage_searches
      WHERE status IN ('human','computer') AND user_id GLOB 'guest:*'
        AND finished >= ? AND finished < ? AND finished >= started
    )
    SELECT count(*) AS samples,
      avg(ms) FILTER (WHERE rank IN ((n+1)/2,(n+2)/2)) AS median,
      max(ms) FILTER (WHERE rank=(95*n+99)/100) AS p95
    FROM samples
  `).bind(from,to).first<{samples:number; median:number|null; p95:number|null}>();
  const repeats = await db.prepare(`
    WITH opponents AS (
      SELECT s.id, s.user_id, s.finished, s.status,
        CASE WHEN s.status='computer' THEN coalesce(
          json_extract(m.snapshot,'$.bots.w.id'), json_extract(m.snapshot,'$.bots.b.id'),
          json_extract(r.state,'$.bots.w.id'), json_extract(r.state,'$.bots.b.id')
        ) END AS bot
      FROM usage_searches s
      LEFT JOIN rooms r ON s.room_id=r.id
      LEFT JOIN match_results m ON m.id=s.room_id||':1'
      WHERE s.status IN ('human','computer') AND s.user_id GLOB 'guest:*'
        AND s.finished >= ? AND s.finished < ?
    ), sequence AS (
      SELECT status, bot,
        lag(bot,1) OVER ordered AS prior, lag(bot,2) OVER ordered AS second,
        lag(bot,3) OVER ordered AS third
      FROM opponents WINDOW ordered AS (PARTITION BY user_id ORDER BY finished,id)
    )
    SELECT count(*) AS matched, count(*) FILTER (WHERE status='computer' AND bot IS NULL) AS unresolved,
      count(*) FILTER (WHERE bot=prior AND bot=second AND bot IS NOT third) AS streaks
    FROM sequence
  `).bind(from,to).first<{matched:number; unresolved:number; streaks:number}>();
  return {wait:wait!, repeats:repeats!};
}

type Task<T> = {status:'running'} | {status:'done'; result:T} | {status:'error'};
export type OfficeRun = {
  period:OfficePeriod;
  from:number;
  started:number;
  finished:number|null;
  trackingSince:number|null;
  horus:Task<Awaited<ReturnType<typeof operations>>>;
  anubis:Task<Awaited<ReturnType<typeof matchmaking>>>;
};

export async function latestOfficeRun(db:Database, now=Date.now()):Promise<OfficeRun|null> {
  const row = await db.prepare('SELECT value FROM platform_settings WHERE key=?').bind(reportKey).first<{value:string}>();
  if (!row) return null;
  const {token:_, ...run} = JSON.parse(row.value) as OfficeRun & {token:string};
  if (run.finished === null && now-run.started >= lease) {
    return {...run, finished:run.started+lease,
      horus:run.horus.status==='running' ? {status:'error'} : run.horus,
      anubis:run.anubis.status==='running' ? {status:'error'} : run.anubis,
    };
  }
  return run;
}

export async function runOffice(db:Database, period:OfficePeriod, reads:Database=db, now=Date.now()):Promise<OfficeRun|null> {
  const run:OfficeRun = {
    period, from:now-(period === '24h' ? day : 7*day), started:now, finished:null,
    trackingSince:null, horus:{status:'running'}, anubis:{status:'running'},
  };
  const token = crypto.randomUUID();
  const claim = await db.prepare(`
    INSERT INTO platform_settings(key,value,updated) VALUES(?,?,?)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated=excluded.updated
    WHERE json_extract(platform_settings.value,'$.finished') IS NOT NULL OR platform_settings.updated <= ?
  `).bind(reportKey,JSON.stringify({...run,token}),now,now-lease).run();
  if (!claim.meta.changes) return null;

  async function complete<T>(agent:'horus'|'anubis', work:Promise<T>):Promise<Task<T>> {
    const result = await work.then<Task<T>,Task<T>>(
      value=>({status:'done',result:value}),
      ()=>({status:'error'}),
    );
    await db.prepare(`UPDATE platform_settings SET value=json_set(value,?,json(?))
      WHERE key=? AND json_extract(value,'$.token')=?`)
      .bind('$.'+agent,JSON.stringify(result),reportKey,token).run();
    return result;
  }

  const [horus, anubis, tracking] = await Promise.all([
    complete('horus',operations(reads,run.from,now)),
    complete('anubis',matchmaking(reads,run.from,now)),
    reads.prepare('SELECT value FROM platform_settings WHERE key=?')
      .bind(usageTrackingKey).first<{value:string}>().catch(()=>null),
  ]);
  run.horus = horus;
  run.anubis = anubis;
  run.trackingSince = Number(tracking?.value)||null;
  run.finished = Date.now();
  const saved = await db.prepare(`UPDATE platform_settings SET value=?,updated=?
    WHERE key=? AND json_extract(value,'$.token')=?`)
    .bind(JSON.stringify(run),run.finished,reportKey,token).run();
  return saved.meta.changes ? run : null;
}
