'use client';
import {useEffect,useState} from 'react';
import {useI18n} from './i18n';
import {GameReviewBoard} from './game-review';
import {siteOrigin} from '../lib/client-runtime';
import {validShare} from '../lib/shared-game';

export function SharedGame(){
 const {t}=useI18n();
 const [id,setId]=useState<string|null>(null);
 const [pgn,setPgn]=useState(''),[error,setError]=useState(''),[retry,setRetry]=useState(0);
 useEffect(()=>{
  const sync=()=>{setPgn('');setError('');setId(new URLSearchParams(location.search).get('share')||'');setRetry(n=>n+1)};
  sync();window.addEventListener('popstate',sync);
  return()=>window.removeEventListener('popstate',sync);
 },[]);
 useEffect(()=>{
  if(!id||!validShare(id))return;
  const controller=new AbortController();
  let active=true;
  const timer=setTimeout(()=>controller.abort(),15000);
  setError('');
  fetch('/api/shared-game?id='+id,{cache:'no-store',signal:controller.signal}).then(async r=>{
   const data=await r.json() as {pgn?:string;error?:string};
   if(!active)return;
   if(!r.ok||!data.pgn)setError(data.error||'تعذر الاتصال. حاول تاني');
   else setPgn(data.pgn);
  }).catch(()=>{if(active)setError('تعذر الاتصال. حاول تاني')}).finally(()=>clearTimeout(timer));
  return()=>{active=false;clearTimeout(timer);controller.abort()};
 },[id,retry]);
 const invalid=id!==null&&!validShare(id);
 if(invalid||error)return <section className="platform-panel large-empty">
  <h1 role="alert">{t(invalid?'رابط المباراة غير صالح':error)}</h1>
  <div className="side-buttons">
   {!invalid&&<button className="gold-btn" onClick={()=>setRetry(n=>n+1)}>{t('إعادة المحاولة')}</button>}
   <a className="ghost-btn" href="/">{t('الصفحة الرئيسية')}</a>
   <a className="ghost-btn" href="/?section=classics">{t('مباريات تاريخية')}</a>
  </div>
 </section>;
 return pgn&&id?<GameReviewBoard key={id} historical pgn={pgn} shareUrl={siteOrigin()+'/?section=shared&share='+id} onClose={()=>{location.href='/?section=classics'}}/>:<p role="status">{t('جاري تحميل المباراة…')}</p>
}
