'use client';
import {useState} from 'react';
import {Eye,MessageSquare,Swords,UsersRound,Zap,ChevronRight,Shuffle} from 'lucide-react';
import {CountryFlag} from './country';
import {PlayerAvatar} from './player-avatar';
import {ChallengeOptions,type ChallengeSettings} from './challenge-options';
import type {Friend,Social} from './social-state';
import {useI18n} from './i18n';
import styles from './home-friends.module.css';

type Props={
 social:Social|null;
 onFriends:()=>void;
 onProfile:(id:string)=>void;
 onMessage:(id:string)=>void;
 onWatch:(id:string)=>void;
 onChallenge:(id:string,options:ChallengeSettings)=>Promise<void>;
};

export function HomeFriends({social,onFriends,onProfile,onMessage,onWatch,onChallenge}:Props){
 const {t,language}=useI18n();
 const [onlineOnly,filter]=useState(false);
 const [challenge,setChallenge]=useState<Friend|null>(null);
 const friends=(social?.friends??[]).filter(f=>f.status==='accepted')
   .sort((a,b)=>Number(b.online)-Number(a.online)||Number(!!a.playingRoom)-Number(!!b.playingRoom)||a.name.localeCompare(b.name,language));
 const online=friends.filter(f=>f.online);
 const ready=online.filter(f=>!f.playingRoom);
 const pickLabel=language==='ar'?'تحدّي صديق متاح عشوائيًا':language==='fr'?'Défier un ami disponible au hasard':'Challenge a random available friend';
 const visible=onlineOnly?online:friends;
 return <>
  <section className={'dashboard-card dashboard-home-friends '+styles.panel}>
   <div className={styles.head}>
    <h2><UsersRound size={17}/>{t('الأصدقاء')}</h2>
    {social&&friends.length>0&&<button className={styles.filter} aria-pressed={onlineOnly} aria-label={t('الأصدقاء الأونلاين')+' '+online.length} title={t('الأصدقاء الأونلاين')} onClick={()=>filter(!onlineOnly)}><i/>{online.length}</button>}
    {ready.length>0&&<button className={styles.shuffle} title={pickLabel} aria-label={pickLabel} onClick={()=>setChallenge(ready[Math.floor(Math.random()*ready.length)])}><Shuffle size={16}/></button>}
    <button className={styles.all} onClick={onFriends}>{t('كل الأصدقاء')}<ChevronRight size={14}/></button>
   </div>
   <div className={'dashboard-feed-content '+styles.scroll}>
    {!social?<p role="status">{t('جاري التحميل…')}</p>:!friends.length?<button className="ghost-btn" onClick={onFriends}>{t('إضافة صديق')}</button>:!visible.length?<button className={styles.empty} onClick={()=>filter(false)}>{t('مفيش أصدقاء متصلين دلوقتي')} · {t('كل الأصدقاء')}</button>:
    <ul className={styles.list}>{visible.map(f=>{
     const room=f.online&&f.playingRoom;
     const action=t(room?'شاهد المباراة':'تحدّي');
     return <li key={f.public_id} data-state={room?'live':f.online?'online':'away'}>
      <button className={styles.person} onClick={()=>onProfile(f.public_id)}>
       <span className={styles.photo}><PlayerAvatar avatar={f.avatar} player={f.public_id}/></span>
       <span className={styles.info}>
        <strong><bdi>{f.name}</bdi><CountryFlag code={f.country}/></strong>
        <small>{t(room?'بيلعب دلوقتي':f.online?'متصل الآن':'غير متصل')}{f.blitz!=null&&<span title={t('بليتز')}><Zap size={12} aria-label={t('بليتز')}/>{f.blitz}</span>}</small>
       </span>
      </button>
      <button className={styles.chat} title={t('راسل')} aria-label={t('راسل')+' · '+f.name} onClick={()=>onMessage(f.public_id)}><MessageSquare size={17}/></button>
      <button className={styles.play} title={action} aria-label={action+' · '+f.name} onClick={()=>room?onWatch(room):setChallenge(f)}>{room?<Eye size={19}/>:<Swords size={18}/>}</button>
     </li>
    })}</ul>}
   </div>
  </section>
  {challenge&&<ChallengeOptions friend={challenge.name} onClose={()=>setChallenge(null)} onConfirm={options=>onChallenge(challenge.public_id,options)}/>}
 </>;
}
