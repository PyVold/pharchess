'use client';
import {Crown,PanelLeft,Shield,UsersRound} from 'lucide-react';
import {useEffect,useState} from 'react';
import {navigationGroups} from './platform-navigation';
import {useI18n} from './i18n';
import type {Section} from '../lib/app-navigation';

const featuredModes=[
 ['secret-king','الملك السري',Crown],
 ['team','دمب و دمبر',UsersRound],
] as const;

export type VariantMode='secret-king'|'team';
export type SiteNavigationProps={
 section?:Section;
 activeMode?:VariantMode;
 isAdmin?:boolean;
 onSelect:(key:Section)=>void;
 onMode:(mode:VariantMode)=>void;
};
export function playSectionActive(section?:Section){return section==='play'||section==='matchmaking'||section==='create-room'||section==='team-room'}

export function SiteNavigation({section,activeMode,isAdmin,onSelect,onMode}:SiteNavigationProps){
 const {t}=useI18n();
 return <div className="site-nav-groups">
  {navigationGroups.map(({title,items})=><section className="site-nav-group" key={title}>
   <h2>{t(title)}</h2>
   {items.map(([key,message,Icon])=>{
    const label=t(key==='home'?'الرئيسية':key==='play'?'العب':message);
    const current=key==='play'?playSectionActive(section)&&!activeMode:section===key;
    return <div className="site-nav-row" key={key}>
     <button className={'platform-nav-item'+(current?' active':'')} aria-current={current?'page':undefined} aria-label={label} title={label} onClick={()=>onSelect(key)}><Icon size={19} aria-hidden="true"/><span>{label}</span></button>
     {key==='play'&&<div className="site-nav-modes">
      {featuredModes.map(([mode,title,ModeIcon])=><button className={'platform-nav-item'+(activeMode===mode?' active':'')} aria-current={activeMode===mode?'page':undefined} key={mode} title={t(title)} aria-label={t(title)} onClick={()=>onMode(mode)}><ModeIcon size={17} aria-hidden="true"/><span>{t(title)}</span></button>)}
     </div>}
    </div>
   })}
   {title==='الحساب'&&isAdmin&&<button className={'platform-nav-item'+(section==='admin'?' active':'')} aria-current={section==='admin'?'page':undefined} aria-label={t('إدارة الموقع')} title={t('إدارة الموقع')} onClick={()=>onSelect('admin')}><Shield size={19} aria-hidden="true"/><span>{t('إدارة الموقع')}</span></button>}
  </section>)}
 </div>;
}


export function useSiteSidebar(){
 const [choice,setChoice]=useState<boolean|null>(null),[compact,setCompact]=useState(false);
 const collapsed=choice??compact;
 useEffect(()=>{
  const media=window.matchMedia('(max-width:1199px), (max-height:520px)');
  const sync=()=>setCompact(media.matches);
  sync();
  try{const saved=localStorage.getItem('pharaoh-sidebar-collapsed');if(saved==='true'||saved==='false')setChoice(saved==='true')}catch{}
  media.addEventListener('change',sync);
  return()=>media.removeEventListener('change',sync);
 },[]);
 function toggle(){
  const next=!collapsed;
  setChoice(next);
  try{localStorage.setItem('pharaoh-sidebar-collapsed',String(next))}catch{}
 }
 return {collapsed,toggle};
}

export function SiteSidebar({collapsed,toggle,onHome,...navigation}:SiteNavigationProps&{collapsed:boolean;toggle:()=>void;onHome:()=>void}){
 const {t,language}=useI18n();
 const label=t(collapsed?'وسّع القائمة الجانبية':'اطوِ القائمة الجانبية');
 return <aside className="platform-sidebar" dir={language==='ar'?'rtl':'ltr'}>
  <div className="sidebar-heading">
   <button className="side-brand" aria-label={t('الصفحة الرئيسية')} onClick={onHome}><img className="brand-logo" src="/icons/tut-icon-192.png" alt="" width={40} height={40}/><span>PharChess<small>{t('شطرنج الفراعنة')}</small></span></button>
   <button className="sidebar-toggle icon-button" type="button" aria-label={label} title={label} aria-expanded={!collapsed} aria-controls="platform-sidebar-navigation" onClick={toggle}><PanelLeft size={20} aria-hidden="true"/></button>
  </div>
  <nav id="platform-sidebar-navigation" aria-label={t('أقسام الموقع')}><SiteNavigation {...navigation}/></nav>
 </aside>;
}
