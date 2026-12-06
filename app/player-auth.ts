import {getChatGPTUser,type ChatGPTUser} from './chatgpt-auth';
import {authClient} from '../lib/supabase-auth';
import {cookies,headers} from 'next/headers';
import {env} from 'cloudflare:workers';
import {nativePlayer,nativeSessionHeader} from '../lib/native-auth';
export type PlayerUser=ChatGPTUser&{provider:'chatgpt'|'google'|'email'};
class PlayerAuthUnavailable extends Error{}
function transientAuthError(error:unknown){const e=error as {status?:number;name?:string;message?:string}|null;return !!e&&(Number(e.status)>=500||e.status===0||['AuthRetryableFetchError','TimeoutError','AbortError'].includes(e.name||'')||/fetch failed|network error|network request failed/i.test(e.message||''))}
export async function getPlayerUser():Promise<PlayerUser|null>{
 const nativeToken=(await headers()).get(nativeSessionHeader);
 if(nativeToken)return nativePlayer(env.DB!.withSession('first-primary'),nativeToken);
 const hosted=await getChatGPTUser();if(hosted)return {...hosted,provider:'chatgpt'};
 // Guest requests should not contact the external Auth service.
 const jar=await cookies();if(!jar.getAll().some(c=>c.name.startsWith('sb-')&&c.name.includes('auth-token')))return null;
 try{const client=await authClient();if(!client)return null;const {data,error}=await client.auth.getUser();if(error&&transientAuthError(error))throw new PlayerAuthUnavailable('تعذر التحقق من الحساب');const user=data.user;if(error||!user||user.is_anonymous||!user.email_confirmed_at)return null;
 const provider=user.identities?.some(i=>i.provider==='google')?'google':user.identities?.some(i=>i.provider==='email')?'email':null;
 if(!provider)return null;
 // Never merge by email or grant admin access from editable metadata.
 const fullName=typeof user.user_metadata?.full_name==='string'?user.user_metadata.full_name.slice(0,80):null;
 return {userId:'supabase:'+user.id,email:user.email||'',displayName:fullName||'Player',fullName,provider};
 }catch(error){if(error instanceof PlayerAuthUnavailable||transientAuthError(error))throw new PlayerAuthUnavailable('تعذر التحقق من الحساب');return null}
}
