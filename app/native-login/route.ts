import {cookies} from 'next/headers';
import {env} from 'cloudflare:workers';
import {getPlayerUser} from '../player-auth';
import {createNativeCode,nativeRandom,nativeTokenPattern,nativeStatePattern} from '../../lib/native-auth';
export const dynamic='force-dynamic';
const escape=(value:string)=>value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const cookieName='__Host-pharchess-native-login';
function page(content:string,status=200){return new Response('<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PharChess · تسجيل دخول التطبيق</title><style>body{background:#081f2b;color:#f2e9d2;font:18px/1.9 system-ui;margin:0;padding:24px}main{max-width:460px;margin:12vh auto;padding:28px;border:1px solid #897445;border-radius:20px}h1{color:#dfbc76}a,button{display:block;box-sizing:border-box;width:100%;margin:16px 0;padding:14px;background:#dfbc76;border:0;border-radius:12px;color:#09212c;text-align:center;text-decoration:none;font:inherit}</style><main><h1>PharChess</h1>'+content+'</main></html>',{status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'same-origin','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",'X-Content-Type-Options':'nosniff'}})}
function params(request:Request){const url=new URL(request.url),challenge=url.searchParams.get('challenge')||'',state=url.searchParams.get('state')||'';return nativeTokenPattern.test(challenge)&&nativeStatePattern.test(state)?{url,challenge,state}:null}
export async function GET(request:Request){
 const value=params(request);if(!value)return page('<p>رابط تسجيل الدخول غير صالح.</p>',400);
 const {url,challenge,state}=value;
 if(url.origin!=='https://pharchess.com')return Response.redirect('https://pharchess.com'+url.pathname+url.search,302);
 const user=await getPlayerUser(),returnTo='/native-login'+url.search;
 if(!user)return page('<h2>تسجيل الدخول لتطبيق أندرويد</h2><p>اختار حسابك، وبعدها ارجع لتطبيق PharChess.</p><a href="/email-account?return_to='+encodeURIComponent(returnTo)+'">Sign in with email / الدخول بالإيميل</a>'+['google','chatgpt'].map(provider=>'<a href="/api/auth/entry?provider='+provider+'&amp;return_to='+encodeURIComponent(returnTo)+'">'+(provider==='google'?'Google':'ChatGPT')+'</a>').join(''));
 const csrf=nativeRandom(),jar=await cookies();jar.set(cookieName,csrf,{httpOnly:true,secure:true,sameSite:'lax',path:'/',maxAge:600});
 return page('<h2>ربط حسابك بالتطبيق</h2><p>المتابعة بحساب '+escape(user.fullName||user.displayName||'Player')+'</p><form method="post" action="/native-login?challenge='+challenge+'&amp;state='+state+'"><input type="hidden" name="csrf" value="'+csrf+'"><button>متابعة والرجوع للتطبيق</button></form><p>اضغط المتابعة لو أنت اللي بدأت تسجيل الدخول من تطبيق PharChess.</p>');
}
export async function POST(request:Request){
 const value=params(request);if(!value||request.headers.get('Origin')!==value.url.origin||value.url.origin!=='https://pharchess.com')return page('<p>طلب غير مسموح.</p>',403);
 const raw=await request.text();if(raw.length>512)return page('<p>طلب غير صالح.</p>',400);
 const jar=await cookies(),csrf=jar.get(cookieName)?.value||'',sent=new URLSearchParams(raw).get('csrf');
 if(!csrf||sent!==csrf)return page('<p>انتهت صلاحية الصفحة. افتح تسجيل الدخول من التطبيق تاني.</p>',403);
 const user=await getPlayerUser();if(!user)return page('<p>سجّل الدخول تاني.</p>',401);
 jar.delete(cookieName);
 const code=await createNativeCode(env.DB!.withSession('first-primary'),user,value.challenge);
 return page('<h2>حسابك جاهز</h2><a href="pharaohchess://auth?code='+code+'&amp;state='+value.state+'">افتح تطبيق PharChess</a><p>لو التطبيق مفتحش، اضغط الزر.</p>');
}
