import {boardPalette,type BoardTheme} from './preferences';
import type {Database} from './community';
import {hash,state,type Room} from './game';
import {spectatorState} from './spectator';
import type {Tournament} from './tournament-engine';
import {standings} from './tournament-engine';

export type BroadcastEnv={LIVEKIT_URL?:string;LIVEKIT_API_KEY?:string;LIVEKIT_API_SECRET?:string;BROADCAST_SIGNING_SECRET?:string;TOURNAMENT_CRON_SECRET?:string;SITE_ADMIN_EMAIL?:string};
export type BroadcastSession={id:string;owner:string;ownerRoot:boolean;ownerEmailHash:string;kind:'room'|'tournament';source:string;sourceRound?:number;sourceSeries?:number;title:string;pieceStyle:'ramesside'|'amarna'|'theban'|'classic'|'egyptian'|'sculpted'|'engraved';boardTheme?:BoardTheme;flipped:boolean;boards:1|4;created:number;updated:number;expires:number;status:'ready'|'starting'|'live'|'stopping'|'stopped'|'failed';started?:number;egressId?:string;destinations:string[]};
export const broadcastKey=(id:string)=>'broadcast:session:'+id;
export const terminal=(s:BroadcastSession)=>s.status==='stopped'||s.status==='failed';
export const broadcastConfigured=(env:BroadcastEnv)=>!!env.LIVEKIT_URL&&!!env.LIVEKIT_API_KEY&&!!env.LIVEKIT_API_SECRET;
export function broadcastStaff(access:{owner:boolean;role:string}|null){return !!access&&(access.owner||['admin','moderator'].includes(access.role))}
export async function readBroadcast(db:Database,id:string){if(!/^[a-f0-9]{24}$/.test(id))return null;const r=await db.prepare('SELECT value FROM platform_settings WHERE key=?').bind(broadcastKey(id)).first<{value:string}>();return r?JSON.parse(r.value) as BroadcastSession:null}
export async function saveBroadcast(db:Database,previous:BroadcastSession,next:BroadcastSession){return (await db.prepare('UPDATE platform_settings SET value=?,updated=? WHERE key=? AND value=?').bind(JSON.stringify(next),next.updated,broadcastKey(next.id),JSON.stringify(previous)).run()).meta.changes>0}
export async function broadcastOwnerValid(db:Database,s:BroadcastSession,env:BroadcastEnv){if(s.ownerRoot)return !!env.SITE_ADMIN_EMAIL&&await hash(env.SITE_ADMIN_EMAIL.toLowerCase())===s.ownerEmailHash;const row=await db.prepare('SELECT role FROM admin_members WHERE user_id=?').bind(s.owner).first<{role:string}>();return !!row&&['admin','moderator'].includes(row.role)}
const b64=(bytes:Uint8Array)=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const encoded=(s:string)=>b64(new TextEncoder().encode(s));
async function signature(secret:string,value:string){const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);return b64(new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(value))))}
function signingSecret(env:BroadcastEnv){return env.BROADCAST_SIGNING_SECRET||env.TOURNAMENT_CRON_SECRET||env.LIVEKIT_API_SECRET||''}
export async function broadcastToken(s:BroadcastSession,env:BroadcastEnv){const secret=signingSecret(env);if(!secret)throw Error('BROADCAST_SIGNING_REQUIRED');const value=s.id+'.'+s.expires;return value+'.'+await signature(secret,'broadcast-source:'+value)}
export async function verifyBroadcastToken(s:BroadcastSession,token:string,env:BroadcastEnv,now=Date.now()){
 if(token.length>160||terminal(s)||s.expires<=now||!signingSecret(env))return false;
 return await hash(token)===await hash(await broadcastToken(s,env));
}
export async function sourceUrl(origin:string,s:BroadcastSession,env:BroadcastEnv){return origin+'/broadcast?session='+s.id+'#token='+await broadcastToken(s,env)}
export function publicBroadcastRoom(room:Room){return room.visibility==='public'&&!room.lock&&!!room.secrets.w&&!!room.secrets.b}
/** A staff player may broadcast their own game without making every private room discoverable. */
export async function broadcastRoomAllowed(db:Database,room:Room,owner:string){
 if(!room.secrets.w||!room.secrets.b)return false;
 const mine=!!await db.prepare('SELECT 1 FROM player_rooms WHERE room_id=? AND user_id=? LIMIT 1').bind(room.id,owner).first();
 if(!mine&&!publicBroadcastRoom(room))return false;
 if(room.tournamentId){const r=await db.prepare('SELECT state FROM tournaments WHERE id=?').bind(room.tournamentId).first<{state:string}>();if(!r)return false;const t:Tournament=JSON.parse(r.state);if(t.status==='draft'||t.visibility!=='public'&&!mine)return false}
 return true;
}
export async function broadcastFrame(db:Database,s:BroadcastSession,now=Date.now()){
 const rooms:Room[]=[];let ranks:{name:string;points:number;rank:number}[]=[],finished=false;
 if(s.kind==='tournament'){
  const row=await db.prepare('SELECT state FROM tournaments WHERE id=?').bind(s.source).first<{state:string}>();if(!row)throw Error('SOURCE_UNAVAILABLE');const t:Tournament=JSON.parse(row.state);
  if(t.visibility!=='public'||t.status==='draft')throw Error('SOURCE_UNAVAILABLE');
  const delay=(t.settings?.spectatorDelay||0)*1000;finished=['finished','cancelled'].includes(t.status)&&now>=(t.finishedAt||t.updated||now)+delay+60000;ranks=standings({...t,fixtures:t.fixtures.map(f=>f.finished>now-delay?{...f,score:null}:f)}).slice(0,6).map(p=>({name:p.name,points:p.points,rank:p.rank}));
  const fixtures=t.fixtures.filter(f=>f.room).sort((a,b)=>Number(a.score!==null)-Number(b.score!==null)||b.round-a.round).slice(0,s.boards);
  for(const f of fixtures){const r=await db.prepare('SELECT state FROM rooms WHERE id=?').bind(f.room).first<{state:string}>();if(r){const room:Room=JSON.parse(r.state);if(publicBroadcastRoom(room))rooms.push(room)}}
 }else{const r=await db.prepare('SELECT state FROM rooms WHERE id=?').bind(s.source).first<{state:string}>();if(!r)throw Error('SOURCE_UNAVAILABLE');const room:Room=JSON.parse(r.state);if(!await broadcastRoomAllowed(db,room,s.owner))throw Error('SOURCE_UNAVAILABLE');if((room.series?.epoch||1)!==(s.sourceSeries||1)){finished=true}else{rooms.push(room);finished=!!spectatorState(room,0,now).result}}
 // Leave time for the final scene, then stop the provider from the backend.
 if(s.kind==='room'&&finished&&rooms.length){const room=rooms[0];const present=await db.prepare('SELECT 1 FROM room_presence WHERE room_id=? AND round=? AND seen>? LIMIT 1').bind(room.id,room.round||1,now-60000).first();finished=now>=room.updated+(room.spectatorDelayMs||0)+15000&&(!!room.series?.closed||!present&&now>=room.updated+(room.spectatorDelayMs||0)+120000)}
 return {id:s.id,title:s.title,pieceStyle:s.pieceStyle,boardTheme:boardPalette(s.boardTheme).id,flipped:s.flipped,boards:s.boards,games:rooms.map(r=>({...spectatorState(r,0,now),cinematicInitialMs:r.clock?.initialMs||0,legal:[],draw:null,rematch:[]})),ranks,finished,serverNow:now};
}
export function broadcastDestinations(input:unknown){
 if(!Array.isArray(input)||!input.length||input.length>2)throw Error('INVALID_DESTINATION');const seen=new Set<string>();
 return input.map(item=>{if(!item||!['youtube','facebook'].includes(item.platform)||seen.has(item.platform)||typeof item.key!=='string')throw Error('INVALID_DESTINATION');seen.add(item.platform);const key=item.key.trim();if(key.length<8||key.length>1024||!/^[A-Za-z0-9_?=&%./-]+$/.test(key))throw Error('INVALID_DESTINATION');return {platform:String(item.platform),url:(item.platform==='youtube'?'rtmps://a.rtmps.youtube.com:443/live2/':'rtmps://live-api-s.facebook.com:443/rtmp/')+key}});
}
export type EgressInfo={egress_id:string;status:number|string;request?:{web?:{url?:string}};egress?:{web?:{url?:string}};web?:{url?:string}};
export function egressState(info:EgressInfo):BroadcastSession['status']{const v=String(info.status);return ['1','EGRESS_ACTIVE'].includes(v)?'live':['2','EGRESS_ENDING'].includes(v)?'stopping':['3','EGRESS_COMPLETE'].includes(v)?'stopped':['4','5','6','EGRESS_FAILED','EGRESS_ABORTED','EGRESS_LIMIT_REACHED'].includes(v)?'failed':'starting'}
export async function egressCall<T>(env:BroadcastEnv,method:'StartEgress'|'StopEgress'|'ListEgress',body:unknown):Promise<T>{
 if(!broadcastConfigured(env))throw Error('BROADCAST_NOT_CONFIGURED');const host=new URL(env.LIVEKIT_URL!.replace(/^wss:/,'https:'));if(host.protocol!=='https:'||host.username||host.password||host.search||host.hash)throw Error('BROADCAST_NOT_CONFIGURED');
 const now=Math.floor(Date.now()/1000),head=encoded(JSON.stringify({alg:'HS256',typ:'JWT'})),claims=encoded(JSON.stringify({iss:env.LIVEKIT_API_KEY,sub:'pharchess-broadcast',nbf:now-5,exp:now+120,video:{roomRecord:true}})),token=head+'.'+claims+'.'+await signature(env.LIVEKIT_API_SECRET!,head+'.'+claims);
 const r=await fetch(host.origin+'/twirp/livekit.Egress/'+method,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(12000),redirect:'manual'});
 if(!r.ok){console.error(JSON.stringify({event:'broadcast_provider_rejected',method,status:r.status}));throw Error('BROADCAST_PROVIDER_REJECTED')}return await r.json() as T;
}
export async function releaseBroadcast(db:Database,id:string){await db.prepare("UPDATE platform_settings SET value='',updated=? WHERE key='broadcast:live' AND value=?").bind(Date.now(),id).run()}
export async function stopBroadcast(db:Database,s:BroadcastSession,env:BroadcastEnv){
 if(terminal(s)){await releaseBroadcast(db,s.id);return s}
 const stopping={...s,status:'stopping' as const,updated:Date.now()};if(!await saveBroadcast(db,s,stopping))return await readBroadcast(db,s.id)||s;
 if(stopping.egressId){const info=await egressCall<EgressInfo>(env,'StopEgress',{egress_id:stopping.egressId});const next={...stopping,status:egressState(info),updated:Date.now()};await saveBroadcast(db,stopping,next);if(terminal(next))await releaseBroadcast(db,s.id);return next}
 if(s.status==='ready'){const next={...stopping,status:'stopped' as const};await saveBroadcast(db,stopping,next);return next}
 // An uncertain start keeps its lock until scheduled reconciliation finds it.
 return stopping;
}

/** Reconcile timed-out starts and stop expired/revoked broadcasts without relying on an open tab. */
export async function maintainBroadcasts(db:Database,env:BroadcastEnv,now=Date.now()){
 const rows=await db.prepare("SELECT value FROM platform_settings WHERE key LIKE 'broadcast:session:%' ORDER BY CASE WHEN json_extract(value,'$.status') IN ('starting','live','stopping') THEN 0 ELSE 1 END,updated LIMIT 100").all<{value:string}>();
 const sessions=rows.results.map(r=>JSON.parse(r.value) as BroadcastSession);let infos:EgressInfo[]=[],listingFailed=false;
 if(broadcastConfigured(env)&&sessions.some(s=>!!s.started)){
  try{let page:unknown;for(let n=0;n<5;n++){const result=await egressCall<{items:EgressInfo[];next_page_token?:unknown}>(env,'ListEgress',{active:true,...(page?{page_token:page}:{})});infos.push(...(result.items||[]));page=result.next_page_token;if(!page)break;if(n===4)throw Error('Broadcast provider pagination pending')}
  for(const s of sessions.filter(s=>s.egressId&&!infos.some(i=>i.egress_id===s.egressId)&&!terminal(s))){const result=await egressCall<{items:EgressInfo[]}>(env,'ListEgress',{egress_id:s.egressId});infos.push(...(result.items||[]))}
  }catch(error){listingFailed=true;console.error(JSON.stringify({event:'broadcast_provider_listing_failed',reason:error instanceof Error?error.message.slice(0,180):'unknown'}))}
 }
 let failed=listingFailed;
 for(let s of sessions){try{
  const info=infos.find(i=>{if(i.egress_id===s.egressId)return true;try{const u=new URL(i.egress?.web?.url||i.request?.web?.url||i.web?.url||'');return u.pathname==='/broadcast'&&u.searchParams.get('session')===s.id}catch{return false}});
  if(terminal(s)){if(info&&!['stopped','failed'].includes(egressState(info)))await egressCall(env,'StopEgress',{egress_id:info.egress_id});await releaseBroadcast(db,s.id);if(now-s.updated>86400000&&(!info||['stopped','failed'].includes(egressState(info))))await db.prepare('DELETE FROM platform_settings WHERE key=? AND value=?').bind(broadcastKey(s.id),JSON.stringify(s)).run();continue}
  if(info){const next={...s,egressId:info.egress_id,status:s.status==='stopping'&&!['stopped','failed'].includes(egressState(info))?'stopping' as const:egressState(info),updated:now};if(await saveBroadcast(db,s,next))s=next;else continue;if(terminal(s)){await releaseBroadcast(db,s.id);continue}}
  if(!listingFailed&&['starting','live','stopping'].includes(s.status)&&!info&&now-(s.started||s.created)>120000){const next={...s,status:'failed' as const,updated:now};if(await saveBroadcast(db,s,next))await releaseBroadcast(db,s.id);continue}
  const valid=await broadcastOwnerValid(db,s,env);let finished=false;try{finished=(await broadcastFrame(db,s,now)).finished}catch{finished=true}
  if(s.status==='stopping'||now>=s.expires||!valid||finished){await stopBroadcast(db,s,env);continue}

 }catch{failed=true;console.error(JSON.stringify({event:'broadcast_cleanup_failed',broadcast:s.id}))}}
 if(failed)throw Error('Broadcast cleanup pending');
}
