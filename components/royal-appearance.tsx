'use client';
import {useEffect,useRef,useState} from 'react';
import {SlidersHorizontal,X} from 'lucide-react';
import {DialogFrame} from './action-dialog';
import {Piece} from './chess-pieces';
import {useI18n} from './i18n';
import {defaultRoyalAppearance,type RoyalAppearance} from '../lib/preferences';

export function RoyalAppearanceShortcut({onClick,iconOnly=false}:{onClick:()=>void;iconOnly?:boolean}){
 const {t}=useI18n(),label=t('غيّر شكل الملك والوزير');
 return <button type="button" className={iconOnly?'icon-button royal-appearance-gear':'ghost-btn royal-appearance-shortcut'} onClick={onClick} aria-label={label} title={iconOnly?label:undefined}><SlidersHorizontal size={17} aria-hidden="true"/>{!iconOnly&&label}</button>;
}

const kingChoices=[['original','الشكل الحالي'],['ramesside','تاج الرعامسة']] as const;
const queenChoices=[['original','الشكل الحالي'],['amarna','طراز العمارنة']] as const;

export function RoyalAppearanceDialog({value,onChange,onClose}:{value:RoyalAppearance;onChange:(next:RoyalAppearance)=>void;onClose:()=>void}){
 const {t,language}=useI18n();
 const preset=value.preset==='king-queen';
 const manual={...value,preset:undefined};
 const queenLabel=t(language==='ar'?'الوزير':'الوزير (اختيار الشكل)');
 return <DialogFrame title={t('ملوك مصر: شكل الملك والوزير')} description={t('الأشكال دي بتبان على رقعتك إنت بس، ومش بتغيّر حركة القطع.')} onCancel={onClose}>
  <div className="royal-appearance-options">
   <button type="button" className="royal-option" data-royal-preset="king-queen" aria-pressed={preset} onClick={()=>onChange(preset?manual:{...value,preset:'king-queen'})}>
    <span className="royal-option-pair" data-piece-style="egyptian" dir="ltr" aria-hidden="true">{(['w','b'] as const).map(color=><span key={color} style={{gridAutoFlow:'column',gridAutoColumns:'minmax(0,1fr)'}}>{(['k','q'] as const).map(type=><Piece styleId={'egyptian'} key={type} type={type} color={color} royalAppearance={{...value,preset:'king-queen'}}/>)}</span>)}</span>
    <strong>{t('الملك والملكة')}</strong><small>{t('توت عنخ آمون ملك، ونفرتيتي ملكة')}</small>
   </button>
   <fieldset><legend>{t('ملك')}</legend><div className="royal-option-grid">{kingChoices.map(([id,label])=><button type="button" key={id} onClick={()=>onChange({...manual,king:id})} aria-pressed={!preset&&value.king===id} className="royal-option">
    <span className="royal-option-pair" data-piece-style="egyptian" dir="ltr" aria-hidden="true">{(['w','b'] as const).map(color=><span key={color}><Piece styleId={'egyptian'} type="k" color={color} royalAppearance={{...manual,king:id}}/></span>)}</span>{t(label)}
   </button>)}</div></fieldset>
   <fieldset><legend>{queenLabel}</legend><div className="royal-option-grid">{queenChoices.map(([id,label])=><button type="button" key={id} onClick={()=>onChange({...manual,queen:id})} aria-pressed={!preset&&value.queen===id} className="royal-option">
    <span className="royal-option-pair" data-piece-style="egyptian" dir="ltr" aria-hidden="true">{(['w','b'] as const).map(color=><span key={color}><Piece styleId={'egyptian'} type="q" color={color} royalAppearance={{...manual,queen:id}}/></span>)}</span>{t(label)}
   </button>)}</div></fieldset>
  </div>
  <div className="side-buttons royal-appearance-actions"><button type="button" className="ghost-btn" onClick={()=>onChange(defaultRoyalAppearance)}>{t('رجّع الشكل الأصلي')}</button><button type="button" className="gold-btn" onClick={onClose}>{t('تم')}</button></div>
 </DialogFrame>;
}

const discoveryKey='pharchess-royal-appearance-discovery-v1';
let offeredInSession=false;

// Mount only for eligible, completed matches. Mark the first actual display, not a match
// that ends while the player is still looking at another screen.
export function RoyalAppearanceNudge({onTry}:{onTry:()=>void}){
 const {t}=useI18n(),[visible,setVisible]=useState(false),checked=useRef(false);
 useEffect(()=>{
  if(checked.current)return;
  checked.current=true;
  if(offeredInSession)return;
  try{if(localStorage.getItem(discoveryKey)==='1')return}catch{}
  offeredInSession=true;
  try{localStorage.setItem(discoveryKey,'1')}catch{}
  setVisible(true);
 },[]);
 if(!visible)return null;
 return <aside className="royal-appearance-nudge">
  <span>{t('جديد: اختار شكل ملكك ووزيرك')}</span>
  <button type="button" className="ghost-btn" onClick={()=>{setVisible(false);onTry()}}>{t('جرّب الأشكال')}</button>
  <button type="button" className="icon-button" aria-label={t('إغلاق')} onClick={()=>setVisible(false)}><X size={16} aria-hidden="true"/></button>
 </aside>;
}
