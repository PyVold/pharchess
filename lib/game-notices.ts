import {clockView,result,type Room} from './game';
import type {Database} from './community';
export function challengeTime(initialMs:number,incrementMs=0){if(initialMs>0&&initialMs<86400000&&incrementMs>0)return initialMs/60000+"+"+incrementMs/1000;return initialMs>=86400000?initialMs/86400000+' أيام لكل نقلة':initialMs>0?initialMs/60000+(initialMs/60000>1&&initialMs/60000<=10?' دقايق':' دقيقة'):'بدون وقت'}
export async function queueGameNotices(db:Database,room:Room,now=Date.now()){
 if(result(room,undefined,now)||!room.secrets.w||!room.secrets.b||room.pc)return;
 const active=room.history.length%2?'b':'w',daily=!!room.clock?.perMove,clock=clockView(room,now),remaining=clock?.remaining[active]||0;
 const types:string[]=[];if(daily)types.push('turn');
 if(clock?.running&&remaining>0&&remaining<=(daily?Math.min(21600000,clock.initialMs*.1):Math.min(120000,clock.initialMs*.2)))types.push('time');
 if(!types.length)return;const recipient=await db.prepare('SELECT user_id FROM player_rooms WHERE room_id=? AND color=?').bind(room.id,active).first<{user_id:string}>();if(!recipient)return;
 const opponent=room.names[active==='w'?'b':'w'],label=room.tournamentTitle||'تحدي مع '+opponent;
 for(const kind of types){const title=kind==='turn'?'دورك في اللعب · '+label:'الوقت قرب يخلص · '+label,body=kind==='turn'?'دورك في '+label+' · '+challengeTime(room.clock?.initialMs||0):'الحق العب في '+label+' · متبقي حوالي '+Math.max(1,Math.ceil(remaining/(daily?3600000:60000)))+(daily?' ساعة':' دقيقة');
 await db.prepare("INSERT OR IGNORE INTO tournament_notices(id,user_id,payload,created) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM rooms WHERE id=? AND json_extract(state,'$.ended') IS NULL AND json_array_length(json_extract(state,'$.history'))=?)").bind('game:'+room.id+':'+(room.round||1)+':'+room.history.length+':'+kind,recipient.user_id,JSON.stringify({title,body,url:'/?room='+room.id,tag:'game-'+room.id+'-'+kind,roomId:room.id,round:room.round||1,ply:room.history.length,kind}),now,room.id,room.history.length).run();
 }
}
export async function runGameReminders(db:Database,now=Date.now()){
 const rows=await db.prepare("SELECT state FROM rooms WHERE json_extract(state,'$.ended') IS NULL AND json_extract(state,'$.secrets.w')<>'' AND json_extract(state,'$.secrets.b')<>'' AND json_extract(state,'$.clock.since') IS NOT NULL ORDER BY CAST(json_extract(state,'$.clock.since') AS INTEGER)+CASE WHEN json_array_length(json_extract(state,'$.history'))%2=0 THEN CAST(json_extract(state,'$.clock.remaining.w') AS INTEGER) ELSE CAST(json_extract(state,'$.clock.remaining.b') AS INTEGER) END ASC LIMIT 100").all<{state:string}>();
 for(const row of rows.results)await queueGameNotices(db,JSON.parse(row.state),now);
}
