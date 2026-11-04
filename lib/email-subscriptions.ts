import type {Database} from './community';
export async function ensureDefaultEmailSubscription(db:Database,user:{userId:string;email:string;fullName?:string|null;displayName?:string|null}){
 const email=user.email.trim().toLowerCase();if(email.length>254||!/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(email))return;
 const token=crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-',''),now=Date.now();
 // Defaults apply only to a newly seen verified address. Existing preferences and all suppressions survive repeat logins.
 await db.prepare(`INSERT INTO email_contacts(user_id,email,name,news,tournaments,matches,token,updated)
 SELECT ?,?,?,CASE WHEN EXISTS(SELECT 1 FROM email_suppressions WHERE email=?) THEN 0 ELSE 1 END,CASE WHEN EXISTS(SELECT 1 FROM email_suppressions WHERE email=?) THEN 0 ELSE 1 END,CASE WHEN EXISTS(SELECT 1 FROM email_suppressions WHERE email=?) THEN 0 ELSE 1 END,?,?
 ON CONFLICT(user_id) DO UPDATE SET email=excluded.email,name=excluded.name,news=excluded.news,tournaments=excluded.tournaments,matches=excluded.matches,token=excluded.token,updated=excluded.updated WHERE email_contacts.email<>excluded.email`).bind(user.userId,email,(user.fullName||user.displayName||'Player').slice(0,80),email,email,email,token,now).run();
}
