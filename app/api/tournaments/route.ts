import {assertTitleChoices} from '../../../lib/title-catalog';
import {accessRestriction} from '../../../lib/moderation';
import {grantCookie,hasGrant} from '../../../lib/room-access';
import {spectatorState} from '../../../lib/spectator';
import {accessFor,can} from '../../../lib/admin-access';
import {env} from 'cloudflare:workers';
import {getPlayerUser} from '../../player-auth';
import {ensureProfile,limited,response} from '../../../lib/community';
import {ratingCategory} from '../../../lib/rating';
import {clockView,type Room} from '../../../lib/game';
import {commitTournament,syncTournament,tourEvent,tourView,promoteWaitlist,startTournament,type TourRow} from '../../../lib/tournaments';
import {validateTour,standings,canManage,canArbitrate,tournamentAttendanceGrace,tournamentRegistrationOpen,canChangeTournamentRoster,tournamentHasOpenSeat,type Tournament,type TourEntry} from '../../../lib/tournament-engine';
export const dynamic='force-dynamic';
const valid=(id:string)=>/^[a-f0-9]{16}$/.test(id);
function visible(t:Tournament,uid:string|undefined,root:boolean,code:string){return root||canArbitrate(t,uid)||t.entries.some(e=>e.uid===uid)||t.status!=='draft'&&(t.visibility==='public'||code===t.code)}
const arbiterForExport=canArbitrate;
function summary(t:Tournament,uid?:string){const me=t.entries.find(e=>e.uid===uid);return {id:t.id,archivedAt:t.archivedAt,cover:t.cover,title:t.title,description:t.description,mode:t.mode,status:t.status,visibility:t.visibility,startAt:t.startAt,settings:t.settings,count:t.entries.filter(e=>['registered','active'].includes(e.status)).length,mine:!!me,myStatus:me?.status,manager:canManage(t,uid),round:t.round,finishedAt:t.finishedAt,awards:t.status==='finished'?standings(t).filter(e=>(e.played>0||e.byes>0)&&t.entries.find(p=>p.uid===e.uid)?.status!=='disqualified').slice(0,3).map(e=>({pid:e.pid,name:e.name,country:e.country,rank:e.rank})):[],myRoom:t.fixtures.find(f=>f.score===null&&(f.w===uid||f.b===uid))?.room||null,announcements:t.announcements.slice(-1)}}
export async function GET(request:Request){try{
 const user=await getPlayerUser(),root=can(await accessFor(user),'tournaments'),db=env.DB!.withSession('first-primary'),url=new URL(request.url),id=url.searchParams.get('id');
 const season=url.searchParams.get('season');if(season){if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(season))return response({error:'الشهر غير صحيح'},400);const start=Date.parse(season+'-01T00:00:00Z'),end=new Date(start);end.setUTCMonth(end.getUTCMonth()+1);const rows=await db.prepare("SELECT state FROM tournaments WHERE json_extract(state,'$.status')='finished' AND json_extract(state,'$.visibility')='public' AND CAST(json_extract(state,'$.finishedAt') AS INTEGER)>=? AND CAST(json_extract(state,'$.finishedAt') AS INTEGER)<? ORDER BY created DESC LIMIT 200").bind(start,end.getTime()).all<{state:string}>();const scores=new Map<string,{pid:string;name:string;country:string;points:number;events:number;wins:number}>();for(const row of rows.results){const t:Tournament=JSON.parse(row.state);for(const e of standings(t)){if(t.entries.find(p=>p.uid===e.uid)?.status==='disqualified'||!e.played&&!e.byes)continue;const s=scores.get(e.pid)||{pid:e.pid,name:e.name,country:e.country,points:0,events:0,wins:0};s.points+=e.rank===1?10:e.rank===2?7:e.rank===3?5:e.rank<=10?3:1;s.events++;if(e.rank===1)s.wins++;scores.set(e.pid,s)}}return response({season,players:[...scores.values()].sort((a,b)=>b.points-a.points||b.wins-a.wins||a.pid.localeCompare(b.pid)).map((e,i)=>({...e,rank:i+1})),admin:root,signedIn:!!user})}
 if(!id){const archived=url.searchParams.get('archived')==='1';const rows=await db.prepare("SELECT id,state,version FROM tournaments WHERE (COALESCE(json_extract(state,'$.archivedAt'),0)>0)=? ORDER BY created DESC LIMIT 100").bind(archived?1:0).all<TourRow>();const list=[];for(const row of rows.results){let t:Tournament=JSON.parse(row.state);if(!visible(t,user?.userId,root,''))continue;if(url.searchParams.has('mine')&&!t.entries.some(e=>e.uid===user?.userId)&&!canArbitrate(t,user?.userId,root))continue;const synced=await syncTournament(db,row);t=JSON.parse(synced.state);list.push({...summary(t,user?.userId),manager:canManage(t,user?.userId,root)})}return response({tournaments:list,admin:root,signedIn:!!user,serverNow:Date.now()})}
 if(!valid(id))return response({error:'البطولة غير موجودة'},404);let row=await db.prepare('SELECT id,state,version FROM tournaments WHERE id=?').bind(id).first<TourRow>();if(!row)return response({error:'البطولة غير موجودة'},404);let t:Tournament=JSON.parse(row.state);if(!visible(t,user?.userId,root,url.searchParams.get('code')||'')&&!await hasGrant(request,t.id,t.code))return response({error:'البطولة خاصة. افتح رابط الدعوة أو سجل دخولك'},403);
 row=await syncTournament(db,row);t=JSON.parse(row.state);
 if(t.entries.length&&url.searchParams.get('export')!=='pgn'){
  const users=JSON.stringify(t.entries.map(e=>e.uid));
  const profiles=await db.prepare('SELECT s.user_id,s.country FROM json_each(?) participants JOIN social_profiles s ON s.user_id=participants.value').bind(users).all<{user_id:string;country:string}>();
  const countries=new Map(profiles.results.map(p=>[p.user_id,p.country]));
  for(const entry of t.entries)entry.country=countries.get(entry.uid)??entry.country;
 }
 if(url.searchParams.get('export')==='roster'){const rows=[['Player','Country','Rating','Status','Checked in','Team'],...t.entries.map(e=>[e.name,e.country,e.rating,e.status,e.checked?1:0,e.team])];return new Response('\uFEFF'+rows.map(r=>r.map(c=>'\"'+String(c).replace(/^[=+@-]/,"'$&").replaceAll('\"','\"\"')+'\"').join(',')).join('\r\n'),{headers:{'Content-Type':'text/csv;charset=utf-8','Content-Disposition':'attachment; filename=\"participants-'+id+'.csv\"','Cache-Control':'no-store'}})}
 if(url.searchParams.get('export')==='csv'){const rows=[['Rank','Player','Country','Team','Points','W','D','L','Buchholz','Sonneborn'],...standings(t).map(e=>[e.rank,e.name,e.country,e.team,e.points,e.wins,e.draws,e.losses,e.buchholz,e.sonneborn])];const csv='\uFEFF'+rows.map(r=>r.map(c=>'"'+String(c).replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n');return new Response(csv,{headers:{'Content-Type':'text/csv;charset=utf-8','Content-Disposition':'attachment; filename="tournament-'+id+'.csv"','Cache-Control':'no-store'}})}
 if(url.searchParams.get('export')==='pgn'){const {state}=await import('../../../lib/game'),{exportPgn}=await import('../../../lib/pgn');const parts=[];for(const f of t.fixtures){for(const room of f.rooms){const row=await db.prepare('SELECT state,version FROM rooms WHERE id=?').bind(room).first<{state:string;version:number}>();if(row){const room:Room=JSON.parse(row.state),g=arbiterForExport(t,user?.userId,root)||f.w===user?.userId||f.b===user?.userId?state(room,row.version):spectatorState(room,row.version);parts.push(exportPgn(g).replace('[Event "Pharaoh Chess"]','[Event "'+t.title.replace(/["\\]/g,'')+'"]'))}}}return new Response(parts.join('\n\n'),{headers:{'Content-Type':'application/x-chess-pgn','Content-Disposition':'attachment; filename="tournament-'+id+'.pgn"','Cache-Control':'no-store'}})}
 const messages=await db.prepare(`SELECT m.id,m.body,m.created,p.display_name name,s.public_id pid,s.country FROM tournament_messages m LEFT JOIN player_profiles p ON p.user_id=m.user_id LEFT JOIN social_profiles s ON s.user_id=m.user_id WHERE m.tournament_id=? AND m.deleted=0 AND NOT EXISTS(SELECT 1 FROM blocks b WHERE (b.owner=? AND b.target=m.user_id) OR (b.owner=m.user_id AND b.target=?)) ORDER BY m.created DESC,m.id DESC LIMIT 60`).bind(id,user?.userId||'',user?.userId||'').all();
 const res=response({...tourView(t,user?.userId,root),signedIn:!!user,messages:messages.results.reverse(),version:row.version});if(t.visibility==='private')res.headers.set('Set-Cookie',await grantCookie(t.id,t.code));return res;
 }catch(error){console.error('Tournament read failed');return response({error:'تعذر تحميل البطولات. حاول تاني'},503)}}
export async function POST(request:Request){try{
 if(request.headers.get('Origin')!==new URL(request.url).origin)return response({error:'طلب غير مسموح'},403);const raw=await request.text();if(raw.length>16000)return response({error:'الطلب كبير'},413);const data=JSON.parse(raw);if(!data||typeof data!=='object'||Array.isArray(data))return response({error:'طلب غير صحيح'},400);const user=await getPlayerUser();if(!user)return response({error:'سجّل الدخول الأول'},401);const db=env.DB!.withSession('first-primary'),root=can(await accessFor(user),'tournaments'),now=Date.now();if(await limited(db,'tournament:'+user.userId,60))return response({error:'طلبات كتير. استنى دقيقة'},429);
 const action=String(data.action),id=String(data.id||'');
 if(action==='create'){
  if(!root)return response({error:'إنشاء البطولات متاح للأدمن فقط'},403);const config=validateTour(data,now);await assertTitleChoices(db,config.rewards);const id=crypto.randomUUID().replaceAll('-','').slice(0,16);
  const t:Tournament={...config,id,owner:user.userId,roles:{},status:'draft',code:crypto.randomUUID().replaceAll('-',''),created:now,updated:now,startedAt:0,finishedAt:0,round:0,stage:config.mode==='groups'?'groups':'main',nextAt:0,paused:false,entries:[],fixtures:[],announcements:[],events:[],appeals:[],series:id};tourEvent(t,user.userId,'created','',now);await db.prepare('INSERT INTO tournaments(id,state,version,created) VALUES(?,?,0,?)').bind(id,JSON.stringify(t),now).run();return response({id})
 }
 if(!valid(id))return response({error:'البطولة غير موجودة'},404);
 for(let attempt=0;attempt<4;attempt++){
  let row=await db.prepare('SELECT id,state,version FROM tournaments WHERE id=?').bind(id).first<TourRow>();if(!row)return response({error:'البطولة غير موجودة'},404);let t:Tournament=JSON.parse(row.state);if(!visible(t,user.userId,root,String(data.code||'')))return response({error:'البطولة خاصة. افتح رابط الدعوة أو سجل دخولك'},403);
  const now=Date.now();
  row=await syncTournament(db,row,now);t=JSON.parse(row.state);const manager=canManage(t,user.userId,root),arbiter=canArbitrate(t,user.userId,root),entry=t.entries.find(e=>e.uid===user.userId),edits:{room:Room;version:number}[]=[];
  if(['edit','publish','start','next-round','pause','resume','cancel','finish','clone','role','announcement','archive','restore','delete'].includes(action)&&!manager)return response({error:'الإجراء متاح لمنظم البطولة فقط'},403);
  if(['approve','disqualify','reinstate','mute','correct','resolve-appeal','hide-message'].includes(action)&&!arbiter)return response({error:'الإجراء متاح لحكم البطولة فقط'},403);
  if(t.archivedAt&&!['restore','delete','clone'].includes(action))throw Error('البطولة في الأرشيف. استرجعها الأول');
  if(['archive','delete'].includes(action)&&['open','running'].includes(t.status))throw Error('أنهي أو الغي البطولة الأول قبل الأرشفة أو الحذف');
  if(action==='delete'){
   if(data.confirmTitle!==t.title)throw Error('اكتب اسم البطولة لتأكيد الحذف النهائي');
   const guard='EXISTS(SELECT 1 FROM tournaments WHERE id=? AND version=?)';
   const written=await db.batch([
    db.prepare('DELETE FROM tournament_messages WHERE tournament_id=? AND '+guard).bind(id,id,row.version),
    db.prepare("DELETE FROM tournament_notices WHERE json_extract(payload,'$.tag')=? AND "+guard).bind('tournament-'+id,id,row.version),
    db.prepare('DELETE FROM tournaments WHERE id=? AND version=?').bind(id,row.version)
   ]);if(written[2].meta.changes)return response({ok:true,id,deleted:true});continue;
  }
  if(action==='archive'){
   if(t.archivedAt)throw Error('البطولة في الأرشيف بالفعل');t.archivedAt=now;tourEvent(t,user.userId,'archived','',now);
  }else if(action==='restore'){
   if(!t.archivedAt)throw Error('البطولة مش في الأرشيف');delete t.archivedAt;tourEvent(t,user.userId,'restored','',now);
  }else if(action==='join'){const restriction=await accessRestriction(db,user.userId,'play',false);if(restriction)throw Error(restriction);
   if(!tournamentRegistrationOpen(t,now))throw Error('التسجيل مقفول');if(entry&&entry.status!=='withdrawn')throw Error('أنت مسجل بالفعل أو غير مسموح لك بالمشاركة');
   const conflict=await db.prepare("SELECT tournaments.id FROM tournaments,json_each(state,'$.entries') e WHERE tournaments.id<>? AND json_extract(state,'$.status') IN ('open','running') AND json_extract(e.value,'$.uid')=? AND json_extract(e.value,'$.status') IN ('registered','active','pending') AND ABS(CAST(json_extract(state,'$.startAt') AS INTEGER)-?)<? LIMIT 1").bind(t.id,user.userId,t.startAt,t.settings.durationMinutes*60000).first();if(conflict)throw Error('عندك بطولة في نفس الفترة. انسحب منها الأول');
   const p=await ensureProfile(db,user.userId,user.fullName||'Player'),country=await db.prepare('SELECT country FROM social_profiles WHERE user_id=?').bind(user.userId).first<{country:string}>();const rating=await db.prepare('SELECT rating FROM player_ratings WHERE user_id=? AND category=?').bind(user.userId,ratingCategory({initialMs:t.settings.seconds*1000,incrementMs:t.settings.increment*1000})).first<{rating:number}>();const value=rating?.rating||1200;if(value<t.settings.minRating||value>t.settings.maxRating)throw Error('تقييمك خارج النطاق المسموح');
   const team=String(data.team??entry?.team??'').trim();if(team.length>30||(t.mode==='teams'&&team.length<2))throw Error('اكتب اسم فريق من حرفين لـ30 حرف');
   const status=!tournamentHasOpenSeat(t)?'waitlist':t.settings.approval?'pending':'registered';const newEntry:TourEntry={uid:user.userId,pid:p!.public_id,name:p!.display_name,country:country?.country||'',rating:value,joined:now,checked:t.settings.checkinMinutes===0,status,team,ready:false,seed:0,group:0};t.entries=t.entries.filter(e=>e.uid!==user.userId);t.entries.push(newEntry);tourEvent(t,user.userId,'joined',status,now);
  }else if(action==='checkin'){
   if(!entry||entry.status!=='registered'||t.status!=='open')throw Error('التسجيل المؤكد مطلوب');if(!t.settings.checkinMinutes||now<t.startAt-t.settings.checkinMinutes*60000||now>=t.startAt+tournamentAttendanceGrace)throw Error('تأكيد الحضور خارج موعده');entry.checked=true;tourEvent(t,user.userId,'checkin','',now);
  }else if(action==='withdraw'){
   if(!entry||!canChangeTournamentRoster(t)||['withdrawn','disqualified'].includes(entry.status))throw Error('لا توجد مشاركة قابلة للانسحاب');
   entry.status='withdrawn';entry.ready=false;if(t.status==='open')promoteWaitlist(t);tourEvent(t,user.userId,'withdrawn','',now);
  }else if(action==='ready'){
   if(!entry||entry.status!=='active'||t.status!=='running'||t.mode!=='arena')throw Error('الانتظار متاح للاعبي Arena النشطين');entry.ready=data.ready!==false;
  }else if(action==='edit'){
   if(!['draft','open'].includes(t.status))throw Error('القواعد بتتقفل بعد البداية');const config=validateTour(data,now);await assertTitleChoices(db,config.rewards);if(config.settings.maxPlayers<t.entries.filter(e=>e.status==='registered').length)throw Error('الحد الجديد أقل من المسجلين');Object.assign(t,config);tourEvent(t,user.userId,'edited',String(data.reason||''),now);
  }else if(action==='publish'){
   if(t.status!=='draft')throw Error('البطولة منشورة بالفعل');if(t.startAt<=now)throw Error('اختار موعد في المستقبل قبل النشر');t.status='open';tourEvent(t,user.userId,'published','',now);
  }else if(action==='start'){
   if(t.status!=='open')throw Error('افتح التسجيل الأول');await startTournament(t,now);tourEvent(t,user.userId,'manual-start','',now);
  }else if(action==='next-round'){
   if(t.status!=='running'||t.fixtures.some(f=>f.score===null))throw Error('استنى نهاية المباريات الحالية');t.nextAt=now;t.paused=false;tourEvent(t,user.userId,'next-round','',now);
  }else if(action==='pause'||action==='resume'){
   if(!['open','running'].includes(t.status))throw Error('البطولة غير نشطة');t.paused=action==='pause';tourEvent(t,user.userId,action,String(data.reason||''),now);
  }else if(action==='finish'){
   if(t.status!=='running'||t.fixtures.some(f=>f.score===null))throw Error('أنهي المباريات الحالية الأول');const reason=String(data.reason||'').trim();if(reason.length<3)throw Error('اكتب سبب إنهاء البطولة');t.status='finished';t.finishedAt=now;tourEvent(t,user.userId,'finished-early',reason,now);
  }else if(action==='cancel'){
   const reason=String(data.reason||'').trim();if(reason.length<3)throw Error('اكتب سبب الإلغاء');if(['finished','cancelled'].includes(t.status))throw Error('البطولة انتهت');t.status='cancelled';t.finishedAt=now;for(const f of t.fixtures.filter(f=>f.score===null&&f.room)){const r=await db.prepare('SELECT state,version FROM rooms WHERE id=?').bind(f.room).first<{state:string;version:number}>();if(r){const g:Room=JSON.parse(r.state);if(!g.ended){const clock=clockView(g,now);g.ended='cancelled';g.rated=false;g.updated=now;if(g.clock&&clock){g.clock.remaining=clock.remaining;g.clock.since=null}edits.push({room:g,version:r.version})}}f.score=0.5;f.noPoints=true;f.reason='cancelled';f.finished=now}tourEvent(t,user.userId,'cancelled',reason,now);
  }else if(action==='approve'){
   const e=t.entries.find(e=>e.pid===data.target);if(!e||!['pending','waitlist'].includes(e.status)||t.status!=='open')throw Error('الطلب غير موجود');if(e.status==='waitlist'&&!tournamentHasOpenSeat(t))throw Error('البطولة مكتملة');e.status='registered';tourEvent(t,user.userId,'approved',e.pid,now);
  }else if(action==='disqualify'||action==='reinstate'){
   const e=t.entries.find(e=>e.pid===data.target);if(!e)throw Error('اللاعب غير موجود');
   if(action==='disqualify'){
    if(e.status==='disqualified')throw Error('اللاعب مستبعد بالفعل');
    const reason=String(data.reason||'').trim();if(reason.length<3)throw Error('اكتب سبب الإجراء');
    e.statusBeforeDisqualification=e.status;
    e.status='disqualified';
    e.ready=false;
    if(t.status==='open')promoteWaitlist(t);
    tourEvent(t,user.userId,action,e.pid+': '+reason,now);
   }else{
    if(e.status!=='disqualified')throw Error('اللاعب مش مستبعد');
    const previous=e.statusBeforeDisqualification;
    if(t.status==='open'){
     const restored=previous??(t.settings.approval?'pending':'registered');
     const needsSeat=restored==='pending'||restored==='registered';
     e.status=needsSeat&&!tournamentHasOpenSeat(t)?'waitlist':restored;
     promoteWaitlist(t);
    }else{
     // Only players seeded at the start can return to active play.
     e.status=previous&&previous!=='registered'&&previous!=='active'?previous:e.seed>0?'active':'withdrawn';
    }
    delete e.statusBeforeDisqualification;
    tourEvent(t,user.userId,action,e.pid,now);
   }
  }else if(action==='mute'){
   const e=t.entries.find(e=>e.pid===data.target);if(!e)throw Error('اللاعب غير موجود');const reason=String(data.reason||'').trim();if(reason.length<3)throw Error('اكتب سبب الإجراء');e.muted=!e.muted;tourEvent(t,user.userId,action,e.pid+': '+reason,now);
  }else if(action==='correct'){
   const f=t.fixtures.find(f=>f.id===data.fixture),score=Number(data.score),reason=String(data.reason||'').trim();if(!f||f.score===null||![0,0.5,1].includes(score)||reason.length<3)throw Error('اختار مباراة منتهية ونتيجة وسبب واضح');if(t.mode==='knockout'||f.stage==='finals'||t.mode==='groups'&&t.stage==='finals')throw Error('نتائج الأدوار الإقصائية لا تتعدل بعد اعتماد التأهل');f.score=score;f.noPoints=false;f.reason='arbiter: '+reason;tourEvent(t,user.userId,'corrected',f.id+': '+reason,now);
  }else if(action==='role'){
   if(!root&&t.owner!==user.userId)throw Error('تعيين الصلاحيات متاح لمالك البطولة');const target=await db.prepare('SELECT user_id FROM social_profiles WHERE public_id=? OR friend_code=?').bind(String(data.target).trim().toLowerCase(),String(data.target).trim().toUpperCase()).first<{user_id:string}>();if(!target)throw Error('كود اللاعب غير صحيح');if(data.role==='remove')delete t.roles[target.user_id];else if(['organizer','arbiter'].includes(data.role))t.roles[target.user_id]=data.role;else throw Error('الصلاحية غير صحيحة');tourEvent(t,user.userId,'role',String(data.target)+': '+String(data.role),now);
  }else if(action==='announcement'){
   const body=String(data.body||'').trim();if(body.length<1||body.length>500)throw Error('الإعلان من حرف لـ500 حرف');t.announcements.push({id:crypto.randomUUID(),body,created:now});t.announcements=t.announcements.slice(-20);tourEvent(t,user.userId,'announcement','',now);
  }else if(action==='appeal'){
   const body=String(data.body||'').trim();if(!entry||body.length<5||body.length>500||t.appeals.filter(a=>a.uid===user.userId&&a.status==='pending').length>=3)throw Error('اكتب اعتراض واضح. الحد 3 اعتراضات معلقة');t.appeals.push({id:crypto.randomUUID(),uid:user.userId,body,status:'pending',created:now});t.appeals=t.appeals.slice(-100);
  }else if(action==='resolve-appeal'){
   const appeal=t.appeals.find(a=>a.id===data.appeal);if(!appeal)throw Error('الاعتراض غير موجود');appeal.status='reviewed';tourEvent(t,user.userId,'appeal-reviewed',appeal.id,now);
  }else if(action==='message'){const restriction=await accessRestriction(db,user.userId,'chat');if(restriction)throw Error(restriction);
   if(!entry&&!arbiter)throw Error('الشات للمشاركين والمنظمين');if(entry?.muted)throw Error('الشات مقفول لحسابك في البطولة');const body=String(data.body||'').trim().replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'');if(!body||body.length>280)throw Error('الرسالة من حرف لـ280 حرف');const inserted=await db.prepare('INSERT INTO tournament_messages(id,tournament_id,user_id,body,created) SELECT ?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM tournament_messages WHERE tournament_id=? AND user_id=? AND created>?)').bind(crypto.randomUUID(),t.id,user.userId,body,now,t.id,user.userId,now-2000).run();if(!inserted.meta.changes)throw Error('استنى لحظة قبل الرسالة اللي بعدها');return response({ok:true,id:t.id});
  }else if(action==='hide-message'){
   await db.prepare('UPDATE tournament_messages SET deleted=1 WHERE id=? AND tournament_id=?').bind(String(data.message),t.id).run();tourEvent(t,user.userId,'message-hidden',String(data.message),now);
  }else if(action==='clone'){
   const nextId=crypto.randomUUID().replaceAll('-','').slice(0,16),next:Tournament={...t,id:nextId,owner:user.userId,status:'draft',code:crypto.randomUUID().replaceAll('-',''),startAt:now+86400000,created:now,updated:now,startedAt:0,finishedAt:0,entries:[],fixtures:[],roles:{},announcements:[],events:[],appeals:[],round:0,stage:t.mode==='groups'?'groups':'main',paused:false,nextAt:0,nextId:undefined,archivedAt:undefined,hasAttendance:undefined,cancelReason:undefined,reminded:undefined};tourEvent(next,user.userId,'cloned',t.id,now);await db.prepare('INSERT INTO tournaments(id,state,version,created) VALUES(?,?,0,?)').bind(nextId,JSON.stringify(next),now).run();return response({id:nextId});
  }else throw Error('الإجراء غير معروف');
  t.updated=now;if(await commitTournament(db,t,row,[],edits)){if(['start','join','checkin','approve','ready','withdraw','disqualify','reinstate','next-round'].includes(action)){const updated=await db.prepare('SELECT id,state,version FROM tournaments WHERE id=?').bind(t.id).first<TourRow>();if(updated)await syncTournament(db,updated,now,action==='next-round')}return response({ok:true,id:t.id})}
 }
 return response({error:'وصل تحديث جديد. حاول تاني'},409);
 }catch(error){return response({error:error instanceof Error?error.message:'تعذر تنفيذ الإجراء'},400)}}
