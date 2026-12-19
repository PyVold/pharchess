'use client';

import {useEffect,useRef,useState,type FormEvent} from 'react';
import {ArrowLeft,Bell,BellOff,MessageSquare,Reply,Send,X} from 'lucide-react';
import {sprintLink} from '../lib/sprint-invite';
import {PlaySprint} from './play-sprint';
import {useI18n} from './i18n';
import {PlayerAvatar} from './player-avatar';
import {socialChanged,type Friend} from './social-state';
import type {DirectMessage,MessagePage,MessageThread} from '../lib/direct-messages';

type Inbox={threads:MessageThread[];page?:MessagePage|null;requestedPeer?:string};

async function getError(res:Response,fallback:string){
 try{const data=await res.json() as {error?:string};return data.error||fallback}catch{return fallback}
}

async function getMessages<T>(params:URLSearchParams,signal?:AbortSignal){
 const res=await fetch('/api/messages?'+params,{cache:'no-store',signal});
 if(!res.ok)throw Error(await getError(res,'تعذر تحميل الرسائل'));
 return await res.json() as T;
}

async function updateMessages(peer:string,action:Record<string,unknown>){
 const res=await fetch('/api/messages',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({peer,...action})});
 if(!res.ok)throw Error(await getError(res,'تعذر تنفيذ الإجراء'));
}

export function DirectMessages({peer,onPeer,friends,onFriends}:{peer:string;onPeer:(id:string)=>void;friends:Friend[];onFriends:()=>void}){
 const {t,language}=useI18n(),[inbox,setInbox]=useState<Inbox|null>(null),[query,setQuery]=useState(''),[failure,setFailure]=useState(''),[refresh,setRefresh]=useState(0);
 useEffect(()=>{
  let stopped=false,inflight=false;
  const controller=new AbortController();
  async function load(){
   if(stopped||inflight||document.hidden)return;
   inflight=true;
   try{
    const params=new URLSearchParams(peer?{peer,inbox:'1'}:{});
    const data=await getMessages<Inbox>(params,controller.signal);
    if(!stopped){setInbox({...data,requestedPeer:peer});setFailure('')}
   }catch(error){if(!stopped)setFailure((error as Error).message||'تعذر تحميل الرسائل')}
   finally{inflight=false}
  }
  void load();
  const timer=setInterval(load,8000);
  document.addEventListener('visibilitychange',load);
  function notified(event:MessageEvent){if(event.data?.type==='SOCIAL_CHANGED')void load()}
  navigator.serviceWorker?.addEventListener('message',notified);
  return()=>{stopped=true;controller.abort();clearInterval(timer);document.removeEventListener('visibilitychange',load);navigator.serviceWorker?.removeEventListener('message',notified)};
 },[peer,refresh]);
 const threadList=inbox?.threads||[],needle=query.trim().toLocaleLowerCase();
 const matches=(name:string)=>name.toLocaleLowerCase().includes(needle);
 const threads=threadList.filter(row=>matches(row.name)||matches(row.body));
 const known=new Set(threadList.map(row=>row.public_id));
 const newPeers=friends.filter(row=>row.status==='accepted'&&!known.has(row.public_id)&&matches(row.name));
 const page=inbox?.page?.peer.public_id===peer?inbox.page:null;
 const unavailable=!!peer&&inbox?.requestedPeer===peer&&inbox.page===null;
 const reload=()=>setRefresh(value=>value+1);
 const backLabel=t('الرسائل');
 const time=new Intl.DateTimeFormat(language,{hour:'numeric',minute:'2-digit'});
 const day=new Intl.DateTimeFormat(language,{month:'short',day:'numeric'});
 const today=new Date().toDateString();
 return <section className={'platform-panel direct-messages'+(peer?' dm-show-conversation':'')}>
  <aside className="dm-inbox" aria-label={t('الرسائل')}>
   <h1>{t('الرسائل')}</h1>
   {!peer&&failure&&<div role="alert">{t(failure)} <button className="ghost-btn" onClick={reload}>{t('إعادة المحاولة')}</button></div>}
   <input type="search" value={query} onChange={event=>setQuery(event.target.value)} placeholder={t('ابحث في المحادثات')} aria-label={t('ابحث في المحادثات')}/>
   <div className="dm-list">
    {threads.map(row=>{
     const received=new Date(row.created);
     return <button type="button" key={row.public_id} className="dm-thread" aria-pressed={row.public_id===peer} onClick={()=>onPeer(row.public_id)}>
      <span className="dm-avatar"><PlayerAvatar avatar={row.avatar}/></span>
      <span className="dm-thread-copy"><span className="dm-name-line"><strong><bdi>{row.name}</bdi></strong><time dateTime={received.toISOString()}>{(received.toDateString()===today?time:day).format(received)}</time></span>
       <span className="dm-preview-line"><small><bdi>{sprintLink(row.body)?'Mate Sprint':row.body}</bdi></small>
        {row.muted===1&&<BellOff size={14} aria-label={t('المحادثة مكتومة')}/>}
        {row.unread>0&&<span className="dm-unread" aria-label={row.unread+' '+t('رسائل غير مقروءة')}>{row.unread>99?'99+':row.unread}</span>}
       </span>
      </span>
     </button>;
    })}
    {!!newPeers.length&&<h2>{t('ابدأ محادثة')}</h2>}
    {newPeers.map(row=><button type="button" key={row.public_id} className="dm-thread" aria-pressed={row.public_id===peer} onClick={()=>onPeer(row.public_id)}>
     <span className="dm-avatar"><PlayerAvatar avatar={row.avatar}/></span>
     <span className="dm-thread-copy"><strong><bdi>{row.name}</bdi></strong></span>
    </button>)}
    {inbox&&!query&&!threads.length&&!newPeers.length&&<button className="ghost-btn" onClick={onFriends}>{t('الأصدقاء')}</button>}
    {inbox&&!!query&&!threads.length&&!newPeers.length&&<p>{t('مفيش نتائج')}</p>}
   </div>
  </aside>
  <div className="dm-conversation">
   {peer&&!page&&<header className="dm-peer">
    <button type="button" className="ghost-btn dm-back" aria-label={backLabel} title={backLabel} onClick={()=>onPeer('')}><ArrowLeft size={20}/></button>
    <h2>{backLabel}</h2>
   </header>}
   {peer&&failure&&<div className="dm-feedback" role="alert">{t(failure)} <button className="ghost-btn" onClick={reload}>{t('إعادة المحاولة')}</button></div>}
   {page?<Conversation key={peer} page={page} reload={reload} onBack={()=>onPeer('')}/>:<div className="dm-placeholder">
    <MessageSquare size={32} aria-hidden="true"/>
    <p role="status">{t(unavailable?'المحادثة غير متاحة':peer?'جاري التحميل…':'اختار محادثة')}</p>
   </div>}
  </div>
 </section>;
}

function Conversation({page,reload,onBack}:{page:MessagePage;reload:()=>void;onBack:()=>void}){
 const {t,language}=useI18n(),[draft,setDraft]=useState(''),[older,setOlder]=useState<DirectMessage[]>([]),[hasMore,setHasMore]=useState<boolean|null>(null);
 const [reply,setReply]=useState<DirectMessage|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[loadingOlder,setLoadingOlder]=useState(false),[muteBusy,setMuteBusy]=useState(false);
 const pending=useRef<{nonce:string;body:string;replyTo:number|null}|null>(null),readRequested=useRef(0);
 const scroller=useRef<HTMLDivElement>(null),composer=useRef<HTMLTextAreaElement>(null),lastRendered=useRef(0),nearBottom=useRef(true);
 const messages=[...new Map([...older,...page.messages].map(message=>[message.sequence,message])).values()].sort((a,b)=>a.sequence-b.sequence);
 const latest=messages.at(-1)?.sequence||0;
 const lastIncoming=page.messages.findLast(message=>!message.mine)?.sequence||0;
 useEffect(()=>{
  if(latest===lastRendered.current)return;
  const shouldScroll=nearBottom.current||!lastRendered.current;
  lastRendered.current=latest;
  if(shouldScroll&&scroller.current)scroller.current.scrollTop=scroller.current.scrollHeight;
 },[latest]);
 useEffect(()=>{
  const peer=page.peer.public_id;
  function markRead(){
   const list=scroller.current;
   if(document.hidden||!list||list.scrollHeight-list.scrollTop-list.clientHeight>=80
     ||lastIncoming<=Math.max(page.readThrough,readRequested.current))return;
   readRequested.current=lastIncoming;
   void updateMessages(peer,{action:'read',through:lastIncoming}).then(()=>{
    socialChanged();
    void navigator.serviceWorker?.getRegistration().then(async registration=>{
     for(const item of await registration?.getNotifications({tag:'message-'+peer})||[])item.close();
    }).catch(()=>{});
   }).catch(()=>{readRequested.current=0});
  }
  markRead();
  const list=scroller.current;
  list?.addEventListener('scroll',markRead);
  document.addEventListener('visibilitychange',markRead);
  return()=>{list?.removeEventListener('scroll',markRead);document.removeEventListener('visibilitychange',markRead)};
 },[lastIncoming,page.peer.public_id,page.readThrough]);
 async function loadOlder(){
  if(loadingOlder||!messages.length)return;
  setLoadingOlder(true);setError('');
  const list=scroller.current;
  try{
   const data=await getMessages<MessagePage>(new URLSearchParams({peer:page.peer.public_id,before:String(messages[0].sequence)}));
   const priorHeight=list?.scrollHeight||0,priorTop=list?.scrollTop||0;
   setOlder(rows=>[...data.messages,...rows]);setHasMore(data.hasOlder);
   requestAnimationFrame(()=>{if(list)list.scrollTop=priorTop+list.scrollHeight-priorHeight});
  }catch(error){setError((error as Error).message||'تعذر تحميل الرسائل')}
  finally{setLoadingOlder(false)}
 }
 async function send(event:FormEvent){
  event.preventDefault();
  const body=draft.trim(),replyTo=reply?.sequence??null;
  if(!body||busy)return;
  if(pending.current?.body!==body||pending.current.replyTo!==replyTo)pending.current={nonce:crypto.randomUUID(),body,replyTo};
  setBusy(true);setError('');
  try{
   await updateMessages(page.peer.public_id,{action:'send',...pending.current});
   pending.current=null;
   nearBottom.current=true;
   if(scroller.current)scroller.current.scrollTop=scroller.current.scrollHeight;
   setDraft('');setReply(null);reload();
  }catch(error){setError((error as Error).message||'تعذر إرسال الرسالة')}
  finally{setBusy(false);composer.current?.focus()}
 }
 async function mute(){
  setMuteBusy(true);setError('');
  try{await updateMessages(page.peer.public_id,{action:'mute',muted:!page.muted});reload();socialChanged()}
  catch(error){setError((error as Error).message||'تعذر تنفيذ الإجراء')}
  finally{setMuteBusy(false)}
 }
 const format=new Intl.DateTimeFormat(language,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
 const muteLabel=t(page.muted?'إلغاء كتم المحادثة':'كتم المحادثة');
 const lastSent=messages.findLast(message=>message.mine);
 return <>
  <header className="dm-peer">
   <button type="button" className="ghost-btn dm-back" aria-label={t('الرسائل')} title={t('الرسائل')} onClick={onBack}><ArrowLeft size={20}/></button>
   <span className="dm-avatar"><PlayerAvatar avatar={page.peer.avatar}/></span>
   <h2><bdi>{page.peer.name}</bdi></h2>
   <button className="ghost-btn" aria-label={muteLabel} title={muteLabel} disabled={muteBusy} onClick={()=>void mute()}>{page.muted?<BellOff size={18}/>:<Bell size={18}/>}</button>
  </header>
  <div role="log" aria-label={t('الرسائل')} className="dm-log" ref={scroller} onScroll={event=>{
   const list=event.currentTarget;nearBottom.current=list.scrollHeight-list.scrollTop-list.clientHeight<80;
  }}>
   {(hasMore??page.hasOlder)&&<button className="ghost-btn dm-older" disabled={loadingOlder} onClick={()=>void loadOlder()}>{t('رسائل أقدم')}</button>}
   {!messages.length&&<p className="dm-placeholder">{t('ابعت أول رسالة')}</p>}
   {messages.map(message=><article className="dm-message" data-mine={!!message.mine} key={message.sequence}>
    <div className="dm-bubble">
     {message.reply_body&&<blockquote dir="auto">{message.reply_body}</blockquote>}
     <PlaySprint body={message.body}/>
     <footer><time dateTime={new Date(message.created).toISOString()}>{format.format(message.created)}</time>
      {lastSent?.sequence===message.sequence&&<span>{t(message.sequence<=page.peerReadThrough?'اتقرت':'اترسلت')}</span>}
     </footer>
    </div>
    <button type="button" className="dm-reply ghost-btn" aria-label={t('رد على الرسالة')} title={t('رد على الرسالة')} onClick={()=>{setReply(message);composer.current?.focus()}}><Reply size={17}/></button>
   </article>)}
  </div>
  <form className="dm-composer" onSubmit={send}>
   {reply&&<div className="dm-reply-preview"><span dir="auto">{reply.body}</span><button type="button" className="ghost-btn" aria-label={t('إلغاء الرد')} onClick={()=>setReply(null)}><X size={17}/></button></div>}
   {error&&<p role="alert">{t(error)}</p>}
   <div><textarea ref={composer} rows={2} value={draft} readOnly={busy} maxLength={1000} dir="auto" placeholder={t('اكتب رسالة')} aria-label={t('اكتب رسالة')} onChange={event=>setDraft(event.target.value)} onKeyDown={event=>{
    if(event.key!=='Enter'||event.shiftKey||event.nativeEvent.isComposing)return;
    event.preventDefault();
    if(!event.repeat&&draft.trim()&&!busy)event.currentTarget.form?.requestSubmit();
   }}/>
    <button type="submit" className="gold-btn" disabled={!draft.trim()||busy}><Send size={17} aria-hidden="true"/>{t('إرسال')}</button>
   </div>
  </form>
 </>;
}
