import {cookies} from 'next/headers';
import {AUTH_ORIGIN,authClient,safeAuthReturn} from '../../../../lib/supabase-auth';
export const dynamic='force-dynamic';
export async function GET(request:Request){const url=new URL(request.url),code=url.searchParams.get('code');if(url.origin!==AUTH_ORIGIN||!code)return Response.redirect(AUTH_ORIGIN+'/?auth_error=signin',302);
 const client=await authClient();if(!client)return Response.redirect(AUTH_ORIGIN+'/?auth_error=unavailable',302);
 const {error}=await client.auth.exchangeCodeForSession(code);if(error)return Response.redirect(AUTH_ORIGIN+'/?auth_error=signin',302);
 const jar=await cookies(),returnTo=safeAuthReturn(jar.get('pharaoh-auth-return')?.value||null);jar.delete('pharaoh-auth-return');return Response.redirect(AUTH_ORIGIN+returnTo,302);
}
