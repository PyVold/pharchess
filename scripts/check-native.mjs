import assert from 'node:assert/strict';
import fs from 'node:fs';
import {apiDestination,invitationRoom,DEFAULT_ORIGIN} from '../mobile/src/transport.ts';
for(const local of ['capacitor://localhost/','https://localhost/','http://localhost:5173/']){
 assert.equal(apiDestination('/api/game?room=abcdef123456',local,DEFAULT_ORIGIN),DEFAULT_ORIGIN+'/api/game?room=abcdef123456');
 assert.equal(apiDestination('/api/chat',local,DEFAULT_ORIGIN),DEFAULT_ORIGIN+'/api/chat');
 assert.equal(apiDestination('https://attacker.test/api/game',local,DEFAULT_ORIGIN),null);
 assert.equal(apiDestination('evil://localhost/api/game',local,DEFAULT_ORIGIN),null);
 assert.equal(apiDestination('/signin-with-chatgpt',local,DEFAULT_ORIGIN),null);
 assert.equal(apiDestination('/api/watch',local,DEFAULT_ORIGIN),null,'native transport uses polling, not a buffered stream');
 assert.equal(apiDestination('/api/game-extra',local,DEFAULT_ORIGIN),null);
}
assert.throws(()=>apiDestination('/api/game','capacitor://localhost/','http://bad.test'));
assert.equal(invitationRoom('pharaohchess://room/abcdef123456'),'abcdef123456');
assert.equal(invitationRoom('pharaohchess://room/not-valid'),null);
assert.equal(invitationRoom('https://attacker.test/room/abcdef123456'),null);
for(const p of ['mobile/android/app/src/main/assets/capacitor.config.json','mobile/ios/App/App/capacitor.config.json']){
 const c=JSON.parse(fs.readFileSync(p,'utf8'));assert.equal(c.appId,'com.osamaaboelfath.pharaohchess');assert.equal(c.server.url,undefined,'no remotely loaded production UI');assert.equal(c.server.cleartext,false);assert.equal(c.android.allowMixedContent,false);
}
for(const base of ['mobile/dist','mobile/android/app/src/main/assets/public','mobile/ios/App/App/public']){
 for(const asset of ['index.html','pieces/pharaoh-sculpted-v1.webp','art/nile-sunset-v1.webp'])assert(fs.existsSync(base+'/'+asset),base+': missing '+asset);
 const html=fs.readFileSync(base+'/index.html','utf8');assert(html.includes('/assets/index-'));assert(!/<script[^>]+src="https?:/.test(html));
}
const android=fs.readFileSync('mobile/android/app/src/main/AndroidManifest.xml','utf8');assert(android.includes('android:allowBackup="false"'));assert(android.includes('android:usesCleartextTraffic="false"'));assert(!android.includes('READ_EXTERNAL_STORAGE'));assert(!android.includes('CAMERA'));
assert(fs.existsSync('mobile/ios/App/App/PrivacyInfo.xcprivacy'));
assert(fs.readFileSync('mobile/ios/App/App.xcodeproj/project.pbxproj','utf8').includes('PrivacyInfo.xcprivacy in Resources'));
console.log('Passed: native API destination isolation, HTTPS enforcement, validated room links, bundled Android/iOS assets, no remote UI, transport security, backup restrictions, and linked Apple privacy manifest');
