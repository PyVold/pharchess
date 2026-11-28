import type {D1DatabaseSession} from '@cloudflare/workers-types';
export type Database=Pick<D1DatabaseSession,'prepare'|'batch'>;
export async function ensureProfile(db:Database,userId:string,displayName:string){
 type Profile={public_id:string;friend_code:string;avatar:string;bio:string;display_name:string};
 const profile=db.prepare('SELECT s.public_id,s.friend_code,s.avatar,s.bio,p.display_name FROM social_profiles s JOIN player_profiles p ON p.user_id=s.user_id WHERE s.user_id=?').bind(userId);
 const existing=await profile.first<Profile>();
 if(existing?.friend_code)return existing;
 await db.batch([
 db.prepare('INSERT OR IGNORE INTO player_profiles(user_id,display_name,created) VALUES(?,?,?)').bind(userId,displayName.slice(0,24)||'Player',Date.now()),
 db.prepare('INSERT OR IGNORE INTO social_profiles(user_id,public_id,seen) VALUES(?,?,?)').bind(userId,crypto.randomUUID(),Date.now())]);
 for(let attempt=0;attempt<12;attempt++){const current=await db.prepare('SELECT friend_code FROM social_profiles WHERE user_id=?').bind(userId).first<{friend_code:string|null}>();if(current?.friend_code)break;const bytes=crypto.getRandomValues(new Uint8Array(6)),alphabet='23456789ABCDEFGHJKLMNPQRSTUVWXYZ',code=Array.from(bytes,b=>alphabet[b%alphabet.length]).join('');await db.prepare('UPDATE OR IGNORE social_profiles SET friend_code=? WHERE user_id=? AND friend_code IS NULL').bind(code,userId).run()}
 return profile.first<Profile>();
}
export async function limited(db:Database,key:string,max:number,period=60000){
 const now=Date.now(),window=Math.floor(now/period);
 const row=await db.prepare('INSERT INTO request_limits(id,window,count) VALUES(?,?,1) ON CONFLICT(id) DO UPDATE SET window=excluded.window,count=CASE WHEN request_limits.window=excluded.window THEN request_limits.count+1 ELSE 1 END RETURNING count').bind(key,window).first<{count:number}>();
 return !row||row.count>max;
}
export async function blocked(db:Database,a:string,b:string){return !!await db.prepare('SELECT 1 FROM blocks WHERE (owner=? AND target=?) OR (owner=? AND target=?) LIMIT 1').bind(a,b,b,a).first()}
export async function pairEligible(db:Database,a:string,b:string){const r=await db.prepare('SELECT COUNT(*) n FROM match_results WHERE finished>? AND category IS NOT NULL AND ((white_user_id=? AND black_user_id=?) OR (white_user_id=? AND black_user_id=?))').bind(Date.now()-86400000,a,b,b,a).first<{n:number}>();return (r?.n||0)<6}
export const response=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export async function payload(request:Request){if(request.headers.get('Origin')!==new URL(request.url).origin)throw Error('طلب غير مسموح');const raw=await request.text();if(raw.length>4096)throw Error('الطلب كبير');return JSON.parse(raw)}
