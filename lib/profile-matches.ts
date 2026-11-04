import type {Database} from './community';
export async function opponentProfiles(db:Database,uid:string){
 const rows=await db.prepare('SELECT p.room_id,s.public_id FROM player_rooms p JOIN social_profiles s ON s.user_id=p.user_id WHERE p.user_id<>? AND EXISTS(SELECT 1 FROM player_rooms mine WHERE mine.room_id=p.room_id AND mine.user_id=?)').bind(uid,uid).all<{room_id:string;public_id:string}>();return new Map(rows.results.map(r=>[r.room_id,r.public_id]));
}
