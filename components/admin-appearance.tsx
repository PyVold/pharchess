'use client';
import type {ReactNode} from 'react';
import {allowsAudience,isSet,pieceSets,type BenefitPolicy,type SetRule,type Tier} from '../lib/benefit-catalog';
import {reviewThemes} from '../lib/review-appearance';
import {Piece} from './chess-pieces';
import {useI18n} from './i18n';

function AppearanceRule({label,rule,tiers,reward,preview,onChange}:{label:string;rule:SetRule;tiers:Tier[];reward?:boolean;preview:ReactNode;onChange:(rule:SetRule)=>void}){
 const {t}=useI18n();
 const modes=[['all','للجميع'],['members','عضويات محددة'],...(reward?[['reward','جوائز ومنح فقط']]:[]),['disabled','غير متاح حاليا']] as const;
 return <article className="reward-card">
  {preview}<h4>{t(label)}</h4>
  <label>{t('الإتاحة')}<select value={rule.mode} onChange={event=>onChange({...rule,mode:event.target.value as SetRule['mode']})}>
   {modes.map(([value,text])=><option key={value} value={value}>{t(text)}</option>)}
  </select></label>
  {rule.mode==='members'&&<>
   <label className="tier-choice"><input type="checkbox" checked={!!rule.visitors} onChange={event=>onChange({...rule,visitors:event.target.checked})}/>{t('الزوار')}</label>
   {tiers.map(tier=><label className="tier-choice" key={tier.id}>
    <input type="checkbox" checked={rule.tiers.includes(tier.id)} onChange={event=>onChange({...rule,tiers:event.target.checked?[...rule.tiers,tier.id]:rule.tiers.filter(id=>id!==tier.id)})}/>{t(tier.name)}
   </label>)}
  </>}
 </article>;
}

export function AdminAppearance({policy,onChange}:{policy:BenefitPolicy;onChange:(policy:BenefitPolicy)=>void}){
 const {t}=useI18n();
 const defaults=[['visitor',null,'طقم القطع الافتراضي للزوار'],['signup','free','طقم القطع الافتراضي للحسابات الجديدة']] as const;
 return <>
  <h3>{t('المظهر الافتراضي')}</h3>
  <div className="admin-control-grid">{defaults.map(([key,tier,label])=>{
   const selected=policy.appearance[key];
   return <label key={key}>{t(label)}<select value={selected??''} onChange={event=>{
    const id=event.target.value;
    onChange({...policy,appearance:{...policy.appearance,[key]:isSet(id)?id:null}});
   }}>
    <option value="">{t('الإعداد الافتراضي للموقع')}</option>
    {pieceSets.filter(set=>set.id===selected||allowsAudience(policy.sets[set.id],tier)).map(set=>
     <option key={set.id} value={set.id} disabled={!allowsAudience(policy.sets[set.id],tier)}>{t(set.label)}</option>
    )}
   </select></label>;
  })}</div>
  <p>{t('اختيار الحسابات الجديدة يطبق من وقت الحفظ. اللاعب يقدر يغيّر الطقم من الإعدادات.')}</p>
  <h3>{t('إتاحة أطقم القطع')}</h3>
  <div className="reward-grid">{pieceSets.map(set=><AppearanceRule key={set.id} label={set.label} tiers={policy.tiers} rule={policy.sets[set.id]} reward
   onChange={rule=>onChange({...policy,sets:{...policy.sets,[set.id]:rule}})}
   preview={<div className="piece-style-preview" data-piece-style={set.id}><Piece styleId={set.id} type="k" color="w"/><Piece styleId={set.id} type="q" color="b"/><Piece styleId={set.id} type="n" color="w"/></div>}/>)}</div>
  <h3>{t('إتاحة الرقعات')}</h3>
  <div className="reward-grid">{reviewThemes.map(theme=><AppearanceRule key={theme.id} label={theme.label} tiers={policy.tiers} rule={policy.boards[theme.id]}
   onChange={({mode,tiers,visitors})=>{if(mode!=='reward')onChange({...policy,boards:{...policy.boards,[theme.id]:{mode,tiers,visitors}}})}}
   preview={<span className="theme-swatches" aria-hidden="true" style={{background:`conic-gradient(${theme.light} 25%,${theme.dark} 0 50%,${theme.light} 0 75%,${theme.dark} 0)`}}/>}/>)}</div>
 </>;
}
