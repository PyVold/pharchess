import {joined} from '../../../lib/game';
import {accessRestriction} from '../../../lib/moderation';
import {env} from 'cloudflare:workers';
import {getPlayerUser} from '../../player-auth';
import {hash,type Room} from '../../../lib/game';
import {blocked,response,payload} from '../../../lib/community';
export const dynamic='force-dynamic';
async function access(id:string,token:string){
 if(!/^[a-f0-9]{12}$/.test(id)||token.length>160)throw Error('ادخل كلاعب الأول');
 const db=env.DB!.withSession('first-primary'),row=await db.prepare('SELECT state FROM rooms WHERE id=?').bind(id).first<{state:string}>();if(!row)throw Error('غرفة غير موجودة');
 const room:Room=JSON.parse(row.state),user=await getPlayerUser(),members=await db.prepare('SELECT user_id,color FROM player_rooms WHERE room_id=?').bind(id).all<{user_id:string;color:'w'|'b'}>();
 const member=members.results.find(p=>p.user_id===user?.userId),secret=token?await hash(token):'';
 const color=member?.color||(secret&&secret===room.secrets.w?'w':secret&&secret===room.secrets.b?'b':null);if(!color||!joined(room))throw Error('الدردشة للاعبين بس بعد بدء المباراة');
 const opponent=members.results.find(p=>p.color!==color);const hidden=!!user&&!!opponent&&await blocked(db,user.userId,opponent.user_id);
 return {db,room,color,hidden};
}
export async function GET(request:Request){try{const id=new URL(request.url).searchParams.get('room')||'',token=request.headers.get('Authorization')?.replace(/^Bearer /,'')||'';const {db,room,color,hidden}=await access(id,token);const rows=await db.prepare('SELECT id,color,body,created FROM room_messages WHERE room_id=? AND (?=0 OR color=?) ORDER BY created DESC,id DESC LIMIT 40').bind(id,hidden?1:0,color).all();return response({messages:rows.results.reverse().map((m:any)=>{const round=[...(room.archives||[]),{round:room.round||1,created:room.created}].filter(r=>r.created<=m.created).sort((a,b)=>b.created-a.created)[0]?.round||1;return {...m,color:((room.round||1)-round)%2?(m.color==='w'?'b':'w'):m.color}}),blocked:hidden})}catch{return response({error:'الدردشة متاحة للاعبي المباراة فقط'},403)}}
export async function POST(request:Request){try{const data=await payload(request),{db,room,color,hidden}=await access(String(data.room),String(data.token||''));if(hidden)return response({error:'الدردشة مقفولة بسبب الحظر'},403);const restriction=await accessRestriction(db,(await getPlayerUser())?.userId,'chat');if(restriction)return response({error:restriction},403);const body=typeof data.body==='string'?data.body.trim().replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,''):'';if(!body||body.length>280)return response({error:'الرسالة من حرف لـ٢٨٠ حرف'},400);const id=crypto.randomUUID(),now=Date.now();const insert=await db.prepare('INSERT INTO room_messages(id,room_id,color,body,created) SELECT ?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM room_messages WHERE room_id=? AND color=? AND created>?)').bind(id,room.id,color,body,now,room.id,color,now-1000).run();if(!insert.meta.changes)return response({error:'استنى لحظة قبل الرسالة اللي بعدها'},429);return response({message:{id,color,body,created:now}})}catch{return response({error:'تعذر إرسال الرسالة'},400)}}
