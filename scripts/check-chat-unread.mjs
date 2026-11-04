import assert from 'node:assert/strict';
import {unreadMessages,latestCursor} from '../lib/chat-unread.ts';
const messages=[{id:'a',created:100,color:'b',body:'hello'},{id:'b',created:100,color:'w',body:'hi'},{id:'c',created:100,color:'b',body:'ready?'},{id:'d',created:101,color:'b',body:'go'}];
const none={created:0,id:''};assert.equal(unreadMessages(messages,'w',none).length,3);assert.equal(unreadMessages(messages,undefined,none).length,0);
const read=latestCursor(messages,none);assert.deepEqual(read,{created:101,id:'d'});assert.equal(unreadMessages(messages,'w',read).length,0);assert.equal(unreadMessages(messages,'w',{created:100,id:'a'}).length,2);assert.deepEqual(latestCursor([],read),read);
assert.equal(unreadMessages([...messages,{id:'e',created:102,color:'w',body:'own'}],'w',read).length,0);
console.log('PASS: incoming-only unread counts, read clearing, duplicate polls, stable same-time cursors, empty history and spectator exclusion.');
