import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {appRoute,parseAppRoute} from '../lib/app-navigation.ts';
import {
 directMessageNotification,listMessageThreads,loadMessagePage,markDirectMessagesRead,
 messagePair,muteDirectMessages,sendDirectMessage,unreadMessageCount,
} from '../lib/direct-messages.ts';

const sql=new DatabaseSync(':memory:');
const journal=JSON.parse(readFileSync('drizzle/meta/_journal.json','utf8'));
for(const {tag} of journal.entries)sql.exec(readFileSync('drizzle/'+tag+'.sql','utf8'));

const db={
 prepare(query){
  const statement=sql.prepare(query);
  return {bind:(...args)=>({
   first:async()=>statement.get(...args)||null,
   all:async()=>({results:statement.all(...args)}),
   run:async()=>statement.run(...args),
  })};
 },
 batch:async statements=>Promise.all(statements.map(statement=>statement.all())),
};

const publicIds=['00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003'];
for(const [i,id] of ['alice','bob','carol'].entries()){
 sql.prepare('INSERT INTO player_profiles(user_id,display_name,created) VALUES(?,?,0)').run(id,id);
 sql.prepare('INSERT INTO social_profiles(user_id,public_id) VALUES(?,?)').run(id,publicIds[i]);
}
sql.exec("INSERT INTO friendships VALUES('alice:bob','alice','bob','pending',0),('alice:carol','carol','alice','accepted',0)");
assert.equal(await messagePair(db,'alice',publicIds[1]),null);
assert.equal(await messagePair(db,'bob',publicIds[2]),null);
sql.exec("UPDATE friendships SET status='accepted' WHERE id='alice:bob'");
const aliceToBob=await messagePair(db,'alice',publicIds[1]);
const bobToAlice=await messagePair(db,'bob',publicIds[0]);
assert.equal(aliceToBob.thread,bobToAlice.thread);
assert.equal(await sendDirectMessage(db,'alice',aliceToBob.thread,'bob','bad','Bad reply',1000),null);
const first=await sendDirectMessage(db,'alice',aliceToBob.thread,'bob','nonce-1','Good game',null);
assert.ok(first.sequence);
assert.equal(await sendDirectMessage(db,'alice',aliceToBob.thread,'bob','nonce-1','Good game',null),null);
const second=await sendDirectMessage(db,'alice',aliceToBob.thread,'bob','nonce-2','Rematch?',first.sequence);

assert.equal(await unreadMessageCount(db,'bob'),2);
assert.equal(await unreadMessageCount(db,'carol'),0);
const [inbox]=await listMessageThreads(db,'bob');
assert.equal(inbox.name,'alice');
assert.equal(inbox.body,'Rematch?');
assert.equal(inbox.unread,2);
assert.deepEqual(await directMessageNotification(db,'alice','bob',aliceToBob.thread,first.sequence),{
 title:'alice',body:'Good game',url:'/?section=messages&peer='+publicIds[0],tag:'message-'+publicIds[0],
});
assert.equal(await directMessageNotification(db,'bob','alice',aliceToBob.thread,first.sequence),null);
assert.equal(await directMessageNotification(db,'alice','bob',aliceToBob.thread,second.sequence),null);
assert.equal(await sendDirectMessage(db,'alice','alice:carol','carol','wrong-thread','Bad reply',first.sequence),null);
const page=await loadMessagePage(db,'bob',bobToAlice,null);
assert.deepEqual(page.messages.map(m=>[m.mine,m.body,m.reply_body]),[[0,'Good game',null],[0,'Rematch?','Good game']]);
await markDirectMessagesRead(db,'bob',bobToAlice.thread,first.sequence);
assert.equal(await unreadMessageCount(db,'bob'),1);
assert.equal((await loadMessagePage(db,'alice',aliceToBob,null)).peerReadThrough,first.sequence);
await muteDirectMessages(db,'bob',bobToAlice.thread,true);
assert.equal(await unreadMessageCount(db,'bob'),0);
assert.equal((await listMessageThreads(db,'bob'))[0].unread,1);
assert.equal(await directMessageNotification(db,'alice','bob',aliceToBob.thread,second.sequence),null);
await markDirectMessagesRead(db,'bob',bobToAlice.thread,second.sequence);
await markDirectMessagesRead(db,'bob',bobToAlice.thread,first.sequence);
assert.equal((await loadMessagePage(db,'bob',bobToAlice,null)).readThrough,second.sequence);

await muteDirectMessages(db,'bob',bobToAlice.thread,false);
for(let i=0;i<43;i++)await sendDirectMessage(db,'alice',aliceToBob.thread,'bob','bulk-'+i,'Message '+i,null);
const latest=await loadMessagePage(db,'bob',bobToAlice,null);
assert.equal(latest.messages.length,40);
assert.equal(latest.hasOlder,true);
const older=await loadMessagePage(db,'bob',bobToAlice,latest.messages[0].sequence);
assert.equal(older.hasOlder,false);
assert.equal(older.messages.length,5);
assert.equal(older.messages[0].sequence,first.sequence);

sql.prepare('UPDATE player_profiles SET display_name=? WHERE user_id=?').run('مريم','carol');
const prefix='أهلاً، on joue ? '+ 'a'.repeat(102);
const previewMessage=await sendDirectMessage(db,'carol','alice:carol','alice','preview',
 prefix.replace('، ','،\n  ')+'👩🏽‍💻 replay later',null);
const preview=await directMessageNotification(db,'carol','alice','alice:carol',previewMessage.sequence);
assert.equal(preview.title,'مريم');
assert.equal(preview.body,prefix+'…');
await markDirectMessagesRead(db,'alice','alice:carol',previewMessage.sequence);
assert.equal(await directMessageNotification(db,'carol','alice','alice:carol',previewMessage.sequence),null);

sql.exec("INSERT INTO blocks VALUES('test','bob','alice',0)");
assert.equal(await messagePair(db,'alice',publicIds[1]),null);
assert.equal(await messagePair(db,'bob',publicIds[0]),null);
assert.equal(await unreadMessageCount(db,'bob'),0);
assert.deepEqual(await listMessageThreads(db,'bob'),[]);
assert.equal(await sendDirectMessage(db,'alice',aliceToBob.thread,'bob','blocked','Hello',null),null);
sql.exec("DELETE FROM blocks; INSERT INTO platform_settings(key,value,updated) VALUES('chat_enabled','false',0)");
assert.equal(await sendDirectMessage(db,'alice',aliceToBob.thread,'bob','disabled','Hello',null),null);
assert.equal(parseAppRoute(appRoute('messages','','','','',{peer:publicIds[1]}).slice(1)).peer,publicIds[1]);
assert.equal(parseAppRoute('?section=messages&peer=not-a-player').peer,'');
console.log('Passed: direct-message access, retries, replies, read receipts, muting, notifications, history and routes.');
