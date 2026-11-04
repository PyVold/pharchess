import {computerMoveDue} from '../../../lib/pc-match';
import {roomAccess} from '../../../lib/room-access';
import {getPlayerUser} from '../../player-auth';
import {spectatorState} from '../../../lib/spectator';
import {finishRoom} from '../../../lib/results';
import {env} from 'cloudflare:workers';
import {firstReplyDeadline,state,clockView,result,type Room} from '../../../lib/game';
export const dynamic='force-dynamic';
export async function GET(request:Request){
 const id=new URL(request.url).searchParams.get('room');if(!id||!/^[a-f0-9]{12}$/.test(id)||!env.DB)return new Response('Invalid room',{status:400});
 // Each tick must see newly committed moves, not a replica pinned by an earlier read.
 const database=env.DB,encoder=new TextEncoder();let cleanup=()=>{};let stop=false,timer:ReturnType<typeof setTimeout>|undefined;
 const initial=await database.prepare('SELECT state FROM rooms WHERE id=?').bind(id).first<{state:string}>();if(!initial)return new Response('Not found',{status:404});const initialRoom:Room=JSON.parse(initial.state),viewer=initialRoom.tournamentId?await getPlayerUser():null,playing=initialRoom.tournamentId&&initialRoom.spectatorDelayMs&&viewer?await database.prepare('SELECT 1 FROM player_rooms WHERE room_id=? AND user_id=?').bind(id,viewer.userId).first():null;const allowed=await roomAccess(database,initialRoom,request,viewer,env.SITE_ADMIN_EMAIL)||(!initialRoom.tournamentId&&!!initialRoom.lock&&await roomAccess(database,initialRoom,request,await getPlayerUser(),env.SITE_ADMIN_EMAIL));if(!allowed)return new Response('Locked',{status:403,headers:{'Cache-Control':'no-store'}});
 const stream=new ReadableStream({start(controller){let version=-1,heartbeat=0;const started=Date.now();const end=()=>{if(stop)return;stop=true;clearTimeout(timer);request.signal.removeEventListener('abort',end);try{controller.close()}catch{}};cleanup=end;request.signal.addEventListener('abort',end,{once:true});if(request.signal.aborted){end();return}
  async function tick(){if(stop)return;try{let row=await database.prepare('SELECT state,version FROM rooms WHERE id=?').bind(id).first<{state:string;version:number}>();if(!row){controller.enqueue(encoder.encode('event: missing\ndata: {}\n\n'));end();return}if(stop)return;const now=Date.now();const original:Room=JSON.parse(row.state),cv=clockView(original,now);if(!original.ended&&(computerMoveDue(original,now)||cv?.running&&cv.remaining[cv.active]<=0||firstReplyDeadline(original)!==null&&now>=firstReplyDeadline(original)!))row=await finishRoom(database,id!,row,now);const room:Room=JSON.parse(row.state);if(row.version!==version||(!playing&&room.tournamentId&&room.spectatorDelayMs&&now-heartbeat>2300)){version=row.version;controller.enqueue(encoder.encode('data: '+JSON.stringify(!playing&&room.tournamentId&&room.spectatorDelayMs?spectatorState(room,version,now):state(room,version,now))+'\n\n'));heartbeat=now}else if(now-heartbeat>2300){const clock=clockView(room,now),expired=clock?.running&&clock.remaining[clock.active]<=0;controller.enqueue(encoder.encode('data: '+JSON.stringify({unchanged:true,version,serverNow:now,clock:expired?{...clock,running:false}:clock,result:expired?result(room,undefined,now):room.ended||undefined})+'\n\n'));heartbeat=now}if(now-started>24000){end();return}}catch{end();return}if(!stop)timer=setTimeout(tick,450)}
  controller.enqueue(encoder.encode('retry: 800\n\n'));tick();},cancel(){cleanup()}});
 return new Response(stream,{headers:{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-cache, no-transform','X-Accel-Buffering':'no'}});
}
