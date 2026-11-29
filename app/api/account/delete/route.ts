import {env} from 'cloudflare:workers';
import {headers} from 'next/headers';
import {getPlayerUser} from '../../../player-auth';
import {isOwner} from '../../../../lib/admin-access';
import {deleteAccountData,deletionBlocker,deleteConfirmation} from '../../../../lib/account-deletion';
import {nativeSessionHeader} from '../../../../lib/native-auth';
export const dynamic='force-dynamic';
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
// Removes the Supabase sign-in record when a service key is configured. Without it the player data is still deleted.
async function deleteAuthUser(userId:string){
 const key=(env as {SUPABASE_SERVICE_ROLE_KEY?:string}).SUPABASE_SERVICE_ROLE_KEY,base=env.SUPABASE_URL;
 if(!key||!base||!userId.startsWith('supabase:'))return false;
 try{const r=await fetch(base.replace(/\/$/,'')+'/auth/v1/admin/users/'+encodeURIComponent(userId.slice(9)),{method:'DELETE',signal:AbortSignal.timeout(8000),headers:{apikey:key,Authorization:'Bearer '+key}});return r.ok||r.status===404}catch{return false}
}
export async function POST(request:Request){
 const native=!!(await headers()).get(nativeSessionHeader);
 if(!native&&request.headers.get('Origin')!==new URL(request.url).origin)return json({error:'طلب غير مسموح'},403);
 const text=await request.text();if(text.length>200)return json({error:'طلب غير صحيح'},413);
 let body:{confirm?:unknown}={};try{body=JSON.parse(text||'{}')}catch{return json({error:'طلب غير صحيح'},400)}
 if(body.confirm!==deleteConfirmation)return json({error:'اكتب DELETE للتأكيد'},400);
 const user=await getPlayerUser();if(!user)return json({error:'سجّل الدخول الأول'},401);
 if(!env.DB)return json({error:'الخدمة مش متاحة دلوقتي'},503);
 const db=env.DB.withSession('first-primary');
 try{
  const blocker=await deletionBlocker(db,user.userId,isOwner(user));if(blocker)return json({error:blocker},409);
  await deleteAccountData(db,user.userId);
  const authDeleted=await deleteAuthUser(user.userId);
  return json({ok:true,authDeleted});
 }catch{return json({error:'تعذر حذف الحساب. جرّب تاني أو ابعت لنا إيميل'},500)}
}
