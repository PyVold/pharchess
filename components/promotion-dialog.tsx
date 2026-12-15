'use client';
import {useEffect,useId,useRef} from 'react';
import {Piece} from './chess-pieces';
import {labels,type Color} from './chess-types';
import {useI18n} from './i18n';

export function PromotionDialog({color,onChoose,onCancel,disabled=false}:{
 color:Color;onChoose:(piece:string)=>void;onCancel:()=>void;disabled?:boolean;
}){
 const ref=useRef<HTMLDialogElement>(null),title=useId(),{t}=useI18n();
 useEffect(()=>{
  const dialog=ref.current;
  if(!dialog)return;
  dialog.showModal();
  return ()=>{if(dialog.open)dialog.close()};
 },[]);
 return <dialog ref={ref} className="promotion-dialog" aria-labelledby={title} onCancel={event=>{event.preventDefault();onCancel()}}>
  <h2 id={title}>{t('ترقية البيدق')}</h2>
  <div className="promotion-options">
   {['q','r','b','n'].map(piece=><button type="button" disabled={disabled} key={piece} onClick={()=>onChoose(piece)}>
    <Piece type={piece} color={color}/><span>{t(piece==='q'?'وزير':labels[piece])}</span>
   </button>)}
  </div>
  <button type="button" className="ghost-btn promotion-cancel" onClick={onCancel}>{t('إلغاء')}</button>
 </dialog>;
}
