import {env} from 'cloudflare:workers';
import {response} from '../../../lib/community';
import {inventory} from '../../../lib/rewards';
export const dynamic='force-dynamic';
export async function GET(request:Request){try{
 const ids=[...new Set((new URL(request.url).searchParams.get('players')||'').split(',').filter(Boolean))];
 if(ids.length>40||ids.some(id=>! /^[a-z0-9_-]{1,80}$/i.test(id)))return response({error:'Invalid players'},400);
 const db=env.DB!.withSession('first-primary'),badges:Record<string,unknown>={},titles:Record<string,unknown>={};
 // Only public achievements are returned, including when a private tournament winner is queried.
 for(const id of ids){const row=await db.prepare('SELECT user_id FROM social_profiles WHERE public_id=?').bind(id).first<{user_id:string}>();const awards=row?await inventory(db,row.user_id,true):null;badges[id]=awards?.activeBadge||null;titles[id]=awards?.activeTitleAward||null}
 return response({badges,titles});
 }catch{return response({error:'Unable to load winner emblems'},503)}}
