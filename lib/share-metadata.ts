import type {Metadata} from 'next';
import type {Room} from './game';
import type {TeamRoom} from './team-room';
import type {SecretKingRoom} from './secret-king';
import {appRoute, validTeamRoom} from './app-navigation';
import {Chess} from 'chess.js';
import {readHistoric,historicKey} from './historic-games';
import {validClassic,validShare} from './shared-game';
import type {Database} from './community';
import type {Tournament, TournamentMode} from './tournament-engine';
export type ShareQuery=Record<string,string|string[]|undefined>;
export const shareOrigin='https://pharchess.com';
export const shareLogo=shareOrigin+'/icons/tut-icon-512.png';
const text=(value:unknown,max=140)=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max):'';
function pgnNames(pgn:string){const c=new Chess();c.loadPgn(pgn);const h=c.getHeaders();return {players:[text(h.White,70),text(h.Black,70)].filter(n=>n&&n!=='?').join(' vs '),date:text(h.Date,20).replace(/\.\?\?/g,''),result:text(h.Result,20)}}
export function shareMetadata(title='PharChess | شطرنج الفراعنة',description='العب الشطرنج، راجع مبارياتك وشاهد أشهر مباريات التاريخ بطابع مصري.',path='/',cover?:{url:string;alt:string}):Metadata{
 const url=shareOrigin+path;
 const image=cover??{url:shareLogo,width:512,height:512,type:'image/png',alt:'PharChess — شطرنج الفراعنة'};
 return {metadataBase:new URL(shareOrigin),title,description,alternates:{canonical:url},openGraph:{type:'website',siteName:'PharChess',locale:'ar_EG',title,description,url,images:[image]},twitter:{card:cover?'summary_large_image':'summary',title,description,images:[cover??{url:shareLogo,alt:'PharChess'}]}};
}
function roomStatus(game: Room) {
 if (game.ended === 'cancelled') return 'غرفة مغلقة';
 if (game.ended) return 'مباراة منتهية';
 return game.secrets?.w && game.secrets?.b ? 'مباراة مباشرة' : 'غرفة مفتوحة';
}

function clockLabel(clock?: Pick<NonNullable<Room['clock']>,'initialMs'|'incrementMs'|'perMove'>) {
 if (!clock) return '';
 if (clock.initialMs === 0) return 'بدون وقت';
 const seconds = clock.initialMs / 1000;
 if (clock.perMove) return (seconds / 86400) + ' يوم لكل نقلة';
 const base = seconds % 60 === 0 ? (seconds / 60) + ' دقيقة' : seconds + ' ثانية';
 return clock.incrementMs ? base + ' + ' + (clock.incrementMs / 1000) + ' ثانية لكل نقلة' : base;
}

async function variantMetadata(id: string, db?: Database) {
 const path = appRoute('team-room', '', '', '', '', {team: id});
 const fallback = shareMetadata('غرفة لعب | PharChess', 'افتح رابط الغرفة على PharChess.', path);
 try {
  const row = await db?.prepare('SELECT state FROM team_rooms WHERE id=?').bind(id).first<{state:string}>();
  if (!row) return fallback;
  const room: TeamRoom | SecretKingRoom = JSON.parse(row.state);
  const mode = 'secretKing' in room ? 'الملك السري' : 'عيان وميت · ٢ ضد ٢';
  const status = roomStatus(room.game);
  return shareMetadata(status + ' · ' + mode + ' | PharChess', [clockLabel(room.game.clock), status === 'غرفة مفتوحة' ? 'افتح رابط الغرفة للانضمام.' : 'افتح رابط المباراة على PharChess.'].filter(Boolean).join(' · '), path);
 } catch {
  return fallback;
 }
}

async function standardRoomMetadata(id: string, invitation: boolean, db?: Database) {
 const path = '/?room=' + id + (invitation ? '&join=1' : '');
 const fallback = shareMetadata((invitation ? 'دعوة لغرفة شطرنج' : 'مباراة شطرنج') + ' | PharChess', 'افتح الرابط على PharChess.', path);
 try {
  const row = await db?.prepare('SELECT state FROM rooms WHERE id=?').bind(id).first<{state:string}>();
  if (!row) return fallback;
  const game: Room = JSON.parse(row.state);
  if (game.lock) return fallback;
  if (game.tournamentId) {
   const event = await db?.prepare('SELECT state FROM tournaments WHERE id=?').bind(game.tournamentId).first<{state:string}>();
   const info = event ? JSON.parse(event.state) : null;
   if (info?.visibility !== 'public' || info.status === 'draft') return fallback;
  }
  const status = roomStatus(game);
  if (game.visibility !== 'public' && !invitation) return fallback;
  const players = game.visibility === 'public' && game.secrets?.w && game.secrets?.b
   ? [text(game.names?.w, 45), text(game.names?.b, 45)].filter(Boolean).join(' vs ')
   : '';
  const title = status + ' · ' + (players || 'شطرنج كلاسيكي');
  const action = status === 'غرفة مفتوحة' ? 'افتح الغرفة للانضمام.' : 'افتح رابط المباراة على PharChess.';
  return shareMetadata(title + ' | PharChess', ['شطرنج كلاسيكي', game.visibility === 'public' ? clockLabel(game.clock) : '', action].filter(Boolean).join(' · '), path);
 } catch {
  return fallback;
 }
}

const tournamentModes:Record<TournamentMode,string>={arena:'Arena',swiss:'Swiss',roundrobin:'دوري كامل',knockout:'خروج المغلوب',groups:'مجموعات ونهائيات',teams:'فرق'};
const tournamentStatuses={open:'التسجيل مفتوح',running:'البطولة جارية',finished:'البطولة انتهت',cancelled:'البطولة اتلغت'};
const tournamentDate=new Intl.DateTimeFormat('ar-EG',{dateStyle:'medium',timeStyle:'short',timeZone:'UTC'});

async function tournamentMetadata(id:string,db?:Database){
 const path='/?tournament='+id;
 const fallback=shareMetadata('بطولة شطرنج | PharChess','تابع بطولات الشطرنج على PharChess.',path);
 try{
  const row=await db?.prepare('SELECT state FROM tournaments WHERE id=?').bind(id).first<{state:string}>();
  if(!row)return fallback;
  const event:Tournament=JSON.parse(row.state);
  if(event.visibility!=='public'||event.status==='draft')return fallback;
  const start=(event.startedAt||event.startAt);
  const date=Number.isFinite(start)&&start>0?tournamentDate.format(start)+' UTC':'';
  const clock=event.settings?clockLabel({initialMs:event.settings.seconds*1000,incrementMs:event.settings.increment*1000}):'';
  const description=[tournamentStatuses[event.status],tournamentModes[event.mode],date,clock,text(event.description,150)].filter(Boolean).join(' · ');
  const title=text(event.title)||'بطولة شطرنج';
  const cover=event.cover&&/^\/api\/tournament-cover\?id=[a-f0-9]{32}$/.test(event.cover)
   ?{url:shareOrigin+event.cover,alt:title}
   :undefined;
  return shareMetadata(title+' | PharChess',description,path,cover);
 }catch{
  return fallback;
 }
}

export async function pageShareMetadata(query:ShareQuery,db?:Database):Promise<Metadata>{
 const section=text(query.section,30),classic=text(query.classic,40),shared=text(query.share,40),room=text(query.room,20),tournament=text(query.tournament,20);
 if (section === 'team-room' && validTeamRoom(query.team)) return variantMetadata(query.team, db);
 if (section === 'team-room' && query.mode === 'secret-king') return shareMetadata('الملك السري | PharChess', 'افتح غرفة الملك السري على PharChess.', '/?section=team-room&mode=secret-king');
 if (section === 'team-room') return shareMetadata('عيان وميت · ٢ ضد ٢ | PharChess', 'افتح غرفة فريق على PharChess.', '/?section=team-room');
 try{
  if(section==='classics'&&validClassic(classic)){
   const path='/?section=classics&classic='+classic;
   const row=await db?.prepare('SELECT value FROM platform_settings WHERE key=?').bind(historicKey).first<{value:string}>();
   const game=readHistoric(row?.value).games.find(g=>g.id===classic);
   if(game){const info=pgnNames(game.pgn);return shareMetadata(text(game.title.ar)+' | PharChess',text(info.players+' · '+info.date+' — شاهد المباراة التاريخية نقلة بنقلة على PharChess.',280),path)}
   return shareMetadata('مباريات تاريخية | PharChess','شاهد أشهر مباريات الشطرنج نقلة بنقلة.',path);
  }
  if(section==='shared'&&validShare(shared)){
   const path='/?section=shared&share='+shared;
   const game=await db?.prepare('SELECT pgn FROM shared_games WHERE id=?').bind(shared).first<{pgn:string}>();
   if(game){const info=pgnNames(game.pgn);return shareMetadata((info.players||'مباراة مشتركة')+' | PharChess',text('مباراة مشتركة · شاهد النقلات على PharChess. '+info.result+' · '+info.date,280),path)}
   return shareMetadata('مباراة مشتركة | PharChess','افتح المباراة وشاهد النقلات على PharChess.',path);
  }
  if (/^[a-f0-9]{12}$/.test(room)) return standardRoomMetadata(room, query.join === '1', db);
  if(/^[a-f0-9]{16}$/.test(tournament))return tournamentMetadata(tournament,db);
  const titles:Record<string,string>={classics:'مباريات تاريخية',shared:'مباراة مشتركة',training:'تدريب الشطرنج',custom:'تشكيلة شطرنج خاصة',tournaments:'بطولات الشطرنج',live:'شاهد المباريات',ratings:'تصنيف اللاعبين'};
  return titles[section]?shareMetadata(titles[section]+' | PharChess',undefined,'/?section='+section):shareMetadata();
 }catch{return shareMetadata()}
}
