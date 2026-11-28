import {env,waitUntil} from 'cloudflare:workers';
import {getPlayerUser} from '../../player-auth';
import {limited,payload,response} from '../../../lib/community';
import {isMessageId} from '../../../lib/app-navigation';
import {isBotId} from '../../../lib/bot-identities';
import {notifyPlayer} from '../../../lib/push';
import {accessRestriction} from '../../../lib/moderation';
import {
 directMessageNotification,isSequence,listMessageThreads,loadMessagePage,messageLength,messagePair,
 markDirectMessagesRead,muteDirectMessages,sendDirectMessage,
} from '../../../lib/direct-messages';

export const dynamic='force-dynamic';

export async function GET(request:Request){
 try{
  const user=await getPlayerUser();
  if(!user)return response({error:'سجّل الدخول الأول'},401);
  const db=env.DB!.withSession('first-primary'),params=new URL(request.url).searchParams;
  const peer=params.get('peer'),before=params.has('before')?Number(params.get('before')):null;
  if(peer===null)return response({threads:await listMessageThreads(db,user.userId)});
  if(!isMessageId(peer)||(before!==null&&!isSequence(before)))return response({error:'طلب غير صحيح'},400);
  const pair=isBotId(peer)?null:await messagePair(db,user.userId,peer);
  if(params.get('inbox')==='1'){
   const [threads,page]=await Promise.all([
    listMessageThreads(db,user.userId),
    pair?loadMessagePage(db,user.userId,pair,before):null,
   ]);
   return response({threads,page});
  }
  if(!pair)return response({error:'المحادثة غير متاحة'},403);
  return response(await loadMessagePage(db,user.userId,pair,before));
 }catch{return response({error:'تعذر تحميل الرسائل'},503)}
}

export async function POST(request:Request){
 let data;
 try{data=await payload(request)}catch{return response({error:'طلب غير صحيح'},400)}
 if(!data||!isMessageId(data.peer))return response({error:'طلب غير صحيح'},400);
 try{
  const user=await getPlayerUser();
  if(!user)return response({error:'سجّل الدخول الأول'},401);
  const db=env.DB!.withSession('first-primary'),pair=isBotId(data.peer)?null:await messagePair(db,user.userId,data.peer);
  if(!pair)return response({error:'المحادثة غير متاحة'},403);
  if(data.action==='read'&&isSequence(data.through)){
   await markDirectMessagesRead(db,user.userId,pair.thread,data.through);
   return response({ok:true});
  }
  if(data.action==='mute'&&typeof data.muted==='boolean'){
   await muteDirectMessages(db,user.userId,pair.thread,data.muted);
   return response({ok:true});
  }
  if(data.action!=='send'||!isMessageId(data.nonce)||!(data.replyTo===null||isSequence(data.replyTo)))return response({error:'طلب غير صحيح'},400);
  const body=typeof data.body==='string'?data.body.replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').trim():'';
  if(!body||body.length>messageLength)return response({error:'اكتب رسالة لحد ١٠٠٠ حرف'},400);
  const existing=await db.prepare('SELECT sequence,thread,body,reply_to FROM direct_messages WHERE sender=? AND nonce=?')
   .bind(user.userId,data.nonce).first<{sequence:number;thread:string;body:string;reply_to:number|null}>();
  if(existing)return existing.thread===pair.thread&&existing.body===body&&existing.reply_to===data.replyTo
   ?response({sequence:existing.sequence}):response({error:'طلب غير صحيح'},409);
  const restriction=await accessRestriction(db,user.userId,'chat');
  if(restriction)return response({error:restriction},403);
  if(await limited(db,'direct-message:'+user.userId,30))return response({error:'طلبات كتير. استنى دقيقة'},429);
  const sent=await sendDirectMessage(db,user.userId,pair.thread,pair.userId,data.nonce,body,data.replyTo);
  if(sent){
   if(env.WEB_PUSH_PRIVATE_KEY&&env.WEB_PUSH_PUBLIC_KEY){
    waitUntil((async()=>{
     const notification=await directMessageNotification(db,user.userId,pair.userId,pair.thread,sent.sequence);
     if(notification)await notifyPlayer(db,pair.userId,env,notification);
    })().catch(()=>console.error('Message notification dispatch failed')));
   }
   return response(sent,201);
  }
  const retry=await db.prepare('SELECT sequence FROM direct_messages WHERE sender=? AND nonce=? AND thread=? AND body=? AND reply_to IS ?')
   .bind(user.userId,data.nonce,pair.thread,body,data.replyTo).first<{sequence:number}>();
  return retry?response(retry):response({error:'تعذر إرسال الرسالة'},409);
 }catch{return response({error:'تعذر تنفيذ الإجراء'},503)}
}
