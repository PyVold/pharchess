// Restore a downloaded private backup into a NEW local SQLite database only.
// Usage: node scripts/restore-backup.mjs backup.json restored.sqlite
import {DatabaseSync} from 'node:sqlite';
import {existsSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
export function restoreBackup(backup,output){
 if(existsSync(output))throw Error('Output already exists. Choose a new file.');
 if(backup.format!=='pharaoh-backup-v1'||!backup.tables||typeof backup.tables!=='object')throw Error('Unsupported backup');
 const db=new DatabaseSync(output);
 try{
 for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync('drizzle/'+file,'utf8'));
 const allowed=new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r=>r.name));
 db.exec('BEGIN');
 for(const [table,rows] of Object.entries(backup.tables)){
 if(!allowed.has(table)||!Array.isArray(rows))throw Error('Unknown table');
 const columns=new Set(db.prepare(`PRAGMA table_info("${table}")`).all().map(r=>r.name));
 for(const row of rows){const names=Object.keys(row);if(!names.length||names.some(n=>!columns.has(n)))throw Error('Unknown column');db.prepare(`INSERT INTO "${table}" (${names.map(n=>'"'+n+'"').join(',')}) VALUES (${names.map(()=>'?').join(',')})`).run(...Object.values(row))}
 if(db.prepare(`SELECT COUNT(*) n FROM "${table}"`).get().n!==rows.length)throw Error('Row count mismatch');
 }
 if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('Integrity check failed');db.exec('COMMIT');db.close();return true;
 }catch(error){db.close();rmSync(output,{force:true});throw error}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [input,output]=process.argv.slice(2);if(!input||!output)throw Error('Usage: node scripts/restore-backup.mjs backup.json restored.sqlite');restoreBackup(JSON.parse(readFileSync(input,'utf8')),output);console.log('Restored and verified local database. Production was not changed.');
}
