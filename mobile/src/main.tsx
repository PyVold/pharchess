import {ActionDialog} from '../../components/action-dialog';
import {createRoot} from 'react-dom/client';
import {useEffect,useState,useCallback,useRef} from 'react';
import {Capacitor} from '@capacitor/core';
import {App} from '@capacitor/app';
import Home from '../../app/home-client';
import {LanguageProvider,useI18n} from '../../components/i18n';
import {LocalGame} from './local-game';
import {initializeNative} from './native';
import '../../app/site.css';
import './native.css';
function NativeApp(){
 const {t}=useI18n(),[mode,setMode]=useState<'online'|'local'>('online'),[live,setLive]=useState(false),[route,setRoute]=useState(location.pathname+location.search),[offline,setOffline]=useState(!navigator.onLine);
 const [exitRequested,setExitRequested]=useState(false),[pendingRoute,setPendingRoute]=useState(''),liveRef=useRef(live);liveRef.current=live;
 const match=useCallback((active:boolean)=>setLive(active),[]);
 const openRoute=useCallback((next:string)=>{
  history.replaceState(null,'',next);
  setRoute(next);
  setMode('online');
 },[]);
 useEffect(()=>{
  const open=(event:Event)=>{
   const next=(event as CustomEvent<string>).detail;
   if(next===location.pathname+location.search)return;
   if(liveRef.current){setPendingRoute(next);return}
   openRoute(next);
  };
  const network=()=>setOffline(!navigator.onLine);
  window.addEventListener('native-share-route',open);
  window.addEventListener('online',network);
  window.addEventListener('offline',network);
  return()=>{
   window.removeEventListener('native-share-route',open);
   window.removeEventListener('online',network);
   window.removeEventListener('offline',network);
  };
 },[openRoute]);
 useEffect(()=>{if(!Capacitor.isNativePlatform())return;const listener=App.addListener('backButton',()=>{if(mode==='local'){setMode('online');return}if(document.querySelector('[role=dialog]')){document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));return}const back=new Event('pharaoh-back',{cancelable:true});window.dispatchEvent(back);if(back.defaultPrevented)return;if(liveRef.current)setExitRequested(true);else void App.exitApp()});return()=>{listener.then(l=>l.remove())}},[mode,live,t]);
 return <><nav className="native-mode-tabs" aria-label={t('وضع اللعب')}><button aria-pressed={mode==='online'} onClick={()=>setMode('online')}>{t('أونلاين كضيف')}</button><button aria-pressed={mode==='local'} disabled={live} onClick={()=>setMode('local')}>{t('بدون إنترنت')}</button></nav>{offline&&mode==='online'&&<div className="native-network-note" role="status">{t('مفيش اتصال. تقدر تلعب محلي من غير إنترنت.')}</div>}{pendingRoute&&<div className='native-network-note' role='status'><span>{t(live?'عندك دعوة جديدة. خلّص مباراتك الحالية الأول.':'دعوة مباراة جاهزة')}</span><button className='ghost-btn' disabled={live} onClick={()=>{openRoute(pendingRoute);setPendingRoute('')}}>{t('افتح الدعوة')}</button><button className='text-action' onClick={()=>setPendingRoute('')}>{t('إغلاق')}</button></div>}{mode==='online'?<Home key={route} initialRoom={new URLSearchParams(route.split('?')[1]).get('room')||''} onLiveMatchChange={match}/>:<LocalGame onHome={()=>{openRoute('/')}}/>}{exitRequested&&<ActionDialog title={t('تخرج من التطبيق؟')} description={t('الخروج أثناء المباراة ممكن يتحسب انسحاب بعد مهلة انقطاع الاتصال.')} confirmLabel={t('اخرج من التطبيق')} onCancel={()=>setExitRequested(false)} onConfirm={()=>{setExitRequested(false);void App.exitApp()}}/>}</>;
}
initializeNative().then(()=>createRoot(document.getElementById('root')!).render(<LanguageProvider><NativeApp/></LanguageProvider>)).catch(()=>{
 const root=document.getElementById('root');
 if(!root)return;
 let language=null;
 try{language=localStorage.getItem('pharaoh-language')}catch{}
 root.textContent=language==='ar'?'تعذر فتح التطبيق. اقفله وافتحه تاني.':language==='fr'?'Impossible d’ouvrir l’application. Fermez-la et réessayez.':'Unable to open the app. Close it and try again.';
});
