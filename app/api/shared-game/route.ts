import {env} from 'cloudflare:workers';
import {getPlayerUser} from '../../player-auth';
import {response,limited} from '../../../lib/community';
import {publicGamePgn,validShare} from '../../../lib/shared-game';
export const dynamic='force-dynamic';
export async function GET(request:Request){const id=new URL(request.url).searchParams.get('id')||'';if(!validShare(id))return response({error:'رابط المباراة غير صالح'},404);try{const row=await env.DB!.withSession('first-primary').prepare('SELECT pgn FROM shared_games WHERE id=?').bind(id).first<{pgn:string}>();return row?response({pgn:row.pgn}):response({error:'المباراة المشتركة غير موجودة'},404)}catch{return response({error:'تعذر تحميل المباراة المشتركة'},503)}}
export async function POST(request:Request){
 if(request.headers.get('Origin')!==new URL(request.url).origin)return response({error:'طلب غير مسموح'},403);const user=await getPlayerUser();if(!user)return response({error:'سجّل الدخول عشان تشارك المباراة'},401);
 try{const raw=await request.text();if(raw.length>65000)return response({error:'الطلب كبير'},413);const data=JSON.parse(raw),pgn=publicGamePgn(data.pgn),db=env.DB!.withSession('first-primary');if(await limited(db,'share-game:'+user.userId,20))return response({error:'استنى دقيقة'},429);
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(pgn)),key=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
 const existing=await db.prepare('SELECT id FROM shared_games WHERE owner=? AND game_key=? LIMIT 1').bind(user.userId,key).first<{id:string}>();if(existing)return response({id:existing.id});
 const id=crypto.randomUUID().replaceAll('-','');await db.prepare('INSERT INTO shared_games(id,owner,game_key,pgn,created) VALUES(?,?,?,?,?)').bind(id,user.userId,key,pgn,Date.now()).run();return response({id});
 }catch(error){return response({error:error instanceof Error?error.message:'تعذر مشاركة المباراة'},400)}}
