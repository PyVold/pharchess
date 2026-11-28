import {env} from 'cloudflare:workers';
import {headers} from 'next/headers';
import {limited,payload,response} from '../../../lib/community';
import {exchangeNativeCode,nativeDigest,nativeSessionHeader,revokeNativeSession} from '../../../lib/native-auth';
export const dynamic='force-dynamic';
export async function POST(request:Request){
 try{
  const data=await payload(request),db=env.DB!.withSession('first-primary');
  const ip=request.headers.get('CF-Connecting-IP')||'unknown';
  if(await limited(db,'native-exchange:'+await nativeDigest(ip),20))return response({error:'طلبات كتير. استنى دقيقة'},429);
  if(data.action==='logout'){await revokeNativeSession(db,(await headers()).get(nativeSessionHeader)||'');return response({ok:true})}
  const session=await exchangeNativeCode(db,String(data.code||''),String(data.verifier||''));
  return session?response(session):response({error:'انتهت صلاحية تسجيل الدخول. حاول تاني'},401);
 }catch{return response({error:'تعذر تسجيل الدخول'},400)}
}
