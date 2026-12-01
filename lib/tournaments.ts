import {tournamentRewards} from './rewards';
import {notifyPlayer,type PushEnv} from './push';
import {newClock,hash,apply,result as roomResult,clockView as clockViewForTour,type Room} from './game';
import {finishRoom,resultStatement,settleRating} from './results';
import {pairEligible,type Database} from './community';
import {arenaPairs,roundPairs,standings,teamStandings,canManage,canArbitrate,tournamentAttendanceGrace,type Tournament,type TourEntry,type TourFixture} from './tournament-engine';
export type TourRow={id:string;state:string;version:number};
export function tourEvent(t:Tournament,actor:string,action:string,reason='',now=Date.now()){t.events.push({id:crypto.randomUUID(),actor,action,reason:reason.slice(0,500),created:now});t.events=t.events.slice(-200);t.updated=now}
export function tourGuard(db:Database,t:Tournament,version:number,encoded:string){return {sql:'EXISTS(SELECT 1 FROM tournaments WHERE id=? AND version=? AND state=?)',args:[t.id,version+1,encoded]}}
export async function commitTournament(db:Database,t:Tournament,row:TourRow,rooms:Room[]=[],edits:{room:Room;version:number}[]=[],clones:Tournament[]=[]){
 const encoded=JSON.stringify(t);if(encoded.length>900000)throw Error('البطولة وصلت لحد السجل المسموح');
 const previous:Tournament=JSON.parse(row.state);
 const emptyGuard=t.cancelReason==='no-attendance'&&previous.status==='running'
  ?' AND NOT EXISTS('+roomAttendanceQuery('tournaments.state')+')':'';
 const unattended=edits.filter(edit=>edit.room.cancelReason==='tournament-no-show').map(edit=>[edit.room.id,edit.version]);
 const attendanceGuard=unattended.length?` AND NOT EXISTS(
  SELECT 1 FROM json_each(?) e LEFT JOIN rooms r ON r.id=json_extract(e.value,'$[0]')
  WHERE r.id IS NULL OR r.version<>json_extract(e.value,'$[1]') OR EXISTS(
   SELECT 1 FROM room_presence p WHERE p.room_id=r.id AND p.round=1
   AND p.seen>CAST(json_extract(r.state,'$.created') AS INTEGER)))`:'';
 const guard=tourGuard(db,t,row.version,encoded);
 const statements=[db.prepare('UPDATE tournaments SET state=?,version=version+1 WHERE id=? AND version=?'+emptyGuard+attendanceGuard)
  .bind(encoded,t.id,row.version,...(attendanceGuard?[JSON.stringify(unattended)]:[]))];
 for(const room of rooms){statements.push(db.prepare('INSERT OR IGNORE INTO rooms(id,state,version) SELECT ?,?,0 WHERE '+guard.sql).bind(room.id,JSON.stringify(room),...guard.args));
  const fixture=t.fixtures.find(f=>f.room===room.id)!;
  for(const [uid,color] of [[fixture.w,'w'],[fixture.b,'b']] as const){if(!uid)continue;statements.push(db.prepare('INSERT OR IGNORE INTO player_rooms(id,user_id,room_id,color) SELECT ?,?,?,? WHERE '+guard.sql).bind(uid+':'+room.id,uid,room.id,color,...guard.args));statements.push(db.prepare('INSERT OR IGNORE INTO room_presence(id,room_id,round,color,seen) SELECT ?,?,1,?,? WHERE '+guard.sql).bind(room.id+':1:'+color,room.id,color,room.created,...guard.args))}
 }
 for(const edit of edits){const next=JSON.stringify(edit.room);statements.push(db.prepare('UPDATE rooms SET state=?,version=version+1 WHERE id=? AND version=? AND '+guard.sql).bind(next,edit.room.id,edit.version,...guard.args));const record=resultStatement(db,edit.room,edit.version+1,next);if(record)statements.push(record)}
 for(const next of clones)statements.push(db.prepare('INSERT OR IGNORE INTO tournaments(id,state,version,created) SELECT ?,?,0,? WHERE '+guard.sql).bind(next.id,JSON.stringify(next),next.created,...guard.args));
 const notice=(key:string,uid:string,title:string)=>statements.push(db.prepare('INSERT OR IGNORE INTO tournament_notices(id,user_id,payload,created) SELECT ?,?,?,? WHERE '+guard.sql).bind(t.id+':'+key+':'+uid,uid,JSON.stringify({title,body:t.title,url:'/?tournament='+t.id,tag:'tournament-'+t.id}),t.updated,...guard.args));
 for(const room of rooms){const f=t.fixtures.find(f=>f.room===room.id)!;for(const uid of [f.w,f.b])if(uid)notice(room.id,uid,'Pharaoh Chess · خصمك جاهز في البطولة')}
 for(const e of t.entries){const old=previous.entries.find(p=>p.uid===e.uid);if(e.status==='registered'&&old?.status!=='registered')notice('registered',e.uid,'Pharaoh Chess · تم تأكيد تسجيلك في البطولة');if(e.status==='pending'&&old?.status!=='pending')notice('pending-'+e.pid,t.owner,'Pharaoh Chess · طلب مشاركة يحتاج موافقة')};
 if(previous.status!==t.status&&t.status==='running')for(const e of t.entries.filter(e=>['registered','active'].includes(e.status)))notice('started',e.uid,'Pharaoh Chess · البطولة بدأت — Tournament started');
 if(previous.status!==t.status&&['finished','cancelled'].includes(t.status))for(const e of t.entries)if(e.seed>0||e.status==='registered')notice(t.status,e.uid,t.status==='finished'?'Pharaoh Chess · نتائج البطولة جاهزة':'Pharaoh Chess · البطولة اتلغت');
 if(t.announcements.at(-1)?.id!==previous.announcements.at(-1)?.id&&t.announcements.length)for(const e of t.entries.filter(e=>['registered','active'].includes(e.status)))notice(t.announcements.at(-1)!.id,e.uid,'Pharaoh Chess · إعلان جديد في البطولة');
 for(const uid of t.reminded||[])if(!previous.reminded?.includes(uid))notice('checkin',uid,'Pharaoh Chess · أكد حضورك قبل بداية البطولة');
 for(const reward of tournamentRewards(t))notice('reward-'+reward.rank,reward.uid,'PharChess · جائزة بطولة جديدة في بروفايلك');
 const written=await db.batch(statements);if(!written[0].meta.changes)return false;
 for(const edit of edits)await settleRating(db,edit.room.id+':1');return true;
}
export function activeTournamentEntry(t:Tournament,uid:string){return t.entries.find(e=>e.uid===uid&&['registered','active','pending','waitlist'].includes(e.status))}
export function promoteWaitlist(t:Tournament){const occupied=t.entries.filter(e=>['registered','active','pending'].includes(e.status)).length;let slots=t.settings.maxPlayers-occupied;for(const e of t.entries.filter(e=>e.status==='waitlist').sort((a,b)=>a.joined-b.joined)){if(slots--<=0)break;e.status=t.settings.approval?'pending':'registered'}}
function isEligible(t:Tournament,e:TourEntry){
 return e.status==='registered'&&(t.settings.checkinMinutes===0||e.checked);
}
function roomAttendanceQuery(state:'?'|'tournaments.state'){
 return `SELECT 1 FROM json_each(${state},'$.fixtures') f
 JOIN rooms r ON r.id=json_extract(f.value,'$.room')
 WHERE json_array_length(r.state,'$.history')>0
 OR json_extract(r.state,'$.ended') IN ('white-win-resign','black-win-resign','white-win-no-show','black-win-no-show')
 OR EXISTS(SELECT 1 FROM room_presence p WHERE p.room_id=r.id AND p.round=1
 AND p.seen>CAST(json_extract(r.state,'$.created') AS INTEGER))`;
}
function cancelForNoAttendance(t:Tournament,now:number){
 t.status='cancelled';
 t.cancelReason='no-attendance';
 t.finishedAt=now;
 tourEvent(t,'system','cancelled','no-attendance',now);
}
export async function startTournament(t:Tournament,now:number){
 const eligible=t.entries.filter(e=>isEligible(t,e)).sort((a,b)=>b.rating-a.rating||a.joined-b.joined);
 if(eligible.length<t.settings.minPlayers)throw Error('عدد اللاعبين المؤكدين أقل من الحد الأدنى');
 if(t.mode==='swiss'&&t.settings.rounds>(eligible.length%2?eligible.length:eligible.length-1))throw Error('عدد جولات Swiss أكبر من عدد المواجهات المختلفة المتاحة');
 if(t.mode==='teams'){const teams=new Set(eligible.map(e=>e.team).filter(Boolean));if(teams.size<2||eligible.some(e=>!e.team))throw Error('بطولة الفرق تحتاج فريقين على الأقل واختيار فريق لكل لاعب')}
 if(t.mode==='teams'&&eligible.some(e=>t.settings.rounds>eligible.filter(p=>p.team!==e.team).length))throw Error('عدد الجولات أكبر من المنافسين خارج الفريق');
 eligible.forEach((e,i)=>{e.status='active';e.seed=i+1;e.ready=true;if(t.mode==='groups'){const n=Math.ceil(eligible.length/t.settings.groupSize);const line=Math.floor(i/n);e.group=line%2===0?i%n+1:n-i%n}});
 t.entries.filter(e=>e.status==='registered').forEach(e=>{e.status='withdrawn';e.ready=false});t.status='running';t.startedAt=now;t.round=0;t.stage=t.mode==='groups'?'groups':'main';t.nextAt=now;tourEvent(t,'system','started','',now);
}
export async function makeTourRoom(db:Database,t:Tournament,f:TourFixture,now:number,tiebreak=false):Promise<Room>{
 const white=t.entries.find(e=>e.uid===f.w)!,black=t.entries.find(e=>e.uid===f.b)!;
 const id=crypto.randomUUID().replaceAll('-','').slice(0,12),seconds=tiebreak?Math.min(180,t.settings.seconds):t.settings.seconds;
 const room:Room={id,tournamentId:t.id,tournamentTitle:t.title,tournamentRound:f.round,spectatorDelayMs:t.settings.spectatorDelay*1000,historyTimes:[],names:{w:white.name,b:black.name},secrets:{w:await hash(crypto.randomUUID()),b:await hash(crypto.randomUUID())},history:[],created:now,updated:now,ended:null,draw:null,rematch:[],round:1,clock:newClock(seconds,t.settings.increment),visibility:'public',ratingEnabled:t.settings.rated,rated:t.settings.rated&&await pairEligible(db,white.uid,black.uid),disconnectEnabled:true,presenceStarted:now+Math.max(0,t.settings.arrivalSeconds*1000-60000),sceneUntil:0};
 f.room=id;f.rooms.push(id);return room;
}
function withdrawForNoShow(t:Tournament,uid:string|null,fixture:TourFixture,now:number){
 const entry=t.entries.find(e=>e.uid===uid&&e.status==='active');
 if(!entry)return;
 entry.status='withdrawn';
 entry.ready=false;
 tourEvent(t,'system','no-show',fixture.id,now);
}
async function materialize(db:Database,t:Tournament,pairs:[string,string|null][],stage:TourFixture['stage'],groups:Record<string,number>,now:number,rooms:Room[]){
 for(const [w,b] of pairs){
  const white=t.entries.find(e=>e.uid===w)!,black=t.entries.find(e=>e.uid===b);
  const f:TourFixture={id:crypto.randomUUID(),round:t.round,stage,group:groups[w]||0,w,b,room:null,rooms:[],
   score:b?null:1,reason:b?'':'bye',started:now,finished:b?0:now,noPoints:!b&&(t.mode==='roundrobin'||stage==='groups')};
  t.fixtures.push(f);
  if(black&&white.status==='active'&&black.status==='active')rooms.push(await makeTourRoom(db,t,f,now));
  else if(black){
   const whiteActive=white.status==='active',blackActive=black.status==='active';
   f.score=whiteActive===blackActive?0.5:whiteActive?1:0;
   f.noPoints=!whiteActive&&!blackActive;
   f.reason=f.noPoints?'no-show-both':'tournament-walkover';
   f.finished=now;
  }
  white.ready=false;
  if(black)black.ready=false;
 }
}
export async function syncTournament(db:Database,initial:TourRow,now=Date.now(),forceRound=false):Promise<TourRow>{
 if((JSON.parse(initial.state) as Tournament).archivedAt)return initial;
 let row=initial;
 for(let attempt=0;attempt<3;attempt++){
  const t:Tournament=JSON.parse(row.state),rooms:Room[]=[],edits:{room:Room;version:number}[]=[],clones:Tournament[]=[];let changed=false;
  if(t.status==='open'&&t.settings.checkinMinutes>0&&now>=t.startAt-t.settings.checkinMinutes*60000&&now<t.startAt){for(const e of t.entries.filter(e=>e.status==='registered'&&!e.checked)){if(!t.reminded?.includes(e.uid)){t.reminded=[...(t.reminded||[]),e.uid];changed=true}}}
  if(t.status==='open'&&now>=t.startAt){
   const empty=t.entries.every(e=>!isEligible(t,e));
   if(empty&&now>=t.startAt+tournamentAttendanceGrace){cancelForNoAttendance(t,now);changed=true}
   else if(!t.paused){try{await startTournament(t,now);changed=true}catch{return row}}
  }
  if(t.status==='running'){
   if(!t.hasAttendance&&t.fixtures.length){
    const played=t.fixtures.some(f=>f.b&&f.score!==null&&!f.noPoints);
    if(played||await db.prepare(roomAttendanceQuery('?')).bind(row.state).first()){
     t.hasAttendance=true;
     changed=true;
    }
   }
   const emptyDeadline=t.startedAt+tournamentAttendanceGrace;
   const emptyExpired=!t.hasAttendance&&now>=emptyDeadline;
   for(const fixture of t.fixtures.filter(f=>f.score===null&&f.room)){
    let gameRow=await db.prepare('SELECT state,version FROM rooms WHERE id=?').bind(fixture.room).first<{state:string;version:number}>();
    if(!gameRow){
     const saved=await db.prepare('SELECT result,finished,snapshot FROM match_results WHERE room_id=? ORDER BY round DESC LIMIT 1').bind(fixture.room).first<{result:string;finished:number;snapshot:string}>();
     if(saved){const snapshot=JSON.parse(saved.snapshot);gameRow={state:JSON.stringify({...snapshot,id:fixture.room,secrets:{w:'archived',b:'archived'},ended:saved.result,updated:saved.finished,draw:null,rematch:[]}),version:0}}
     else if(emptyExpired){fixture.score=0.5;fixture.noPoints=true;fixture.reason='no-show-both';fixture.finished=now;continue}
     else{const missing=fixture.room!;rooms.push(await makeTourRoom(db,t,fixture,now));fixture.started=now;fixture.reason='recovered-room';tourEvent(t,'system','room-recovered',missing,now);changed=true;continue}
    }
    const before:Room=JSON.parse(gameRow.state);const withdrawn=(uid:string|null)=>!uid||!t.entries.some(e=>e.uid===uid&&e.status==='active');
    if(!before.ended&&!before.history.length&&now>=(t.hasAttendance?before.created+t.settings.arrivalSeconds*1000:emptyDeadline)){const seen=await db.prepare('SELECT seen FROM room_presence WHERE room_id=? AND round=1').bind(before.id).all<{seen:number}>();if(seen.results.every(p=>p.seen<=before.created)){const cv=clockViewForTour(before,now);const abandoned={...before,ended:'cancelled',cancelReason:'tournament-no-show',rated:false,updated:now};if(abandoned.clock&&cv){abandoned.clock={...abandoned.clock,remaining:cv.remaining,since:null}}edits.push({room:abandoned,version:gameRow.version});fixture.score=0.5;fixture.noPoints=true;fixture.reason='no-show-both';fixture.finished=now;withdrawForNoShow(t,fixture.w,fixture,now);withdrawForNoShow(t,fixture.b,fixture,now);changed=true;continue}}
    if(!before.ended&&(withdrawn(fixture.w)||withdrawn(fixture.b))){const loser=withdrawn(fixture.w)?'w':'b',ended=apply(before,loser,'resign',{},now);edits.push({room:ended,version:gameRow.version});gameRow={state:JSON.stringify(ended),version:gameRow.version+1}}
    else gameRow=await finishRoom(db,fixture.room!,gameRow,now);
    const game:Room=JSON.parse(gameRow.state);if(!game.ended)continue;
    if(game.ended==='cancelled'){fixture.score=0.5;fixture.noPoints=true;fixture.reason='aborted';fixture.finished=game.updated||now;changed=true;continue;}
    const score=game.ended.startsWith('white-win')?1:game.ended.startsWith('black-win')?0:0.5;
    if((t.mode==='knockout'||fixture.stage==='finals')&&score===0.5&&!withdrawn(fixture.w)&&!withdrawn(fixture.b)){
     [fixture.w,fixture.b]=[fixture.b!,fixture.w];fixture.started=now;fixture.reason='tiebreak';rooms.push(await makeTourRoom(db,t,fixture,now,true));tourEvent(t,'system','tiebreak',fixture.id,now);changed=true;continue;
    }
    if(game.ended.endsWith('-win-no-show'))withdrawForNoShow(t,score===1?fixture.b:fixture.w,fixture,now);
    fixture.score=score;fixture.reason=game.ended;fixture.finished=game.updated||now;changed=true;
   }
   const busy=t.fixtures.some(f=>f.score===null);
   if(emptyExpired){cancelForNoAttendance(t,now);changed=true}
   else if(t.mode==='arena'){
    const expired=now>=t.startedAt+t.settings.durationMinutes*60000||t.fixtures.length>=2000;
    if(expired&&!busy&&t.hasAttendance){t.status='finished';t.finishedAt=now;changed=true;tourEvent(t,'system','finished','',now)}
    else if(!expired&&!t.paused){const pairs=arenaPairs(t);if(pairs.length){t.round++;await materialize(db,t,pairs,'main',{},now,rooms);changed=true}}
   }else if(!busy&&!t.paused&&(t.round===0||t.hasAttendance)){
    if(changed&&t.round>0)t.nextAt=Math.max(t.nextAt,now+t.settings.breakSeconds*1000);
    if((forceRound||t.round===0||!t.settings.manualRounds)&&now>=t.nextAt){
     let pairs:{pairs:[string,string|null][];stage:TourFixture['stage'];groups:Record<string,number>};
     const rrCount=t.entries.filter(e=>e.seed>0).length,rrRounds=rrCount%2?rrCount:rrCount-1;
     const groupRounds=Math.max(...[...new Set(t.entries.map(e=>e.group))].filter(Boolean).map(g=>{const n=t.entries.filter(e=>e.group===g&&e.seed>0).length;return n%2?n:n-1}),0);
     if(t.mode==='groups'&&t.stage==='groups'&&t.round>=groupRounds)t.stage='finals';
     if((['swiss','teams'].includes(t.mode)&&t.round>=t.settings.rounds)||(t.mode==='roundrobin'&&t.round>=rrRounds))pairs={pairs:[],stage:t.stage,groups:{}};
     else {try{pairs=roundPairs(t)}catch(error){t.paused=true;tourEvent(t,'system','pairing-paused',(error as Error).message,now);pairs={pairs:[],stage:t.stage,groups:{}};changed=true}}
     if(!t.paused){if(!pairs.pairs.length){t.status='finished';t.finishedAt=now;tourEvent(t,'system','finished','',now)}else{t.round++;await materialize(db,t,pairs.pairs,pairs.stage,pairs.groups,now,rooms);tourEvent(t,'system','round',String(t.round),now)}changed=true}
    }
   }
  }
  if((t.status==='finished'||t.cancelReason==='no-attendance')&&t.settings.repeatDays&&!t.nextId){const id=crypto.randomUUID().replaceAll('-','').slice(0,16);t.nextId=id;clones.push({...t,id,status:'open',code:crypto.randomUUID().replaceAll('-',''),created:now,updated:now,startAt:Math.max(now+3600000,t.startAt+t.settings.repeatDays*86400000),startedAt:0,finishedAt:0,entries:[],fixtures:[],announcements:[],events:[],appeals:[],round:0,stage:t.mode==='groups'?'groups':'main',nextAt:0,paused:false,nextId:undefined,archivedAt:undefined,hasAttendance:undefined,cancelReason:undefined,reminded:undefined});changed=true}
  if(!changed)return row;t.updated=now;
  if(await commitTournament(db,t,row,rooms,edits,clones))return {id:t.id,state:JSON.stringify(t),version:row.version+1};
  row=await db.prepare('SELECT id,state,version FROM tournaments WHERE id=?').bind(t.id).first<TourRow>()||row;
 }
 return row;
}
export function tourView(t:Tournament,uid:string|undefined,admin=false){
 const manager=canManage(t,uid,admin),arbiter=canArbitrate(t,uid,admin),me=t.entries.find(e=>e.uid===uid),lookup=(id:string|null)=>t.entries.find(e=>e.uid===id)?.pid||null;
 const ranks=standings(t),mine=t.fixtures.find(f=>f.score===null&&(f.w===uid||f.b===uid));
 return {...t,reminded:undefined,owner:undefined,roles:undefined,code:manager?t.code:undefined,entries:t.entries.map(e=>({...e,uid:undefined,statusBeforeDisqualification:undefined})),fixtures:t.fixtures.map(f=>({...f,w:lookup(f.w),b:lookup(f.b)})),events:arbiter?t.events.map(e=>({...e,actor:e.actor==='system'?'system':lookup(e.actor)||'organizer'})):undefined,appeals:t.appeals.filter(a=>arbiter||a.uid===uid).map(a=>({...a,uid:lookup(a.uid)})),standings:ranks.map(e=>({...e,uid:undefined})),teams:teamStandings(t),me:me?{pid:me.pid,status:me.status,checked:me.checked,ready:me.ready,team:me.team,muted:me.muted}:null,manager,arbiter,myRoom:mine?.room||null,serverNow:Date.now(),awards:t.status==='finished'?ranks.filter(e=>(e.wins>0||e.byes>0||e.played>0)&&t.entries.find(p=>p.uid===e.uid)?.status!=='disqualified').slice(0,3).map(e=>({rank:e.rank,pid:e.pid,name:e.name,country:e.country})):[]};
}

let maintaining=false,lastMaintenance=0;
export async function runTournamentMaintenance(database:D1Database,env:PushEnv,strict=false){
 if(maintaining||!strict&&Date.now()-lastMaintenance<10000)return;maintaining=true;lastMaintenance=Date.now();
 try{const db=database.withSession('first-primary');const cursor=await db.prepare("SELECT value FROM platform_settings WHERE key='maintenance_tournaments_cursor'").first<{value:string}>();const failures:string[]=[];const rows=await db.prepare("SELECT id,state,version FROM tournaments WHERE id>? AND (json_extract(state,'$.status')='running' OR (json_extract(state,'$.status')='open' AND CAST(json_extract(state,'$.startAt') AS INTEGER)-CAST(json_extract(state,'$.settings.checkinMinutes') AS INTEGER)*60000<=?)) ORDER BY id LIMIT 8").bind(cursor?.value||'',Date.now()).all<TourRow>();for(const row of rows.results){try{await syncTournament(db,row)}catch{failures.push(row.id);console.error(JSON.stringify({event:'tournament_maintenance_failed',tournament:row.id}))}}await db.prepare("INSERT INTO platform_settings(key,value,updated) VALUES('maintenance_tournaments_cursor',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated=excluded.updated").bind(rows.results.length===8?rows.results.at(-1)!.id:'',Date.now()).run();
 const notices=await db.prepare('SELECT id,user_id,payload FROM tournament_notices WHERE (sent=0 OR (sent>1 AND sent<?)) AND attempts<5 ORDER BY created ASC LIMIT 16').bind(Date.now()).all<{id:string;user_id:string;payload:string}>();
 for(let offset=0;offset<notices.results.length;offset+=4)await Promise.all(notices.results.slice(offset,offset+4).map(async n=>{const claimed=await db.prepare('UPDATE tournament_notices SET attempts=attempts+1,sent=? WHERE id=? AND (sent=0 OR (sent>1 AND sent<?))').bind(Date.now()+30000,n.id,Date.now()).run();if(!claimed.meta.changes)return;const content=JSON.parse(n.payload);if(content.roomId){const current=await db.prepare('SELECT state FROM rooms WHERE id=?').bind(content.roomId).first<{state:string}>();const room=current?JSON.parse(current.state) as Room:null;if(!room||roomResult(room)||(room.round||1)!==content.round||room.history.length!==content.ply){await db.prepare('UPDATE tournament_notices SET sent=1,read_at=? WHERE id=?').bind(Date.now(),n.id).run();return}}const suppressed=content.actor&&await db.prepare('SELECT 1 FROM blocks WHERE (owner=? AND target=?) OR (owner=? AND target=?)').bind(content.actor,n.user_id,n.user_id,content.actor).first();let success=!!suppressed;try{if(!suppressed)success=await notifyPlayer(db,n.user_id,env,content)}catch{console.error('Push retry queued')}await db.prepare('UPDATE tournament_notices SET sent=? WHERE id=?').bind(success?1:0,n.id).run()}));
 if(failures.length)throw Error('Tournament maintenance failures: '+failures.join(','));
 }catch(error){console.error('Tournament maintenance pending retry');if(strict)throw error}finally{maintaining=false}
}
