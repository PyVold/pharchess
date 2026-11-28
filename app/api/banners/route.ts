import {env} from 'cloudflare:workers';
import {can,getAdminAccess} from '../../../lib/admin-access';
import {auditStatement} from '../../../lib/admin-console';
import {limited,response} from '../../../lib/community';
import {reviewDay} from '../../../lib/game-review';
import {activeBanners,bannerId,bannerImage,bannerImageFields,bannerImageMax,bannerKey,configuredBannerArtwork,pickBanner,readBannerConfig,validBannerLink,type BannerArtwork,type BannerStats,type HomeBanner} from '../../../lib/home-banners';
import {imageMime} from '../../../lib/news';
import {usageDigest,usageRange} from '../../../lib/usage';

export const dynamic='force-dynamic';
const dbSession=()=>env.DB!.withSession('first-primary');
const read=(db:ReturnType<typeof dbSession>)=>db.prepare('SELECT value FROM platform_settings WHERE key=?').bind(bannerKey).first<{value:string}>();
const denied=()=>response({error:'الصلاحية غير متاحة لحسابك'},403);

export async function GET(request:Request) {
 try {
  const params=new URL(request.url).searchParams,db=dbSession();
  if (params.has('admin')) {
   if (!can(await getAdminAccess(),'settings')) return denied();
   const to=params.get('to')||reviewDay();
   const from=params.get('from')||reviewDay(Date.now()-29*86400000);
   try {usageRange(from,to);} catch {return response({error:'اختار فترة صحيحة لا تتجاوز ٩٢ يوم'},400);}
   const [row,stats]=await Promise.all([
    read(db),
    db.prepare(`SELECT target AS id, SUM(kind='banner_view') AS views, SUM(kind='banner_click') AS clicks
      FROM usage_events WHERE day BETWEEN ? AND ? AND kind IN ('banner_view','banner_click') GROUP BY target`)
      .bind(from,to).all<BannerStats>(),
   ]);
   return response({...readBannerConfig(row?.value),stats:stats.results,from,to});
  }
  const {items}=readBannerConfig((await read(db))?.value);
  const now=Date.now(),eligible=activeBanners(items,now);
  const selected=pickBanner(eligible,Math.random());
  const next=items.filter(item=>item.enabled&&!item.archived).flatMap(item=>[item.start,item.end])
   .reduce<number>((soonest,time)=>time!==null&&time>now?Math.min(soonest,time):soonest,now+(eligible.length>1?25000:60000));
  const artwork=selected&&configuredBannerArtwork(selected);
  const banner=selected&&artwork?{
   id:selected.id,title:selected.title,href:selected.href,
   image:bannerImage(artwork.image),mobileImage:artwork.mobileImage?bannerImage(artwork.mobileImage):null,
   localizedImages:Object.fromEntries(Object.entries(artwork.localizedImages||{}).filter(([,image])=>image).map(([field,image])=>[field,bannerImage(image!)])),
  }:null;
  return response({banner,refresh:Math.max(1000,next-now),rotate:eligible.length>1});
 } catch {return response({error:'تعذر تحميل البانرات'},503);}
}

async function track(request:Request) {
 const raw=await readBody(request,1024);
 if (!raw) return response({error:'الطلب غير صالح'},400);
 let data;try {data=JSON.parse(new TextDecoder().decode(raw));} catch {return response({error:'الطلب غير صالح'},400);}
 if (!data||!bannerId(data.id)||typeof data.view!=='string'||!/^[a-f0-9-]{36}$/.test(data.view)||!['view','click'].includes(data.kind))
  return response({error:'الطلب غير صالح'},400);
 const db=dbSession(),now=Date.now();
 const visitor=await usageDigest('banner:'+ (request.headers.get('CF-Connecting-IP')||'unknown'));
 if (await limited(db,'banner-view:'+visitor,180)) return response({error:'استنى دقيقة'},429);
 const banner=readBannerConfig((await read(db))?.value).items.find(item=>item.id===data.id);
 // Allow the last rendered banner to report a click shortly after its slot ends.
 if (!banner||!banner.enabled||banner.archived||(banner.start!==null&&banner.start>now)||(banner.end!==null&&banner.end<now-60000))
  return response({ok:true});
 const day=reviewDay(now);
 const kinds=data.kind==='click'?['banner_view','banner_click']:['banner_view'];
 await db.batch(await Promise.all(kinds.map(async kind=>{
  const id=await usageDigest([kind,data.id,data.view].join(':'));
  return db.prepare(`INSERT OR IGNORE INTO usage_events(id,kind,target,visitor,day,created) VALUES(?,?,?,?,?,?)`)
   .bind(id,kind,data.id,id,day,now);
 })));
 return response({ok:true});
}

async function readBody(request:Request,max:number) {
 if (Number(request.headers.get('Content-Length')||0)>max) return null;
 const reader=request.body?.getReader();
 if (!reader) return null;
 const chunks:Uint8Array[]=[];
 let size=0;
 for (;;) {
  const {done,value}=await reader.read();
  if (done) break;
  if (size+value.length>max) {await reader.cancel();return null;}
  chunks.push(value);size+=value.length;
 }
 const result=new Uint8Array(size);
 let offset=0;
 for (const chunk of chunks) {result.set(chunk,offset);offset+=chunk.length;}
 return result;
}

export async function POST(request:Request) {
 if (request.headers.get('Origin')!==new URL(request.url).origin) return response({error:'طلب غير مسموح'},403);
 const uploaded:string[]=[];
 let committed=false;
 try {
  if (new URL(request.url).searchParams.has('event')) return await track(request);
  const access=await getAdminAccess();
  if (!can(access,'settings')) return denied();
  const db=dbSession(),uid=access!.user.userId;
  if (await limited(db,'banner-admin:'+uid,20)) return response({error:'استنى دقيقة'},429);
  const bytes=await readBody(request,bannerImageFields.length*bannerImageMax+16384);
  if (!bytes) return response({error:'اختار صورة حتى 2 ميجابايت'},413);
  const form=await new Response(bytes,{headers:{'Content-Type':request.headers.get('Content-Type')||''}}).formData();
  const row=await read(db),config=readBannerConfig(row?.value);
  const conflict=()=>response({error:'البانرات اتغيرت. حدّث البيانات وحاول تاني'},409);
  if (form.get('revision')!==config.revision) return conflict();
  const id=form.get('id'),old=config.items.find(item=>item.id===id),action=form.get('action');
  if (id&&!old) return response({error:'البانر مش موجود'},404);

  let banner:HomeBanner;
  if (action==='archive'&&old) {
   banner={...old,enabled:false,archived:true};
  } else if (action==='save') {
   if (!old&&config.items.filter(item=>!item.archived).length>=40) return response({error:'حد أقصى ٤٠ بانر'},400);
   const title=String(form.get('title')||'').trim(),href=String(form.get('href')||'').trim(),weight=Number(form.get('weight'));
   if (!title||title.length>120||!validBannerLink(href)||!Number.isInteger(weight)||weight<1||weight>100)
    return response({error:'راجع اسم البانر والرابط ونسبة الظهور'},400);
   const readTime=(field:string)=>form.get(field)===''?null:Number(form.get(field)??NaN);
   const start=readTime('start'),end=readTime('end');
   if ([start,end].some(time=>time!==null&&(!Number.isSafeInteger(time)||time<0||time>8640000000000000))||
       (start!==null&&end!==null&&end<=start)) return response({error:'موعد النهاية لازم يكون بعد البداية'},400);
   const files = new Map<(typeof bannerImageFields)[number],{buffer:ArrayBuffer;mime:string}>();
   for (const field of bannerImageFields) {
    const file=form.get(field);
    if (!(file instanceof File)||!file.size) continue;
    if (file.size>bannerImageMax) return response({error:'اختار صورة حتى 2 ميجابايت'},400);
    const buffer=await file.arrayBuffer(),mime=imageMime(new Uint8Array(buffer));
    if (!mime) return response({error:'صيغة الصورة غير مدعومة'},400);
    files.set(field,{buffer,mime});
   }
   if (!old?.image&&!files.has('image')) return response({error:'اختار صورة البانر'},400);
   const images:BannerArtwork={image:old?.image||'',mobileImage:old?.mobileImage};
   const localizedImages={...old?.localizedImages};
   if (form.get('removeMobileImage')==='true') images.mobileImage=null;
   for (const field of bannerImageFields) {
    const file=files.get(field);
    let asset:string|null|undefined;
    if (file) {
     asset=crypto.randomUUID().replaceAll('-','');
     uploaded.push(asset);
     await env.BUCKET!.put('home-banners/'+asset,file.buffer,{httpMetadata:{contentType:file.mime}});
    } else if (field!=='image'&&form.get('remove-'+field)==='true') {
     asset=null;
    }
    if (asset===undefined) continue;
    if (field==='image') images.image=asset!;
    else if (field==='mobileImage') images.mobileImage=asset;
    else localizedImages[field]=asset;
   }
   images.localizedImages=localizedImages;
   banner={id:old?.id||crypto.randomUUID().replaceAll('-',''),title,...images,href,weight,start,end,enabled:form.get('enabled')==='true'};
  } else return response({error:'الطلب غير صالح'},400);

  const items=old?config.items.map(item=>item.id===old.id?banner:item):[...config.items,banner];
  const next={items,revision:crypto.randomUUID()};
  const write=await db.prepare(`INSERT INTO platform_settings(key,value,updated) VALUES (?,?,?)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated=excluded.updated WHERE platform_settings.value=?`)
    .bind(bannerKey,JSON.stringify(next),Date.now(),row?.value||'').run();
  if (!write.meta.changes) return conflict();
  committed=true;
  const referenced=items.flatMap(item=>[item.image,item.mobileImage,...Object.values(item.localizedImages||{})]);
  for (const image of new Set([old?.image,old?.mobileImage,...Object.values(old?.localizedImages||{})])) {
   if (image&&/^[a-f0-9]{32}$/.test(image)&&!referenced.includes(image)) {
    try {await env.BUCKET!.delete('home-banners/'+image);} catch {console.error('Banner image cleanup failed');}
   }
  }
  try {await auditStatement(db,uid,'home_banner_'+action,banner.id,{title:banner.title,enabled:banner.enabled}).run();}
  catch {console.error('Banner audit failed');}
  return response(next);
 } catch {return response({error:'تعذر حفظ البانر'},503);}
 finally {
  if (!committed) await Promise.allSettled(uploaded.map(key=>env.BUCKET!.delete('home-banners/'+key)));
 }
}
