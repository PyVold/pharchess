import type {Room} from './game';
import type {Database} from './community';
export function pendingDeadline(room:Room){return room.ended||room.secrets.w&&room.secrets.b?null:room.created+((room.clock?.initialMs||0)>=86400000?86400000:600000)}
/** Atomic predicates prevent expiry from cancelling a room whose opponent already joined. */
export async function expirePendingGames(db:Database,now=Date.now(),id?:string){
 const filter=id?' AND id=?':'';
 const update=db.prepare("UPDATE rooms SET state=json_set(state,'$.ended','cancelled','$.cancelReason','acceptance-expired','$.updated',?),version=version+1 WHERE json_extract(state,'$.ended') IS NULL AND (json_extract(state,'$.secrets.w')='' OR json_extract(state,'$.secrets.b')='') AND CAST(json_extract(state,'$.created') AS INTEGER)+CASE WHEN COALESCE(CAST(json_extract(state,'$.clock.initialMs') AS INTEGER),0)>=86400000 THEN 86400000 ELSE 600000 END<=?"+filter);
 const args=id?[now,now,id]:[now,now];
 await db.batch([update.bind(...args),db.prepare("UPDATE invitations SET status='dismissed' WHERE status='pending' AND EXISTS(SELECT 1 FROM rooms r WHERE r.id=invitations.room_id AND json_extract(r.state,'$.cancelReason')='acceptance-expired')"+(id?' AND room_id=?':'')).bind(...(id?[id]:[])),db.prepare("UPDATE tournament_notices SET sent=1,read_at=? WHERE EXISTS(SELECT 1 FROM rooms r WHERE json_extract(r.state,'$.cancelReason')='acceptance-expired' AND json_extract(tournament_notices.payload,'$.tag')='challenge-'||r.id"+(id?' AND r.id=?':'')+")").bind(...(id?[now,id]:[now]))]);
}
