import type {Database} from './community';
export const deletedPlayerName='Deleted player';
export const deleteConfirmation='DELETE';
type Row={id:string;state:string;version:number};
const batchSize=40;

// Returns a message when the account cannot be deleted yet, otherwise null.
export async function deletionBlocker(db:Database,userId:string,owner:boolean):Promise<string|null>{
 if(owner)return 'حساب مالك الموقع لا يتحذف من هنا';
 const admin=await db.prepare('SELECT 1 x FROM admin_members WHERE user_id=?').bind(userId).first();
 if(admin)return 'الحساب ده عضو في فريق الإدارة. اطلب إزالة صلاحياته الأول';
 const live=await db.prepare("SELECT 1 x FROM rooms r JOIN player_rooms p ON p.room_id=r.id WHERE p.user_id=? AND json_extract(r.state,'$.ended') IS NULL AND json_array_length(json_extract(r.state,'$.history'))>0 LIMIT 1").bind(userId).first();
 if(live)return 'خلّص مبارياتك الجارية أو انسحب منها الأول';
 const tournament=await db.prepare("SELECT 1 x FROM tournaments WHERE json_extract(state,'$.owner')=? AND json_extract(state,'$.status') IN ('draft','open','running') LIMIT 1").bind(userId).first();
 if(tournament)return 'عندك بطولة لسه شغالة. ألغيها أو سلّمها الأول';
 return null;
}

function scrub(value:unknown,names:Set<string>,color?:string):unknown{
 // Replace the player's display name in names objects. The seat colour only applies at the top level (archived rounds can swap colours, so those match by name).
 if(Array.isArray(value))return value.map(v=>scrub(v,names));
 if(value&&typeof value==='object'){
  const out:Record<string,unknown>={};
  for(const [key,item] of Object.entries(value as Record<string,unknown>)){
   if(key==='names'&&item&&typeof item==='object'&&!Array.isArray(item)){
    const n:Record<string,unknown>={...(item as Record<string,unknown>)};
    for(const side of Object.keys(n))if(typeof n[side]==='string'&&(names.has(n[side] as string)||side===color))n[side]=deletedPlayerName;
    out[key]=n;
   }else out[key]=scrub(item,names);
  }
  return out;
 }
 return value;
}

async function writeInChunks(db:Database,statements:ReturnType<Database['prepare']>[]){
 for(let i=0;i<statements.length;i+=batchSize)await db.batch(statements.slice(i,i+batchSize));
}

// Removes the player's data. Games played against other people stay in the opponent's history,
// with this player's name replaced and the account link removed.
export async function deleteAccountData(db:Database,userId:string){
 const profile=await db.prepare('SELECT display_name FROM player_profiles WHERE user_id=?').bind(userId).first<{display_name:string}>();
 const names=new Set<string>(profile?.display_name?[profile.display_name]:[]);

 // 1. Rooms the player sat in: replace the name on their seat and in archived rounds.
 const rooms=await db.prepare('SELECT r.id,r.state,r.version,p.color FROM rooms r JOIN player_rooms p ON p.room_id=r.id WHERE p.user_id=?').bind(userId).all<Row&{color:string}>();
 await writeInChunks(db,rooms.results.flatMap(row=>{
  try{const next=JSON.stringify(scrub(JSON.parse(row.state),names,row.color));return [db.prepare('UPDATE rooms SET state=?,version=version+1 WHERE id=? AND version=?').bind(next,row.id,row.version)]}catch{return []}
 }));

 // 2. Finished games: keep the result for the opponent, drop the account link and the name.
 const results=await db.prepare('SELECT id,snapshot,white_user_id,black_user_id FROM match_results WHERE white_user_id=? OR black_user_id=?').bind(userId,userId).all<{id:string;snapshot:string;white_user_id:string|null;black_user_id:string|null}>();
 await writeInChunks(db,results.results.flatMap(row=>{
  try{
   const color=row.white_user_id===userId?'w':'b',next=JSON.stringify(scrub(JSON.parse(row.snapshot),names,color));
   return [db.prepare('UPDATE match_results SET snapshot=?,white_user_id=CASE WHEN white_user_id=? THEN NULL ELSE white_user_id END,black_user_id=CASE WHEN black_user_id=? THEN NULL ELSE black_user_id END WHERE id=?').bind(next,userId,userId,row.id)];
  }catch{return []}
 }));

 // 3. Tournaments the player entered: keep standings, remove the identity.
 const tournaments=await db.prepare('SELECT id,state,version FROM tournaments WHERE instr(state,?)>0').bind(userId).all<Row>();
 await writeInChunks(db,tournaments.results.flatMap(row=>{
  try{
   const t=JSON.parse(row.state) as {entries?:{uid:string;name:string;pid:string;country:string;muted?:boolean}[];roles?:Record<string,string>};
   for(const entry of t.entries||[])if(entry.uid===userId){entry.name=deletedPlayerName;entry.pid='';entry.country=''}
   if(t.roles)delete t.roles[userId];
   return [db.prepare('UPDATE tournaments SET state=?,version=version+1 WHERE id=? AND version=?').bind(JSON.stringify(t),row.id,row.version)];
  }catch{return []}
 }));

 // 4. Everything else tied to the account, in one transaction.
 const id=(sql:string,count=1)=>db.prepare(sql).bind(...Array(count).fill(userId));
 await db.batch([
  id('DELETE FROM player_ratings WHERE user_id=?'),
  id('DELETE FROM player_rewards WHERE user_id=?'),
  id('DELETE FROM player_memberships WHERE user_id=?'),
  id('DELETE FROM benefit_grants WHERE user_id=?'),
  id('DELETE FROM push_subscriptions WHERE user_id=?'),
  id('DELETE FROM email_contacts WHERE user_id=?'),
  id('DELETE FROM email_deliveries WHERE user_id=?'),
  id('DELETE FROM social_notifications WHERE user_id=? OR actor=?',2),
  id('DELETE FROM friendships WHERE sender=? OR recipient=?',2),
  id('DELETE FROM blocks WHERE owner=? OR target=?',2),
  id('DELETE FROM invitations WHERE sender=? OR recipient=?',2),
  id('DELETE FROM direct_messages WHERE sender=?'),
  id('DELETE FROM direct_message_state WHERE user_id=?'),
  id('DELETE FROM match_offers WHERE a=? OR b=?',2),
  id('DELETE FROM matchmaking WHERE user_id=?'),
  id('DELETE FROM game_reviews WHERE user_id=?'),
  id('DELETE FROM shared_games WHERE owner=?'),
  id('DELETE FROM tournament_messages WHERE user_id=?'),
  id('DELETE FROM tournament_notices WHERE user_id=?'),
  id('DELETE FROM player_daily_activity WHERE user_id=?'),
  id('DELETE FROM usage_searches WHERE user_id=?'),
  id('UPDATE usage_events SET user_id=NULL WHERE user_id=?'),
  id('DELETE FROM admin_controls WHERE user_id=?'),
  // Reports the player filed stay for safety review, without the account link.
  id("UPDATE reports SET reporter='deleted',id='deleted:'||lower(hex(randomblob(12))) WHERE reporter=?"),
  id("DELETE FROM platform_settings WHERE (key LIKE 'native-session:%' OR key LIKE 'native-code:%') AND json_extract(value,'$.user.userId')=?"),
  id('DELETE FROM player_rooms WHERE user_id=?'),
  id('DELETE FROM social_profiles WHERE user_id=?'),
  id('DELETE FROM player_profiles WHERE user_id=?'),
 ]);
}
