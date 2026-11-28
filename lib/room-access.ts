import {hash,type Room,type RoomLock} from './game';
import type {Database} from './community';
import {canArbitrate,type Tournament} from './tournament-engine';
type Viewer={userId:string;email:string;provider?:string}|null;
const bytes=(s:string)=>new TextEncoder().encode(s);
const hex=(a:ArrayBuffer)=>Array.from(new Uint8Array(a),v=>v.toString(16).padStart(2,'0')).join('');
export function equal(a:string,b:string){let n=a.length^b.length;for(let i=0;i<Math.max(a.length,b.length);i++)n|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return n===0}
async function digest(password:string,salt:string){const key=await crypto.subtle.importKey('raw',bytes(password),'PBKDF2',false,['deriveBits']);return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:bytes(salt),iterations:100000},key,256))}
export async function makeLock(value:unknown):Promise<RoomLock|undefined>{if(value===undefined||value==='')return;if(typeof value!=='string'||value.length<6||value.length>128)throw Error('كلمة السر من ٦ لـ١٢٨ حرف');const salt=crypto.randomUUID();return {salt,digest:await digest(value,salt)}}
export async function checkPassword(lock:RoomLock,value:unknown){return typeof value==='string'&&value.length<=128&&equal(await digest(value,lock.salt),lock.digest)}
async function sign(key:string,value:string){const k=await crypto.subtle.importKey('raw',bytes(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);return hex(await crypto.subtle.sign('HMAC',k,bytes(value)))}
const guestCookie='__Host-pharchess-guest';
export function guestToken(request:Request){
 const value=(request.headers.get('Cookie')||'').split(';').map(cookie=>cookie.trim()).find(cookie=>cookie.startsWith(guestCookie+'='))?.slice(guestCookie.length+1);
 return value&&/^[a-f0-9]{64}$/.test(value)?value:null;
}
export async function guestPlayerId(token:string){return 'guest:'+await hash(token)}
export function newGuestToken(){return hex(crypto.getRandomValues(new Uint8Array(32)).buffer)}
export function guestSessionCookie(token:string){return guestCookie+'='+token+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=604800'}
export async function grantCookie(scope:string,key:string){const expiry=Date.now()+86400000,value=scope+':'+expiry;return 'pharaoh-access-'+scope+'='+expiry+'.'+await sign(key,value)+'; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=86400'}
export async function hasGrant(request:Request,scope:string,key:string){const cookie=(request.headers.get('Cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith('pharaoh-access-'+scope+'='))?.split('=').slice(1).join('=')||'';const [expiry,signature]=cookie.split('.');return /^\d{13}$/.test(expiry||'')&&Number(expiry)>Date.now()&&Number(expiry)<=Date.now()+86400000&&equal(signature||'',await sign(key,scope+':'+expiry))}
export async function roomAccess(db:Database,room:Room,request:Request,viewer:Viewer,adminEmail?:string):Promise<boolean>{
 if(viewer&&await db.prepare('SELECT 1 FROM player_rooms WHERE room_id=? AND user_id=?').bind(room.id,viewer.userId).first())return true;
 const token=request.headers.get('Authorization')?.replace(/^Bearer /,'');if(token&&token.length<=160){const h=await hash(token);if(equal(h,room.secrets.w)||!!room.secrets.b&&equal(h,room.secrets.b))return true}
 if(viewer&&!room.tournamentId&&await db.prepare("SELECT 1 FROM invitations WHERE room_id=? AND recipient=? AND status='pending' AND created>? AND NOT EXISTS(SELECT 1 FROM blocks WHERE (owner=sender AND target=recipient) OR (owner=recipient AND target=sender))").bind(room.id,viewer.userId,Date.now()-900000).first())return true;
 if(room.lock&&!await hasGrant(request,room.id,room.lock.digest))return false;
 if(room.tournamentId){const row=await db.prepare('SELECT state FROM tournaments WHERE id=?').bind(room.tournamentId).first<{state:string}>();if(!row)return false;const t:Tournament=JSON.parse(row.state);if(t.visibility==='private'||t.status==='draft'){const root=!!viewer&&viewer.provider==='chatgpt'&&!!adminEmail&&viewer.email.toLowerCase()===adminEmail.toLowerCase();if(root||canArbitrate(t,viewer?.userId)||t.entries.some(e=>e.uid===viewer?.userId))return true;return t.status!=='draft'&&await hasGrant(request,t.id,t.code)}}
 return true;
}
