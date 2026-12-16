'use client';
import {BotBadge} from './bot-badge';
import {siteAsset} from '../lib/client-runtime';
import {useEffect,useState} from 'react';
import {Eye,Radio,Trophy,RefreshCw} from 'lucide-react';
import {useI18n} from './i18n';
type Feed={matches:{friend?:boolean;id:string;names:{w:string;b:string};computers?:{w:boolean;b:boolean};seconds:number;increment:number;rated:boolean;tournamentId?:string;tournamentTitle?:string;delay:number}[];tournaments:{id:string;title:string;cover?:string;mode:string;round:number;count:number}[]};
export function LiveGames({onWatch,onTournament}:{onWatch:(id:string)=>void;onTournament:(id:string)=>void}){
 const {t}=useI18n(),[data,setData]=useState<Feed|null>(null),[error,setError]=useState(''),[search,setSearch]=useState(''),[tab,setTab]=useState<'matches'|'tournaments'>('matches'),[tick,setTick]=useState(0);
 const [group,setGroup]=useState('all'),[refreshing,setRefreshing]=useState(false);
 useEffect(()=>{
  let stopped=false,timer:ReturnType<typeof setTimeout>,current:AbortController|undefined;
  async function load(){
   clearTimeout(timer);
   if(stopped||document.hidden||current)return;
   current=new AbortController();
   const request=current;
   const deadline=setTimeout(()=>request.abort(),12000);
   setRefreshing(true);
   try{
    const r=await fetch('/api/live',{cache:'no-store',signal:request.signal});
    if(!r.ok)throw Error();
    const d=await r.json() as Feed;
    if(!Array.isArray(d.matches)||!Array.isArray(d.tournaments))throw Error();
    if(!stopped){setData(d);setError('')}
   }catch{if(!stopped)setError('تعذر تحميل البث المباشر')}
   finally{
    clearTimeout(deadline);current=undefined;
    if(!stopped){setRefreshing(false);if(!document.hidden)timer=setTimeout(load,5000)}
   }
  }
  const resume=()=>{if(!document.hidden)void load()};
  document.addEventListener('visibilitychange',resume);window.addEventListener('online',resume);
  void load();
  return()=>{stopped=true;clearTimeout(timer);current?.abort();document.removeEventListener('visibilitychange',resume);window.removeEventListener('online',resume)};
 },[tick]);
 const query=search.trim().toLocaleLowerCase();
 const matches=data?.matches.filter(m=>(group==='all'||(group==='friends'&&m.friend)||(group==='rated'&&m.rated)||(group==='human'&&m.computers&&!m.computers.w&&!m.computers.b))&&
  (m.names.w+' '+m.names.b+' '+(m.tournamentTitle||'')).toLocaleLowerCase().includes(query))||[];
 const tours=data?.tournaments.filter(x=>x.title.toLocaleLowerCase().includes(query))||[];
 const filtered=!!query||(tab==='matches'&&group!=='all');
 function clear(){setSearch('');setGroup('all')}
 return <section className="platform-panel live-panel"><div className="panel-heading"><div><span className="eyebrow"><Radio size={15}/> PHARAOH CHESS LIVE</span><h1>{t('شاهد مباشر')}</h1></div><button type="button" className="ghost-btn feed-refresh" disabled={refreshing} onClick={()=>setTick(n=>n+1)}><RefreshCw size={16}/>{t('تحديث البث')}</button></div><p className="panel-lede">{t('تابع أي مباراة أو بطولة شغالة. الغرف بكلمة سر والبطولات الخاصة لا تظهر هنا.')}</p><div className="live-tabs" role="group" aria-label={t('شاهد مباشر')}><button className="ghost-btn" aria-pressed={tab==='matches'} onClick={()=>setTab('matches')}><Eye size={17}/>{t('المباريات المباشرة')} {data&&<b>{data.matches.length}</b>}</button><button className="ghost-btn" aria-pressed={tab==='tournaments'} onClick={()=>setTab('tournaments')}><Trophy size={17}/>{t('البطولات الجارية')} {data&&<b>{data.tournaments.length}</b>}</button></div><div className="discovery-tools"><input type="search" aria-label={t('ابحث بلاعب أو بطولة')} placeholder={t('ابحث بلاعب أو بطولة')} value={search} onChange={e=>setSearch(e.target.value)} maxLength={80}/>
 {tab==='matches'&&<select aria-label={t('نوع المباراة')} value={group} onChange={e=>setGroup(e.target.value)}>
  <option value="all">{t('كل المباريات')}</option>
  <option value="human">{t('لاعبون بدون كمبيوتر')}</option>
  <option value="friends">{t('مباريات الأصدقاء')}</option>
  <option value="rated">{t('مباريات مصنفة')}</option>
 </select>}
 {filtered&&<button className="ghost-btn" onClick={clear}>{t('مسح الفلاتر')}</button>}
 </div>
 {error&&<div role="alert"><p>{t(error)} {data&&t('النتائج المعروضة من آخر تحديث ناجح.')}</p><button className="ghost-btn" disabled={refreshing} onClick={()=>setTick(n=>n+1)}>{t('إعادة المحاولة')}</button></div>}{!data?(error?null:<p role="status">{t('جاري التحميل…')}</p>):tab==='matches'?matches.length?<div className="challenge-grid">{matches.map(m=><article className="challenge-card live-card" key={m.id}><div className="challenge-card-top"><span className="availability-dot">{t(m.friend?'مباراة صديق':'مباشر')}</span><span dir="ltr">{m.seconds?(m.seconds%60?Math.floor(m.seconds/60)+':'+String(m.seconds%60).padStart(2,'0'):m.seconds/60)+' + '+m.increment:'∞'}</span></div><h2><span><bdi>{m.names.w}</bdi> <BotBadge computer={m.computers?.w}/></span><small>{t('ضد')}</small><span><bdi>{m.names.b}</bdi> <BotBadge computer={m.computers?.b}/></span></h2><p>{m.tournamentTitle||t(m.rated?'مباراة مصنفة':'مباراة ودية')}</p>{m.delay>0&&<p className="small">{t('المشاهدة متأخرة لحماية اللعب العادل')} · {m.delay}s</p>}<div className="side-buttons"><button className="gold-btn" onClick={()=>onWatch(m.id)}><Eye size={17}/>{t('شاهد المباراة')}</button>{m.tournamentId&&<button className="ghost-btn" onClick={()=>onTournament(m.tournamentId!)}>{t('البطولة')}</button>}</div></article>)}</div>:<div className="large-empty" role='status'><Eye size={32}/><h2>{t(filtered?'مفيش نتائج للبحث ده':'لا توجد مباريات مباشرة حاليا')}</h2><p>{t(filtered?'جرّب اسم تاني أو امسح البحث.':'المباريات تظهر هنا تلقائيا بعد دخول اللاعبين.')}</p></div>:tours.length?<div className="challenge-grid">{tours.map(x=><article className="challenge-card live-card" key={x.id}>{x.cover&&<img className="live-cover" src={siteAsset(x.cover)} alt=""/>}<span className="availability-dot">{t('مباشر')}</span><h2>{x.title}</h2><p>{t('الجولة')} {x.round} · {x.count} {t('لاعب')}</p><button className="gold-btn" onClick={()=>onTournament(x.id)}>{t('تابع البطولة')}</button></article>)}</div>:<div className="large-empty" role='status'><Trophy size={32}/><h2>{t(filtered?'مفيش نتائج للبحث ده':'لا توجد بطولات جارية حاليا')}</h2></div>}</section>
}
