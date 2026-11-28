import type {Database} from './community';
import {reviewDay} from './game-review';
export const usageTrackingKey='usage_tracking_started';
export const usageKinds=['live_view','historic_view','custom_open','custom_start'] as const;
export type UsageKind=typeof usageKinds[number];
export const searchIdentity=(uid:string,started:number)=>uid+':'+started;
export function searchStarted(db:Database,uid:string,now:number){return db.prepare("INSERT OR IGNORE INTO usage_searches(id,user_id,day,started,seconds,increment) SELECT user_id||':'||created,user_id,?,created,seconds,increment FROM matchmaking WHERE user_id=? AND created=? AND room_id IS NULL").bind(reviewDay(now),uid,now)}
export function searchMatched(db:Database,room:string,kind:'human'|'computer',now:number){return db.prepare("UPDATE usage_searches SET status=?,room_id=?,finished=? WHERE status='waiting' AND EXISTS(SELECT 1 FROM matchmaking q WHERE q.user_id=usage_searches.user_id AND q.created=usage_searches.started AND q.room_id=?)").bind(kind,room,now,room)}
export function searchClosed(db:Database,uid:string,status:'cancelled'|'expired',now:number){return db.prepare("UPDATE usage_searches SET status=?,finished=? WHERE user_id=? AND status='waiting' AND EXISTS(SELECT 1 FROM matchmaking q WHERE q.user_id=usage_searches.user_id AND q.created=usage_searches.started AND q.room_id IS NULL)").bind(status,now,uid)}
export function searchCleanup(db:Database,now:number){return db.prepare("UPDATE usage_searches SET status=CASE WHEN started<=? THEN 'expired' ELSE 'abandoned' END,finished=? WHERE status='waiting' AND (started<=? OR NOT EXISTS(SELECT 1 FROM matchmaking q WHERE q.user_id=usage_searches.user_id AND q.created=usage_searches.started AND q.seen>?))").bind(now-120000,now,now-120000,now-15000)}
export async function markUsageStarted(db:Database,now=Date.now()){await db.prepare('INSERT OR IGNORE INTO platform_settings(key,value,updated) VALUES(?,?,?)').bind(usageTrackingKey,String(now),now).run()}
export async function usageDigest(value:string){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('')}
export async function recordUsage(db:Database,data:{kind:UsageKind;target:string;mode?:string;uid:string|null;visitor:string;session?:string},now=Date.now()){
 const day=reviewDay(now),id=await usageDigest([data.visitor,day,data.kind,data.target,data.kind==='custom_start'?data.session||'':''].join('|'));
 const written=await db.prepare('INSERT OR IGNORE INTO usage_events(id,kind,target,mode,user_id,visitor,day,created) VALUES(?,?,?,?,?,?,?,?)').bind(id,data.kind,data.target,data.mode||'',data.uid,data.visitor,day,now).run();return !!written.meta.changes;
}
export function usageRange(from:string,to:string,now=Date.now()){
 const valid=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T12:00:00Z'))&&new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s;
 if(!valid(from)||!valid(to)||from>to||to>reviewDay(now)||Date.parse(to)-Date.parse(from)>91*86400000)throw Error('اختار فترة صحيحة لا تتجاوز ٩٢ يوم');
 return {from,to};
}
// Missing queue rows and closed tabs remain visible as unsuccessful attempts before maintenance runs.
const searches=`SELECT s.*,CASE WHEN s.status<>'waiting' THEN s.status WHEN s.started<=? THEN 'expired' WHEN NOT EXISTS(SELECT 1 FROM matchmaking q WHERE q.user_id=s.user_id AND q.created=s.started AND q.room_id IS NULL AND q.seen>?) THEN 'abandoned' ELSE 'waiting' END outcome FROM usage_searches s WHERE s.day BETWEEN ? AND ?`;
export async function usageReport(db:Database,from:string,to:string,page=1,query='',now=Date.now()){
 usageRange(from,to,now);page=Math.max(1,Math.min(10000,Math.floor(page)||1));const limit=25,offset=(page-1)*limit;
 const searchArgs=[now-120000,now-15000,from,to],params=[from,to];
 const contributions=`SELECT user_id,day,kind,1 n FROM usage_events WHERE day BETWEEN ? AND ? AND kind IN ('live_view','historic_view','custom_open','custom_start') UNION ALL SELECT user_id,day,'analysis',1 FROM game_reviews WHERE day BETWEEN ? AND ? AND result IS NOT NULL UNION ALL SELECT user_id,day,'search_'||outcome,1 FROM (${searches})`;
 const metrics=`SUM(CASE WHEN kind='analysis' THEN n ELSE 0 END) analyses,SUM(CASE WHEN kind='live_view' THEN n ELSE 0 END) liveViews,SUM(CASE WHEN kind='historic_view' THEN n ELSE 0 END) historicViews,SUM(CASE WHEN kind='custom_open' THEN n ELSE 0 END) customUsers,SUM(CASE WHEN kind='custom_start' THEN n ELSE 0 END) customStarts,SUM(CASE WHEN kind LIKE 'search_%' THEN n ELSE 0 END) searches,SUM(CASE WHEN kind='search_human' THEN n ELSE 0 END) human,SUM(CASE WHEN kind='search_computer' THEN n ELSE 0 END) computer,SUM(CASE WHEN kind='search_cancelled' THEN n ELSE 0 END) cancelled,SUM(CASE WHEN kind='search_expired' THEN n ELSE 0 END) expired,SUM(CASE WHEN kind='search_abandoned' THEN n ELSE 0 END) abandoned,SUM(CASE WHEN kind='search_waiting' THEN n ELSE 0 END) waiting`;
 const args=[...params,...params,...searchArgs],like='%'+query.slice(0,80).replace(/[\\%_]/g,'\\$&')+'%';
 const people=`SELECT c.user_id,COALESCE(p.display_name,'لاعب محذوف') name,COALESCE(s.public_id,'') pid,COALESCE(s.friend_code,'') code,${metrics} FROM (${contributions}) c LEFT JOIN player_profiles p ON p.user_id=c.user_id LEFT JOIN social_profiles s ON s.user_id=c.user_id WHERE c.user_id IS NOT NULL AND (COALESCE(p.display_name,'') LIKE ? ESCAPE '\\' OR COALESCE(s.friend_code,'') LIKE ? ESCAPE '\\') GROUP BY c.user_id`;
 const results=await db.batch([
 db.prepare(`SELECT ${metrics} FROM (${contributions})`).bind(...args),
 db.prepare(`SELECT day,${metrics} FROM (${contributions}) GROUP BY day ORDER BY day DESC`).bind(...args),
 db.prepare(`SELECT name,pid,code,analyses,liveViews,historicViews,customUsers,customStarts,searches,human,computer,cancelled,expired,abandoned,waiting FROM (${people}) ORDER BY analyses DESC,searches DESC,customStarts DESC,name LIMIT ? OFFSET ?`).bind(...args,like,like,limit,offset),
 db.prepare(`SELECT COUNT(*) total FROM (${people})`).bind(...args,like,like),
 db.prepare('SELECT kind,target,COUNT(*) views,COUNT(DISTINCT visitor) viewers FROM usage_events WHERE day BETWEEN ? AND ? AND kind IN (\'live_view\',\'historic_view\') GROUP BY kind,target ORDER BY views DESC,target LIMIT 100').bind(...params),
 db.prepare("SELECT mode,COUNT(*) starts,COUNT(DISTINCT visitor) players FROM usage_events WHERE day BETWEEN ? AND ? AND kind='custom_start' GROUP BY mode").bind(...params),
 db.prepare("SELECT COUNT(*) completed,COUNT(DISTINCT user_id) players,SUM(CASE WHEN source='daily' THEN 1 ELSE 0 END) daily,SUM(CASE WHEN source LIKE 'grant:%' THEN 1 ELSE 0 END) bonus,SUM(CASE WHEN source='unlimited' THEN 1 ELSE 0 END) unlimited FROM game_reviews WHERE day BETWEEN ? AND ? AND result IS NOT NULL").bind(...params),
 db.prepare('SELECT COUNT(DISTINCT visitor) viewers,SUM(CASE WHEN user_id IS NULL THEN 1 ELSE 0 END) guestViews FROM usage_events WHERE day BETWEEN ? AND ? AND kind IN (\'live_view\',\'historic_view\')').bind(...params),
 db.prepare('SELECT value FROM platform_settings WHERE key=?').bind(usageTrackingKey),
 db.prepare('SELECT COUNT(DISTINCT visitor) players FROM usage_events WHERE day BETWEEN ? AND ? AND kind=\'custom_open\'').bind(...params),
 db.prepare(`SELECT day,outcome,seconds,increment,started,finished,room_id room,COALESCE(p.display_name,'لاعب محذوف') name,COALESCE(sp.public_id,'') pid FROM (${searches}) s LEFT JOIN player_profiles p ON p.user_id=s.user_id LEFT JOIN social_profiles sp ON sp.user_id=s.user_id ORDER BY started DESC LIMIT 100`).bind(...searchArgs),
 ]);
 const rows=(i:number)=>results[i].results as Record<string,unknown>[];
 return {from,to,timezone:'Europe/Brussels',trackingSince:Number(rows(8)[0]?.value)||null,totals:rows(0)[0]||{},daily:rows(1),players:rows(2),playerTotal:Number(rows(3)[0]?.total)||0,page,limit,views:rows(4),custom:rows(5),analysis:rows(6)[0]||{},audience:rows(7)[0]||{},customUnique:Number(rows(9)[0]?.players)||0,searches:rows(10)};
}
