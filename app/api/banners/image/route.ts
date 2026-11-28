import {env} from 'cloudflare:workers';
export const dynamic='force-dynamic';

export async function GET(request:Request) {
 const id=new URL(request.url).searchParams.get('id')||'';
 if (!/^[a-f0-9]{32}$/.test(id)) return new Response(null,{status:404});
 try {
  const image=await env.BUCKET!.get('home-banners/'+id);
  if (!image) return new Response(null,{status:404});
  return new Response(image.body,{headers:{
   'Content-Type':image.httpMetadata?.contentType||'application/octet-stream',
   'Cache-Control':'public, max-age=86400',
   'X-Content-Type-Options':'nosniff',
   'Content-Security-Policy':"default-src 'none'",
  }});
 } catch {return new Response(null,{status:503});}
}
