import {titleCatalog,validTitle} from '../../../lib/title-catalog';
import {validEmblem,validMetal} from '../../../lib/winner-emblems';
import {env} from 'cloudflare:workers';
import {getAdminAccess,can} from '../../../lib/admin-access';
import {response,limited} from '../../../lib/community';
import {benefitPolicy,benefits,signupAnalysisOffer,signupOfferKey,signupPieceHistoryPrefix,validateSignupAnalysisOffer} from '../../../lib/benefits';
import {validatePolicy,isSet} from '../../../lib/benefit-catalog';
import {auditStatement,humanPlayerFilter} from '../../../lib/admin-console';
export const dynamic='force-dynamic';
async function target(db:ReturnType<NonNullable<typeof env.DB>['withSession']>,code:string){return db.prepare('SELECT s.user_id,s.public_id,p.display_name name,s.friend_code FROM social_profiles s JOIN player_profiles p ON p.user_id=s.user_id WHERE (s.public_id=? OR s.friend_code=?) AND '+humanPlayerFilter).bind(code.toLowerCase(),code.toUpperCase()).first<{user_id:string;public_id:string;name:string;friend_code:string}>()}
export async function GET(request:Request){const access=await getAdminAccess();if(!can(access,'benefits'))return response({error:'غير مسموح'},403);try{const db=env.DB!.withSession('first-primary'),code=new URL(request.url).searchParams.get('player');if(!code)return response({policy:await benefitPolicy(db),titles:await titleCatalog(db),signupOffer:await signupAnalysisOffer(db)});const user=await target(db,code.trim());if(!user)return response({error:'اللاعب مش موجود'},404);return response({player:{id:user.public_id,name:user.name,code:user.friend_code},...await benefits(db,user.user_id)})}catch{return response({error:'Unable to load benefits'},503)}}
export async function POST(request:Request){const access=await getAdminAccess();if(!can(access,'benefits'))return response({error:'غير مسموح'},403);try{
 if(request.headers.get('Origin')!==new URL(request.url).origin)return response({error:'طلب غير مسموح'},403);const raw=await request.text();if(raw.length>20000)throw Error('Request too large');const data=JSON.parse(raw),db=env.DB!.withSession('first-primary'),now=Date.now();if(await limited(db,'admin-benefits:'+access!.user.userId,40))return response({error:'Try again shortly'},429);
 const reason=typeof data.reason==='string'?data.reason.trim().slice(0,500):'';if(reason.length<3)throw Error('اكتب سبب التغيير');
 if(data.action==='signup-offer'){
  const offer=validateSignupAnalysisOffer(data.offer),before=await signupAnalysisOffer(db);
  await db.batch([
   db.prepare("INSERT INTO platform_settings(key,value,updated) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated=excluded.updated")
    .bind(signupOfferKey,JSON.stringify(offer),now),
   auditStatement(db,access!.user.userId,'benefit-signup-offer','site',{before,offer,reason}),
  ]);
  return response({signupOffer:offer});
 }
 if(data.action==='policy'){
  const before=await benefitPolicy(db),policy=validatePolicy(data.policy);
  await db.batch([
   db.prepare("INSERT INTO platform_settings(key,value,updated) SELECT ?,?,? WHERE (SELECT json_extract(value,'$.appearance.signup') FROM platform_settings WHERE key='benefit_policy') IS NOT ?")
    .bind(signupPieceHistoryPrefix+now+':'+crypto.randomUUID(),JSON.stringify(policy.appearance.signup),now,policy.appearance.signup),
   db.prepare("INSERT INTO platform_settings(key,value,updated) VALUES('benefit_policy',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated=excluded.updated").bind(JSON.stringify(policy),now),
   auditStatement(db,access!.user.userId,'benefit-policy','site',{before,policy,reason}),
  ]);
  return response({policy});
 }
 if(data.action==='title-save'||data.action==='title-delete'){
  const before=await titleCatalog(db);if(data.revision!==before.revision)return response({error:'الألقاب اتغيرت. حدّث الصفحة وحاول تاني'},409);
  const id=typeof data.id==='string'&&data.id?data.id:'title_'+crypto.randomUUID().replaceAll('-','').slice(0,16),existing=before.items.find(t=>t.id===id);
  if(data.action==='title-delete'&&!existing)throw Error('اللقب مش موجود');if(data.action==='title-save'&&existing?.deleted)throw Error('اللقب محذوف. أضف لقب جديد');
  const item=data.action==='title-delete'?{...existing!,deleted:true}:validTitle(data,id),items=existing?before.items.map(t=>t.id===id?item:t):[...before.items,item];if(items.length>200)throw Error('وصلت للحد الأقصى للألقاب');
  const catalog={revision:crypto.randomUUID(),items};const changed=await db.prepare("INSERT INTO platform_settings(key,value,updated) SELECT 'reward_title_catalog',?,? WHERE COALESCE((SELECT json_extract(value,'$.revision') FROM platform_settings WHERE key='reward_title_catalog'),'seed')=? ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated=excluded.updated").bind(JSON.stringify(catalog),now,before.revision).run();if(!changed.meta.changes)return response({error:'الألقاب اتغيرت. حدّث الصفحة وحاول تاني'},409);
  await auditStatement(db,access!.user.userId,data.action,id,{before:existing||null,after:item,reason}).run();return response({titles:catalog});
 }
 const user=await target(db,String(data.player||'').trim());if(!user)return response({error:'اللاعب مش موجود'},404);
 const expires=Number(data.expires||0);if(!Number.isSafeInteger(expires)||expires<0||expires&&expires<=now)throw Error('Choose a future expiry');
 let stmt;
 if(data.action==='membership'){const policy=await benefitPolicy(db);if(!policy.tiers.some(t=>t.id===data.tier))throw Error('Invalid membership');stmt=db.prepare('INSERT INTO player_memberships(user_id,tier,expires,updated) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET tier=excluded.tier,expires=excluded.expires,updated=excluded.updated').bind(user.user_id,data.tier,expires,now)}
 else if(data.action==='grant'){if(!['pieces','analysis','badge','title'].includes(data.kind)||data.kind==='pieces'&&!isSet(data.set)||data.kind==='analysis'&&(!Number.isInteger(data.amount)||data.amount<1||data.amount>100000))throw Error('Invalid grant');if(data.kind==='badge'&&(!validEmblem(data.emblem)||!validMetal(data.metal)))throw Error('Invalid winner emblem');if(data.kind==='title'){const catalog=await titleCatalog(db);if(!catalog.items.some(t=>t.id===data.title&&!t.deleted))throw Error('اختار لقب متاح من إدارة الألقاب')}const days=Number(data.days===undefined?30:data.days);if(!Number.isInteger(days)||days<1||days>3650)throw Error('اختار مدة صحيحة للمنحة');stmt=db.prepare('INSERT INTO benefit_grants(id,user_id,kind,set_id,amount,expires,reason,created) VALUES(?,?,?,?,?,?,?,?)').bind(crypto.randomUUID(),user.user_id,data.kind,data.kind==='pieces'?data.set:data.kind==='badge'?data.emblem+':'+data.metal:data.kind==='title'?data.title:'',data.kind==='analysis'?data.amount:0,['badge','title','pieces'].includes(data.kind)?(expires||now+days*86400000):expires,reason,now)}
 else if(data.action==='revoke'){const earned=(await benefits(db,user.user_id)).grants.find(g=>g.id===String(data.id));if(!earned)throw Error('Grant not found');stmt=db.prepare('INSERT INTO benefit_grants(id,user_id,kind,set_id,amount,expires,reason,revoked,created) VALUES(?,?,?,?,?,?,?,1,?) ON CONFLICT(id) DO UPDATE SET revoked=1 WHERE benefit_grants.user_id=excluded.user_id').bind(earned.id,user.user_id,earned.kind,earned.set_id,earned.amount,earned.expires,reason,now)}else throw Error('Invalid action');
 const before=await benefits(db,user.user_id);await db.batch([stmt,auditStatement(db,access!.user.userId,'benefit-'+data.action,user.public_id,{before:{membership:before.membership,grants:before.grants},...data,reason})]);return response({ok:true});
 }catch(e){return response({error:e instanceof Error?e.message:'Unable to save benefits'},400)}}
