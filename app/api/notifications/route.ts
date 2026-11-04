import {validPushKeys} from '../../../lib/push-encryption';
import {env} from 'cloudflare:workers';
import {getPlayerUser} from '../../player-auth';
import {payload,response,limited} from '../../../lib/community';
import {validPushEndpoint,notifyPlayer} from '../../../lib/push';
export const dynamic='force-dynamic';
export async function GET(){const user=await getPlayerUser();return response({signedIn:!!user,publicKey:env.WEB_PUSH_PRIVATE_KEY?env.WEB_PUSH_PUBLIC_KEY||null:null})}
export async function POST(request:Request){try{const user=await getPlayerUser();if(!user)return response({error:'sign_in'},401);const data=await payload(request),db=env.DB!.withSession('first-primary');if(await limited(db,'push:'+user.userId,10))return response({error:'rate_limit'},429);if(data.action==='test'){const sub=await db.prepare('SELECT 1 FROM push_subscriptions WHERE user_id=?').bind(user.userId).first();if(!sub)return response({error:'no_subscription'},409);const ok=await notifyPlayer(db,user.userId,env,{title:'Pharaoh Chess',body:'الإشعارات شغالة — Notifications are working',url:'/?section=settings',tag:'push-test'});return response({ok},ok?200:503)}if(!validPushEndpoint(data.endpoint))return response({error:'invalid_endpoint'},400);
 if(data.action==='status'){if(validPushKeys(data.keys))await db.prepare('UPDATE push_subscriptions SET p256dh=?,auth=? WHERE endpoint=? AND user_id=?').bind(data.keys.p256dh,data.keys.auth,data.endpoint,user.userId).run();return response({enabled:!!await db.prepare('SELECT 1 FROM push_subscriptions WHERE endpoint=? AND user_id=?').bind(data.endpoint,user.userId).first()})};
 if(data.action==='disable'){await db.prepare('DELETE FROM push_subscriptions WHERE endpoint=? AND user_id=?').bind(data.endpoint,user.userId).run();return response({ok:true})}
 if(data.action==='enable'&&!validPushKeys(data.keys))return response({error:'invalid_keys'},400);
 if(data.action!=='enable'||!env.WEB_PUSH_PRIVATE_KEY||!env.WEB_PUSH_PUBLIC_KEY)return response({error:'unavailable'},503);
 // An endpoint belongs to one signed-in account on a device. Rebinding on explicit opt-in prevents cross-account alerts.
 await db.prepare('INSERT INTO push_subscriptions(endpoint,user_id,p256dh,auth,created) VALUES(?,?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET user_id=excluded.user_id,p256dh=excluded.p256dh,auth=excluded.auth,created=excluded.created').bind(data.endpoint,user.userId,validPushKeys(data.keys)?data.keys.p256dh:'',validPushKeys(data.keys)?data.keys.auth:'',Date.now()).run();
 await db.prepare('DELETE FROM push_subscriptions WHERE user_id=? AND endpoint NOT IN (SELECT endpoint FROM push_subscriptions WHERE user_id=? ORDER BY created DESC LIMIT 5)').bind(user.userId,user.userId).run();return response({ok:true});
 }catch{return response({error:'notification_failed'},400)}}
