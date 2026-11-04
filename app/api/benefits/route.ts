import {env} from 'cloudflare:workers';
import {getPlayerUser} from '../../player-auth';
import {response,payload,limited} from '../../../lib/community';
import {benefits} from '../../../lib/benefits';
export const dynamic='force-dynamic';
export async function GET(){try{const user=await getPlayerUser();return response(await benefits(env.DB!.withSession('first-primary'),user?.userId||null))}catch{return response({error:'Unable to load benefits'},503)}}
export async function POST(request:Request){try{const data=await payload(request),user=await getPlayerUser();if(!user)return response({error:'Sign in first'},401);const db=env.DB!.withSession('first-primary');if(await limited(db,'benefits:'+user.userId,30))return response({error:'Try again shortly'},429);const value=await benefits(db,user.userId),set=String(data.set||'');if(set&&!value.available.includes(set as never))return response({error:'This piece set is locked'},403);await db.prepare("INSERT INTO player_rewards(user_id,title,skin) VALUES(?,'',?) ON CONFLICT(user_id) DO UPDATE SET skin=excluded.skin").bind(user.userId,set).run();return response({...value,activeSet:set})}catch{return response({error:'Unable to save piece set'},400)}}
