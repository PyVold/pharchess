'use client';
import {useEffect,useState} from 'react';
import {Bell} from 'lucide-react';
import {useI18n} from './i18n';
const snoozeKey='pharaoh-push-prompt-until';
export function snoozeNotificationPrompt(days=7){try{localStorage.setItem(snoozeKey,String(Date.now()+days*86400000))}catch{}}
export function NotificationPrompt({eligible}:{eligible:boolean}){
 const {t}=useI18n(),[visible,setVisible]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 useEffect(()=>{setVisible(false);if(!eligible||!('Notification' in window)||!('PushManager' in window)||!('serviceWorker' in navigator)||Notification.permission==='denied')return;
 try{if(Number(localStorage.getItem(snoozeKey))>Date.now())return}catch{}
 let stopped=false;const timer=setTimeout(async()=>{try{
 const registration=await navigator.serviceWorker.getRegistration('/');if(!registration?.active)return;
 const configResponse=await fetch('/api/notifications',{cache:'no-store'});if(!configResponse.ok)return;const config=await configResponse.json() as {signedIn:boolean;publicKey?:string};if(!config.signedIn||!config.publicKey)return;
 const sub=await registration.pushManager.getSubscription();if(sub){const r=await fetch('/api/notifications',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'status',endpoint:sub.endpoint,keys:sub.toJSON().keys})});if(!r.ok)return;const d=await r.json() as {enabled:boolean};if(d.enabled)return}
 if(!stopped)setVisible(true);
 }catch{}},8000);return()=>{stopped=true;clearTimeout(timer)}},[eligible]);
 function dismiss(){snoozeNotificationPrompt();setVisible(false)}
 async function enable(){// Safari requires permission to be requested directly from the click.
 const permissionRequest=Notification.requestPermission();setBusy(true);setMessage('');try{
 if(await permissionRequest!=='granted'){dismiss();return}
 const registration=await navigator.serviceWorker.getRegistration('/');if(!registration?.active)throw Error();
 const r=await fetch('/api/notifications',{cache:'no-store'});if(!r.ok)throw Error();const config=await r.json() as {signedIn:boolean;publicKey?:string};if(!config.signedIn||!config.publicKey)throw Error();
 const key=Uint8Array.from(atob(config.publicKey.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
 const existing=await registration.pushManager.getSubscription(),subscription=existing||await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
 const saved=await fetch('/api/notifications',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'enable',endpoint:subscription.endpoint,keys:subscription.toJSON().keys})});if(!saved.ok){if(!existing)await subscription.unsubscribe();throw Error()}
 snoozeNotificationPrompt();setVisible(false);
 }catch{setMessage('تعذر إعداد الإشعارات. حاول تاني')}finally{setBusy(false)}}
 if(!eligible||!visible)return null;
 return <aside className="notification-opt-in" aria-label={t('إشعارات التطبيق')}><Bell size={22} aria-hidden="true"/><div><strong>{t('خليك عارف أول ما حد يتحداك')}</strong><p>{t('فعّل إشعارات طلبات الصداقة والتحديات وبداية بطولاتك.')}</p>{message&&<p role="status">{t(message)}</p>}</div><div className="notification-opt-in-actions"><button className="gold-btn" disabled={busy} onClick={()=>void enable()}>{t('تفعيل الإشعارات')}</button><button className="ghost-btn" disabled={busy} onClick={dismiss}>{t('مش دلوقتي')}</button></div></aside>
}
