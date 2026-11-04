import {env} from 'cloudflare:workers';
import {getAdminAccess,can} from '../../../lib/admin-access';
import {response,limited} from '../../../lib/community';
import {auditStatement} from '../../../lib/admin-console';
import {newsKey,readNews,newsImages,imageMime,type NewsImage} from '../../../lib/news';
export const dynamic='force-dynamic';
export async function GET(){const access=await getAdminAccess();if(!can(access,'settings'))return response({error:'الصلاحية غير متاحة لحسابك'},403);try{const rows=await env.DB!.withSession('first-primary').prepare("SELECT key,value FROM platform_settings WHERE key IN ('news_content','announcement')").all<{key:string;value:string}>();const values=Object.fromEntries(rows.results.map(r=>[r.key,r.value]));return response(readNews(values[newsKey],values.announcement))}catch{return response({error:'تعذر تحميل الأخبار'},503)}}
export async function POST(request:Request){
 const access=await getAdminAccess();if(!can(access,'settings'))return response({error:'الصلاحية غير متاحة لحسابك'},403);
 if(request.headers.get('Origin')!==new URL(request.url).origin)return response({error:'طلب غير مسموح'},403);
 const db=env.DB!.withSession('first-primary'),created:string[]=[];
 try{
  if(await limited(db,'news:'+access!.user.userId,10))return response({error:'استنى دقيقة'},429);
  const max=9*1024*1024;if(Number(request.headers.get('Content-Length')||0)>max)return response({error:'صور الخبر أكبر من الحد المسموح'},413);
  const reader=request.body?.getReader();if(!reader)return response({error:'الطلب غير صالح'},400);let size=0;const chunks:Uint8Array[]=[];
  for(;;){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>max){await reader.cancel();return response({error:'صور الخبر أكبر من الحد المسموح'},413)}chunks.push(part.value)}
  const bytes=new Uint8Array(size);let at=0;for(const chunk of chunks){bytes.set(chunk,at);at+=chunk.length}
  const form=await new Response(bytes,{headers:{'Content-Type':request.headers.get('Content-Type')||''}}).formData();
  const text=form.get('text');if(typeof text!=='string'||text.length>2000)return response({error:'نص الخبر طويل'},400);
  const row=await db.prepare('SELECT value FROM platform_settings WHERE key=?').bind(newsKey).first<{value:string}>(),current=readNews(row?.value);
  if(String(form.get('revision')||'')!==current.revision)return response({error:'الخبر اتغير. حدّث الصفحة وحاول تاني'},409);
  const requested=JSON.parse(String(form.get('keep')||'[]'));if(!Array.isArray(requested)||requested.length>4||newsImages(requested).length!==requested.length)return response({error:'صور الخبر غير صالحة'},400);
  const keep=newsImages(requested);if(new Set(keep.map(i=>i.id)).size!==keep.length||keep.some(i=>!current.images.some(old=>old.id===i.id)))return response({error:'صور الخبر غير صالحة'},400);
  const files=form.getAll('files');if(files.length+keep.length>4)return response({error:'حد أقصى ٤ صور لكل خبر'},400);
  const validated=[];for(let i=0;i<files.length;i++){const file=files[i];if(!(file instanceof File)||file.size===0||file.size>2*1024*1024)return response({error:'اختار صورة حتى 2 ميجابايت'},400);const buffer=await file.arrayBuffer(),mime=imageMime(new Uint8Array(buffer));if(!mime)return response({error:'صيغة الصورة غير مدعومة'},400);const alt=String(form.get('alt'+i)||'').slice(0,160);validated.push({buffer,mime,alt})}
  const images:NewsImage[]=[...keep];for(const file of validated){const id=crypto.randomUUID().replaceAll('-','');created.push(id);await env.BUCKET!.put('news/'+id,file.buffer,{httpMetadata:{contentType:file.mime}});images.push({id,alt:file.alt})}
  const news={text:text.trim(),images,revision:crypto.randomUUID()},value=JSON.stringify(news);
  const saved=await db.prepare('INSERT INTO platform_settings(key,value,updated) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated=excluded.updated WHERE platform_settings.value=?').bind(newsKey,value,Date.now(),row?.value||'').run();
  if(!saved.meta.changes){await Promise.all(created.map(id=>env.BUCKET!.delete('news/'+id)));return response({error:'الخبر اتغير. حدّث الصفحة وحاول تاني'},409)}
  // Removal happens after publication, so a failed upload never damages the current news.
  for(const old of current.images)if(!images.some(i=>i.id===old.id))try{await env.BUCKET!.delete('news/'+old.id)}catch{console.error('News image cleanup failed')}
  try{await auditStatement(db,access!.user.userId,'news',newsKey,{textLength:news.text.length,images:images.length}).run()}catch{console.error('News audit failed')}
  return response(news);
 }catch{await Promise.allSettled(created.map(id=>env.BUCKET!.delete('news/'+id)));return response({error:'تعذر حفظ الخبر'},400)}
}
