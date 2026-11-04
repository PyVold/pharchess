'use client';
import {useEffect,useState} from 'react';
import {useI18n} from './i18n';
import {Piece} from './chess-pieces';
import {baseStyle,pieceSets,type BenefitView} from '../lib/benefit-catalog';
import type {Preferences} from '../lib/preferences';
export function PieceAccessPicker({value,onChange}:{value:Preferences;onChange:(v:Preferences)=>void}){
 const {t}=useI18n(),[data,setData]=useState<BenefitView|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{let stop=false;const load=()=>fetch('/api/benefits',{cache:'no-store'}).then(async r=>{const d=await r.json() as BenefitView&{error?:string};if(!r.ok)throw Error(d.error);if(!stop){setData(d);setError('')}}).catch(e=>{if(!stop)setError(e.message)});void load();window.addEventListener('focus',load);return()=>{stop=true;window.removeEventListener('focus',load)}},[]);
 async function select(id:string){if(!data)return;setBusy(true);setError('');try{const r=await fetch('/api/benefits',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({set:id})}),d=await r.json() as BenefitView&{error?:string};if(!r.ok)throw Error(d.error);setData(d);onChange({...value,pieceStyle:baseStyle(id)});window.dispatchEvent(new Event('pharaoh-rewards-changed'))}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 return <section className="benefit-panel"><h2>{t('الأطقم المتاحة لحسابك')}</h2>{data&&<p>{t('العضوية')}: {t(data.tier.name)} · {t('تحليلات يومية')}: {data.tier.daily} · {t('رصيد إضافي')}: {data.bonus}</p>}<div className="piece-style-options">{pieceSets.map(s=>{const available=data?.available.includes(s.id),rule=data?.policy.sets[s.id],active=data?.activeSet===s.id||!data?.activeSet&&value.pieceStyle===s.id;return <button key={s.id} disabled={busy||!available} aria-pressed={active} onClick={()=>void select(s.id)}><span className="piece-style-preview" data-piece-style={baseStyle(s.id)} data-reward-skin={['gold','lapis','bronze'].includes(s.id)?s.id:undefined}><Piece type="k" color="w"/><Piece type="q" color="b"/><Piece type="n" color="w"/></span>{t(s.label)}{!available&&<small>{t(rule?.mode==='members'?'حسب العضوية':rule?.mode==='disabled'?'غير متاح حاليا':'يفتح بجائزة أو منحة')}</small>}</button>})}</div>{!data&&!error&&<p role="status">{t('جاري التحميل…')}</p>}{error&&<p role="alert">{t(error)}</p>}</section>
}
