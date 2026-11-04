import {boardPalette} from '../../../lib/preferences';
import {env} from 'cloudflare:workers';
import {getAdminAccess} from '../../../lib/admin-access';
import {response,payload,limited} from '../../../lib/community';
import {hash,type Room} from '../../../lib/game';
import {auditStatement} from '../../../lib/admin-console';
import {broadcastRoomAllowed,broadcastStaff,broadcastConfigured,broadcastOwnerValid,broadcastFrame,broadcastKey,broadcastDestinations,readBroadcast,saveBroadcast,sourceUrl,verifyBroadcastToken,egressCall,egressState,stopBroadcast,releaseBroadcast,terminal,type BroadcastSession,type BroadcastEnv,type EgressInfo} from '../../../lib/broadcast';
export const dynamic='force-dynamic';
const settings=()=>env as unknown as BroadcastEnv;
const publicSession=(s:BroadcastSession)=>({id:s.id,title:s.title,kind:s.kind,source:s.source,pieceStyle:s.pieceStyle,boardTheme:boardPalette(s.boardTheme).id,flipped:s.flipped,boards:s.boards,status:s.status,expires:s.expires,destinations:s.destinations});
const error=(code:string,status=400)=>response({error:code},status);
export async function GET(request:Request){try{
 const db=env.DB!.withSession('first-primary'),url=new URL(request.url),id=url.searchParams.get('session');
 const access=await getAdminAccess();
 if(id){const s=await readBroadcast(db,id);if(!s)return error('BROADCAST_MISSING',404);const token=request.headers.get('Authorization')?.replace(/^Bearer /,'')||'';
  if(!(broadcastStaff(access)&&s.owner===access!.user.userId)&&!await verifyBroadcastToken(s,token,settings()))return error('BROADCAST_FORBIDDEN',403);
  if(terminal(s)||s.status==='stopping'||s.expires<=Date.now()||!await broadcastOwnerValid(db,s,settings()))return error('BROADCAST_ENDED',410);
  return response({frame:await broadcastFrame(db,s),session:publicSession(s)});
 }
 if(!broadcastStaff(access))return error('BROADCAST_FORBIDDEN',403);
 const rows=await db.prepare("SELECT r.state,EXISTS(SELECT 1 FROM player_rooms p WHERE p.room_id=r.id AND p.user_id=?) mine FROM rooms r WHERE (EXISTS(SELECT 1 FROM player_rooms p WHERE p.room_id=r.id AND p.user_id=?) OR (json_extract(r.state,'$.visibility')='public' AND json_extract(r.state,'$.lock') IS NULL)) AND json_extract(r.state,'$.ended') IS NULL AND json_extract(r.state,'$.secrets.w')<>'' AND json_extract(r.state,'$.secrets.b')<>'' ORDER BY mine DESC,CAST(json_extract(r.state,'$.updated') AS INTEGER) DESC LIMIT 80").bind(access!.user.userId,access!.user.userId).all<{state:string;mine:number}>();
 const matches=[];
 for(const r of rows.results){const room:Room=JSON.parse(r.state);if(!await broadcastRoomAllowed(db,room,access!.user.userId))continue;matches.push({id:room.id,mine:!!r.mine,white:room.names.w,black:room.names.b,tournament:room.tournamentTitle||'',seconds:(room.clock?.initialMs||0)/1000})}
 const tours=await db.prepare("SELECT id,json_extract(state,'$.title') title FROM tournaments WHERE json_extract(state,'$.visibility')='public' AND json_extract(state,'$.status') IN ('open','running') ORDER BY created DESC LIMIT 40").all<{id:string;title:string}>();
 const sessions=await db.prepare("SELECT value FROM platform_settings WHERE key LIKE 'broadcast:session:%' AND CAST(json_extract(value,'$.expires') AS INTEGER)>? AND json_extract(value,'$.owner')=? AND json_extract(value,'$.status') NOT IN ('stopped','failed') ORDER BY updated DESC LIMIT 30").bind(Date.now(),access!.user.userId).all<{value:string}>();
 return response({configured:broadcastConfigured(settings()),matches,tournaments:tours.results,sessions:sessions.results.map(r=>publicSession(JSON.parse(r.value))),maxHours:4});
 }catch{return error('BROADCAST_UNAVAILABLE',503)}}

export async function POST(request:Request){try{
 const access=await getAdminAccess();if(!broadcastStaff(access))return error('BROADCAST_FORBIDDEN',403);
 const data=await payload(request),db=env.DB!.withSession('first-primary'),now=Date.now(),cfg=settings();
 if(await limited(db,'broadcast:'+access!.user.userId,15))return error('BROADCAST_RATE_LIMIT',429);
 if(data.action==='preview'){
  const kind=data.kind==='tournament'?'tournament':'room',source=String(data.source||'');if(!(kind==='room'?/^[a-f0-9]{12}$/:/^[a-f0-9]{16}$/).test(source))return error('BROADCAST_INVALID_SOURCE');
  const s:BroadcastSession={id:crypto.randomUUID().replaceAll('-','').slice(0,24),owner:access!.user.userId,ownerRoot:access!.owner,ownerEmailHash:await hash(access!.user.email.toLowerCase()),kind,source,title:typeof data.title==='string'?data.title.trim().slice(0,100)||'PharChess Live':'PharChess Live',pieceStyle:['ramesside','amarna','theban','classic','sculpted','engraved'].includes(String(data.pieceStyle))?data.pieceStyle as 'ramesside'|'amarna'|'theban'|'classic'|'sculpted'|'engraved':'egyptian',boardTheme:boardPalette(data.boardTheme).id,flipped:data.flipped===true,boards:kind==='tournament'&&data.boards===4?4:1,created:now,updated:now,expires:now+4*3600000,status:'ready',destinations:[]};
  if(kind==='room'){const row=await db.prepare('SELECT state FROM rooms WHERE id=?').bind(source).first<{state:string}>();if(row){const room:Room=JSON.parse(row.state);s.sourceRound=room.round||1;s.sourceSeries=room.series?.epoch||1}}
  const frame=await broadcastFrame(db,s),cleanUrl=await sourceUrl(new URL(request.url).origin,s,cfg);
  await db.batch([db.prepare('INSERT INTO platform_settings(key,value,updated) VALUES(?,?,?)').bind(broadcastKey(s.id),JSON.stringify(s),now),auditStatement(db,access!.user.userId,'broadcast-preview',s.id,{kind,source})]);
  return response({session:publicSession(s),frame,cleanUrl});
 }
 let s=await readBroadcast(db,String(data.session||''));if(!s)return error('BROADCAST_MISSING',404);
 if(data.action==='stop'){const next=await stopBroadcast(db,s,cfg);await auditStatement(db,access!.user.userId,'broadcast-stop',s.id,{}).run();return response({session:publicSession(next)})}
 if(data.action==='link'){if(s.owner!==access!.user.userId)return error('BROADCAST_FORBIDDEN',403);if(terminal(s)||s.expires<=now||!await broadcastOwnerValid(db,s,cfg))return error('BROADCAST_ENDED',410);return response({cleanUrl:await sourceUrl(new URL(request.url).origin,s,cfg)})}
 if(data.action!=='start')return error('BROADCAST_INVALID_ACTION');
 if(!broadcastConfigured(cfg))return error('BROADCAST_NOT_CONFIGURED',503);
 if(s.owner!==access!.user.userId)return error('BROADCAST_FORBIDDEN',403);
 if(s.status!=='ready'||s.expires<=now||!await broadcastOwnerValid(db,s,cfg))return error('BROADCAST_ALREADY_STARTED',409);
 const frame=await broadcastFrame(db,s);if(frame.finished||!frame.games.length||frame.games.every(g=>!!g.result))return error('BROADCAST_NO_GAMES',409);
 const targets=broadcastDestinations(data.destinations),next={...s,status:'starting' as const,updated:now,destinations:targets.map(d=>d.platform),started:now};
 // One live test at a time. The durable lock survives browser closes and HTTP timeouts.
 const claimed=await db.prepare("INSERT INTO platform_settings(key,value,updated) VALUES('broadcast:live',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated=excluded.updated WHERE value='' RETURNING key").bind(s.id,now).first();
 if(!claimed)return error('BROADCAST_BUSY',409);
 if(!await saveBroadcast(db,s,next)){await releaseBroadcast(db,s.id);return error('BROADCAST_ALREADY_STARTED',409)}s=next;
 await auditStatement(db,access!.user.userId,'broadcast-start',s.id,{destinations:s.destinations}).run();
 try{
  const info=await egressCall<EgressInfo>(cfg,'StartEgress',{web:{url:await sourceUrl(new URL(request.url).origin,s,cfg)},preset:'H264_720P_30',outputs:[{stream:{protocol:'RTMP',urls:targets.map(d=>d.url)}}]});
  if(!info.egress_id)throw Error('BROADCAST_START_UNCERTAIN');
  const active={...s,status:egressState(info),egressId:info.egress_id,updated:Date.now()};if(!await saveBroadcast(db,s,active)){const current=await readBroadcast(db,s.id);if(current){const known={...current,egressId:info.egress_id};if(await saveBroadcast(db,current,known))await stopBroadcast(db,known,cfg)}return error('BROADCAST_STOPPING',409)}
  if(terminal(active))await releaseBroadcast(db,s.id);
  return response({session:publicSession(active)});
 }catch{
  // Never retry an uncertain start automatically: reconciliation finds and stops it.
  return response({session:publicSession(s),error:'BROADCAST_START_UNCERTAIN'},202);
 }
 }catch(e){const msg=e instanceof Error?e.message:'';return error(['INVALID_DESTINATION','SOURCE_UNAVAILABLE','BROADCAST_SIGNING_REQUIRED'].includes(msg)?msg:'BROADCAST_UNAVAILABLE',400)}}
