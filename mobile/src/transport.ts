export const DEFAULT_ORIGIN='https://pharaoh-chess.osama-aboelfath.chatgpt.site';
/** Fixed API destination; never forward credentials to a supplied third-party URL. */
export function apiDestination(input:string,localOrigin:string,backendOrigin:string){
 const base=new URL(localOrigin),url=new URL(input,base);
 if((url.protocol!==base.protocol||url.host!==base.host)||!/^\/api\/(game|team-room|chat|lobby|account|session|live|ratings|profile|social|matchmaking|tournaments|notifications|platform)(\?|$)/.test(url.pathname+url.search))return null;
 const backend=new URL(backendOrigin);if(backend.protocol!=='https:'||backend.pathname!=='/'||backend.search||backend.hash)throw Error('Backend must be an HTTPS origin');
 return backend.origin+url.pathname+url.search;
}
export function invitationRoom(value:string){try{const u=new URL(value);const id=u.protocol==='pharaohchess:'&&u.hostname==='room'?u.pathname.slice(1):null;return id&&/^[a-f0-9]{12}$/.test(id)?id:null}catch{return null}}
