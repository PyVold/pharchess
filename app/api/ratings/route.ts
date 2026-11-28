import {finishRoom,type ResultRow} from '../../../lib/results';
import type {Room} from '../../../lib/game';
import {getPlayerUser} from '../../player-auth';
import {roomAccess} from '../../../lib/room-access';
import {env} from 'cloudflare:workers';
export const dynamic='force-dynamic';
export async function GET(request:Request){
 try{
  if(!env.DB)throw Error();const db=env.DB.withSession('first-primary'),url=new URL(request.url),category=url.searchParams.get('category')||'rapid';
  if(!['bullet','blitz','rapid'].includes(category))return Response.json({error:'Invalid category'},{status:400});
  const room=url.searchParams.get('room');
  if(room){
   if(!/^[a-f0-9]{12}$/.test(room))return Response.json({error:'Invalid room'},{status:400});
   const protectedRoom=await db.prepare('SELECT state,version FROM rooms WHERE id=?').bind(room).first<{state:string;version:number}>();if(!protectedRoom||!await roomAccess(db,JSON.parse(protectedRoom.state),request,await getPlayerUser(),env.SITE_ADMIN_EMAIL))return Response.json({error:'الغرفة مقفولة بكلمة سر'},{status:403,headers:{'Cache-Control':'no-store'}});
   let current:Room=JSON.parse(protectedRoom.state);
   const requestedRound=url.searchParams.get('round');
   if(requestedRound!==null&&Number(requestedRound)!==(current.round||1))return Response.json({error:'Round changed'},{status:409,headers:{'Cache-Control':'no-store'}});
   // Recover a pending result through the same idempotent settlement path.
   if(current.ended)current=JSON.parse((await finishRoom(db,room,protectedRoom)).state);
   const record=current.ended?await db.prepare('SELECT * FROM match_results WHERE room_id=? AND round=?').bind(room,current.round||1).first<ResultRow>():null;
   const rows=await db.prepare('SELECT p.color,p.user_id,COALESCE(r.rating,1200) rating,COALESCE(r.games,0) games FROM player_rooms p LEFT JOIN player_ratings r ON r.user_id=p.user_id AND r.category=? WHERE p.room_id=?').bind(category,room).all<{color:string;user_id:string;rating:number;games:number}>();
   const players=rows.results.map(({user_id,...p})=>{
    const white=record?.white_user_id===user_id,participant=white||record?.black_user_id===user_id;
    const settled=!!record?.rating_nonce&&record.category===category&&participant;
    const eligible=current.ended&&current.ended!=='cancelled'&&current.rated&&current.history.length>=2;
    const change=settled?(white?record!.white_delta!:(record!.black_delta??-(record!.white_delta||0))):current.ended&&!eligible?0:null;
    const before=settled?(white?record!.white_before:record!.black_before):null;
    return {...p,rating:before!=null&&change!=null?before+change:p.rating,change,status:!current.ended?'playing':settled?'rated':eligible?'pending':'unrated'};
   });
   return Response.json({players,round:current.round||1},{headers:{'Cache-Control':'no-store'}});
  }
  const rows=await db.prepare(`SELECT s.public_id,s.country,COALESCE(p.display_name,'Player') name,r.rating,r.games,r.wins,r.draws,r.losses
   FROM player_ratings r LEFT JOIN player_profiles p ON p.user_id=r.user_id LEFT JOIN social_profiles s ON s.user_id=r.user_id
   WHERE r.category=? AND r.games>0 ORDER BY r.rating DESC,r.games DESC,r.id ASC LIMIT 50`).bind(category).all();
  return Response.json({category,players:rows.results.map((r,i)=>({...r,rank:i+1}))},{headers:{'Cache-Control':'no-store'}});
 }catch{return Response.json({error:'تعذر تحميل التقييمات'},{status:503})}
}
