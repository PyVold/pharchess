import type {Database} from './community';
export function activeRestriction(until:number,now=Date.now()){return until===-1||until>now}
export async function accessRestriction(db:Database,userId:string|undefined,scope:'play'|'chat',global=true){
 if(global){const setting=await db.prepare('SELECT value FROM platform_settings WHERE key=?').bind(scope==='play'?'new_games_enabled':'chat_enabled').first<{value:string}>();if(setting?.value==='false')return scope==='play'?'إنشاء مباريات جديدة متوقف مؤقتا':'الدردشة متوقفة مؤقتا'}
 if(userId){const row=await db.prepare('SELECT play_until,chat_until FROM admin_controls WHERE user_id=?').bind(userId).first<{play_until:number;chat_until:number}>();if(row&&activeRestriction(scope==='play'?row.play_until:row.chat_until))return scope==='play'?'حسابك موقوف مؤقتا عن دخول مباريات جديدة':'الدردشة مقيدة على حسابك'}return null;
}
export const activityDay=(now=Date.now())=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Brussels',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
export async function recordActivity(db:Database,userId:string,now=Date.now()){
 const day=activityDay(now);await db.batch([db.prepare('UPDATE social_profiles SET seen=? WHERE user_id=? AND seen<?').bind(now,userId,now-45000),db.prepare('INSERT INTO player_daily_activity(id,user_id,day,seen) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET seen=excluded.seen WHERE player_daily_activity.seen<?').bind(userId+':'+day,userId,day,now,now-45000)]);
}
export function csvFile(rows:unknown[][]){return '\uFEFF'+rows.map(r=>r.map(value=>'"'+String(value??'').replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n')}
