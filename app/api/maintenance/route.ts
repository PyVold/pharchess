import {queueScheduledStarts} from '../../../lib/scheduled-matches';
import {maintainBroadcasts} from '../../../lib/broadcast';
import {expirePendingGames} from '../../../lib/pending-games';
import {runGameReminders} from '../../../lib/game-notices';
import {processEmailQueue} from '../../../lib/email';
import {env} from 'cloudflare:workers';
import {maintainRooms} from '../../../lib/room-maintenance';
import {hash} from '../../../lib/game';
import {equal} from '../../../lib/room-access';
import {runTournamentMaintenance} from '../../../lib/tournaments';
import {dailyBackup} from '../../../lib/backup';
import {response} from '../../../lib/community';
export const dynamic='force-dynamic';
async function authorized(request:Request){
 const secret=(env as unknown as {TOURNAMENT_CRON_SECRET?:string}).TOURNAMENT_CRON_SECRET,token=request.headers.get('Authorization')?.replace(/^Bearer /,'')||'';
 return !!secret&&token.length<=128&&equal(await hash(token),await hash(secret));
}
export async function GET(request:Request){if(!await authorized(request))return response({error:'Unauthorized'},401);const status=await env.DB!.prepare("SELECT started,finished,status FROM maintenance_status WHERE id='tournaments'").first();return response({status})}
export async function POST(request:Request){
 if(!await authorized(request))return response({error:'Unauthorized'},401);
 const db=env.DB!.withSession('first-primary'),now=Date.now();
 // A lease bounds duplicate scheduler deliveries across Worker isolates.
 const claimed=await db.prepare("INSERT INTO maintenance_status(id,started,status) VALUES('tournaments',?,'running') ON CONFLICT(id) DO UPDATE SET started=excluded.started,status='running' WHERE maintenance_status.started<? RETURNING id").bind(now,now-45000).first();
 if(!claimed)return response({ok:true,skipped:true});
 const failures:string[]=[];
 const step=async(name:string,run:()=>Promise<unknown>)=>{try{await run()}catch{failures.push(name);console.error(JSON.stringify({event:'maintenance_step_failed',step:name}))}};
 await step('broadcasts',()=>maintainBroadcasts(db,env));
 await step('pending',()=>expirePendingGames(db,now));
 await step('rooms',async()=>{const report=await maintainRooms(db,now);if(report.failed)failures.push('room-errors')});
 await step('reminders',()=>runGameReminders(db,now));
 await step('scheduled_matches',()=>queueScheduledStarts(db,now));
 await step('tournaments',()=>runTournamentMaintenance(env.DB!,env,true));
 await step('email',()=>processEmailQueue(env.DB!,env));
 if(env.BUCKET)await step('backup',()=>dailyBackup(env.DB!,env.BUCKET!));
 const finished=Date.now();await db.prepare("UPDATE maintenance_status SET finished=?,status=? WHERE id='tournaments' AND started=?").bind(finished,failures.length?'failed':'ok',now).run();
 return response({ok:!failures.length,finished,failures},failures.length?503:200);
}
