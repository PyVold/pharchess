import {withRequestTimeout} from './request-timeout';
import type {PlayerAccount} from '../components/account-panel';
export type SessionState={room?:string;user:PlayerAccount|null;status:'checking'|'authenticated'|'guest'|'error'};
/** Only the server can confirm a session. Network errors never turn it into a guest. */
export class PlayerSession{
 state:SessionState={user:null,status:'checking'};
 private pending:Promise<PlayerAccount|null>|null=null;
 private listeners=new Set<()=>void>();
 constructor(private request:typeof fetch=(...args)=>globalThis.fetch(...args)){}
 subscribe=(fn:()=>void)=>{this.listeners.add(fn);return()=>{this.listeners.delete(fn)}};
 snapshot=()=>this.state;
 setUser=(user:PlayerAccount|null)=>{this.state={...this.state,user,status:user?'authenticated':'guest'};for(const fn of this.listeners)fn()};
 check=():Promise<PlayerAccount|null>=>{if(this.pending)return this.pending;this.state={...this.state,status:'checking'};for(const fn of this.listeners)fn();this.pending=(async()=>{try{const d=await withRequestTimeout(12000,async signal=>{const r=await this.request('/api/session',{cache:'no-store',credentials:'same-origin',signal});if(!r.ok)throw Error('تعذر التحقق من الحساب');return await r.json() as {user?:PlayerAccount|null;room?:string}});if(!Object.prototype.hasOwnProperty.call(d,'user'))throw Error('تعذر التحقق من الحساب');this.state={...this.state,room:typeof d.room==='string'?d.room:''};this.setUser(d.user||null);return d.user||null}catch(e){this.state={...this.state,status:'error'};for(const fn of this.listeners)fn();throw Error('تعذر الاتصال. حاول تاني')}finally{this.pending=null}})();return this.pending};
}

/** Keep account forms mounted while a known session is rechecked after the photo picker. Server APIs still authorize every request. */
export function accountContentAvailable(state:Pick<SessionState,'user'>){return state.user!==null}
