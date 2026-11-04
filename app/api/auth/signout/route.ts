import {authClient} from '../../../../lib/supabase-auth';
export const dynamic='force-dynamic';
export async function POST(request:Request){if(request.headers.get('origin')!==new URL(request.url).origin)return new Response(null,{status:403});const client=await authClient();if(client){const {error}=await client.auth.signOut({scope:'local'});if(error)return Response.json({error:'signout_failed'},{status:503})}return Response.json({ok:true},{headers:{'Cache-Control':'no-store'}})}
