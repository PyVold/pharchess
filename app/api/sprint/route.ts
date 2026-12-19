import {env} from 'cloudflare:workers';
import {getPlayerUser} from '../../player-auth';
import {ensureProfile,limited,payload,response} from '../../../lib/community';
import {decode,encode} from '../../../lib/sprint-invite';
import {recordSprint,sprintRanking,verifySprint} from '../../../lib/sprint-results';
import {accessRestriction} from '../../../lib/moderation';

export const dynamic='force-dynamic';
function valid(token:unknown){
 if(typeof token!=='string')return null;
 const race=decode(token);
 return race&&encode(race.seed,race.splits)===token?race:null;
}
export async function GET(request:Request){
 const query=new URL(request.url).searchParams,race=query.get('race'),offset=Number(query.get('offset'));
 if(!valid(race)||!Number.isSafeInteger(offset)||offset<0)return response({},400);
 const rows=await env.DB!.withSession('first-primary').prepare(sprintRanking).bind(race,offset).all();
 return response(rows.results);
}
export async function POST(request:Request){
 let data;
 try{data=await payload(request)}catch{return response({},400)}
 const race=valid(data?.race);
 if(!race||typeof data.guest!=='string'||!/^([a-f0-9]{8}-[a-f0-9-]{27})$/.test(data.guest))return response({},400);
 const db=env.DB!.withSession('first-primary'),user=await getPlayerUser();
 if(await limited(db,'sprint:'+ (user?.userId||request.headers.get('CF-Connecting-IP')||'anon'),30))return response({},429);
 if(user&&await accessRestriction(db,user.userId,'play',false))return response({},403);
 const score=verifySprint(race.seed,data.moves,data.elapsed);
 if(score===null)return response({},400);
 if(user)await ensureProfile(db,user.userId,user.fullName||'Player');
 const identity=user?'member:'+user.userId:'guest:'+data.guest;
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(data.race+':'+identity));
 const key=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
 await db.prepare(recordSprint).bind(data.race,key,user?.userId??null,score,Date.now()).run();
 return response({ok:true});
}
