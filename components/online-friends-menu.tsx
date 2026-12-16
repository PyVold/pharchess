'use client';
import {useEffect,useId,useRef,useState} from 'react';
import {ChevronDown,Swords,Users,Eye,MessageSquare} from 'lucide-react';
import {ChallengeOptions,type ChallengeSettings} from './challenge-options';
import {useI18n} from './i18n';
import {PlayerAvatar} from './player-avatar';
import type {Friend,Social} from './social-state';

export function OnlineFriendsMenu({onWatch,onMessage,social,onFriends,onProfile,onChallenge}:{onWatch:(id:string)=>void;onMessage:(id:string)=>void;social:Social|null;onFriends:()=>void;onProfile:(id:string)=>void;onChallenge:(id:string,options:ChallengeSettings)=>Promise<void>}){
 const {t,language}=useI18n(),id=useId();
 const root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null);
 const [open,setOpen]=useState(false),[challenge,setChallenge]=useState<Friend|null>(null);
 const friends=(social?.friends??[]).filter(f=>f.status==='accepted'&&f.online).sort((a,b)=>a.name.localeCompare(b.name,language));
 const count=new Intl.NumberFormat(language).format(friends.length);
 useEffect(()=>{
  if(!open)return;
  function outside(e:PointerEvent){if(e.target instanceof Node&&!root.current?.contains(e.target))setOpen(false)}
  function escape(e:KeyboardEvent){if(e.key==='Escape'){setOpen(false);trigger.current?.focus()}}
  document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
  return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape)};
 },[open]);
 return <><div className="online-friends" ref={root}>
  <button type="button" ref={trigger} className="online-friends-trigger" aria-expanded={open} aria-controls={id} aria-label={t('الأصدقاء الأونلاين')+(social?' · '+count:'')} onClick={()=>setOpen(!open)}>
   <Users size={17} aria-hidden="true"/><b>{social?count:'–'}</b><span>{t('الأصدقاء الأونلاين')}</span><ChevronDown size={14} aria-hidden="true"/>
  </button>
  <div id={id} className="online-friends-panel" dir={language==='ar'?'rtl':'ltr'} hidden={!open}>
   <h2>{t('الأصدقاء الأونلاين')}{social&&<span>{count}</span>}</h2>
   {!social?<p role="status">{t('جاري التحميل…')}</p>:friends.length?<ul>{friends.map(f=><li key={f.public_id}>
    <button type="button" className="online-friend-profile" onClick={()=>{setOpen(false);onProfile(f.public_id)}}><span className="online-friend-avatar" aria-hidden="true"><PlayerAvatar avatar={f.avatar} player={f.public_id}/></span><span className="quick-friend-name"><bdi>{f.name}</bdi><small>{f.playingRoom?t('بيلعب دلوقتي'):t('بليتز')+' · '+(f.blitz??'–')}</small></span></button>
    <button type="button" className="icon-button" title={t('راسل')} aria-label={t('راسل')+' '+f.name} onClick={()=>{setOpen(false);onMessage(f.public_id)}}><MessageSquare size={17}/></button>
    {f.playingRoom?<button type="button" className="icon-button" title={t('شاهد المباراة')} aria-label={t('شاهد المباراة')+' '+f.name} onClick={()=>{setOpen(false);onWatch(f.playingRoom!)}}><Eye size={18}/></button>:<button type="button" className="icon-button" title={t('تحدّي')} aria-label={t('تحدّي')+' '+f.name} onClick={()=>{setOpen(false);setChallenge(f)}}><Swords size={16}/></button>}
   </li>)}</ul>:<p>{t('مفيش أصدقاء متصلين دلوقتي')}</p>}
   <button type="button" className="ghost-btn online-friends-all" onClick={()=>{setOpen(false);onFriends()}}>{t('كل الأصدقاء')}</button>
  </div>
 </div>{challenge&&<ChallengeOptions friend={challenge.name} onClose={()=>{setChallenge(null);trigger.current?.focus()}} onConfirm={options=>onChallenge(challenge.public_id,options)}/>}</>;
}
