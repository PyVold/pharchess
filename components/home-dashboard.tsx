'use client';
import {NewsContent} from './news-content';
import {newsImages as parseNewsImages,loadPlatformNews,type NewsImage} from '../lib/news';
import {GraduationCap,ArrowUpRight,Newspaper,Trophy} from 'lucide-react';
import {useEffect,useState} from 'react';
import {ActiveGames} from './active-games';
import {HomeOverview} from './home-overview';
import {useI18n} from './i18n';
import type {ChallengeSettings} from './challenge-options';
type EventCard={id:string;title:string;status:string;startAt:number;count:number};
export function HomeDashboard({onCustom,signedIn,name,quickPlay,onTraining,onFriends,onChallenge,onSignIn,onTournaments,onTournament,onHistory,onProfile,onOpenGame,onAcceptGame}:{onCustom:()=>void;onAcceptGame:(id:string)=>void;onOpenGame:(id:string)=>void;signedIn:boolean;name:string;quickPlay?:React.ReactNode;onPlay:()=>void;onTraining:()=>void;onFriends:()=>void;onChallenge:(target:string,options:ChallengeSettings)=>Promise<void>;onSignIn:()=>void;onTournaments:()=>void;onTournament:(id:string)=>void;onHistory:()=>void;onProfile:()=>void}){
 const {t,language}=useI18n(),[news,setNews]=useState<string|null>(null),[images,setImages]=useState<NewsImage[]>([]),[events,setEvents]=useState<EventCard[]|null>(null),[newsError,setNewsError]=useState(false),[eventError,setEventError]=useState(false);
 useEffect(()=>{let stopped=false;const load=async()=>{await Promise.allSettled([
  loadPlatformNews().then(d=>{if(!stopped){setNews(typeof d.newsText==='string'?d.newsText:typeof d.announcement==='string'?d.announcement:'');setImages(parseNewsImages(d.newsImages));setNewsError(false)}}).catch(()=>{if(!stopped)setNewsError(true)}),
  fetch('/api/tournaments',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.json() as Promise<{tournaments?:EventCard[]}>}).then(d=>{if(!Array.isArray(d.tournaments))throw Error();if(!stopped){setEvents(d.tournaments.filter((e:EventCard)=>['open','running'].includes(e.status)).sort((a:EventCard,b:EventCard)=>(a.status==='running'?0:1)-(b.status==='running'?0:1)||a.startAt-b.startAt).slice(0,3));setEventError(false)}}).catch(()=>{if(!stopped)setEventError(true)})
 ]);};void load();const refresh=()=>{if(!document.hidden)void load()},timer=setInterval(refresh,60000);window.addEventListener('focus',refresh);window.addEventListener('pharaoh-news-changed',refresh);return()=>{stopped=true;clearInterval(timer);window.removeEventListener('focus',refresh);window.removeEventListener('pharaoh-news-changed',refresh)}},[signedIn]);
 return <section className="home-dashboard"><div className="dashboard-heading"><div><span className="eyebrow">PharChess</span><h1>{t('الصفحة الرئيسية')}</h1>{signedIn&&name&&<p>{name}</p>}</div></div>
 {signedIn&&<ActiveGames onOpen={onOpenGame} onAccept={onAcceptGame}/>}
 {signedIn?<HomeOverview signedIn onFriends={onFriends} onChallenge={onChallenge} onHistory={onHistory} onProfile={onProfile}/>:<section className="dashboard-guest"><h2>{t('إحصائياتك')}</h2><p>{t('سجّل دخولك عشان تشوف إحصائياتك وأصدقاءك الأونلاين')}</p><button className="gold-btn" onClick={onSignIn}>{t('سجّل الدخول')}</button></section>}
 {quickPlay}
 <button className="dashboard-training-feature dashboard-computer-training" onClick={onCustom}><GraduationCap size={30}/><div><strong>{t('Custom · تشكيلة خاصة')}</strong><span>{t('رتّب القطع واختار مين يبدأ')}</span></div><ArrowUpRight size={22}/></button>
 <button className="dashboard-training-feature dashboard-computer-training" onClick={onTraining}><GraduationCap size={30}/><div><strong>{t('تدريب مع الكمبيوتر')}</strong><span>{t('طوّر لعبك نقلة بنقلة')}</span></div><ArrowUpRight size={22}/></button>
 <div className="dashboard-feed"><section className="dashboard-card"><h2><Newspaper size={19}/>{t('أخبار PharChess')}</h2>{newsError?<p role="status">{t('تعذر تحميل الأخبار')}</p>:news===null?<p role="status">{t('جاري التحميل…')}</p>:<NewsContent text={news} images={images}/>}</section><section className="dashboard-card"><div className="panel-heading"><h2><Trophy size={19}/>{t('البطولات')}</h2><button className="text-action" onClick={onTournaments}>{t('كل البطولات')}</button></div>{eventError?<p role="status">{t('تعذر تحميل البطولات')}</p>:events===null?<p role="status">{t('جاري التحميل…')}</p>:events.length?<div className="dashboard-events">{events.map(e=><button className="dashboard-event" key={e.id} onClick={()=>onTournament(e.id)}><strong>{e.title}</strong><span>{t(e.status==='running'?'جارية الآن':'التسجيل مفتوح')} · {e.count} {t('لاعب')}</span><time dateTime={new Date(e.startAt).toISOString()}>{new Intl.DateTimeFormat(language,{dateStyle:'medium',timeStyle:'short'}).format(e.startAt)}</time></button>)}</div>:<p className="small">{t('مفيش بطولات مفتوحة دلوقتي')}</p>}</section></div></section>
}
