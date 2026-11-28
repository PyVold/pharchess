'use client';
import {WinnerBadge} from './winner-badge';
import {PlayerAvatar} from './player-avatar';
import {useEffect,useState,useRef} from 'react';
import {Timer,Zap,Flame,Swords,Users} from 'lucide-react';
import {loadDashboardAccount} from '../lib/active-games';
import {useSocial} from './social-state';
import {ChallengeOptions,type ChallengeSettings} from './challenge-options';
import {useI18n} from './i18n';
type Stats={wins:number;draws:number;losses:number};
type Rating={category:string;rating:number;games:number};
const ratingModes=[['bullet','Bullet',Flame],['blitz','Blitz',Zap],['rapid','Rapid',Timer]] as const;
export function HomeOverview({signedIn,welcome,onFriends,onChallenge,onHistory,onProfile}:{signedIn:boolean;welcome:React.ReactNode;onFriends:()=>void;onChallenge:(target:string,options:ChallengeSettings)=>Promise<void>;onHistory?:()=>void;onProfile?:()=>void}){
 const rail=useRef<HTMLDivElement>(null);
 const {t,language}=useI18n(),social=useSocial(signedIn),[stats,setStats]=useState<Stats|null>(null),[ratings,setRatings]=useState<Rating[]>([]),[failed,setFailed]=useState(false),[challenge,setChallenge]=useState<{name:string;public_id:string}|null>(null);
 useEffect(()=>{setStats(null);setRatings([]);setFailed(false);if(!signedIn)return;let stop=false;loadDashboardAccount().then(d=>{if(!stop){setStats(d.stats||null);setRatings(d.ratings||[])}}).catch(()=>{if(!stop)setFailed(true)});return()=>{stop=true}},[signedIn]);
 if(!signedIn)return null;const friends=(social?.friends.filter(f=>f.status==='accepted')||[]).sort((a,b)=>Number(b.online)-Number(a.online)||(b.lastSeen||0)-(a.lastSeen||0)||a.name.localeCompare(b.name)),total=stats?stats.wins+stats.draws+stats.losses:null;
 const modeRatings=ratingModes.map(([category,label,Icon])=>({category,label,Icon,rating:ratings.find(rating=>rating.category===category)}));
 return <div className="dashboard-overview">
 <section className="dashboard-stats-section">{welcome}
  <div className="dashboard-rating-grid">{modeRatings.map(({category,label,Icon,rating})=><button key={category} onClick={onProfile} className={'dashboard-rating rating-'+category}>
   <span className="dashboard-rating-label">{label}<Icon size={15}/></span>
   <strong>{rating?.rating??'—'}</strong>
   <span className="dashboard-rating-track" aria-hidden="true"><i style={{width:total && total > 0 ? Math.min(100, (rating?.games ?? 0) / total * 100) + '%' : '0%'}}/></span>
   <small>{rating?t('المباريات')+': '+rating.games:t('مفيش تقييم بعد')}</small>
  </button>)}</div><div className="dashboard-record"><button onClick={onHistory}><span>{t('المباريات')}</span><b>{total??'—'}</b></button><div><span>{t('فوز')}</span><b>{stats?.wins??'—'}</b></div><div><span>{t('تعادل')}</span><b>{stats?.draws??'—'}</b></div><div><span>{t('خسارة')}</span><b>{stats?.losses??'—'}</b></div></div>{failed&&<p className="small" role="status">{t('تعذر تحميل الإحصائيات')}</p>}</section>
 <section className="dashboard-friends-section"><div className="dashboard-section-heading"><h2><Users size={19}/>{t('الأصدقاء النشطون')}{social&&<span className="dashboard-count">{friends.filter(f=>f.online).length}</span>}</h2><button className="text-action" onClick={onFriends}>{t('كل الأصدقاء')}</button></div>{!social?<p role="status">{t('جاري التحميل…')}</p>:friends.length?<div className="dashboard-friend-carousel"><div className="dashboard-friend-grid" ref={rail} tabIndex={0} aria-label={t('اسحب لعرض أصدقاء أكثر')}>{friends.slice(0,10).map(f=><article className="dashboard-friend" key={f.public_id}><a className='dashboard-friend-profile' href={'/?section=profile&player='+encodeURIComponent(f.public_id)}><div className="dashboard-friend-avatar"><PlayerAvatar avatar={f.avatar}/>{f.online&&<i className="availability-dot"/>}</div><strong>{f.name}<WinnerBadge player={f.public_id}/></strong></a><small className={f.online?'friend-online':'friend-last-seen'} title={f.lastSeen?new Date(f.lastSeen).toLocaleString(language):undefined}>{f.online?t('متصل الآن'):f.lastSeen?t('آخر ظهور')+' · '+lastSeenLabel(f.lastSeen,language):t('آخر ظهور غير متاح')}</small><button className="ghost-btn" onClick={()=>setChallenge(f)}><Swords size={15}/>{t('تحدّي')}</button></article>)}</div>{friends.length>2&&<div className='friend-rail-controls'><button className='ghost-btn' aria-label={t('الأصدقاء السابقون')} onClick={()=>rail.current?.scrollBy({left:language==='ar'?240:-240,behavior:'smooth'})}>{language==='ar'?'→':'←'}</button><small>{t('اسحب لعرض أصدقاء أكثر')}</small><button className='ghost-btn' aria-label={t('الأصدقاء التاليون')} onClick={()=>rail.current?.scrollBy({left:language==='ar'?-240:240,behavior:'smooth'})}>{language==='ar'?'←':'→'}</button></div>}</div>:<div className="dashboard-friends-empty"><Users size={24}/><p>{t('ضيف أصحابك عشان يظهروا هنا')}</p><button className="text-action" onClick={onFriends}>{t('كل الأصدقاء')}</button></div>}</section>
 {challenge&&<ChallengeOptions friend={challenge.name} onClose={()=>setChallenge(null)} onConfirm={options=>onChallenge(challenge.public_id,options)}/>}</div>
}

function lastSeenLabel(at:number,language:string){const minutes=Math.max(1,Math.floor((Date.now()-at)/60000)),format=new Intl.RelativeTimeFormat(language,{numeric:'auto'});return minutes<60?format.format(-minutes,'minute'):minutes<1440?format.format(-Math.floor(minutes/60),'hour'):format.format(-Math.floor(minutes/1440),'day')}
