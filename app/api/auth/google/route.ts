import {cookies} from 'next/headers';
import {AUTH_ORIGIN,authClient,googleEnabled,safeAuthReturn} from '../../../../lib/supabase-auth';
export const dynamic='force-dynamic';
export async function GET(request:Request){const url=new URL(request.url),returnTo=safeAuthReturn(url.searchParams.get('return_to'));
 // Use one canonical origin so PKCE cookies and redirects always agree.
 if(url.origin!==AUTH_ORIGIN)return Response.redirect(AUTH_ORIGIN+'/api/auth/google?return_to='+encodeURIComponent(returnTo),302);
 const client=await authClient();if(!client||!await googleEnabled())return Response.redirect(AUTH_ORIGIN+'/?auth_error=unavailable',302);
 const jar=await cookies();jar.set('pharaoh-auth-return',returnTo,{secure:true,httpOnly:true,sameSite:'lax',path:'/',maxAge:600});
 const {data,error}=await client.auth.signInWithOAuth({provider:'google',options:{redirectTo:AUTH_ORIGIN+'/api/auth/callback',skipBrowserRedirect:true,queryParams:{prompt:'select_account'}}});
 return Response.redirect(error||!data.url?AUTH_ORIGIN+'/?auth_error=signin':data.url,302);
}
