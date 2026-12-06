import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import ts from 'typescript';
import assert from 'node:assert/strict';
const dir=fs.mkdtempSync(path.resolve('.auth-test-'));
try{
 let hosted=null,user=null,error=null,hasCookie=false,calls=0;
 globalThis.__authTest={hosted:()=>hosted,cookies:()=>({getAll:()=>hasCookie?[{name:'sb-project-auth-token',value:'untrusted'}]:[]}),client:()=>({auth:{getUser:async()=>{calls++;return {data:{user},error}}}})};
 fs.writeFileSync(path.join(dir,'mock.mjs'),`export const headers=async()=>new Headers();export const env={};export const nativePlayer=async()=>null;export const nativeSessionHeader='X-PharChess-Session';export const getChatGPTUser=async()=>globalThis.__authTest.hosted();export const cookies=async()=>globalThis.__authTest.cookies();export const authClient=async()=>globalThis.__authTest.client();`);
 let source=fs.readFileSync('app/player-auth.ts','utf8').replace(/from ['"][^'"]+['"]/g,"from './mock.mjs'");
 fs.writeFileSync(path.join(dir,'auth.mjs'),ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText);
 const {getPlayerUser}=await import(pathToFileURL(path.join(dir,'auth.mjs')));
 assert.equal(await getPlayerUser(),null);assert.equal(calls,0);
 hasCookie=true;user={id:'123',email:'owner@example.test',email_confirmed_at:'now',identities:[{provider:'google'}],user_metadata:{full_name:'Player',role:'admin'}};
 assert.equal((await getPlayerUser()).userId,'supabase:123');assert.equal((await getPlayerUser()).provider,'google');assert.equal((await getPlayerUser()).role,undefined);
 error={message:'invalid JWT'};assert.equal(await getPlayerUser(),null);error={status:503,message:'auth temporarily unavailable'};await assert.rejects(getPlayerUser(),/تعذر التحقق/);error=null;
 user.email_confirmed_at=null;assert.equal(await getPlayerUser(),null);user.email_confirmed_at='now';
 user.is_anonymous=true;assert.equal(await getPlayerUser(),null);user.is_anonymous=false;
 user.identities=[{provider:'email'}];assert.equal((await getPlayerUser()).provider,'email');assert.equal((await getPlayerUser()).userId,'supabase:123');
 user.identities=[{provider:'phone'}];assert.equal(await getPlayerUser(),null);
 hosted={userId:'old-chatgpt-id',email:'owner@example.test',fullName:'Owner'};assert.equal((await getPlayerUser()).userId,'old-chatgpt-id');assert.equal((await getPlayerUser()).provider,'chatgpt');
 // Test the actual return-path validation without importing platform bindings.
 source=fs.readFileSync('lib/supabase-auth.ts','utf8');source=source.slice(source.indexOf('export const AUTH_ORIGIN'),source.indexOf('export async function authClient'));
 fs.writeFileSync(path.join(dir,'return.mjs'),ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText);
 const {safeAuthReturn}=await import(pathToFileURL(path.join(dir,'return.mjs')));
 for(const value of ['https://evil.test','//evil.test','/\\evil.test','/api/auth/google','/signout-with-chatgpt','/callback'])assert.equal(safeAuthReturn(value),'/');
 assert.equal(safeAuthReturn('/?room=abcdef123456'),'/?room=abcdef123456');
 console.log('PASS: verified external identity, invalid token rejection, confirmed email, provider restriction, anonymous rejection, ChatGPT identity preservation, metadata isolation and safe redirects.');
}finally{delete globalThis.__authTest;fs.rmSync(dir,{recursive:true,force:true})}
