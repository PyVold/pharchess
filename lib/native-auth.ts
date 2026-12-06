import type {Database} from './community';
import type {PlayerUser} from '../app/player-auth';
export const nativeSessionHeader='X-PharChess-Session';
export const nativeTokenPattern=/^[a-f0-9]{64}$/;
export const nativeStatePattern=/^[a-f0-9]{32}$/;
export async function nativeDigest(value:string){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));return Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('')}
export function nativeRandom(){return crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-','')}
type NativeGrant={user:PlayerUser;expires:number;challenge?:string};
async function readGrant(db:Database,key:string):Promise<NativeGrant|null>{
 const row=await db.prepare('SELECT value FROM platform_settings WHERE key=?').bind(key).first<{value:string}>();
 if(!row)return null;
 const value=JSON.parse(row.value) as NativeGrant;
 if(value.expires<=Date.now())return null;
 if(!value.user||typeof value.user.userId!=='string'||typeof value.user.email!=='string'||!['google','chatgpt','email'].includes(value.user.provider))return null;
 return value;
}
export async function nativePlayer(db:Database,token:string){
 if(!nativeTokenPattern.test(token))return null;
 const grant=await readGrant(db,'native-session:'+await nativeDigest(token));
 return grant?.user||null;
}
export async function createNativeCode(db:Database,user:PlayerUser,challenge:string){
 if(!nativeTokenPattern.test(challenge))throw Error('Invalid challenge');
 const code=nativeRandom(),now=Date.now();
 // Store only digests of credentials. Codes are short-lived and single use.
 await db.batch([
 db.prepare("DELETE FROM platform_settings WHERE (key LIKE 'native-session:%' OR key LIKE 'native-code:%') AND CAST(json_extract(value,'$.expires') AS INTEGER)<?").bind(now),
 db.prepare('INSERT INTO platform_settings(key,value,updated) VALUES(?,?,?)').bind('native-code:'+await nativeDigest(code),JSON.stringify({user,challenge,expires:now+120000}),now)]);
 return code;
}
export async function exchangeNativeCode(db:Database,code:string,verifier:string){
 if(!nativeTokenPattern.test(code)||!nativeTokenPattern.test(verifier))return null;
 const key='native-code:'+await nativeDigest(code),grant=await readGrant(db,key);
 if(!grant||grant.challenge!==await nativeDigest(verifier))return null;
 const token=nativeRandom(),now=Date.now(),expires=now+7*86400000,sessionKey='native-session:'+await nativeDigest(token);
 // Inserting the session and consuming its code are atomic, including concurrent retries.
 const rows=await db.batch([
 db.prepare('INSERT INTO platform_settings(key,value,updated) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM platform_settings WHERE key=? AND CAST(json_extract(value,\'$.expires\') AS INTEGER)>?)').bind(sessionKey,JSON.stringify({user:grant.user,expires}),now,key,now),
 db.prepare('DELETE FROM platform_settings WHERE key=? AND EXISTS(SELECT 1 FROM platform_settings WHERE key=?)').bind(key,sessionKey)]);
 return rows[0].meta.changes?{token,expires}:null;
}
export async function revokeNativeSession(db:Database,token:string){if(nativeTokenPattern.test(token))await db.prepare('DELETE FROM platform_settings WHERE key=?').bind('native-session:'+await nativeDigest(token)).run()}
