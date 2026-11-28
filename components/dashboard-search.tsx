'use client';
import {Search} from 'lucide-react';
import {useI18n} from './i18n';
import type {Section} from '../lib/app-navigation';

const destinations=[['messages','الرسائل'],['tournaments','البطولات'],['live','شاهد مباشر'],['training','تدريب'],['classics','مباريات تاريخية'],['settings','إعدادات اللعب']] as const;

export function DashboardSearch({onSelect,onPlayer}:{onSelect:(section:Section)=>void;onPlayer:(query:string)=>void}){
 const {t}=useI18n();
 return <form className="dashboard-search" role="search" onSubmit={event=>{
   event.preventDefault();
   const query=String(new FormData(event.currentTarget).get('query')||'').trim();
   if(query.length<2)return;
   const section=destinations.find(([id,label])=>[id,label,t(label)].some(value=>value.toLowerCase()===query.toLowerCase()));
   if(section)onSelect(section[0]);else onPlayer(query);
 }}>
   <input name="query" type="search" minLength={2} maxLength={64} required aria-label={t('ابحث عن لاعب أو قسم')} placeholder={t('ابحث عن لاعب أو قسم')}/>
   <button type="submit" aria-label={t('ابحث عن لاعب أو قسم')}><Search size={17}/></button>
 </form>;
}
