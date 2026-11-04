'use client';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Smartphone,Download,RefreshCw,X} from 'lucide-react';
import {useI18n} from './i18n';
import {BUILD_VERSION} from '../lib/build-version';
import {nativeRuntime} from '../lib/client-runtime';
type InstallPrompt=Event&{prompt:()=>Promise<void>;userChoice:Promise<{outcome:'accepted'|'dismissed'}>};
export function MobileApp({visible,liveMatch}:{visible:boolean;liveMatch:boolean}){
 const {t}=useI18n(),[ready,setReady]=useState(false),[installed,setInstalled]=useState(false),[mobile,setMobile]=useState(false),[ios,setIos]=useState(false),[help,setHelp]=useState(false),[dismissed,setDismissed]=useState(false),[prompt,setPrompt]=useState<InstallPrompt|null>(null),[offline,setOffline]=useState(false),[updateReady,setUpdateReady]=useState(false),[installing,setInstalling]=useState(false);
 async function checkUpdate(){try{const response=await fetch('/app-version.json?t='+Date.now(),{cache:'no-store'});if(!response.ok)return;const data=await response.json() as {version?:string};if(typeof data.version==='string'&&data.version!==BUILD_VERSION)setUpdateReady(true);await registration.current?.update()}catch{}}

 const registration=useRef<ServiceWorkerRegistration|null>(null),reloadRequested=useRef(false),live=useRef(liveMatch),dialog=useRef<HTMLDivElement>(null);live.current=liveMatch;
 useEffect(()=>{
  if(nativeRuntime())return;
  let disposed=false;const standalone=matchMedia('(display-mode: standalone)');
  setInstalled(standalone.matches||!!(navigator as Navigator&{standalone?:boolean}).standalone);
  setMobile(matchMedia('(max-width: 950px)').matches);
  setIos(/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1));
  setOffline(!navigator.onLine);setReady(true);
  const status=()=>setOffline(!navigator.onLine),mode=()=>setInstalled(standalone.matches||!!(navigator as Navigator&{standalone?:boolean}).standalone);
  const before=(event:Event)=>{event.preventDefault();setPrompt(event as InstallPrompt)},complete=()=>{setInstalled(true);setPrompt(null);setHelp(false)};
  const changed=()=>{if(reloadRequested.current&&!live.current)location.reload()};
  window.addEventListener('online',status);window.addEventListener('offline',status);window.addEventListener('beforeinstallprompt',before);window.addEventListener('appinstalled',complete);standalone.addEventListener('change',mode);
  if('serviceWorker' in navigator){
   navigator.serviceWorker.addEventListener('controllerchange',changed);
   navigator.serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'}).then(r=>{
    if(disposed)return;registration.current=r;if(r.waiting)setUpdateReady(true);
    r.onupdatefound=()=>{const worker=r.installing;if(!worker)return;worker.addEventListener('statechange',()=>{if(!disposed&&worker.state==='installed'&&navigator.serviceWorker.controller)setUpdateReady(true)})};
   }).catch(()=>{});
  }
  const check=()=>{if(document.visibilityState==='visible')void checkUpdate()};void checkUpdate();const timer=setInterval(check,60000);document.addEventListener('visibilitychange',check);window.addEventListener('focus',check);
  return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',check);window.removeEventListener('focus',check);disposed=true;window.removeEventListener('online',status);window.removeEventListener('offline',status);window.removeEventListener('beforeinstallprompt',before);window.removeEventListener('appinstalled',complete);standalone.removeEventListener('change',mode);if('serviceWorker' in navigator)navigator.serviceWorker.removeEventListener('controllerchange',changed);if(registration.current)registration.current.onupdatefound=null};
 },[]);
 useEffect(()=>{if(liveMatch)setHelp(false)},[liveMatch]);
 useEffect(()=>{if(!help)return;const previous=document.activeElement as HTMLElement|null;dialog.current?.querySelector<HTMLButtonElement>('button')?.focus();const key=(e:KeyboardEvent)=>{if(e.key==='Escape')setHelp(false);if(e.key==='Tab'){const controls=Array.from(dialog.current?.querySelectorAll<HTMLElement>('button,a[href]')||[]),first=controls[0],last=controls.at(-1);if(e.shiftKey&&document.activeElement===first){last?.focus();e.preventDefault()}else if(!e.shiftKey&&document.activeElement===last){first?.focus();e.preventDefault()}}};document.addEventListener('keydown',key);return()=>{document.removeEventListener('keydown',key);previous?.focus()}},[help]);
 async function install(){if(!prompt){setHelp(true);return}setInstalling(true);try{await prompt.prompt();await prompt.userChoice;setPrompt(null)}catch{setHelp(true)}finally{setInstalling(false)}}
 function update(){const worker=registration.current?.waiting;if(live.current)return;reloadRequested.current=true;if(worker)worker.postMessage({type:'ACTIVATE_UPDATE'});else location.reload()}
 if(!ready)return null;
 return <>
 {document.getElementById('app-status-slot')&&createPortal(<>
 {offline&&<div className="mobile-app-notice offline-notice" role="status">{t('الاتصال مقطوع. ارجع للإنترنت عشان تكمّل المباراة.')}</div>}
 {updateReady&&<div className="mobile-app-notice app-update-banner" role="status"><span>{t(liveMatch?'تحديث جاهز بعد انتهاء المباراة':'في تحديث جديد للتطبيق')}</span>{!liveMatch&&<button type="button" className="ghost-btn" onClick={update}><RefreshCw size={16}/>{t('حدّث التطبيق')}</button>}</div>}
 </>,document.getElementById('app-status-slot')!)}
 {visible&&!liveMatch&&!installed&&!dismissed&&(mobile||prompt)&&<section className="mobile-install-card" aria-label={t('تطبيق الموبايل')}><Smartphone size={25}/><div><strong>{t('شطرنج الفراعنة على موبايلك')}</strong><p>{t('ثبّته على الشاشة الرئيسية وافتحه كتطبيق.')}</p></div><button type="button" className="gold-btn" disabled={installing} onClick={install}><Download size={16}/>{t('ثبّت التطبيق')}</button><button type="button" className="install-dismiss" aria-label={t('إخفاء اقتراح التثبيت')} onClick={()=>setDismissed(true)}><X size={17}/></button></section>}
 {help&&<div className="modal-backdrop" onClick={e=>{if(e.target===e.currentTarget)setHelp(false)}}><div ref={dialog} className="modal install-help" role="dialog" aria-modal="true" aria-labelledby="install-title"><button type="button" className="install-help-close" aria-label={t('إغلاق')} onClick={()=>setHelp(false)}><X size={20}/></button><Smartphone size={30}/><h3 id="install-title">{t('تثبيت تطبيق شطرنج الفراعنة')}</h3>{ios?<ol><li>{t('افتح رابط اللعبة في Safari.')}</li><li>{t('اضغط مشاركة، ثم إضافة إلى الشاشة الرئيسية.')}</li><li>{t('فعّل فتح كتطبيق ويب لو ظهر، ثم اضغط إضافة.')}</li></ol>:<ol><li>{t('افتح رابط اللعبة في Chrome أو متصفح يدعم التثبيت.')}</li><li>{t('من قائمة المتصفح، اختار تثبيت التطبيق أو إضافة للشاشة الرئيسية.')}</li><li>{t('افتح أيقونة شطرنج الفراعنة من الشاشة الرئيسية.')}</li></ol>}<p className="small">{t('اللعب مع الآخرين محتاج اتصال بالإنترنت.')}</p><button type="button" className="gold-btn wide" onClick={()=>setHelp(false)}>{t('تمام')}</button></div></div>}
 </>;
}
