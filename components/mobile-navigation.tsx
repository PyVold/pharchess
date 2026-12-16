'use client';
import {useEffect,useRef,useState} from 'react';
import {Home,LayoutGrid,Users,Menu,X,Trophy,SlidersHorizontal,Zap} from 'lucide-react';
import {useI18n} from './i18n';
import {navigationGroups} from './platform-navigation';
import type {Section} from '../lib/app-navigation';
export type {Section} from '../lib/app-navigation';

export function MobileNavigation({section,onSelect,isAdmin,hidden,onQuickPlay}:{onQuickPlay?:()=>void;section:Section;onSelect:(section:Section)=>void;isAdmin:boolean;hidden:boolean}){
 const {t}=useI18n();
 const [open,setOpen]=useState(false);
 const dialog=useRef<HTMLDivElement>(null);
 const trigger=useRef<HTMLButtonElement>(null);
 const playActive=['play','matchmaking','create-room','team-room'].includes(section);
 useEffect(()=>{setOpen(false)},[section,hidden]);
 useEffect(()=>{
  if(!open)return;
  const previous=trigger.current;
  const overflow=document.body.style.overflow;
  const desktop=window.matchMedia('(min-width:951px)');
  const closeOnDesktop=()=>{if(desktop.matches)setOpen(false)};
  document.body.style.overflow='hidden';
  dialog.current?.querySelector('button')?.focus();
  function keydown(event:KeyboardEvent){
   if(event.key==='Escape')setOpen(false);
   if(event.key!=='Tab')return;
   const buttons=dialog.current?.querySelectorAll('button');
   const first=buttons?.[0],last=buttons?.[buttons.length-1];
   if(event.shiftKey&&document.activeElement===first){last?.focus();event.preventDefault()}
   if(!event.shiftKey&&document.activeElement===last){first?.focus();event.preventDefault()}
  }
  document.addEventListener('keydown',keydown);
  desktop.addEventListener('change',closeOnDesktop);
  return ()=>{
   document.body.style.overflow=overflow;
   document.removeEventListener('keydown',keydown);
   desktop.removeEventListener('change',closeOnDesktop);
   if(previous?.getClientRects().length)previous.focus();
  };
 },[open]);
 if(hidden)return null;
 function select(destination:Section){setOpen(false);onSelect(destination)}
 return <>
  <button className="icon-button dashboard-menu-trigger" ref={trigger} aria-label={t('القائمة')} aria-expanded={open} aria-controls={open?'mobile-more-menu':undefined} onClick={()=>setOpen(true)}><Menu size={21}/></button>
  <nav className="mobile-bottom-nav" aria-label={t('التنقل الرئيسي')} inert={open}>
   <button aria-current={section==='home'?'page':undefined} onClick={()=>select('home')}><Home size={21}/><span>{t('الرئيسية')}</span></button>
   <button aria-current={playActive?'page':undefined} onClick={()=>select('play')}><LayoutGrid size={21}/><span>{t('العب')}</span></button>
   <button className="dashboard-mobile-quick" onClick={section==='home'&&onQuickPlay?onQuickPlay:()=>select('matchmaking')} aria-label={t('وضع اللعب السريع')}><Zap size={21}/></button>
   <button aria-current={section==='tournaments'?'page':undefined} onClick={()=>select('tournaments')}><Trophy size={21}/><span>{t('البطولات')}</span></button>
   <button aria-current={section==='friends'?'page':undefined} onClick={()=>select('friends')}><Users size={21}/><span>{t('الأصدقاء')}</span></button>
  </nav>
  {open&&<div className="mobile-menu-backdrop" onClick={event=>{if(event.target===event.currentTarget)setOpen(false)}}>
   <div ref={dialog} id="mobile-more-menu" className="mobile-menu" role="dialog" aria-modal="true" aria-labelledby="mobile-menu-title">
    <div className="panel-heading platform-menu-brand"><h2 id="mobile-menu-title"><img src="/icons/tut-icon-192.png" alt="" width={39} height={39}/><span>PharChess<small>{t('شطرنج الفراعنة')}</small></span></h2><button className="icon-button" aria-label={t('إغلاق')} onClick={()=>setOpen(false)}><X size={19}/></button></div>
    <div className="mobile-menu-grid"><div className="site-nav-groups">{navigationGroups.map(({title,items})=><section className="site-nav-group" key={title}><h2>{t(title)}</h2>{items.map(([key,label,Icon])=><button key={key} aria-current={(key==='play'?playActive:section===key)?'page':undefined} onClick={()=>select(key)}><Icon size={21}/>{t(label)}</button>)}</section>)}</div>{isAdmin&&<button onClick={()=>select('admin')}><SlidersHorizontal size={21}/>{t('إدارة الموقع')}</button>}</div>
   </div>
  </div>}
 </>;
}
