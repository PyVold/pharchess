'use client';
import {useEffect,useRef,useState} from 'react';
import {Bell} from 'lucide-react';
import {useI18n} from './i18n';
import {notificationCopy,type NoticePayload} from '../lib/notification-copy';
type Item={id:string;read_at:number;created:number;payload:NoticePayload};
export function NotificationInbox({signedIn,onOpen}:{signedIn:boolean;onOpen:(url:string)=>void}){const {t,language}=useI18n(),[items,setItems]=useState<Item[]>([]),[open,setOpen]=useState(false),[error,setError]=useState('');
const inbox=useRef<HTMLDivElement>(null);
useEffect(()=>{
 if(!open||!signedIn)return;
 function closeOutside(event:MouseEvent){
  if(inbox.current&&!event.composedPath().includes(inbox.current))setOpen(false);
 }
 document.addEventListener('click',closeOutside,true);
 return()=>document.removeEventListener('click',closeOutside,true);
},[open,signedIn]);
const generation=useRef(0);
useEffect(()=>{
 setItems([]);setError('');setOpen(false);
 if(!signedIn){void navigator.clearAppBadge?.().catch(()=>{});return}
 let stopped=false;
 async function load(){
  if(document.hidden)return;
  const request=++generation.current;
  try{
   const r=await fetch('/api/notification-inbox',{cache:'no-store'});
   if(!r.ok)return;
   const d=await r.json() as {items:Item[]};
   if(!stopped&&request===generation.current)setItems(d.items);
  }catch{/* Retry on focus or next poll. */}
 }
 void load();
 const timer=setInterval(load,15000);
 navigator.serviceWorker?.addEventListener('message',load);
 document.addEventListener('visibilitychange',load);
 window.addEventListener('pageshow',load);
 return()=>{stopped=true;clearInterval(timer);navigator.serviceWorker?.removeEventListener('message',load);document.removeEventListener('visibilitychange',load);window.removeEventListener('pageshow',load)};
},[signedIn]);
async function read(ids:string[]){
 try{
  setError('');
  const r=await fetch('/api/notification-inbox',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids})});
  if(!r.ok)throw Error();
  // A poll started before the acknowledgement may still return unread rows.
  generation.current++;
  setItems(old=>old.map(i=>ids.includes(i.id)?{...i,read_at:Date.now()}:i));
 }catch{setError(t('تعذر تنفيذ الإجراء'))}
}
const unread=items.filter(i=>!i.read_at).length;
useEffect(()=>{
 if(!signedIn)return;
 const update=unread?navigator.setAppBadge?.(unread):navigator.clearAppBadge?.();
 void update?.catch(()=>{});
},[signedIn,unread]);
if(!signedIn)return null;
return <div className="notification-inbox" ref={inbox}><button className="ghost-btn" aria-label={t('صندوق الإشعارات')+(unread?' ('+unread+')':'')} aria-expanded={open} onClick={()=>setOpen(value=>!value)}><Bell size={18}/>{unread>0&&<span>{unread>=50?'50+':unread}</span>}</button>{open&&<section dir={language==='ar'?'rtl':'ltr'} className="notification-inbox-panel" aria-label={t('صندوق الإشعارات')}><div className="panel-heading"><h2>{t('صندوق الإشعارات')}</h2><button className="ghost-btn" onClick={()=>setOpen(false)}>{t('إغلاق')}</button></div>{unread>0&&<button className="ghost-btn" onClick={()=>void read(items.filter(i=>!i.read_at).map(i=>i.id))}>{t('تحديد الكل كمقروء')}</button>}{error&&<p role="alert">{error}</p>}{!items.length&&<p>{t('لا توجد إشعارات بعد')}</p>}{items.map(i=>{const copy=notificationCopy(i.payload,language);return <button className={'notification-item'+(!i.read_at?' unread':'')} key={i.id} onClick={()=>{void read([i.id]);setOpen(false);onOpen(i.payload.url)}}><strong>{copy.title}</strong><span>{copy.body}</span><small>{new Date(i.created).toLocaleString(language)}</small></button>})}</section>}</div>}
