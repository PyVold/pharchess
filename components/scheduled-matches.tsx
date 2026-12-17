'use client';
import {shareCard} from './share-card';
import {useEffect, useState, type FormEvent} from 'react';
import {AccountPanel} from './account-panel';
import {PlayerAvatar} from './player-avatar';
import {ArrowLeft, ArrowRight, CalendarDays, Clock3, Pause, Play, Radio} from 'lucide-react';
import {ratingCategory} from '../lib/rating';
import {nativeRuntime, siteAsset} from '../lib/client-runtime';
import {useI18n, type Language} from './i18n';
import {scheduledHref, scheduledModes, scheduledRoles, scheduledTimes, type ScheduledMatchView, type ScheduledMode, type ScheduledPlayer} from '../lib/scheduled-match-types';

const endpoint = '/api/scheduled-matches';
const schedulePage = (path: string) => (nativeRuntime()?.siteOrigin ?? '') + path;
const statusLabels = {
 upcoming: 'ماتش قادم', waiting: 'في انتظار اللاعبين', setup: 'اللاعبون بيجهّزوا الماتش',
 live: 'مباشر', finished: 'الماتش خلص', cancelled: 'الماتش اتلغى',
};
const locales = {ar: 'ar-EG', en: 'en-GB', fr: 'fr-FR'};
const dateLabel = (time: number, language: Language) =>
 new Intl.DateTimeFormat(locales[language], {dateStyle: 'medium', timeStyle: 'short'}).format(time);
const paceLabels = {bullet: 'بوليت', blitz: 'بليتز', rapid: 'رابيد'} as const;
function matchPace(match: ScheduledMatchView, t: (label: string) => string) {
 const category = ratingCategory({initialMs: match.seconds * 1000, incrementMs: match.increment * 1000});
 const clock = match.seconds / 60 + (match.increment ? '+' + match.increment : '');
 return [category && t(paceLabels[category]), clock + ' ' + t('دقيقة')].filter(Boolean).join(' ');
}
const playersLabel = (players: ScheduledPlayer[]) => {
 const names = players.map(player => player.name);
 return names.length === 4 ? names.slice(0, 2).join(' / ') + ' vs ' + names.slice(2).join(' / ') : names.join(' vs ');
};

async function read<T>(path: string, init?: RequestInit): Promise<T> {
 const result = await fetch(endpoint + path, {cache: 'no-store', ...init});
 const data = await result.json() as T & {error?: string};
 if (!result.ok) throw Error(data.error || 'تعذر تحميل الماتشات المجدولة');
 return data;
}

function ScheduledRoster({match}: {match: ScheduledMatchView}) {
 const {t, language} = useI18n();
 const number = new Intl.NumberFormat(locales[language], {useGrouping: false});
 return <ul className="scheduled-roster">{match.players.map((player, index) => <li key={player.pid}>
  <span className="scheduled-player-avatar">
   <PlayerAvatar avatar={player.avatar} color={index < match.players.length / 2 ? 'w' : 'b'}/>
  </span>
  <div>
   <bdi>{player.name}</bdi>
   <small>{t(scheduledRoles[match.mode][index])}</small>
   <small className="scheduled-player-rating">{typeof player.rating === 'number'
    ? <bdi>Elo {number.format(player.rating)}</bdi>
    : t('بدون تقييم')}</small>
  </div>
 </li>)}</ul>;
}

function countdownLabel(seconds: number) {
 const hours = Math.floor(seconds / 3600);
 const minutes = Math.floor(seconds / 60) % 60;
 return [hours, minutes, seconds % 60].map(unit => String(unit).padStart(2, '0')).join(':');
}

export function UpcomingScheduledMatches({featured = false}: {featured?: boolean}) {
 const {t, language} = useI18n();
 const [matches, setMatches] = useState<ScheduledMatchView[]>([]);
 const [now, setNow] = useState(0);
 useEffect(() => {
  const controller = new AbortController();
  let pending = false;
  async function load() {
   if (pending || document.hidden) return;
   pending = true;
   try {
    const data = await read<{matches: ScheduledMatchView[]}>('?upcoming=1', {signal: controller.signal});
    if (!controller.signal.aborted) {
     setNow(Date.now());
     setMatches(data.matches);
    }
   } catch {}
   finally {pending = false}
  }
  void load();
  const timer = setInterval(load, 30000);
  document.addEventListener('visibilitychange', load);
  window.addEventListener('pharaoh-banners-changed', load);
  return () => {
   controller.abort();
   clearInterval(timer);
   document.removeEventListener('visibilitychange', load);
   window.removeEventListener('pharaoh-banners-changed', load);
  };
 }, []);
 const hasMatches = matches.length > 0;
 useEffect(() => {
  if (!hasMatches) return;
  const timer = setInterval(() => setNow(Date.now()), 1000);
  return () => clearInterval(timer);
 }, [hasMatches]);
 const upcoming = matches.filter(match => match.startAt > now);
 if (!upcoming.length) return null;
 const relative = new Intl.RelativeTimeFormat(locales[language], {numeric: 'always'});
 return <section className={'scheduled-spotlight' + (featured ? ' scheduled-spotlight-featured' : '')} aria-labelledby="upcoming-matches-heading">
  <div className="scheduled-spotlight-heading">
   <h2 id="upcoming-matches-heading"><CalendarDays size={20} aria-hidden="true"/>{t('الماتشات المنتظرة')}</h2>
   <a className="text-action" href={schedulePage('/scheduled-match')}>{t('تقويم الماتشات')}</a>
  </div>
  {upcoming.map(match => {
   const seconds = Math.ceil((match.startAt - now) / 1000);
   return <article className="scheduled-spotlight-card" key={match.id}>
    {match.banner?.image && now >= match.banner.start && <div className="scheduled-spotlight-art">
     <img src={siteAsset('/api/banners/image?id=' + match.banner.image)} alt=""/>
    </div>}
    <div className="scheduled-spotlight-content">
     <div className="scheduled-spotlight-meta">
      <span>{t(scheduledModes[match.mode])} · <bdi>{matchPace(match, t)}</bdi></span>
      <time dateTime={new Date(match.startAt).toISOString()}>{dateLabel(match.startAt, language)}</time>
     </div>
     <h3>{match.title}</h3>
     <ScheduledRoster match={match}/>
     <div className="scheduled-spotlight-actions">
      <span className="scheduled-countdown">
       <Clock3 size={16} aria-hidden="true"/>
       {seconds >= 86400 ? relative.format(Math.floor(seconds / 86400), 'day')
        : <>{t('متبقي')} <bdi dir="ltr">{countdownLabel(seconds)}</bdi></>}
      </span>
      <a className="gold-btn" href={schedulePage(scheduledHref(match.id))}>{t('تفاصيل الماتش')}</a>
     </div>
    </div>
   </article>;
  })}
 </section>;
}

export function ScheduledLiveStrip() {
 const {t} = useI18n();
 const [matches, setMatches] = useState<ScheduledMatchView[]>([]);
 const [selectedId, setSelectedId] = useState('');
 const [paused, setPaused] = useState(false);
 useEffect(() => {
  const controller = new AbortController();
  let pending = false;
  async function load() {
   if (pending || document.hidden) return;
   pending = true;
   try {
    const data = await read<{matches: ScheduledMatchView[]}>('?live=1', {signal: controller.signal});
    if (!controller.signal.aborted) setMatches(data.matches);
   } catch {}
   finally {pending = false}
  }
  void load();
  const timer = setInterval(load, 8000);
  document.addEventListener('visibilitychange', load);
  return () => {controller.abort(); clearInterval(timer); document.removeEventListener('visibilitychange', load)};
 }, []);
 const selectedIndex = Math.max(0, matches.findIndex(match => match.id === selectedId));
 const match = matches[selectedIndex];
 if (!match) return null;
 const names = playersLabel(match.players);
 const controls = (
  <>
   <bdi>{names}</bdi>
   <span className="scheduled-ticker-dot" aria-hidden="true"/>
   {match.mode !== 'classic' && <bdi>{t(scheduledModes[match.mode])}</bdi>}
   <bdi>{matchPace(match, t)}</bdi>
  </>
 );
 return <aside className="scheduled-ticker" aria-label={t('الماتشات المباشرة')}>
  <span className="scheduled-ticker-live"><Radio size={16} aria-hidden="true"/>{t('مباشر')}</span>
  <div className="scheduled-ticker-window" dir="ltr">
   <div className="scheduled-ticker-track" key={match.id} data-paused={paused}>
    <div className="scheduled-ticker-copy">{controls}</div>
    <div className="scheduled-ticker-copy" aria-hidden="true">{controls}</div>
   </div>
  </div>
  {matches.length > 1 && <button className="scheduled-ticker-control" type="button" onClick={() => setSelectedId(matches[(selectedIndex + 1) % matches.length].id)} aria-label={t('الماتش المباشر التالي')}>
   <span dir="ltr">{selectedIndex + 1}/{matches.length}</span>
  </button>}
  <button className="scheduled-ticker-control scheduled-ticker-pause" type="button" onClick={() => setPaused(value => !value)} aria-label={t(paused ? 'استئناف الحركة' : 'إيقاف الحركة')} title={t(paused ? 'استئناف الحركة' : 'إيقاف الحركة')}>
   {paused ? <Play size={14} aria-hidden="true"/> : <Pause size={14} aria-hidden="true"/>}
  </button>
  <a className="scheduled-ticker-watch" href={match.roomHref ?? scheduledHref(match.id)}>{t('شاهد مباشر')}</a>
 </aside>;
}

function saveCalendar(match: ScheduledMatchView) {
 const utc = (time: number) => new Date(time).toISOString().replace(/[-:]|\.\d{3}/g, '');
 const escape = (value: string) => value.replace(/\\/g, '\\\\').replace(/[,;]/g, '\\$&').replace(/\r?\n/g, '\\n');
 const url = location.origin + scheduledHref(match.id);
 const content = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//PharChess//Scheduled Matches//EN',
  'BEGIN:VEVENT','UID:'+match.id+'@pharchess.com','DTSTAMP:'+utc(Date.now()),'DTSTART:'+utc(match.startAt),
  'DURATION:PT'+ Math.ceil(match.seconds * 2 / 60) +'M','SUMMARY:'+escape(match.title),'URL:'+url,
  'BEGIN:VALARM','TRIGGER:-PT10M','ACTION:DISPLAY','DESCRIPTION:'+escape(match.title),'END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n');
 const objectUrl = URL.createObjectURL(new Blob([content], {type:'text/calendar;charset=utf-8'}));
 const anchor = document.createElement('a');
 anchor.href = objectUrl;
 anchor.download = 'PharChess.ics';
 anchor.click();
 setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
export function ScheduledMatchPage({id, initial}: {id: string; initial: ScheduledMatchView | null}) {
 const {t, language} = useI18n();
 const [match, setMatch] = useState(initial);
 const [matches, setMatches] = useState<ScheduledMatchView[] | null>(null);
 const [error, setError] = useState(''), [busy, setBusy] = useState(false), [now, setNow] = useState(0);
 const [signIn, setSignIn] = useState(false);
 const [copy, setCopy] = useState(false);
 const [shareLink, setShareLink] = useState('');
 useEffect(() => {
  const controller = new AbortController();
  let pending = false;
  async function load() {
   if (pending || document.hidden) return;
   pending = true;
   try {
    if (id) {
     const data = await read<{match: ScheduledMatchView}>('?id=' + encodeURIComponent(id), {signal: controller.signal});
     if (!controller.signal.aborted) setMatch(data.match);
    } else {
     const data = await read<{matches: ScheduledMatchView[]}>('', {signal: controller.signal});
     if (!controller.signal.aborted) setMatches(data.matches);
    }
    if (!controller.signal.aborted) setError('');
   } catch (error) {
    if (!controller.signal.aborted) setError((error as Error).message);
   } finally {pending = false}
  }
  void load();
  const timer = setInterval(load, id ? 3500 : 15000);
  document.addEventListener('visibilitychange', load);
  return () => {controller.abort(); clearInterval(timer); document.removeEventListener('visibilitychange', load)};
 }, [id]);
 useEffect(() => {
  setNow(Date.now());
  if (match?.status !== 'upcoming') return;
  const timer = setInterval(() => setNow(Date.now()), 1000);
  return () => clearInterval(timer);
 }, [match?.status]);

 async function checkIn() {
  setBusy(true); setError('');
  try {
   const {match: updated} = await read<{match: ScheduledMatchView}>('?check-in=1', {
    method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({id}),
   });
   setMatch(updated);
   if (updated.roomHref) location.assign(updated.roomHref);
  } catch (error) {setError((error as Error).message)}
  finally {setBusy(false)}
 }
 async function share() {
  const url = new URL(scheduledHref(id), location.origin).href;
  setCopy(false);
  try {
   if(match&&await shareCard({title:match.title,url,text:playersLabel(match.players),subtitle:playersLabel(match.players)+' · '+dateLabel(match.startAt,language)}))return;
  } catch (error) {
   if (error instanceof DOMException && error.name === 'AbortError') return;
  }
  try {
   await navigator.clipboard.writeText(url);
   setCopy(true);
  } catch {
   setShareLink(url);
  }
 }

 const countdown = match && now ? Math.max(0, Math.ceil((match.startAt - now) / 1000)) : 0;
 const finish = match?.result?.startsWith('white-win') ? 'فوز الأبيض' : match?.result?.startsWith('black-win') ? 'فوز الأسود' : 'تعادل';
 return <>
  {error && <p className="error" role="alert">{t(error)}</p>}
  {match ? <article className="platform-panel scheduled-card">
   {match.banner?.image && <img className="scheduled-cover" src={'/api/banners/image?id=' + match.banner.image} alt=""/>}
   <p className={'scheduled-status ' + match.status}>{t(statusLabels[match.status])}</p>
   <h1>{match.title}</h1>
   <div className="scheduled-match-meta">
    <span><Clock3 size={16} aria-hidden="true"/> {t(scheduledModes[match.mode])} · <bdi>{matchPace(match, t)}</bdi></span>
    <span><CalendarDays size={16} aria-hidden="true"/> <time dateTime={new Date(match.startAt).toISOString()}>{now ? dateLabel(match.startAt, language) : new Intl.DateTimeFormat(locales[language], {dateStyle:'medium',timeStyle:'short',timeZone:'UTC'}).format(match.startAt) + ' UTC'}</time>{!!now && <small>{t('بتوقيت جهازك')}</small>}</span>
   </div>
   {match.status === 'upcoming' && countdown > 0 && <p>{t('متبقي')} <bdi dir="ltr">{countdownLabel(countdown)}</bdi></p>}
   <ScheduledRoster match={match}/>
   {match.status === 'waiting' && <div className="scheduled-readiness">
    <label htmlFor="scheduled-readiness">{t('اللاعبون الجاهزون')} <bdi>{match.checked}/{match.players.length}</bdi></label>
    <progress id="scheduled-readiness" value={match.checked} max={match.players.length}/>
    {match.viewer === 'ready' && <p role="status">{t('أنت جاهز. مستنيين باقي اللاعبين.')}</p>}
   </div>}
   {match.status === 'finished' && <p>{t(finish)}</p>}
   <div className="side-buttons">
    {match.roomHref && <a className="gold-btn" href={match.roomHref}>{t(match.status === 'finished' ? 'إعادة المشاهدة' : match.viewer === 'ready' ? 'ادخل الماتش' : 'شاهد الآن')}</a>}
    {match.viewer === 'player' && match.status === 'waiting' && <button className="gold-btn" disabled={busy} onClick={() => void checkIn()}>{t('ادخل الماتش')}</button>}
    {match.viewer === 'guest' && (match.status === 'upcoming' || match.status === 'waiting' || match.status === 'setup') && <button className="ghost-btn" onClick={() => setSignIn(true)}>{t('سجّل الدخول للّعب')}</button>}
    {match.status === 'upcoming' && <button className="ghost-btn" onClick={() => saveCalendar(match)}>{t('فكّرني · أضف للتقويم')}</button>}
    <button className="ghost-btn" onClick={() => void share()}>{t(copy ? 'تم نسخ الرابط' : 'شارك الماتش')}</button>
   </div>
   {shareLink && <input className="scheduled-share-link" aria-label={t('رابط الماتش')} dir="ltr" value={shareLink} readOnly onFocus={event => event.currentTarget.select()}/>}
  </article> : !id ? <MatchCalendar matches={matches} unavailable={!!error}/> : !error && <p role="status">{t('جاري التحميل…')}</p>}
  {signIn && <AccountPanel user={null} onClose={() => setSignIn(false)} onSave={() => setSignIn(false)}/>}
 </>;
}

type CalendarEntry = {id:string; title:string; startAt:number; status:string; mine?:boolean; myRoom?:string|null};
export function EventCalendar({tournaments,matches,focus,select,open,query='',status='',mine=false,archive=false}:{
 tournaments?:CalendarEntry[]; matches?:ScheduledMatchView[]; focus:Date|null; select:(d:Date)=>void;
 open?:(id:string)=>void; query?:string; status?:string; mine?:boolean; archive?:boolean;
}){
 const {language,t}=useI18n();
 const [extra,setExtra]=useState<{matches?:ScheduledMatchView[];tournaments?:CalendarEntry[]}>({});
 const [failed,setFailed]=useState(false);
 const [week,setWeek]=useState(false);
 const [kind,setKind]=useState<'tour'|'game'|null>(null);
 const weekly=week&&!archive;
 const needMatches=matches===undefined;
 const skip=needMatches&&(mine||archive||status==='draft');
 useEffect(()=>{
  if(skip)return;
  const controller=new AbortController();
  let timer:ReturnType<typeof setTimeout>;
  async function load(){
   try{
    const response=await fetch(needMatches?endpoint:'/api/tournaments',{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])});
    if(!response.ok)throw Error();
    const data=await response.json() as typeof extra;
    if(!Array.isArray(data[needMatches?'matches':'tournaments']))throw Error();
    if(!controller.signal.aborted){setExtra(data);setFailed(false)}
   }catch{if(!controller.signal.aborted)setFailed(true)}
   finally{if(!controller.signal.aborted)timer=setTimeout(load,document.hidden?90000:30000)}
  }
  void load();
  return ()=>{controller.abort();clearTimeout(timer)};
 },[needMatches,skip]);
 const locale=locales[language];
 const month=new Intl.DateTimeFormat(locale,{month:'long',year:'numeric'});
 const full=new Intl.DateTimeFormat(locale,{dateStyle:'full'});
 const short=new Intl.DateTimeFormat(locale,{weekday:'short'});
 const clock=new Intl.DateTimeFormat(locale,{hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const number=new Intl.NumberFormat(locale);
 const games=(skip?[]:matches??extra.matches??[]).filter(m=>
  (!status||status===(m.status==='live'?'running':['setup','waiting','upcoming'].includes(m.status)?'open':m.status))&&
  (m.title+' '+playersLabel(m.players)).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
 const events=[
  ...(tournaments??extra.tournaments??[]).map(e=>({...e,kind:'tour' as const})),
  ...games.map(e=>({...e,kind:'game' as const})),
 ].filter(e=>skip||!kind||e.kind===kind).sort((a,b)=>a.startAt-b.startAt);
 const today=new Date();
 const live=(e:CalendarEntry)=>e.status==='live'||e.status==='running';
 const featured=events.find(e=>e.kind==='tour'&&e.myRoom)??events.find(live)??events.find(e=>e.startAt>=today.getTime()&&e.status!=='cancelled');
 const current=focus??new Date(featured?.startAt??(query||archive||mine||status?events.at(-1)?.startAt:undefined)??today.getTime());
 const year=current.getFullYear(),m=current.getMonth();
 const offset=(new Date(year,m,1).getDay()+6)%7;
 const last=new Date(year,m+1,0).getDate();
 const grouped=new Map<number,typeof events>();
 for(const e of events){
  const d=new Date(e.startAt);
  if(d.getFullYear()!==year||d.getMonth()!==m)continue;
  const items=grouped.get(d.getDate())??[];
  items.push(e);grouped.set(d.getDate(),items);
 }
 const tour=t('البطولات'),game=t('الماتشات');
 const limit=new Date(today.getFullYear(),today.getMonth(),today.getDate()+7);
 const upcoming=weekly?events.filter(e=>live(e)||(e.startAt>=today.getTime()&&e.startAt<limit.getTime()&&!['cancelled','finished','draft'].includes(e.status))):[];
 const dateLabel=new Intl.DateTimeFormat(locale,{weekday:'short',day:'numeric',month:'short'});
 function eventRow(e:typeof events[number],date:Date){
      const title=e.title||(e.kind==='game'?playersLabel(e.players):tour);
      const info=[e.kind==='game'?game:tour,full.format(date),clock.format(e.startAt),title,e.kind==='game'?playersLabel(e.players):''].filter(Boolean).join(' · ');
      const body=<><time dir="ltr" dateTime={new Date(e.startAt).toISOString()}>{clock.format(e.startAt)}</time>{live(e)&&<em>{t('مباشر')}</em>}<bdi>{title}</bdi></>;
      const props={className:'pcm-event','data-kind':e.kind,'aria-label':info,title:info};
      return e.kind==='tour'&&open?<button {...props} key={e.kind+e.id} onClick={()=>open(e.id)}>{body}</button>:
       <a {...props} key={e.kind+e.id} href={schedulePage(e.kind==='game'?scheduledHref(e.id):'/?section=tournaments&tournament='+encodeURIComponent(e.id))}>{body}</a>;

 }
 const Prev=language==='ar'?ArrowRight:ArrowLeft,Next=language==='ar'?ArrowLeft:ArrowRight;
 return <div className="pc-month" dir={language==='ar'?'rtl':'ltr'}>
  <style>{monthStyles}</style>
  <div className="pcm-head">
   <strong aria-live="polite">{weekly?dateLabel.format(today)+' – '+dateLabel.format(limit.getTime()-1):month.format(current)}</strong>
   {!archive&&<button aria-pressed={weekly} onClick={()=>setWeek(!weekly)}><CalendarDays size={16}/>{t('٧ أيام')}</button>}
   {!weekly&&<>
   <button onClick={()=>select(today)}>{t('اليوم')}</button>
   <button aria-label={t('الشهر السابق')} onClick={()=>select(new Date(year,m-1,1))}><Prev size={17}/></button>
   <button aria-label={t('الشهر التالي')} onClick={()=>select(new Date(year,m+1,1))}><Next size={17}/></button></>}
  </div>
  <div className="pcm-key">{skip?<span data-kind="tour">{tour}</span>:<>
   <button data-kind="tour" aria-pressed={kind==='tour'} onClick={()=>setKind(kind==='tour'?null:'tour')}>{tour}</button>
   <button data-kind="game" aria-pressed={kind==='game'} onClick={()=>setKind(kind==='game'?null:'game')}>{game}</button>
  </>}<small>{t('بتوقيت جهازك')}</small></div>
  {failed&&!skip&&<p role="status">{needMatches?t('تعذر تحميل الماتشات المجدولة'):t('تعذر تحميل البطولات')}</p>}
  {weekly?<div className="pcm-agenda">
   {upcoming.map(e=><div key={e.kind+e.id}><strong>{dateLabel.format(e.startAt)}</strong>{eventRow(e,new Date(e.startAt))}</div>)}
   {!upcoming.length&&(!needMatches||skip||extra.matches)&&<p role="status">{t('لا توجد نتائج')}</p>}
  </div>:<><div className="pcm-grid">
   {Array.from({length:7},(_,i)=><div className="pcm-weekday" key={i}>{short.format(new Date(2024,0,i+1))}</div>)}
   {Array.from({length:Math.ceil((last+offset)/7)*7},(_,i)=>{
    const day=i-offset+1;
    if(day<1||day>last)return <div className="pcm-blank" key={i}/>;
    const date=new Date(year,m,day);
    const entries=grouped.get(day)??[];
    return <div className="pcm-day" key={i} aria-label={full.format(date)} data-empty={!entries.length}>
     <div className="pcm-date" aria-current={date.toDateString()===today.toDateString()?'date':undefined}>
      <b>{number.format(day)}</b><small>{short.format(date)}</small>
     </div>
     {entries.map(e=>eventRow(e,date))}
    </div>;
   })}
  </div>
  {!grouped.size&&(!needMatches||skip||extra.matches)&&<p role="status">{t('لا توجد نتائج')+' · '+month.format(current)}</p>}</>}
 </div>
}

const monthStyles=`
.pc-month{container-type:inline-size;min-width:0;margin-block:14px;color:#eff4fa}
.pcm-head,.pcm-key,.pcm-key span,.pcm-date{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
.pcm-head strong{font-size:clamp(16px,3cqi,23px);margin-inline-end:auto}
.pcm-head button{display:grid;place-items:center;min-height:36px;min-width:36px;padding:4px 9px;border-radius:8px;background:#ffffff0b;border:1px solid #ffffff24;color:inherit;cursor:pointer}
.pcm-key{margin:12px 0;gap:16px;font-size:13px}
.pcm-key small{margin-inline-start:auto;color:#b1c2d3}
.pc-month [data-kind=tour]{--accent:#f4c778;--fill:#493725;--ink:#ffe7b9}
.pc-month [data-kind=game]{--accent:#72c6ff;--fill:#163e61;--ink:#d7efff}
.pcm-agenda>div{display:grid;grid-template-columns:clamp(78px,22%,164px) minmax(0,1fr);align-items:center;padding:8px;gap:8px;background:#102336;border-block-end:1px solid #ffffff19}
.pcm-agenda strong{font-size:13px;color:#e3eaf0}
.pc-month .pcm-agenda .pcm-event{margin:0;padding:10px}
.pcm-key button,.pcm-head button[aria-pressed]{display:flex;align-items:center;gap:6px;min-height:36px;border-radius:8px;padding:4px 9px;border:1px solid #ffffff24;background:#ffffff0b;color:inherit;font:inherit;cursor:pointer}
.pc-month :is(.pcm-head,.pcm-key) button[aria-pressed=true]{border-color:var(--accent,#e7bd72);color:#ffe8b6;background:var(--fill,#493725)}
.pcm-key :is(button,span):before{content:'';width:10px;height:10px;background:var(--accent);border-radius:3px}
.pcm-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:1px;border:1px solid #344556;border-radius:12px;overflow:hidden;background:#344556}
.pcm-weekday{text-align:center;background:#182e43;color:#c0d0df;font-size:13px;padding:9px 0}
.pcm-day,.pcm-blank{background:#102336;min-height:clamp(90px,10cqi,128px);padding:5px;min-width:0}
.pcm-blank{background:#0b1c2c}
.pcm-date b{font:600 13px/26px system-ui;min-width:26px;text-align:center;border-radius:50%;color:#e1e9f1}
.pcm-date[aria-current] b{background:#f6cb83;color:#102336}
.pcm-date small{display:none}
.pc-month .pcm-event{display:block;width:100%;margin-top:4px;padding:5px 6px;border:0;border-inline-start:3px solid var(--accent);border-radius:5px;background:var(--fill);color:var(--ink);font:600 13px/1.4 system-ui;text-align:start;text-decoration:none;cursor:pointer;white-space:normal;overflow-wrap:anywhere}
.pcm-event time,.pcm-event em{font-size:12px;font-style:normal;color:var(--accent);font-variant-numeric:tabular-nums}
.pcm-event em{margin-inline-start:5px;color:#90f1c8}
.pcm-event bdi{display:block}
.pc-month :is(button,a):is(:hover,:focus-visible){outline:2px solid #fff;outline-offset:-2px;filter:brightness(1.15)}
@container(max-width:670px){
 .pcm-grid{grid-template-columns:minmax(0,1fr)}
 .pcm-weekday,.pcm-blank,.pcm-day[data-empty=true]{display:none}
 .pcm-day{min-height:0;display:grid;grid-template-columns:54px minmax(0,1fr);padding:8px;gap:6px}
 .pcm-date{grid-column:1;grid-row:1/2;align-self:start;flex-direction:column;gap:1px}
 .pcm-date small{display:block;font-size:12px}
 .pc-month .pcm-event{grid-column:2;margin:0;font-size:14px;padding:7px 10px}
 .pcm-key{gap:9px}
}
`;

function MatchCalendar({matches, unavailable}: {matches:ScheduledMatchView[]|null;unavailable:boolean}){
 const {t,language}=useI18n();
 const [focus,select]=useState<Date|null>(null);
 const live=matches?.find(m=>m.status==='live');
 const next=live??matches?.find(m=>['waiting','setup','upcoming'].includes(m.status));
 return <section className="platform-panel scheduled-card scheduled-calendar" style={{width:'100%',maxWidth:1200}}>
  <h1><CalendarDays size={24}/>{t('الماتشات')+' · '+t('البطولات')}</h1>
  {next && <div className="scheduled-calendar-feature">
   <div><small>{t(live ? 'مباشر' : 'الماتش القادم')}</small><strong>{next.title}</strong>
    <bdi>{playersLabel(next.players)}</bdi>
    <span>{dateLabel(next.startAt, language)} · {matchPace(next, t)}</span>
   </div>
   <a className="gold-btn" href={live?.roomHref ?? scheduledHref(next.id)}>{t(live ? 'شاهد مباشر' : 'تفاصيل الماتش')}</a>
  </div>}
  {!matches&&!unavailable?<p role="status">{t('جاري التحميل…')}</p>:<EventCalendar matches={matches??[]} focus={focus} select={select}/>}
 </section>
}

function PlayerSearch({value, choose, excluded}: {value?: ScheduledPlayer; choose: (player?: ScheduledPlayer) => void; excluded: string[]}) {
 const {t} = useI18n();
 const [query, setQuery] = useState(''), [players, setPlayers] = useState<(ScheduledPlayer & {code: string | null})[]>([]), [searched, setSearched] = useState(false);
 useEffect(() => {
  setPlayers([]); setSearched(false);
  if (!query.trim() || value) return;
  const controller = new AbortController();
  const timer = setTimeout(async () => {
   try {
    const data = await read<{players: (ScheduledPlayer & {code: string | null})[]}>('?admin=1&q=' + encodeURIComponent(query), {signal: controller.signal});
    if (!controller.signal.aborted) {setPlayers(data.players); setSearched(true)}
   } catch {}
  }, 250);
  return () => {clearTimeout(timer); controller.abort()};
 }, [query, value]);
 const available = players.filter(player => !excluded.includes(player.pid));
 return value ? <div className="scheduled-chosen"><bdi>{value.name}</bdi><button type="button" className="text-action" onClick={() => {setQuery(''); choose(undefined)}}>{t('تغيير')}</button></div>
  : <div className="scheduled-player-search">
   <input value={query} onChange={event => setQuery(event.target.value)} placeholder={t('ابحث بالاسم أو الكود')} maxLength={60}/>
   {searched && <ul>{available.length ? available.map(player => <li key={player.pid}><button type="button" className="text-action" onClick={() => choose(player)}>
    <bdi>{player.name}</bdi>{player.code && <small dir="ltr"> · {player.code}</small>}</button></li>) : <li>{t('مفيش نتائج')}</li>}</ul>}
  </div>;
}

function inputTime(ms: number) {
 const date = new Date(ms);
 return new Date(ms - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function AdminScheduledMatches({refreshKey, canPromote}: {refreshKey: number; canPromote: boolean}) {
 const {t, language} = useI18n();
 const [matches, setMatches] = useState<ScheduledMatchView[]>([]), [edit, setEdit] = useState<ScheduledMatchView | 'new' | null>(null);
 const [mode, setMode] = useState<ScheduledMode>('classic'), [selected, setSelected] = useState<(ScheduledPlayer | undefined)[]>([]);
 const [start, setStart] = useState(''), [promote, setPromote] = useState(false);
 const [error, setError] = useState(''), [busy, setBusy] = useState(false), [revision, setRevision] = useState(0);
 const [cancel, setCancel] = useState<ScheduledMatchView | null>(null);
 const previous = edit && edit !== 'new' ? edit : null;
 useEffect(() => {
  const controller = new AbortController();
  void read<{matches: ScheduledMatchView[]}>('?admin=1', {signal: controller.signal})
   .then(data => {if (!controller.signal.aborted) setMatches(data.matches)})
   .catch(error => {if (!controller.signal.aborted) setError(error.message)});
  return () => controller.abort();
 }, [refreshKey, revision]);
 function open(item: ScheduledMatchView | 'new') {
  setError(''); setEdit(item); setCancel(null);
  setMode(item === 'new' ? 'classic' : item.mode);
  setSelected(item === 'new' ? [] : item.players);
  setStart(inputTime(item === 'new' ? Date.now() + 3600000 : item.startAt));
  setPromote(item !== 'new' && !!item.banner && canPromote);
 }
 async function submit(form: FormData) {
  setBusy(true); setError('');
  try {
   await read('', {method: 'POST', body: form});
   setRevision(value => value + 1); setEdit(null); setCancel(null);
   window.dispatchEvent(new Event('pharaoh-banners-changed'));
  } catch (error) {setError((error as Error).message)}
  finally {setBusy(false)}
 }
 function save(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const players = scheduledRoles[mode].map((_, index) => selected[index]);
  if (players.some(player => !player)) {setError('اختار لاعب مختلف لكل مقعد'); return}
  for (const player of players) form.append('player', player!.pid);
  form.set('action', 'save');
  form.set('mode', mode);
  form.set('startAt', String(new Date(start).getTime()));
  form.set('promote', String(promote));
  form.set('bannerStart', String(new Date(String(form.get('bannerStart') || '')).getTime()));
  void submit(form);
 }
 function cancelMatch(item: ScheduledMatchView) {
  const form = new FormData();
  form.set('id', item.id); form.set('revision', item.revision); form.set('action', 'cancel');
  void submit(form);
 }
 return <div className="scheduled-admin">
  <div className="panel-heading"><h2>{t('الماتشات المجدولة')}</h2><button className="gold-btn" onClick={() => open('new')}>{t('ماتش جديد')}</button></div>
  {error && <p className="error" role="alert">{t(error)}</p>}
  {edit && <form className="scheduled-form" key={previous?.id ?? 'new'} onSubmit={save}>
   {previous && <><input type="hidden" name="id" value={previous.id}/><input type="hidden" name="revision" value={previous.revision}/></>}
   <label>{t('اسم الماتش')}<input name="title" defaultValue={previous?.title} maxLength={100} required/></label>
   <label>{t('نوع الماتش')}<select value={mode} onChange={event => {setMode(event.target.value as ScheduledMode); setSelected([])}}>
    {Object.entries(scheduledModes).map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}
   </select></label>
   <label>{t('موعد الماتش · توقيت جهازك')}<input type="datetime-local" value={start} onChange={event => setStart(event.target.value)} required/></label>
   <label>{t('وقت كل لاعب')}<select key={mode} name="seconds" defaultValue={previous?.mode === mode ? previous.seconds : 300}>
    {scheduledTimes.filter(seconds => mode === 'classic' || seconds > 60).map(seconds => <option key={seconds} value={seconds}>{seconds / 60} {t('دقيقة')}</option>)}
   </select></label>
   {mode === 'classic' && <label>{t('زيادة الوقت لكل نقلة')}<input name="increment" type="number" min={0} max={60} defaultValue={previous?.increment ?? 0} required/></label>}
   <fieldset className="scheduled-form-wide"><legend>{t('اللاعبون')}</legend>
    {scheduledRoles[mode].map((role, index) => <fieldset key={role}><legend>{t(role)}</legend>
     <PlayerSearch value={selected[index]} excluded={selected.flatMap((player, slot) => player && slot !== index ? [player.pid] : [])} choose={player =>
      setSelected(current => {const next = [...current]; next[index] = player; return next})}/>
    </fieldset>)}
   </fieldset>
   {canPromote && <label className="scheduled-form-wide scheduled-checkbox"><input type="checkbox" checked={promote} onChange={event => setPromote(event.target.checked)}/>{t('اعرض البانر في كارت الماتش')}</label>}
   {promote && <>
    <label>{t('بداية عرض البانر على الرئيسية')}<input type="datetime-local" name="bannerStart" defaultValue={inputTime(previous?.banner?.start ?? Date.now())} required/></label>
    <label>{t('صورة بانر اختيارية')}<input type="file" name="image" accept="image/png,image/jpeg,image/webp"/></label>
    {previous?.banner?.image && <label className="scheduled-checkbox"><input type="checkbox" name="removeImage" value="true"/>{t('احذف صورة البانر')}</label>}
   </>}
   <div className="side-buttons scheduled-form-wide"><button className="gold-btn" disabled={busy}>{t('احفظ الماتش')}</button>
    <button className="ghost-btn" type="button" onClick={() => setEdit(null)}>{t('إلغاء')}</button></div>
  </form>}
  {cancel && <div role="group" className="side-buttons"><p>{t('تأكيد إلغاء الماتش')} · {cancel.title}</p>
   <button className="ghost-btn" onClick={() => void cancelMatch(cancel)} disabled={busy}>{t('أكد الإلغاء')}</button>
   <button className="ghost-btn" onClick={() => setCancel(null)}>{t('رجوع')}</button></div>}
  {matches.length ? <ul className="scheduled-list">{matches.map(item => <li key={item.id}>
   <a href={scheduledHref(item.id)}><strong>{item.title}</strong><bdi>{playersLabel(item.players)}</bdi><small>{dateLabel(item.startAt, language)} · {t(scheduledModes[item.mode])} · {t(statusLabels[item.status])}</small></a>
   {(item.status === 'upcoming' || item.status === 'waiting') && <div className="side-buttons">
    <button className="ghost-btn" onClick={() => open(item)} disabled={!!item.banner && !canPromote}>{t('تعديل الموعد')}</button>
    <button className="ghost-btn" onClick={() => {setEdit(null); setCancel(item)}}>{t('إلغاء الماتش')}</button>
   </div>}
  </li>)}</ul> : <p>{t('مفيش ماتشات مجدولة')}</p>}
 </div>;
}
