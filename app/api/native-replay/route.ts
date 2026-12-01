import {Chess} from 'chess.js';
import {env} from 'cloudflare:workers';
import {getPlayerUser} from '../../player-auth';
import {historicKey,readHistoric} from '../../../lib/historic-games';
import {roomAccess} from '../../../lib/room-access';
import {hash,type Room} from '../../../lib/game';
import {limited,response} from '../../../lib/community';
import {validShare} from '../../../lib/shared-game';
export const dynamic='force-dynamic';
export async function GET(request:Request){try{
 const db=env.DB!.withSession('first-primary'),query=new URL(request.url).searchParams;
 if(await limited(db,'native-replay:'+await hash(request.headers.get('CF-Connecting-IP')||'unknown'),40))return response({error:'طلبات كتير. استنى دقيقة'},429);
 let pgn='',title='';
 const classic=query.get('classic'),roomId=query.get('room'),share=query.get('share');
 if(classic){const saved=await db.prepare('SELECT value FROM platform_settings WHERE key=?').bind(historicKey).first<{value:string}>();const game=readHistoric(saved?.value).games.find(g=>g.id===classic);if(!game)return response({error:'المباراة مش موجودة'},404);pgn=game.pgn;title=game.title.ar}
 else if(share&&validShare(share)){
  const saved=await db.prepare('SELECT pgn FROM shared_games WHERE id=?').bind(share).first<{pgn:string}>();
  if(!saved)return response({error:'المباراة مش موجودة'},404);
  pgn=saved.pgn;
 }
 else if(roomId&&/^[a-f0-9]{12}$/.test(roomId)){
  const row=await db.prepare('SELECT state FROM rooms WHERE id=?').bind(roomId).first<{state:string}>();if(!row)return response({error:'المباراة مش موجودة'},404);
  const room:Room=JSON.parse(row.state),user=await getPlayerUser();
  if(!await roomAccess(db,room,request,user,env.SITE_ADMIN_EMAIL))return response({error:'المباراة خاصة'},403);
  if(!room.ended)return response({error:'المراجعة متاحة بعد انتهاء المباراة'},400);
  const record=await db.prepare('SELECT snapshot FROM match_results WHERE room_id=? AND round=?').bind(roomId,Number(query.get('round'))||room.round||1).first<{snapshot:string}>();
  const snapshot=record?JSON.parse(record.snapshot):room,c=new Chess();for(const move of snapshot.history)c.move(move);c.header('White',snapshot.names.w,'Black',snapshot.names.b);pgn=c.pgn();title=snapshot.names.w+' — '+snapshot.names.b;
 }else return response({error:'المباراة مش موجودة'},400);
 const c=new Chess();c.loadPgn(pgn);const moves=c.history({verbose:true});
 const headers=c.getHeaders();
 return response({title:title||headers.White+' — '+headers.Black,headers,moves:moves.map(m=>m.san),positions:[moves[0]?.before||c.fen(),...moves.map(m=>m.after)],pgn});
}catch{return response({error:'تعذر تحميل المباراة'},503)}}
