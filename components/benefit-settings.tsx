'use client';
import {createContext,useEffect,useRef,useState} from 'react';
import {useI18n} from './i18n';
import {Piece} from './chess-pieces';
import {RoyalAppearanceShortcut} from './royal-appearance';
import {pieceSets,type BenefitView,type SetId} from '../lib/benefit-catalog';
import type {ReviewThemeId} from '../lib/review-appearance';

export const BoardAccess=createContext<{theme:ReviewThemeId;boards?:readonly ReviewThemeId[];sets?:readonly SetId[]}>({theme:'royal'});

export function useBenefits(signedIn:boolean){
 const [loaded,setLoaded]=useState<{signedIn:boolean;data:BenefitView}|null>(null);
 const [error,setError]=useState('');
 const controller=useRef<AbortController|null>(null);
 useEffect(()=>{
  async function load(){
   controller.current?.abort();
   const request=new AbortController();
   controller.current=request;
   try{
    const response=await fetch('/api/benefits',{cache:'no-store',signal:request.signal});
    const data=await response.json() as BenefitView&{error?:string};
    if(!response.ok)throw Error(data.error);
    if(!request.signal.aborted){setLoaded({signedIn,data});setError('')}
   }catch(error){if(!request.signal.aborted)setError((error as Error).message)}
  }
  void load();
  const timer=setInterval(()=>{if(!document.hidden)void load()},60000);
  window.addEventListener('focus',load);
  window.addEventListener('pharaoh-rewards-changed',load);
  return()=>{controller.current?.abort();clearInterval(timer);window.removeEventListener('focus',load);window.removeEventListener('pharaoh-rewards-changed',load)};
 },[signedIn]);
 return {data:loaded?.signedIn===signedIn?loaded.data:null,error,setData:(data:BenefitView)=>{controller.current?.abort();setLoaded({signedIn,data});setError('')}};
}

export function PieceAccessPicker({selected,data,error,signedIn,onSelect,onSaved,onRoyalAppearance}:{selected:SetId;data:BenefitView|null;error:string;signedIn:boolean;onSelect:(id:SetId)=>void;onSaved:(data:BenefitView)=>void;onRoyalAppearance?:()=>void}){
 const {t}=useI18n(),[saveError,setSaveError]=useState(''),[busy,setBusy]=useState(false);
 async function select(id:SetId){
  if(!signedIn){onSelect(id);return}
  setBusy(true);
  setSaveError('');
  try{
   const response=await fetch('/api/benefits',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({set:id})});
   const updated=await response.json() as BenefitView&{error?:string};
   if(!response.ok)throw Error(updated.error);
   onSaved(updated);
   onSelect(id);
  }catch(error){setSaveError((error as Error).message)}finally{setBusy(false)}
 }
 return <section className="benefit-panel"><h2>{t('الأطقم المتاحة لحسابك')}</h2>
  {signedIn&&data&&<p>{t('العضوية')}: {t(data.tier.name)} · {t('تحليل مجاني بلا حدود')}</p>}
  {data&&<div className="piece-style-options">{pieceSets.map(set=>{
   const available=data.available.includes(set.id),rule=data.policy.sets[set.id];
   return <div className="piece-access-item" key={set.id}><button type="button" disabled={busy||!available} aria-pressed={selected===set.id} onClick={()=>void select(set.id)}>
    <span className="piece-style-preview" data-piece-style={set.id}>{['k','q','n','r','b','p'].map((type,i)=><span key={type}><Piece styleId={set.id} type={type} color={i%2?'b':'w'}/></span>)}</span>
    {t(set.label)}{!available&&<small>{t(rule.mode==='members'?'حسب العضوية':rule.mode==='disabled'?'غير متاح حاليا':'يفتح بجائزة أو منحة')}</small>}
   </button>{set.id==='egyptian'&&available&&onRoyalAppearance&&<RoyalAppearanceShortcut onClick={onRoyalAppearance}/>}</div>
  })}</div>}
  {!data&&!error&&<p role="status">{t('جاري التحميل…')}</p>}{(saveError||error)&&<p role="alert">{t(saveError||error)}</p>}
 </section>
}
