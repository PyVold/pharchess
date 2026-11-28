import {computerMoveDue} from '../../../lib/pc-match';
import {guestPlayerId,guestToken,roomAccess} from '../../../lib/room-access';
import {getPlayerUser} from '../../player-auth';
import {spectatorState} from '../../../lib/spectator';
import {finishRoom} from '../../../lib/results';
import {env} from 'cloudflare:workers';
import {firstReplyDeadline,joined,state,clockView,result,type Room} from '../../../lib/game';
export const dynamic='force-dynamic';
export async function GET(request:Request){
 const params=new URL(request.url).searchParams,id=params.get('room');if(!id||!/^[a-f0-9]{12}$/.test(id)||!env.DB)return new Response('Invalid room',{status:400});
 // Each tick must see newly committed moves, not a replica pinned by an earlier read.
 const database=env.DB,encoder=new TextEncoder();let cleanup=()=>{};let stop=false,timer:ReturnType<typeof setTimeout>|undefined;
 const initial=await database.prepare('SELECT state FROM rooms WHERE id=?').bind(id).first<{state:string}>();
 if(!initial)return new Response('Not found',{status:404});
 const initialRoom:Room=JSON.parse(initial.state);
 const browserId=params.get('viewer')||'';
 const watching=/^[a-f0-9-]{36}$/.test(browserId);
 let viewer=initialRoom.tournamentId?await getPlayerUser():watching?await getPlayerUser().catch(()=>null):null;
 let allowed=await roomAccess(database,initialRoom,request,viewer,env.SITE_ADMIN_EMAIL);
 if(!allowed&&!initialRoom.tournamentId&&initialRoom.lock&&!watching){
  viewer=await getPlayerUser();
  allowed=await roomAccess(database,initialRoom,request,viewer,env.SITE_ADMIN_EMAIL);
 }
 if(!allowed)return new Response('Locked',{status:403,headers:{'Cache-Control':'no-store'}});
 const guest=watching&&!viewer?guestToken(request):null;
 const memberId=viewer?.userId||(guest?await guestPlayerId(guest):null);
 const membership=memberId?await database.prepare('SELECT 1 FROM player_rooms WHERE room_id=? AND user_id=?').bind(id,memberId).first():null;
 const playing=!!(initialRoom.tournamentId&&viewer&&membership);
 const watcher=watching&&!membership?(memberId||'browser:'+browserId):null;
 const stream=new ReadableStream({
  start(controller){
   let version=-1,heartbeat=0,presenceAt=0,countAt=0;
   const started=Date.now();
   const emit=(data:unknown,event?:string)=>{
    if(!stop)controller.enqueue(encoder.encode((event?'event: '+event+'\n':'')+'data: '+JSON.stringify(data)+'\n\n'));
   };
   const end=()=>{
    if(stop)return;
    stop=true;
    clearTimeout(timer);
    request.signal.removeEventListener('abort',end);
    try{controller.close()}catch{}
   };
   cleanup=end;
   request.signal.addEventListener('abort',end,{once:true});
   if(request.signal.aborted){end();return}
   async function tick(){
    if(stop)return;
    try{
     let row=await database.prepare('SELECT state,version FROM rooms WHERE id=?').bind(id).first<{state:string;version:number}>();
     if(!row){emit({},'missing');end();return}
     if(stop)return;
     const now=Date.now(),original:Room=JSON.parse(row.state),cv=clockView(original,now);
     if(!original.ended&&(computerMoveDue(original,now)||cv?.running&&cv.remaining[cv.active]<=0||firstReplyDeadline(original)!==null&&now>=firstReplyDeadline(original)!))row=await finishRoom(database,id!,row,now);
     const room:Room=JSON.parse(row.state),delayed=!playing&&room.tournamentId&&room.spectatorDelayMs;
     if(row.version!==version||delayed&&now-heartbeat>2300){
      version=row.version;
      emit(delayed?spectatorState(room,version,now):state(room,version,now));
      heartbeat=now;
     }else if(now-heartbeat>2300){
      const clock=clockView(room,now),expired=clock?.running&&clock.remaining[clock.active]<=0;
      emit({unchanged:true,version,serverNow:now,clock:expired?{...clock,running:false}:clock,result:expired?result(room,undefined,now):room.ended||undefined});
      heartbeat=now;
     }
     if(!stop&&joined(room)&&!room.ended){
      try{
       if(watcher&&now>=presenceAt){
        presenceAt=now+5000;
        await database.prepare('INSERT INTO room_spectators (room_id,viewer,seen) VALUES (?,?,?) ON CONFLICT(room_id,viewer) DO UPDATE SET seen=MAX(seen,excluded.seen)').bind(id,watcher,now).run();
       }
       if(params.has('viewer')&&now>=countAt&&!stop){
        countAt=now+3000;
        const live=await database.prepare('SELECT COUNT(*) AS total FROM room_spectators WHERE room_id=? AND seen>?').bind(id,now-12000).first<{total:number}>();
        emit(live?.total??0,'spectators');
       }
      }catch{/* Presence failures leave the game stream connected. */}
     }
     if(now-started>24000){end();return}
     if(!stop)timer=setTimeout(tick,room.ended||!joined(room)?1500:450);
    }catch{end()}
   }
   controller.enqueue(encoder.encode('retry: 800\n\n'));
   void tick();
  },
  cancel(){cleanup()},
 });
 return new Response(stream,{headers:{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-cache, no-transform','X-Accel-Buffering':'no'}});
}
