import type {Metadata} from 'next';
import type {Room} from './game';
import {Chess} from 'chess.js';
import {readHistoric,historicKey} from './historic-games';
import {validClassic,validShare} from './shared-game';
import type {Database} from './community';
export type ShareQuery=Record<string,string|string[]|undefined>;
export const shareOrigin='https://pharchess.com';
export const shareLogo=shareOrigin+'/icons/tut-icon-512.png';
const text=(value:unknown,max=140)=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max):'';
function pgnNames(pgn:string){const c=new Chess();c.loadPgn(pgn);const h=c.getHeaders();return {players:[text(h.White,70),text(h.Black,70)].filter(n=>n&&n!=='?').join(' vs '),date:text(h.Date,20).replace(/\.\?\?/g,''),result:text(h.Result,20)}}
export function shareMetadata(title='PharChess | شطرنج الفراعنة',description='العب الشطرنج، راجع مبارياتك وشاهد أشهر مباريات التاريخ بطابع مصري.',path='/'):Metadata{
 const url=shareOrigin+path,images=[{url:shareLogo,width:512,height:512,type:'image/png',alt:'PharChess — شطرنج الفراعنة'}];
 return {metadataBase:new URL(shareOrigin),title,description,alternates:{canonical:url},openGraph:{type:'website',siteName:'PharChess',locale:'ar_EG',title,description,url,images},twitter:{card:'summary',title,description,images:[{url:shareLogo,alt:'PharChess'}]}};
}
export async function pageShareMetadata(query:ShareQuery,db?:Database):Promise<Metadata>{
 const section=text(query.section,30),classic=text(query.classic,40),shared=text(query.share,40),room=text(query.room,20),tournament=text(query.tournament,20);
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
   if(game){const info=pgnNames(game.pgn);return shareMetadata((info.players||'مباراة مشتركة')+' | PharChess',text('شاهد المباراة نقلة بنقلة على PharChess. '+info.result+' · '+info.date,280),path)}
   return shareMetadata('مباراة مشتركة | PharChess','افتح المباراة وشاهد النقلات على PharChess.',path);
  }
  if(/^[a-f0-9]{12}$/.test(room)){
   const path='/?room='+room;
   const row=await db?.prepare('SELECT state FROM rooms WHERE id=?').bind(room).first<{state:string}>();
   const game:Room|null=row?JSON.parse(row.state):null;
   let publicTournament=true;if(game?.tournamentId){const event=await db?.prepare('SELECT state FROM tournaments WHERE id=?').bind(game.tournamentId).first<{state:string}>();const info=event?JSON.parse(event.state):null;publicTournament=info?.visibility==='public'&&info.status!=='draft'}
   // Password rooms and private rooms keep player details out of public link previews.
   if(game&&game.visibility==='public'&&!game.lock&&publicTournament){const players=[text(game.names?.w,70),text(game.names?.b,70)].filter(Boolean).join(' vs ');return shareMetadata((players||'مباراة شطرنج')+' | PharChess','افتح المباراة على PharChess — شطرنج بطابع مصري.',path)}
   return shareMetadata('مباراة شطرنج | PharChess','افتح رابط المباراة على PharChess.',path);
  }
  if(/^[a-f0-9]{16}$/.test(tournament)){
   const row=await db?.prepare('SELECT state FROM tournaments WHERE id=?').bind(tournament).first<{state:string}>(),game=row?JSON.parse(row.state):null;
   if(game?.visibility==='public'&&game.status!=='draft')return shareMetadata(text(game.title)+' | PharChess','تابع البطولة والمباريات والنتائج على PharChess.','/?tournament='+tournament);
   return shareMetadata('بطولة شطرنج | PharChess','تابع بطولات الشطرنج على PharChess.','/?tournament='+tournament);
  }
  const titles:Record<string,string>={classics:'مباريات تاريخية',shared:'مباراة مشتركة',training:'تدريب الشطرنج',custom:'تشكيلة شطرنج خاصة',tournaments:'بطولات الشطرنج',live:'شاهد المباريات',ratings:'تصنيف اللاعبين'};
  return titles[section]?shareMetadata(titles[section]+' | PharChess',undefined,'/?section='+section):shareMetadata();
 }catch{return shareMetadata()}
}
