export const backupTables=['bot_players','usage_events','usage_searches','player_memberships','benefit_grants','game_reviews','player_rewards','email_contacts','email_suppressions','email_campaigns','email_templates','email_deliveries','social_notifications','admin_members','admin_controls','admin_reviews','admin_audit','platform_settings','player_daily_activity','tournaments','tournament_messages','rooms','player_profiles','player_rooms','match_results','player_ratings','social_profiles','friendships','blocks','invitations','reports','challenges','room_messages'] as const;
export const backupRetentionDays=35;
// Account deletion promise: snapshots older than the retention window are removed, so deleted data leaves backups.
export async function pruneBackups(bucket:R2Bucket,now=new Date()){
 const cutoff=new Date(now.getTime()-backupRetentionDays*86400000).toISOString().slice(0,10);
 const listed=await bucket.list({prefix:'backups/',limit:1000});
 const old=listed.objects.map(o=>o.key).filter(k=>/^backups\/\d{4}-\d{2}-\d{2}\.json$/.test(k)&&k.slice(8,18)<cutoff);
 if(old.length)await bucket.delete(old);
 return old.length;
}
export async function createBackup(db:D1Database,bucket:R2Bucket,now=new Date()){
 // D1 batch is a transaction: all tables belong to one coherent snapshot.
 const results=await db.withSession('first-primary').batch(backupTables.map(table=>db.prepare('SELECT * FROM '+table+' LIMIT 5001')));
 if(results.some(r=>r.results.length>5000))throw Error('Backup exceeds row limit; operator export required');
 const body=JSON.stringify({format:'pharaoh-backup-v1',created:now.toISOString(),tables:Object.fromEntries(backupTables.map((table,i)=>[table,results[i].results]))});
 if(new TextEncoder().encode(body).length>8*1024*1024)throw Error('Backup exceeds size limit; operator export required');
 const key='backups/'+now.toISOString().slice(0,10)+'.json';
 await bucket.put(key,body,{httpMetadata:{contentType:'application/json'},customMetadata:{format:'pharaoh-backup-v1'}});
 const stored=await bucket.get(key);if(!stored||await stored.text()!==body)throw Error('Backup verification failed');
 await pruneBackups(bucket,now);
 return key;
}
let checked=0,running=false;
export async function dailyBackup(db:D1Database,bucket:R2Bucket){if(running||Date.now()-checked<3600000)return;running=true;try{const key='backups/'+new Date().toISOString().slice(0,10)+'.json';if(!await bucket.head(key))await createBackup(db,bucket);checked=Date.now()}finally{running=false}}
