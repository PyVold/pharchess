'use client';
import {useEffect,useState} from 'react';
import {Timer,Zap,Flame} from 'lucide-react';
import {loadDashboardAccount} from '../lib/active-games';
import {useI18n} from './i18n';
type Stats={wins:number;draws:number;losses:number};
type Rating={category:string;rating:number;games:number};
const ratingModes=[['bullet','Bullet',Flame],['blitz','Blitz',Zap],['rapid','Rapid',Timer]] as const;
export function HomeOverview({signedIn,welcome,friendsPanel,onHistory,onProfile}:{signedIn:boolean;welcome:React.ReactNode;friendsPanel:React.ReactNode;onHistory?:()=>void;onProfile?:()=>void}){
 const {t}=useI18n(),[stats,setStats]=useState<Stats|null>(null),[ratings,setRatings]=useState<Rating[]>([]),[failed,setFailed]=useState(false);
 useEffect(()=>{setStats(null);setRatings([]);setFailed(false);if(!signedIn)return;let stop=false;loadDashboardAccount().then(d=>{if(!stop){setStats(d.stats||null);setRatings(d.ratings||[])}}).catch(()=>{if(!stop)setFailed(true)});return()=>{stop=true}},[signedIn]);
 if(!signedIn)return null;const total=stats?stats.wins+stats.draws+stats.losses:null;
 const modeRatings=ratingModes.map(([category,label,Icon])=>({category,label,Icon,rating:ratings.find(rating=>rating.category===category)}));
 return <div className="dashboard-overview">
 <section className="dashboard-stats-section">{welcome}
  <div className="dashboard-rating-grid">{modeRatings.map(({category,label,Icon,rating})=><button key={category} onClick={onProfile} className={'dashboard-rating rating-'+category}>
   <span className="dashboard-rating-label">{label}<Icon size={15}/></span>
   <strong>{rating?.rating??'—'}</strong>
   <span className="dashboard-rating-track" aria-hidden="true"><i style={{width:total && total > 0 ? Math.min(100, (rating?.games ?? 0) / total * 100) + '%' : '0%'}}/></span>
   <small>{rating?t('المباريات')+': '+rating.games:t('مفيش تقييم بعد')}</small>
  </button>)}</div><div className="dashboard-record"><button onClick={onHistory}><span>{t('المباريات')}</span><b>{total??'—'}</b></button><div><span>{t('فوز')}</span><b>{stats?.wins??'—'}</b></div><div><span>{t('تعادل')}</span><b>{stats?.draws??'—'}</b></div><div><span>{t('خسارة')}</span><b>{stats?.losses??'—'}</b></div></div>{failed&&<p className="small" role="status">{t('تعذر تحميل الإحصائيات')}</p>}</section>
 {friendsPanel}</div>
}
