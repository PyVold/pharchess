'use client';
import './history-source.css';
import {useEffect,useState} from 'react';
import {useI18n} from './i18n';
import type {SavedMatch} from './platform-panels';

export function useMatchHistory(){
 const {language}=useI18n();
 const say=(en:string,ar:string,fr:string)=>language==='ar'?ar:language==='fr'?fr:en;
 const [items,setItems]=useState<SavedMatch[]>([]),[state,setState]=useState('loading');
 const [offset,setOffset]=useState(0),[retry,setRetry]=useState(0),[more,setMore]=useState(false);
 useEffect(()=>{
  let active=true;
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),20000);
  setState('loading');
  async function load(){
   try{
    const r=await fetch('/api/account?history='+offset,{cache:'no-store',signal:controller.signal});
    if(!r.ok)throw Error();
    const data:{user:unknown;matches:SavedMatch[];more:boolean}=await r.json();
    if(!active)return;
    if(!data.user){
     setItems([]);setState('guest');setMore(false);
     try{
      const local=JSON.parse(localStorage.getItem('pharaoh-history')||'[]');
      if(Array.isArray(local))setItems(local.filter(m=>/^[a-f0-9]{12}$/.test(m.id)));
     }catch{}
     return;
    }
    setItems(prev=>offset?[...new Map([...prev,...data.matches].map(m=>[m.key,m])).values()]:data.matches);
    setMore(data.more);setState('cloud');
   }catch{if(active)setState('error')}
   finally{clearTimeout(timeout)}
  }
  void load();
  return()=>{active=false;controller.abort();clearTimeout(timeout)};
 },[offset,retry]);
 const refresh=()=>{setOffset(0);setRetry(n=>n+1)};
 const controls=<div style={{display:'flex',gap:10,alignItems:'center',flexWrap:'wrap',marginBlock:12}} role="status">
  {state==='loading'?say('Loading games…','بنحمّل مبارياتك…','Chargement des parties…'):state==='error'?<>
   {say('Could not load account history.','تعذّر تحميل سجل الحساب.','Historique du compte indisponible.')}
   <button className="gold-btn" onClick={()=>setRetry(n=>n+1)}>{say('Retry','حاول تاني','Réessayer')}</button>
  </>:<>
   {state==='guest'&&say('Sign in with the same account as on your phone to see its games.','سجّل دخول بنفس حساب الموبايل عشان تشوف مبارياته.','Connecte-toi au même compte que sur ton téléphone pour retrouver tes parties.')}
   <button className="ghost-btn" onClick={refresh}>{say('Refresh','تحديث','Actualiser')}</button>
  </>}
 </div>;
 const next=more&&state==='cloud'?<button className="gold-btn" style={{marginBlock:16}} onClick={()=>setOffset(n=>n+20)}>{say('Show older games','عرض مباريات أقدم','Parties plus anciennes')}</button>:null;
 return {items,cloud:state!=='guest',controls,next,ready:state==='cloud'||state==='guest'||items.length>0};
}
