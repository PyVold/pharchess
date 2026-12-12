'use client';
import {HomeBannerSlot} from './home-banner';
import {UpcomingScheduledMatches} from './scheduled-matches';
import {NewsContent} from './news-content';
import {newsImages as parseNewsImages,loadPlatformNews,type NewsImage} from '../lib/news';
import {Cpu,SlidersHorizontal,Newspaper,Trophy,LayoutGrid,Zap,CalendarDays} from 'lucide-react';
import {useEffect,useState} from 'react';
import {ActiveGames} from './active-games';
import {HomeOverview} from './home-overview';
import {PlayerAvatar} from './player-avatar';
import {useI18n} from './i18n';
import type {ChallengeSettings} from './challenge-options';
type EventCard={id:string;title:string;status:string;startAt:number;count:number};
export function HomeDashboard({onCustom,signedIn,name,quickPlay,onPlay,onTraining,onFriends,onChallenge,onSignIn,onTournaments,onTournament,onHistory,onProfile,onOpenGame,onAcceptGame}:{onCustom:()=>void;onAcceptGame:(id:string)=>void;onOpenGame:(id:string)=>void;signedIn:boolean;name:string;quickPlay?:React.ReactNode;onPlay:()=>void;onTraining:()=>void;onFriends:()=>void;onChallenge:(target:string,options:ChallengeSettings)=>Promise<void>;onSignIn:()=>void;onTournaments:()=>void;onTournament:(id:string)=>void;onHistory:()=>void;onProfile:()=>void}){
 const {t,language}=useI18n(),[news,setNews]=useState<string|null>(null),[images,setImages]=useState<NewsImage[]>([]),[events,setEvents]=useState<EventCard[]|null>(null),[newsError,setNewsError]=useState(false),[eventError,setEventError]=useState(false);
 useEffect(()=>{let stopped=false;const load=async()=>{await Promise.allSettled([
  loadPlatformNews().then(d=>{if(!stopped){setNews(typeof d.newsText==='string'?d.newsText:typeof d.announcement==='string'?d.announcement:'');setImages(parseNewsImages(d.newsImages));setNewsError(false)}}).catch(()=>{if(!stopped)setNewsError(true)}),
  fetch('/api/tournaments',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.json() as Promise<{tournaments?:EventCard[]}>}).then(d=>{if(!Array.isArray(d.tournaments))throw Error();if(!stopped){setEvents(d.tournaments.filter((e:EventCard)=>['open','running'].includes(e.status)).sort((a:EventCard,b:EventCard)=>(a.status==='running'?0:1)-(b.status==='running'?0:1)||a.startAt-b.startAt).slice(0,3));setEventError(false)}}).catch(()=>{if(!stopped)setEventError(true)})
 ]);};void load();const refresh=()=>{if(!document.hidden)void load()},timer=setInterval(refresh,60000);window.addEventListener('focus',refresh);window.addEventListener('pharaoh-news-changed',refresh);return()=>{stopped=true;clearInterval(timer);window.removeEventListener('focus',refresh);window.removeEventListener('pharaoh-news-changed',refresh)}},[signedIn]);
 const welcome=<div className="dashboard-heading">
   {signedIn
    ? <button type="button" className="dashboard-welcome-avatar" onClick={onProfile} aria-label={t('بروفايلي')} title={t('بروفايلي')}><PlayerAvatar player="me"/></button>
    : <span className="dashboard-welcome-avatar"><img src="/icons/tut-icon-192.png" alt="" width={56} height={56}/></span>}
   <div><h1>{t('الصفحة الرئيسية')}</h1><p>{signedIn&&name?<bdi>{name}</bdi>:t('تحدّي بين الملوك، من أي مكان')}</p></div>
   <button className="gold-btn" onClick={onPlay}><Zap size={16}/>{t('العب دلوقتي')}</button>
 </div>;
 return <section className="home-dashboard">
   <UpcomingScheduledMatches featured/>
   <HomeBannerSlot/>
   {signedIn?<HomeOverview signedIn welcome={welcome} onFriends={onFriends} onChallenge={onChallenge} onHistory={onHistory} onProfile={onProfile}/>:<div className="dashboard-overview">
     <section className="dashboard-stats-section">{welcome}<p>{t('سجّل دخولك عشان تشوف إحصائياتك وأصدقاءك الأونلاين')}</p></section>
     <section className="dashboard-friends-section dashboard-guest"><h2>{t('الأصدقاء')}</h2><button className="ghost-btn" onClick={onSignIn}>{t('سجّل الدخول')}</button></section>
   </div>}
   {signedIn&&<ActiveGames onOpen={onOpenGame} onAccept={onAcceptGame}/>}
   <section aria-labelledby="dashboard-play-title">
     <div className="dashboard-section-heading dashboard-play-heading"><h2 id="dashboard-play-title"><LayoutGrid size={19}/>{t('وضع اللعب السريع')}</h2><small>{t('اختار طريقة اللعب')}</small></div>
     <div className="dashboard-action-grid">
       {quickPlay}
       <article className="dashboard-action-card"><div className="dashboard-action-icon"><SlidersHorizontal size={19}/></div><h3>{t('Custom · تشكيلة خاصة')}</h3><p>{t('رتّب القطع واختار مين يبدأ')}</p><button className="ghost-btn" onClick={onCustom}>{t('تشكيلة خاصة')}</button></article>
       <article className="dashboard-action-card"><div className="dashboard-action-icon"><Cpu size={19}/></div><h3>{t('تدريب مع الكمبيوتر')}</h3><p>{t('طوّر لعبك نقلة بنقلة')}</p><button className="ghost-btn" onClick={onTraining}>{t('تدريب')}</button></article>
     </div>
   </section>
   <div className="dashboard-feed">
     <section className="dashboard-card"><div className="panel-heading"><h2><Trophy size={19}/>{t('البطولات القادمة')}</h2><div className="side-buttons"><button className="text-action" onClick={onTournaments}>{t('كل البطولات')}</button><a className="ghost-btn scheduled-calendar-button" href="/scheduled-match" title={t('تقويم الماتشات')} aria-label={t('تقويم الماتشات')}><CalendarDays size={18} aria-hidden="true"/></a></div></div>
       {eventError?<p role="status">{t('تعذر تحميل البطولات')}</p>:events===null?<p role="status">{t('جاري التحميل…')}</p>:events.length?<div className="dashboard-events">{events.map(e=><button className="dashboard-event" key={e.id} onClick={()=>onTournament(e.id)}><span className="dashboard-event-date" aria-hidden="true">{new Intl.DateTimeFormat(language,{day:'numeric'}).format(e.startAt)}</span><span><strong>{e.title}</strong><small>{t(e.status==='running'?'جارية الآن':'التسجيل مفتوح')} · {e.count} {t('لاعب')}</small><time dateTime={new Date(e.startAt).toISOString()}>{new Intl.DateTimeFormat(language,{dateStyle:'medium',timeStyle:'short'}).format(e.startAt)}</time></span></button>)}</div>:<p className="small">{t('مفيش بطولات مفتوحة دلوقتي')}</p>}
     </section>
     <section className="dashboard-card dashboard-news-card"><h2><Newspaper size={19}/>{t('أخبار PharChess')}</h2>{newsError?<p role="status">{t('تعذر تحميل الأخبار')}</p>:news===null?<p role="status">{t('جاري التحميل…')}</p>:<NewsContent text={news} images={images}/>}</section>
   </div>
 </section>
}
