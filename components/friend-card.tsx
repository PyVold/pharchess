'use client';
import {WinnerBadge} from './winner-badge';
import {useState} from 'react';
import {Eye,Swords,Zap,Timer,Clock3,MoreHorizontal,UserRound,UserMinus,ShieldBan,X,MessageSquare} from 'lucide-react';
import {DialogFrame} from './action-dialog';
import {PlayerAvatar} from './player-avatar';
import {CountryFlag} from './country';
import {useI18n} from './i18n';
import type {Friend} from './social-state';

export function FriendCard({onWatch,friend:f,busy,onProfile,onChallenge,onMessage,onAction}:{onWatch:(id:string)=>void;friend:Friend;busy:boolean;onProfile:(id:string)=>void;onChallenge:(friend:Friend)=>void;onMessage:(id:string)=>void;onAction:(action:string,target:string)=>Promise<boolean>}){
 const {t}=useI18n(),[options,setOptions]=useState(false),[confirm,setConfirm]=useState<'remove'|'block'|null>(null),[error,setError]=useState(false);
 const playing=f.status==='accepted'&&f.online?f.playingRoom:null;
 const incoming=f.status==='pending'&&!f.outgoing;
 const close=()=>{setOptions(false);setConfirm(null);setError(false)};
 async function act(action:string){setError(false);if(await onAction(action,f.public_id))close();else setError(true)}
 return <>
  <article className="friend-card" data-state={playing?'playing':f.status==='accepted'&&f.online?'online':'away'}>
   <button className="friend-identity" onClick={()=>onProfile(f.public_id)}>
    <span className="friend-portrait"><span className="avatar"><PlayerAvatar avatar={f.avatar} player={f.public_id}/></span>{f.status==='accepted'&&<i aria-hidden="true"/>}</span>
    <span className="friend-info"><span className="friend-name"><bdi>{f.name}</bdi><WinnerBadge player={f.public_id}/><CountryFlag code={f.country}/></span><span className={'friend-status'+(f.status==='accepted'&&f.online?' is-online':'')}>{t(playing?'بيلعب دلوقتي':f.status==='pending'?(f.outgoing?'طلب مُرسل':'طلب صداقة'):f.online?'متصل الآن':'غير متصل')}</span></span>
   </button>
   {f.status==='accepted'&&<div className="roster-ratings">
    {([{key:'bullet',icon:Zap,label:'بوليت'},{key:'blitz',icon:Timer,label:'بليتز'},{key:'rapid',icon:Clock3,label:'رابيد'}] as const).map(({key,icon:Icon,label})=><span key={key} title={t(label)}><small><Icon size={13} aria-hidden="true"/>{t(label)}</small><b dir="ltr">{f[key]??'–'}</b></span>)}
   </div>}
   <div className="friend-card-actions">
    {playing?<button className="friend-play" title={t('شاهد المباراة')} aria-label={t('شاهد المباراة')+' · '+f.name} onClick={()=>onWatch(playing)}><Eye size={19}/><span>{t('شاهد المباراة')}</span></button>:f.status==='accepted'?<button className="friend-play" title={t('تحدّي صديق')} aria-label={t('تحدّي صديق')+' · '+f.name} disabled={busy} onClick={()=>onChallenge(f)}><Swords size={18}/><span>{t('تحدّي')}</span></button>:incoming?<button className="gold-btn" disabled={busy} onClick={()=>act('accept')}>{t('قبول')}</button>:<button className="ghost-btn" disabled={busy} onClick={()=>act('remove')}>{t('إلغاء الطلب')}</button>}
    {f.status==='accepted'&&<button className="ghost-btn friend-message" aria-label={t('راسل')+' · '+f.name} title={t('راسل')} onClick={()=>onMessage(f.public_id)}><MessageSquare size={17}/></button>}
    <button className="friend-more" disabled={busy} aria-label={t('خيارات الصديق')+' · '+f.name} aria-haspopup="dialog" onClick={()=>setOptions(true)}><MoreHorizontal size={21}/></button>
   </div>
  </article>
  {options&&<DialogFrame title={confirm?t(confirm==='block'?'حظر اللاعب؟':f.status==='pending'?'إلغاء طلب الصداقة؟':'إزالة الصديق؟'):f.name} onCancel={close}>
   {confirm?<><p><bdi>{f.name}</bdi></p>{error&&<p role="alert">{t('تعذر الاتصال')}</p>}<div className="friend-confirm-actions"><button autoFocus className="ghost-btn" disabled={busy} onClick={()=>setConfirm(null)}>{t('رجوع')}</button><button className="gold-btn" disabled={busy} onClick={()=>act(confirm)}>{t(confirm==='block'?'حظر':f.status==='pending'?'إلغاء الطلب':'إزالة')}</button></div></>:<div className="friend-options">
    <button onClick={()=>{close();onProfile(f.public_id)}}><UserRound size={19}/>{t('بروفايل اللاعب')}</button>
    <button disabled={busy} onClick={()=>setConfirm('remove')}><UserMinus size={19}/>{t(f.status==='pending'?'إلغاء الطلب':'إزالة')}</button>
    <button className="friend-danger" disabled={busy} onClick={()=>setConfirm('block')}><ShieldBan size={19}/>{t('حظر')}</button>
    <button onClick={close}><X size={19}/>{t('إغلاق')}</button>
   </div>}
  </DialogFrame>}
 </>;
}
