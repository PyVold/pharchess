export const DEFAULT_ORIGIN='https://pharchess.com';
/** Fixed API destination; never forward credentials to a supplied third-party URL. */
export function apiDestination(input:string,localOrigin:string,backendOrigin:string){
 const base=new URL(localOrigin),url=new URL(input,base);
 if((url.protocol!==base.protocol||url.host!==base.host)||!/^\/api\/(game|team-room|shared-game|historic-games|chat|lobby|account|session|live|ratings|profile|social|matchmaking|tournaments|notifications|platform)(\?|$)/.test(url.pathname+url.search))return null;
 const backend=new URL(backendOrigin);if(backend.protocol!=='https:'||backend.pathname!=='/'||backend.search||backend.hash)throw Error('Backend must be an HTTPS origin');
 return backend.origin+url.pathname+url.search;
}
export function invitationRoom(value:string){try{const u=new URL(value);const id=u.protocol==='pharaohchess:'&&u.hostname==='room'?u.pathname.slice(1):null;return id&&/^[a-f0-9]{12}$/.test(id)?id:null}catch{return null}}

export function nativeShareRoute(value:string){
 try{
  const url=new URL(value);
  if(url.username||url.password||url.port)return null;
  const invite=invitationRoom(value);
  if(invite)return '/?room='+invite+'&join=1';
  if(url.protocol!=='https:'||url.hostname!=='pharchess.com')return null;
  const params=url.searchParams,section=params.get('section');
  const room=params.get('room')||'',team=params.get('team')||'';
  const teamId=url.pathname==='/team-room'?room:team;
  if((url.pathname==='/team-room'||url.pathname==='/'&&section==='team-room')&&/^[a-f0-9]{32}$/.test(teamId))return '/?section=team-room&team='+teamId;
  if(url.pathname!=='/')return null;
  const classic=params.get('classic')||'',share=params.get('share')||'';
  if(section==='classics'&&/^(?:historic-[0-9]{2}|[a-f0-9]{16})$/.test(classic))return '/?section=classics&classic='+classic;
  if(section==='shared'&&/^[a-f0-9]{32}$/.test(share))return '/?section=shared&share='+share;
  if(/^[a-f0-9]{12}$/.test(room))return '/?room='+room+(params.get('join')==='1'?'&join=1':'');
  return null;
 }catch{return null}
}
