import {openVariantRoomSql,roomInviteLifetime} from './pending-games';
import {searchCleanup} from './usage';
import type {Database} from './community';
import {finishRoom,type RoomRow,settleRating} from './results';

/** Persist the scan position: live long games and broken rows cannot starve later rooms. */
export async function maintainRooms(db:Database,now=Date.now(),limit=30){
 const saved=await db.prepare("SELECT value FROM platform_settings WHERE key='maintenance_rooms_cursor'").first<{value:string}>();
 const rows=await db.prepare(`SELECT r.id,r.state,r.version FROM rooms r WHERE r.id>? AND CASE WHEN json_valid(r.state) THEN
 (json_extract(r.state,'$.tournamentId') IS NULL OR NOT EXISTS(SELECT 1 FROM tournaments t WHERE t.id=json_extract(r.state,'$.tournamentId') AND json_extract(t.state,'$.status') NOT IN ('finished','cancelled'))) AND (json_extract(r.state,'$.ended') IS NULL OR
 (json_extract(r.state,'$.ended')<>'cancelled' AND NOT EXISTS(SELECT 1 FROM match_results m WHERE m.id=r.id||':'||COALESCE(json_extract(r.state,'$.round'),1)))) ELSE 1 END
 ORDER BY r.id LIMIT ?`).bind(saved?.value||'',limit).all<RoomRow&{id:string}>();
 const previousIssues=await db.prepare("SELECT value FROM platform_settings WHERE key='maintenance_room_issues'").first<{value:string}>();
 const issues:Record<string,{at:number;count:number}>=previousIssues?JSON.parse(previousIssues.value):{};
 const report={checked:0,closed:0,failed:0,ratings:0,at:now,errors:[] as string[]};
 for(const room of rows.results){
  try{const state=JSON.parse(room.state);let next:RoomRow;
   if(state.tournamentId&&!state.ended){const encoded=JSON.stringify({...state,ended:'cancelled',cancelReason:'orphan-tournament',updated:now,clock:state.clock?{...state.clock,since:null}:undefined});await db.prepare('UPDATE rooms SET state=?,version=version+1 WHERE id=? AND version=?').bind(encoded,room.id,room.version).run();next=await db.prepare('SELECT state,version FROM rooms WHERE id=?').bind(room.id).first<RoomRow>()||room}
   else next=await finishRoom(db,room.id,room,now);
   report.checked++;delete issues[room.id];if(!state.ended&&JSON.parse(next.state).ended)report.closed++}

  catch{issues[room.id]={at:now,count:(issues[room.id]?.count||0)+1};report.failed++;report.errors.push(room.id);console.error(JSON.stringify({event:'room_maintenance_failed',room:room.id}))}
 }
 // Recover committed results after a Worker stopped before settling ratings.
 const ratingCursor=await db.prepare("SELECT value FROM platform_settings WHERE key='maintenance_ratings_cursor'").first<{value:string}>();
 const ratings=await db.prepare("SELECT id FROM match_results WHERE rating_nonce IS NULL AND category IS NOT NULL AND white_user_id IS NOT NULL AND black_user_id IS NOT NULL AND white_user_id<>black_user_id AND id>? ORDER BY id LIMIT 30").bind(ratingCursor?.value||'').all<{id:string}>();
 for(const row of ratings.results){try{await settleRating(db,row.id);report.ratings++;delete issues[row.id]}catch{issues[row.id]={at:now,count:(issues[row.id]?.count||0)+1};report.failed++;report.errors.push(row.id);console.error(JSON.stringify({event:'rating_maintenance_failed',match:row.id}))}}
 // Only transient references are removed. Keep rooms, games and player history.
 await db.batch([
  searchCleanup(db,now),
  db.prepare('DELETE FROM room_spectators WHERE seen<?').bind(now-60000),
  db.prepare('DELETE FROM match_offers WHERE expires<?').bind(now-86400000),
  db.prepare("INSERT INTO platform_settings(key,value,updated) VALUES('maintenance_room_issues',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated=excluded.updated").bind(JSON.stringify(issues),now),
  db.prepare("INSERT INTO platform_settings(key,value,updated) VALUES('maintenance_ratings_cursor',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated=excluded.updated").bind(ratings.results.length===30?ratings.results.at(-1)!.id:'',now),
  db.prepare("DELETE FROM matchmaking WHERE (room_id IS NULL AND (seen<=? OR created<=?)) OR (room_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM rooms r WHERE r.id=matchmaking.room_id AND json_extract(r.state,'$.ended') IS NULL))").bind(now-15000,now-120000),
  db.prepare("DELETE FROM challenges WHERE NOT EXISTS(SELECT 1 FROM rooms r WHERE r.id=challenges.room_id AND json_extract(r.state,'$.ended') IS NULL AND (json_extract(r.state,'$.secrets.w')='' OR json_extract(r.state,'$.secrets.b')=''))"),
  db.prepare(`UPDATE invitations SET status='dismissed' WHERE status='pending'
    AND NOT EXISTS(SELECT 1 FROM rooms r WHERE r.id=invitations.room_id AND json_extract(r.state,'$.ended') IS NULL
      AND (json_extract(r.state,'$.secrets.w')='' OR json_extract(r.state,'$.secrets.b')=''))
    AND NOT (created>? AND EXISTS(SELECT 1 FROM team_rooms r WHERE r.id=invitations.room_id AND ${openVariantRoomSql}))`).bind(now-roomInviteLifetime),
  db.prepare("INSERT INTO platform_settings(key,value,updated) VALUES('maintenance_rooms_cursor',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated=excluded.updated").bind(rows.results.length===limit?rows.results.at(-1)!.id:'',now),
  db.prepare("INSERT INTO platform_settings(key,value,updated) VALUES('maintenance_rooms_report',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated=excluded.updated").bind(JSON.stringify(report),now)
 ]);
 return report;
}
