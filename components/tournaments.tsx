'use client';
import {WinnerBadge} from './winner-badge';
import {RewardRules} from './rewards';
import {defaultRewards,type RewardRule} from '../lib/reward-catalog';
import {siteAsset,siteOrigin,nativeRuntime} from '../lib/client-runtime';
import {useCallback,useEffect,useRef,useState} from 'react';
import {useI18n} from './i18n';
import {CountryFlag} from './country';
import {defaultTourSettings,tournamentRegistrationOpen,canChangeTournamentRoster,type TournamentMode,type TourSettings} from '../lib/tournament-engine';
import type {tourView} from '../lib/tournaments';
import words from './tournament-text.json';
type Detail=ReturnType<typeof tourView>&{signedIn:boolean;version:number;messages:{id:string;body:string;name:string;pid:string;country:string;created:number}[]};
type Card={archivedAt?:number;cover?:string;id:string;title:string;description:string;mode:TournamentMode;status:string;visibility:string;startAt:number;settings:TourSettings;count:number;mine:boolean;myStatus?:string;manager:boolean;round:number;myRoom:string|null;awards:Detail['awards'];announcements:Detail['announcements']};
const modeLabels:Record<TournamentMode,[string,string,string]>={arena:['Arena','Arena','Arena'],swiss:['Swiss','Swiss','Suisse'],roundrobin:['دوري كامل','Round robin','Toutes rondes'],knockout:['خروج المغلوب','Knockout','Élimination directe'],groups:['مجموعات ونهائيات','Groups and finals','Groupes et phases finales'],teams:['فرق','Teams','Équipes']};
function useWords(){const {language}=useI18n();const index=language==='ar'?0:language==='fr'?2:1;return {L:(key:string)=>(words as Record<string,string[]>)[key]?.[index]||key,M:(mode:TournamentMode)=>modeLabels[mode][index],language}}
const localTime=(value:number)=>new Date(value-new Date(value).getTimezoneOffset()*60000).toISOString().slice(0,16);
async function request(body:unknown){const r=await fetch('/api/tournaments',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(25000)});const d=await r.json() as {id:string;error?:string};if(!r.ok)throw Error(d.error||'Request failed');return d}
function date(value:number,language:string){return new Date(value).toLocaleString(language==='ar'?'ar-EG':language==='fr'?'fr-FR':'en-GB',{dateStyle:'medium',timeStyle:'short'})}
function Countdown({at}:{at:number}){const [now,setNow]=useState(Date.now());useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer)},[]);const seconds=Math.max(0,Math.ceil((at-now)/1000));return <b dir="ltr">{Math.floor(seconds/3600)}:{String(Math.floor(seconds/60)%60).padStart(2,'0')}:{String(seconds%60).padStart(2,'0')}</b>}
function TournamentForm({existing,onSaved,onCancel}:{existing?:Detail;onSaved:(id:string)=>void;onCancel:()=>void}){
 const [rewards,setRewards]=useState<RewardRule[]>(existing?.rewards||(!existing?defaultRewards:[]));
 const {L,M}=useWords(),[cover,setCover]=useState(existing?.cover||''),[title,setTitle]=useState(existing?.title||''),[description,setDescription]=useState(existing?.description||''),[rules,setRules]=useState(existing?.rules||''),[mode,setMode]=useState<TournamentMode>(existing?.mode||'arena'),[start,setStart]=useState(localTime(existing?.startAt||Date.now()+3600000)),[visibility,setVisibility]=useState(existing?.visibility||'public'),[settings,setSettings]=useState<TourSettings>(existing?.settings||defaultTourSettings),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function save(e:React.FormEvent){e.preventDefault();setBusy(true);setError('');try{const d=await request({action:existing?'edit':'create',id:existing?.id,cover,title,description,rules,mode,startAt:new Date(start).getTime(),visibility,settings,rewards});onSaved(d.id)}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 const numbers=(['seconds','increment','rounds','durationMinutes','minPlayers','maxPlayers','minRating','maxRating','checkinMinutes','breakSeconds','arrivalSeconds','groupSize','spectatorDelay'] as const);
 return <form className="tournament-form" onSubmit={save}><h2>{L(existing?'edit':'create')}</h2><label>{L('cover')}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={async e=>{const file=e.target.files?.[0];if(!file)return;setBusy(true);try{const data=new FormData();data.append('file',file);const r=await fetch('/api/tournament-cover',{method:'POST',body:data}),d=await r.json() as {url:string;error?:string};if(!r.ok)throw Error(d.error);setCover(d.url)}catch(error){setError((error as Error).message)}finally{setBusy(false)}}}/>{cover&&<img className="tour-cover-preview" src={siteAsset(cover)} alt=""/>}</label><div className="tour-form-grid"><label>{L('title')}<input required maxLength={80} minLength={3} value={title} onChange={e=>setTitle(e.target.value)}/></label><label>{L('mode')}<select value={mode} onChange={e=>setMode(e.target.value as TournamentMode)}>{Object.keys(modeLabels).map(m=><option key={m} value={m}>{M(m as TournamentMode)}</option>)}</select></label><label>{L('start')}<input type="datetime-local" required value={start} onChange={e=>setStart(e.target.value)}/></label><label>{L('visibility')}<select value={visibility} onChange={e=>setVisibility(e.target.value as 'public'|'private')}><option value="public">{L('public')}</option><option value="private">{L('private')}</option></select></label>{numbers.map(key=><label key={key}>{L(key)}<input type="number" required min={key==='seconds'?60:key==='minPlayers'||key==='maxPlayers'?2:key==='arrivalSeconds'?60:key==='breakSeconds'?5:key==='rounds'?1:key==='groupSize'?3:0} max={key==='maxPlayers'||key==='minPlayers'?64:key==='rounds'?12:key==='seconds'?3600:key==='arrivalSeconds'?300:key==='groupSize'?8:key==='spectatorDelay'||key==='breakSeconds'?600:key==='durationMinutes'?240:key==='increment'||key==='checkinMinutes'?60:4000} value={settings[key]} onChange={e=>setSettings(s=>({...s,[key]:Number(e.target.value)}))}/></label>)}<label>{L('repeatDays')}<select value={settings.repeatDays} onChange={e=>setSettings(s=>({...s,repeatDays:Number(e.target.value)}))}><option value="0">{L('noRepeat')}</option><option value="7">{L('weekly')}</option><option value="30">{L('monthly')}</option></select></label></div><label>{L('description')}<textarea maxLength={1200} value={description} onChange={e=>setDescription(e.target.value)}/></label><label>{L('rules')}<textarea maxLength={2000} value={rules} onChange={e=>setRules(e.target.value)}/></label><RewardRules value={rewards} onChange={setRewards}/><div className="tour-toggle-grid">{(['rated','approval','manualRounds','streaks'] as const).map(key=><label key={key}><input type="checkbox" checked={settings[key]} onChange={e=>setSettings(s=>({...s,[key]:e.target.checked}))}/>{L(key)}</label>)}</div>{error&&<p role="alert" className="error">{error}</p>}<div className="tour-actions"><button className="gold-btn" disabled={busy}>{L(existing?'saveChanges':'save')}</button><button type="button" className="ghost-btn" onClick={onCancel}>{L('abort')}</button></div></form>
}
function calendarMonth(focus:Date){
 const year=focus.getFullYear(),month=focus.getMonth();
 const offset=(new Date(year,month,1).getDay()+6)%7;
 const last=new Date(year,month+1,0).getDate();
 return Array.from({length:Math.ceil((offset+last)/7)*7},(_,i)=>
  i<offset||i>=offset+last?null:new Date(year,month,i-offset+1));
}

function TournamentCalendar({events,focus,select,open,enter}:{
 events:Card[];focus:Date;select:(date:Date)=>void;open:(id:string)=>void;enter:(room:string)=>void;
}){
 const {language,L,M}=useWords();
 const label=(ar:string,en:string,fr:string)=>language==='ar'?ar:language==='fr'?fr:en;
 const locale=label('ar-EG','en-GB','fr-FR');
 const month=new Intl.DateTimeFormat(locale,{month:'long',year:'numeric'});
 const full=new Intl.DateTimeFormat(locale,{dateStyle:'full'});
 const clock=new Intl.DateTimeFormat(locale,{hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const number=new Intl.NumberFormat(locale);
 const today=new Date();
 const groups=new Map<string,Card[]>();
 for(const event of events){
  const key=new Date(event.startAt).toDateString();
  const group=groups.get(key)??[];
  group.push(event);
  groups.set(key,group);
 }
 const agenda=groups.get(focus.toDateString())??[];
 const nearby=events.find(e=>e.startAt>focus.getTime())??events.at(-1);
 function move(delta:number){
  const target=new Date(focus.getFullYear(),focus.getMonth()+delta,1);
  const first=events.find(e=>month.format(e.startAt)===month.format(target));
  select(first?new Date(first.startAt):target);
 }
 const prev=label('الشهر السابق','Previous month','Mois précédent');
 const next=label('الشهر التالي','Next month','Mois suivant');
 return <div className="tc-wrap">
  <style>{calendarStyles}</style>
  <div className="tc-layout">
   <div className="tc-month">
    <div className="tc-bar">
     <strong aria-live="polite">{month.format(focus)}</strong>
     <button onClick={()=>select(today)}>{label('اليوم','Today',"Aujourd’hui")}</button>
     <button aria-label={prev} onClick={()=>move(-1)}>{language==='ar'?'›':'‹'}</button>
     <button aria-label={next} onClick={()=>move(1)}>{language==='ar'?'‹':'›'}</button>
    </div>
    <div className="tc-grid">
     {Array.from({length:7},(_,i)=><small key={i}>{new Date(2024,0,i+1).toLocaleDateString(locale,{weekday:'short'})}</small>)}
     {calendarMonth(focus).map((day,i)=>{
      if(!day)return <span key={i}/>;
      const items=groups.get(day.toDateString())??[];
      const first=items.find(e=>e.status==='running')??items.find(e=>e.status==='open')??items[0];
      const active=day.toDateString()===focus.toDateString();
      const current=day.toDateString()===today.toDateString();
      return <button key={i} aria-pressed={active} aria-current={current?'date':undefined}
       aria-label={full.format(day)+' · '+L('tournaments')+' '+number.format(items.length)}
       data-state={first?.status} onClick={()=>select(day)}>
       <b>{number.format(day.getDate())}</b>
       {first&&<><em>{number.format(items.length)}</em><span dir="ltr">{clock.format(first.startAt)}</span></>}
      </button>
     })}
    </div>
    <div className="tc-key">{['open','running','finished'].map(s=><span key={s} data-state={s}>{L(s)}</span>)}</div>
   </div>
   <div className="tc-agenda">
    <strong aria-live="polite">{full.format(focus)}</strong>
    <small>{label('التوقيت المحلي','Local time','Heure locale')} · <bdi>{clock.resolvedOptions().timeZone}</bdi></small>
    {!agenda.length&&<p>{label('مفيش بطولات ظاهرة في اليوم ده','No tournaments to show for this day','Aucun tournoi à afficher ce jour-là')}</p>}
    {!agenda.length&&nearby&&<button className="ghost-btn" onClick={()=>select(new Date(nearby.startAt))}>{date(nearby.startAt,language)} · <bdi>{nearby.title}</bdi></button>}
    {agenda.map(c=><article key={c.id} data-state={c.status}>
     <div><time dateTime={new Date(c.startAt).toISOString()} dir="ltr">{clock.format(c.startAt)}</time> · {L(c.status)}{c.mine?' · '+L(c.myStatus||'registered'):''}</div>
     <button className="tc-title" onClick={()=>open(c.id)}><bdi>{c.title}</bdi></button>
     <small>{M(c.mode)} · <bdi dir="ltr">{c.settings.seconds/60}+{c.settings.increment}</bdi> · {L('participants')} <bdi dir="ltr">{c.count}/{c.settings.maxPlayers}</bdi></small>
     <div className="tour-actions">
      <button className={c.myRoom?'ghost-btn':'gold-btn'} onClick={()=>open(c.id)}>{label('التفاصيل','Details','Détails')}</button>
      {c.myRoom&&<button className="gold-btn" onClick={()=>enter(c.myRoom!)}>{L('enter')}</button>}
     </div>
    </article>)}
   </div>
  </div>
 </div>
}

const calendarStyles=`
.tc-wrap{container-type:inline-size;margin-block:16px;min-width:0}
.tc-layout{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(265px,1fr);gap:14px;align-items:start}
.tc-month,.tc-agenda{border:1px solid #ffffff21;background:#071e3099;border-radius:16px;padding:16px;min-width:0;color:#f4f4ee}
.tc-bar,.tc-key{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.tc-bar strong,.tc-agenda>strong{font-size:18px;color:#f4d59c;margin-inline-end:auto;display:block}
.tc-bar button,.tc-grid button{border:1px solid #ffffff17;border-radius:9px;background:#ffffff08;color:inherit;cursor:pointer}
.tc-bar button{min-width:36px;min-height:36px;padding:0 9px}
.tc-bar button[aria-label]{font-size:23px}
.tc-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px;margin:12px 0}
.tc-grid small{text-align:center;font-size:12px;color:#bdcdd7;padding-block:4px}
.tc-grid button{position:relative;display:flex;flex-direction:column;justify-content:space-between;align-items:flex-start;min-width:0;height:clamp(54px,7cqi,76px);padding:7px;font-size:14px}
.tc-wrap [data-state]{--mark:#afbfcb}
.tc-wrap [data-state=open]{--mark:#f3c67d}
.tc-wrap [data-state=running]{--mark:#65e8ac}
.tc-grid button[data-state]{background:#ffffff10}
.tc-grid em,.tc-key span:before{background:var(--mark);border-radius:8px}
.tc-grid em{position:absolute;inset-inline-end:4px;top:5px;color:#081d2b;font:700 11px/16px sans-serif;min-width:16px}
.tc-grid button span{font-size:12px;color:var(--mark);font-weight:600}
.tc-grid button[aria-current] b{text-decoration:underline 2px #f4cd8a;text-underline-offset:4px}
.tc-grid button[aria-pressed=true]{background:#634d2b;border-color:#ffd996;box-shadow:inset 0 0 0 1px #ffd996}
.tc-wrap button:hover,.tc-wrap button:focus-visible{outline:2px solid #f4d59c;outline-offset:1px}
.tc-key{gap:14px;font-size:12px}
.tc-key span:before{content:'';display:inline-block;width:8px;height:8px;margin-inline-end:5px}
.tc-agenda{overflow-wrap:anywhere}
.tc-agenda small,.tc-agenda p{display:block;color:#bbcbd5;margin-top:6px;font-size:13px}
.tc-agenda article{margin-top:14px;padding:12px;border-inline-start:3px solid var(--mark);background:#ffffff09;border-radius:6px}
.tc-agenda article>div:first-child{color:var(--mark);font-size:13px}
.tc-agenda time{font-weight:bold;font-size:16px}
.tc-agenda .tc-title{display:block;text-align:start;color:white;font-size:18px;font-weight:bold;margin-top:5px;cursor:pointer;white-space:normal}
.tc-agenda .tour-actions{margin-bottom:0}
@container(max-width:760px){.tc-layout{grid-template-columns:minmax(0,1fr)}}
@container(max-width:490px){
.tc-month{padding:7px}.tc-bar strong{font-size:15px}.tc-grid{gap:3px}
.tc-grid small{font-size:10px}.tc-grid button{align-items:center;padding:4px 0;height:47px;font-size:13px}
.tc-grid em{position:static;font-size:10px;line-height:14px}.tc-grid button span{display:none}
}
`;

export function Tournaments({isAdmin,onOpen,onSignIn,onProfile,onSelect,initialId=''}:{onSelect?:(value:string)=>void;isAdmin:boolean;onOpen:(id:string)=>void;onSignIn:()=>void;onProfile:(id:string)=>void;initialId?:string}){
 const {L,M,language}=useWords(),[archived,setArchived]=useState(false),[deleteTitle,setDeleteTitle]=useState(''),[showSeason,setShowSeason]=useState(false),[season,setSeason]=useState(new Date().toISOString().slice(0,7)),[seasonPlayers,setSeasonPlayers]=useState<{pid:string;name:string;country:string;rank:number;points:number;events:number;wins:number}[]>([]),[search,setSearch]=useState(''),[statusFilter,setStatusFilter]=useState(''),[id,setId]=useState(initialId),[code,setCode]=useState(''),[cards,setCards]=useState<Card[]>([]),[detail,setDetail]=useState<Detail|null>(null),[mine,setMine]=useState(false),[editing,setEditing]=useState(false),[creating,setCreating]=useState(false),[tab,setTab]=useState('standings'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[tick,setTick]=useState(0),[signedIn,setSignedIn]=useState(false),[team,setTeam]=useState<string|null>(null),[reason,setReason]=useState(''),[body,setBody]=useState(''),[appealText,setAppealText]=useState(''),[announcement,setAnnouncement]=useState(''),[loading,setLoading]=useState(true),[loadError,setLoadError]=useState(false),[roleTarget,setRoleTarget]=useState(''),[role,setRole]=useState('arbiter'),[confirm,setConfirm]=useState<{action:string;extra?:Record<string,unknown>}|null>(null),[correction,setCorrection]=useState(''),[score,setScore]=useState('1');
 useEffect(()=>{if(!confirm)return;const previous=document.activeElement as HTMLElement|null,dialog=document.querySelector<HTMLElement>('.tournaments-panel [role=dialog]');const controls=()=>Array.from(dialog?.querySelectorAll<HTMLElement>('button:not(:disabled),input')||[]);controls()[0]?.focus();const keys=(e:KeyboardEvent)=>{if(e.key==='Escape')setConfirm(null);if(e.key==='Tab'){const list=controls(),first=list[0],last=list.at(-1);if(e.shiftKey&&document.activeElement===first){last?.focus();e.preventDefault()}else if(!e.shiftKey&&document.activeElement===last){first?.focus();e.preventDefault()}}};document.addEventListener('keydown',keys);return()=>{document.removeEventListener('keydown',keys);previous?.focus()}},[!!confirm]);
 useEffect(()=>{const sync=()=>{const params=new URLSearchParams(location.search);setId(params.get('tournament')||'');setCode(params.get('code')||'')};sync();window.addEventListener('popstate',sync);return()=>window.removeEventListener('popstate',sync)},[]);
 useEffect(()=>{setId(initialId)},[initialId]);
 useEffect(()=>{
  setTeam(null);setBody('');setAnnouncement('');setAppealText('');setConfirm(null);
  setDeleteTitle('');setRoleTarget('');setReason('');setCorrection('');setEditing(false);
  setMessage('');setTab('standings');
 },[id]);
 const [calendar,setCalendar]=useState(true);
 const [selectedDay,setSelectedDay]=useState<Date|null>(null);
 const filteredCards=cards.filter(c=>(!statusFilter||c.status===statusFilter)&&c.title.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())).sort((a,b)=>a.startAt-b.startAt);
 const suggested=filteredCards.find(c=>c.myRoom)||filteredCards.find(c=>c.status==='running')||filteredCards.find(c=>c.status==='open')||filteredCards.find(c=>c.startAt>=Date.now())||filteredCards.at(-1);
 const focus=selectedDay??new Date(suggested?.startAt??Date.now());
 useEffect(()=>{setDetail(null);setError('');setLoading(true);setLoadError(false);setCards([]);setSeasonPlayers([]);let stop=false,timer:ReturnType<typeof setTimeout>;async function load(){try{const url='/api/tournaments'+(id?'?id='+id+(code?'&code='+encodeURIComponent(code):''):showSeason?'?season='+season:'?archived='+(archived?'1':'0')+(mine?'&mine=1':''));const r=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(25000)}),d=await r.json() as Detail&{tournaments:Card[];players:typeof seasonPlayers;error?:string};if(!r.ok)throw Error(d.error);if(!stop){setSignedIn(!!d.signedIn);if(id)setDetail(d);else if(showSeason)setSeasonPlayers(d.players);else setCards(d.tournaments);setLoadError(false)}}catch{if(!stop)setLoadError(true)}finally{if(!stop){setLoading(false);timer=setTimeout(load,document.hidden?30000:id?5000:15000)}}}void load();return()=>{stop=true;clearTimeout(timer)}},[id,code,mine,tick,showSeason,season,archived]);
 function open(value:string){const invite=value===id?code:'';setCode(invite);setId(value);setCreating(false);setEditing(false);setTab('standings');setError('');if(onSelect)onSelect(value);else history.pushState(null,'',value?'/?tournament='+value+(invite?'&code='+encodeURIComponent(invite):''):'/?section=tournaments')}
 async function act(action:string,extra:Record<string,unknown>={}){setBusy(true);setError('');setMessage('');try{const d=await request({action,id,code,...extra});setConfirm(null);if(action==='clone')open(d.id);else {if(action==='delete'||action==='archive'||action==='restore'){open('');setDeleteTitle('')}setTick(v=>v+1)}setMessage(L('updated'));return true}catch(e){setError((e as Error).message);return false}finally{setBusy(false)}}
 async function download(url:string){if(nativeRuntime()?.shareFile){try{const r=await fetch(url);if(!r.ok)throw Error();await nativeRuntime()!.shareFile!(await r.text(),url.includes('pgn')?'tournament.pgn':'tournament.csv')}catch{setError(L('error'))}return}const a=document.createElement('a');a.href=url;a.download='';a.click()}
 async function share(){
  if(!detail)return;
  const url=siteOrigin()+'/?tournament='+id+(detail.visibility==='private'?'&code='+encodeURIComponent(detail.code||code):'');
  const info=[detail.title,[M(detail.mode),date(detail.startAt,language),detail.settings.seconds/60+'+'+detail.settings.increment].join(' · '),detail.description].filter(Boolean).join('\n');
  try{
   const runtime=nativeRuntime();
   const payload={title:detail.title,text:info,url};
   if(runtime){await runtime.share(payload);return}
   if(navigator.share){await navigator.share(payload);return}
  }catch(e){if(e instanceof Error&&e.name==='AbortError')return}
  try{await navigator.clipboard.writeText(info+'\n'+url);setMessage(L('copied'))}catch{setMessage(url)}
 }
 function resultsImage(){if(!detail)return;const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=1350;const ctx=canvas.getContext('2d')!;ctx.fillStyle='#08253f';ctx.fillRect(0,0,1080,1350);ctx.strokeStyle='#d5ae65';ctx.lineWidth=4;ctx.strokeRect(25,25,1030,1300);ctx.fillStyle='#e9c784';ctx.textAlign='center';ctx.font='bold 38px Arial';ctx.fillText('PHARAOH CHESS',540,105);ctx.font='bold 44px Arial';ctx.fillText(detail.title.slice(0,40),540,195,970);ctx.font='26px Arial';ctx.fillText(L('standings'),540,250);detail.standings.slice(0,12).forEach((e,i)=>{const y=340+i*68;ctx.fillStyle=i<3?'#e9c784':'#e6ede8';ctx.textAlign='left';ctx.font='bold 28px Arial';ctx.fillText('#'+e.rank,75,y);ctx.textAlign='center';ctx.fillText(e.name.slice(0,32),530,y,720);ctx.textAlign='right';ctx.fillText(String(e.points),995,y)});ctx.fillStyle='#e9c784';ctx.textAlign='center';ctx.font='34px Arial';ctx.fillText('pharchess.com',540,1270);const a=document.createElement('a');a.download='pharchess-results-'+id+'.png';a.href=canvas.toDataURL('image/png');a.click()}
 const entryName=(pid:string|null)=>detail?.entries.find(e=>e.pid===pid)?.name||L('bye');
 const link='/api/tournaments?id='+id+(code?'&code='+encodeURIComponent(code):'');
 const registrationOpen=detail&&tournamentRegistrationOpen(detail,detail.serverNow);
 const canRegister=registrationOpen&&(!detail.me||detail.me.status==='withdrawn');
 const teamName=team??detail?.me?.team??'';
 const canModerateRoster=detail&&canChangeTournamentRoster(detail);
 return <section className="platform-panel tournaments-panel"><div className="panel-heading"><div><span className="eyebrow">PHARAOH CHESS</span><h1>{L('tournaments')}</h1></div><div className="tour-actions">{id&&<button className="ghost-btn" onClick={()=>open('')}>{L('back')}</button>}{isAdmin&&!creating&&!id&&<button className="gold-btn" onClick={()=>setCreating(true)}>{L('create')}</button>}</div></div>{error&&<p className="error" role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
 {loading&&<p role="status">{L('loading')}</p>}
 {loadError&&<div role="alert">{L('loadFailure')} <button className="ghost-btn" onClick={()=>setTick(n=>n+1)}>{L('retry')}</button></div>}
 {creating||editing?<TournamentForm existing={editing?detail||undefined:undefined} onCancel={()=>{setCreating(false);setEditing(false)}} onSaved={value=>{setCreating(false);setEditing(false);open(value);setTick(n=>n+1)}}/>:!id?<><div className="tour-actions"><button className="ghost-btn" aria-pressed={!mine&&!showSeason} onClick={()=>{setSelectedDay(null);setMine(false);setShowSeason(false)}}>{L('all')}</button><button className="ghost-btn" aria-pressed={mine&&!showSeason} onClick={()=>{setSelectedDay(null);setMine(true);setShowSeason(false)}}>{L('mine')}</button><button className='ghost-btn' aria-pressed={showSeason} onClick={()=>setShowSeason(true)}>{L('season')}</button></div>{!showSeason&&<button className='ghost-btn' aria-pressed={archived} onClick={()=>{setSelectedDay(null);setArchived(v=>!v)}}>{L(archived?'hideArchive':'showArchive')}</button>}{showSeason?<><label>{L('season')}<input type='month' value={season} onChange={e=>setSeason(e.target.value)}/></label><p className='small'>{L('seasonRule')}</p><div className='rating-table-wrap'><table className='rating-table'><thead><tr><th>#</th><th>{L('participants')}</th><th>{L('points')}</th><th>{L('tournaments')}</th><th>{L('wins')}</th></tr></thead><tbody>{!loading&&!loadError&&!seasonPlayers.length&&<tr><td colSpan={5}>{L('noData')}</td></tr>}{seasonPlayers.map(e=><tr key={e.pid}><td>{e.rank}</td><td><button className='text-action' onClick={()=>onProfile(e.pid)}>{e.name}<WinnerBadge player={e.pid}/></button><CountryFlag code={e.country}/></td><td>{e.points}</td><td>{e.events}</td><td>{e.wins}</td></tr>)}</tbody></table></div></>:<><div className='tour-actions'><input aria-label={L('search')} placeholder={L('search')} value={search} onChange={e=>{setSelectedDay(null);setSearch(e.target.value)}}/><select aria-label={L('filter')} value={statusFilter} onChange={e=>{setSelectedDay(null);setStatusFilter(e.target.value)}}><option value=''>{L('all')}</option>{['draft','open','running','finished','cancelled'].map(s=><option key={s} value={s}>{L(s)}</option>)}</select></div>{!loading&&!loadError&&<div className="tour-actions">
 <button className={calendar?'gold-btn':'ghost-btn'} aria-pressed={calendar} onClick={()=>setCalendar(true)}>{language==='ar'?'التقويم':language==='fr'?'Calendrier':'Calendar'}</button>
 <button className={!calendar?'gold-btn':'ghost-btn'} aria-pressed={!calendar} onClick={()=>setCalendar(false)}>{language==='ar'?'القائمة':language==='fr'?'Liste':'List'}</button>
 </div>}
 {!loading&&(!loadError||filteredCards.length>0)&&(calendar?<TournamentCalendar events={filteredCards} focus={focus} select={setSelectedDay} open={open} enter={onOpen}/>:<div className="tour-card-grid">{filteredCards.map(c=><article className="tour-card" key={c.id}><div className="tour-card-art" style={c.cover?{backgroundImage:'linear-gradient(90deg,#08253fdf,#08253f77),url("'+siteAsset(c.cover)+'")'}:undefined}><span>{M(c.mode)}</span><strong>{c.title}</strong></div><p>{c.description.slice(0,160)}</p><span className="tour-status">{L(c.status)} {c.mine?' · '+L(c.myStatus||'registered'):''}</span><p>{date(c.startAt,language)}</p><p>{c.count} / {c.settings.maxPlayers} · {c.settings.seconds/60}+{c.settings.increment} · {c.settings.rated?'Elo':'Casual'}</p>{c.awards.length>0&&<small>{c.awards.map(e=>e.rank+'. '+e.name).join(' · ')}</small>}<button className={c.myRoom?'ghost-btn wide':'gold-btn wide'} onClick={()=>open(c.id)}>{c.title}</button>{c.myRoom&&<button className="gold-btn wide" onClick={()=>onOpen(c.myRoom!)}>{L('enter')}</button>}</article>)}</div>)}{!loading&&!loadError&&!filteredCards.length&&<div className={calendar?"small":"large-empty"} role="status"><p>{L(search.trim()||statusFilter?'noMatch':'noData')}</p>{(search||statusFilter)&&<button className="ghost-btn" onClick={()=>{setSelectedDay(null);setSearch('');setStatusFilter('')}}>{L('resetSearch')}</button>}</div>}</>}</>:!detail?null:<>
 <div className="tour-hero" style={detail.cover?{backgroundImage:'linear-gradient(90deg,#08253fef,#08253f99),url("'+siteAsset(detail.cover)+'")',backgroundSize:'cover'}:undefined}><span>{M(detail.mode)} · {L(detail.status)} {detail.archivedAt?' · '+L('archived'):''} {detail.paused?' · '+L('paused'):''}</span><h2>{detail.title}</h2><p>{detail.description}</p><p>{date(detail.startAt,language)} · {detail.settings.seconds/60}+{detail.settings.increment}</p>{detail.status==='open'&&<p>{detail.serverNow<detail.startAt?<>{L('countdown')} <Countdown at={detail.startAt}/></>:L('awaitingPlayers')}</p>}{detail.cancelReason==='no-attendance'&&<p>{L('noAttendance')}</p>}{detail.status==='running'&&detail.nextAt>Date.now()&&<p>{L('nextAt')} <Countdown at={detail.nextAt}/></p>}<div className="tour-actions"><button className="ghost-btn" onClick={share}>{L('share')}</button>{detail.myRoom&&<button className="gold-btn" onClick={()=>onOpen(detail.myRoom!)}>{L('enter')}</button>}{canRegister&&(signedIn?<><input aria-label={L('team')} maxLength={30} placeholder={L('team')} value={teamName} onChange={e=>setTeam(e.target.value)} hidden={detail.mode!=='teams'}/><button className="gold-btn" disabled={busy} onClick={()=>act('join',{team:teamName})}>{L(detail.me?'rejoin':'join')}</button></>:<button className="gold-btn" onClick={onSignIn}>{L('signin')}</button>)}{detail.me&&<><span>{L(detail.me.status)} {detail.me.checked?' · '+L('checked'):''}</span>{detail.me.status==='registered'&&registrationOpen&&detail.settings.checkinMinutes>0&&!detail.me.checked&&<button className="gold-btn" disabled={busy||detail.serverNow<detail.startAt-detail.settings.checkinMinutes*60000} onClick={()=>act('checkin')}>{L('checkin')}</button>}{detail.mode==='arena'&&detail.status==='running'&&detail.me.status==='active'&&!detail.myRoom&&<button className="gold-btn" disabled={busy||detail.me.ready} onClick={()=>act('ready',{ready:true})}>{L(detail.me.ready?'waiting':'ready')}</button>}{canModerateRoster&&!['withdrawn','disqualified'].includes(detail.me.status)&&<button className="ghost-btn" disabled={busy} onClick={()=>setConfirm({action:'withdraw'})}>{L('withdraw')}</button>}</>}</div></div>
 {detail.announcements.slice(-1).map(a=><div className="tour-announcement" key={a.id}><strong>{L('announcement')}</strong><p>{a.body}</p></div>)}
 {detail.status==='finished'&&<><h2>{L('awards')}</h2><div className="tour-podium">{detail.awards.map(a=><button key={a.pid} onClick={()=>onProfile(a.pid)}><span>{['','Ⅰ','Ⅱ','Ⅲ'][a.rank]}</span><strong>{a.name}<WinnerBadge player={a.pid}/></strong><CountryFlag code={a.country}/></button>)}</div><div className="tour-actions"><button className="gold-btn" onClick={resultsImage}>{L('resultsImage')}</button><button className="ghost-btn" onClick={()=>download(link+'&export=csv')}>CSV</button><button className="ghost-btn" onClick={()=>download(link+'&export=pgn')}>PGN</button>{detail.nextId&&<button className="ghost-btn" onClick={()=>open(detail.nextId!)}>{L('nextEdition')}</button>}</div></>}
 <div className="tour-tabs">{['standings','participants','games','rulesTitle','chat',...(detail.arbiter?['admin']:[])].map(key=><button key={key} aria-pressed={tab===key} onClick={()=>setTab(key)}>{L(key)}</button>)}</div>
 {tab==='standings'&&<>{detail.mode==='teams'&&<div className="tour-card-grid">{detail.teams.map(team=><article className="tour-card" key={team.name}><strong>#{team.rank} {team.name}</strong><p>{team.points} {L('points')} · {team.members} {L('participants')}</p></article>)}</div>}<div className="rating-table-wrap"><table className="rating-table"><thead><tr><th>#</th><th>{L('participants')}</th><th>{L('points')}</th><th>{L('wins')}</th><th>{L('draws')}</th><th>{L('losses')}</th><th>Buchholz</th><th>SB</th></tr></thead><tbody>{detail.standings.map(e=><tr key={e.pid}><td>{e.rank}</td><td><button className="text-action tour-player-name" onClick={()=>onProfile(e.pid)}><CountryFlag code={e.country}/><bdi>{e.name}</bdi><WinnerBadge player={e.pid}/></button>{e.team&&<small> · {e.team}</small>}</td><td><strong>{e.points}</strong></td><td>{e.wins}</td><td>{e.draws}</td><td>{e.losses}</td><td>{e.buchholz}</td><td>{e.sonneborn}</td></tr>)}</tbody></table></div></>}
 {tab==='participants'&&<><button className='ghost-btn' onClick={()=>download(link+'&export=roster')}>CSV</button><div className="tour-participants">{detail.entries.map(e=><article className="community-row" key={e.pid}><button className="text-action tour-player-name" onClick={()=>onProfile(e.pid)}><CountryFlag code={e.country}/><bdi>{e.name}</bdi><WinnerBadge player={e.pid}/></button><span>{e.rating} · {L(e.status)} {e.checked?' · '+L('checked'):''} {e.group?' · '+L('group')+' '+e.group:''}</span>{e.team&&<small>{e.team}</small>}{detail.arbiter&&<div className="tour-actions">{['pending','waitlist'].includes(e.status)&&<button className="gold-btn" disabled={busy} onClick={()=>act('approve',{target:e.pid})}>{L('approve')}</button>}{!detail.archivedAt&&(e.status==='disqualified'
  ? <button className="ghost-btn" disabled={busy} onClick={()=>setConfirm({action:'reinstate',extra:{target:e.pid}})}>{L('reinstate')}</button>
  : <button className="ghost-btn" disabled={busy} onClick={()=>{setReason('');setConfirm({action:'disqualify',extra:{target:e.pid}})}}>{L('disqualify')}</button>)}<button className="ghost-btn" onClick={()=>setConfirm({action:'mute',extra:{target:e.pid}})}>{L('mute')}</button></div>}</article>)}</div></>}
 {tab==='games'&&<><div className="tour-actions"><button className="ghost-btn" onClick={()=>download(link+'&export=pgn')}>PGN</button></div><div className="tour-fixtures">{[...detail.fixtures].reverse().map(f=><article className="tour-fixture" key={f.id}><small>{L('round')} {f.round} · {f.stage} {f.group?' · '+L('group')+' '+f.group:''}</small><strong>{entryName(f.w)} <span dir="ltr">{f.score===null?' — ':f.noPoints&&f.b?'0–0':f.score===0.5?'½–½':f.score+'–'+(1-f.score)}</span> {entryName(f.b)}</strong><small>{L(f.reason.endsWith('-win-no-show')?'tournament-walkover':f.reason)}</small>{f.room&&<button className="ghost-btn" onClick={()=>onOpen(f.room!)}>{f.room===detail.myRoom?L('enter'):L('watch')}</button>}</article>)}</div></>}
 {tab==='rulesTitle'&&<div className="tour-rules"><h2>{L('rulesTitle')}</h2><p>{L('rulesSummary')}</p><p>{L('arenaRule')}</p><p>{L('arrivalRule')} {detail.settings.arrivalSeconds}s</p><p>{detail.rules}</p><dl>{(['minPlayers','maxPlayers','minRating','maxRating','rounds','breakSeconds','checkinMinutes'] as const).map(key=><div key={key}><dt>{L(key)}</dt><dd>{detail.settings[key]}</dd></div>)}</dl></div>}
 {tab==='chat'&&<div className="tour-chat"><div className="chat-log" role="log">{detail.messages.map(m=><article className="chat-message" key={m.id}><small>{m.name} <CountryFlag code={m.country}/> · {date(m.created,language)}</small><p>{m.body}</p>{detail.arbiter&&<button className="text-action" onClick={()=>act('hide-message',{message:m.id})}>{L('hidden')}</button>}</article>)}</div>{(detail.me||detail.arbiter)&&<form className="chat-compose" onSubmit={e=>{e.preventDefault();void act('message',{body}).then(ok=>{if(ok)setBody(old=>old===body?'':old)})}}><input aria-label={L('chat')} maxLength={280} required value={body} onChange={e=>setBody(e.target.value)}/><button className="gold-btn" disabled={busy||!!detail.me?.muted}>{L('send')}</button></form>}</div>}
 {tab==='admin'&&detail.arbiter&&<div className="tour-admin">{detail.manager&&<><div className="tour-actions"><button className="ghost-btn" disabled={busy||['open','running'].includes(detail.status)} onClick={()=>setConfirm({action:detail.archivedAt?'restore':'archive'})}>{L(detail.archivedAt?'restore':'archive')}</button><button className="ghost-btn" disabled={busy||['open','running'].includes(detail.status)} onClick={()=>{setDeleteTitle('');setConfirm({action:'delete'})}}>{L('delete')}</button></div>{['open','running'].includes(detail.status)&&<p>{L('closeBeforeRemoval')}</p>}</>}<div className="tour-actions">{detail.manager&&!detail.archivedAt&&<>{detail.status==='draft'&&<button className="gold-btn" disabled={busy} onClick={()=>act('publish')}>{L('publish')}</button>}{['draft','open'].includes(detail.status)&&<button className="ghost-btn" onClick={()=>setEditing(true)}>{L('edit')}</button>}{detail.status==='open'&&<button className="gold-btn" onClick={()=>setConfirm({action:'start'})}>{L('startNow')}</button>}{detail.status==='running'&&<><button className='ghost-btn' disabled={busy||detail.fixtures.some(f=>f.score===null)} onClick={()=>setConfirm({action:'finish'})}>{L('finish')}</button><button className="gold-btn" disabled={busy} onClick={()=>act('next-round')}>{L('nextRound')}</button><button className="ghost-btn" disabled={busy} onClick={()=>act(detail.paused?'resume':'pause')}>{L(detail.paused?'resume':'pause')}</button></>}<button className="ghost-btn" disabled={busy} onClick={()=>act('clone')}>{L('clone')}</button>{!['finished','cancelled'].includes(detail.status)&&<button className="ghost-btn" onClick={()=>setConfirm({action:'cancel'})}>{L('cancel')}</button>}</>}</div>
 {detail.manager&&!detail.archivedAt&&<><form onSubmit={e=>{e.preventDefault();void act('announcement',{body:announcement}).then(ok=>{if(ok)setAnnouncement(old=>old===announcement?'':old)})}}><label>{L('announcement')}<textarea required maxLength={500} value={announcement} onChange={e=>setAnnouncement(e.target.value)}/></label><button className="gold-btn" disabled={busy}>{L('announce')}</button></form><form className="tour-form-grid" onSubmit={e=>{e.preventDefault();void act('role',{target:roleTarget,role})}}><label>{L('playerCode')}<input required value={roleTarget} onChange={e=>setRoleTarget(e.target.value)}/></label><label>{L('role')}<select value={role} onChange={e=>setRole(e.target.value)}><option value="organizer">{L('organizer')}</option><option value="arbiter">{L('arbiter')}</option><option value="remove">{L('removeRole')}</option></select></label><button className="ghost-btn" disabled={busy}>{L('assignRole')}</button></form></>}
 <h2>{L('correct')}</h2><p className="small">{L('correctionNote')}</p><form className="tour-form-grid" onSubmit={e=>{e.preventDefault();void act('correct',{fixture:correction,score:Number(score),reason})}}><select aria-label={L('games')} required value={correction} onChange={e=>setCorrection(e.target.value)}><option value="">—</option>{detail.fixtures.filter(f=>f.score!==null&&f.b).map(f=><option key={f.id} value={f.id}>{f.round}: {entryName(f.w)} / {entryName(f.b)}</option>)}</select><select aria-label={L('points')} value={score} onChange={e=>setScore(e.target.value)}><option value="1">1–0</option><option value="0.5">½–½</option><option value="0">0–1</option></select><input aria-label={L('reason')} placeholder={L('reason')} required minLength={3} value={reason} onChange={e=>setReason(e.target.value)}/><button className="ghost-btn" disabled={busy}>{L('correct')}</button></form>
 <h2>{L('appeals')}</h2>{detail.appeals.map(a=><article className="community-row" key={a.id}><p>{entryName(a.uid)}: {a.body} · {a.status}</p>{a.status==='pending'&&<button className="ghost-btn" disabled={busy} onClick={()=>act('resolve-appeal',{appeal:a.id})}>{L('review')}</button>}</article>)}<details><summary>{L('events')}</summary>{[...(detail.events||[])].reverse().map(e=><p key={e.id}>{date(e.created,language)} · {e.actor} · {e.action} · {e.reason}</p>)}</details></div>}
 {detail.me&&<details><summary>{L('appeal')}</summary><form onSubmit={e=>{e.preventDefault();void act('appeal',{body:appealText}).then(ok=>{if(ok)setAppealText(old=>old===appealText?'':old)})}}><textarea aria-label={L('appeal')} required minLength={5} maxLength={500} value={appealText} onChange={e=>setAppealText(e.target.value)}/><button className="ghost-btn" disabled={busy}>{L('send')}</button></form></details>}
 <RewardRules value={detail.rewards||[]}/>
 </>}{confirm&&<div className="modal-backdrop"><div className="modal" role="dialog" aria-modal="true" aria-label={L(confirm.action)}><h2>{L(confirm.action)}</h2>{confirm.action==='withdraw'&&detail?.myRoom&&<p>{L('withdrawWarning')}</p>}{confirm.action==='archive'&&<p>{L('archiveWarning')}</p>}{confirm.action==='delete'&&<><p>{L('deleteWarning')}</p><label>{L('typeTitle')}<strong>{detail?.title}</strong><input autoFocus value={deleteTitle} onChange={e=>setDeleteTitle(e.target.value)}/></label></>}{['cancel','finish','disqualify','mute'].includes(confirm.action)&&<label>{L('reason')}<input autoFocus required minLength={3} maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>}<div className="tour-actions"><button className="gold-btn" disabled={busy||(confirm.action==='delete'&&deleteTitle!==detail?.title)||(['cancel','finish','disqualify','mute'].includes(confirm.action)&&reason.trim().length<3)} onClick={()=>act(confirm.action,{...confirm.extra,reason,confirmTitle:deleteTitle})}>{L('confirm')}</button><button className="ghost-btn" onClick={()=>setConfirm(null)}>{L('abort')}</button></div></div></div>}</section>;
}
export function TournamentNotice({signedIn,onOpen}:{signedIn:boolean;onOpen:(id:string)=>void}){const {L}=useWords(),[items,setItems]=useState<Card[]>([]);useEffect(()=>{if(!signedIn){setItems([]);return}if('serviceWorker' in navigator)void navigator.serviceWorker.getRegistration('/').then(async r=>{const sub=await r?.pushManager?.getSubscription();if(sub)await fetch('/api/notifications',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'status',endpoint:sub.endpoint,keys:sub.toJSON().keys})})}).catch(()=>{});let stopped=false;async function load(){if(document.hidden)return;try{const r=await fetch('/api/tournaments?mine=1',{cache:'no-store'});if(r.ok){const d=await r.json() as {tournaments:Card[]};if(!stopped)setItems(d.tournaments.filter((t:Card)=>t.myRoom||t.status==='running'||t.status==='open'&&t.startAt-Date.now()<t.settings.checkinMinutes*60000))}}catch{}}load();const timer=setInterval(load,15000);return()=>{stopped=true;clearInterval(timer)}},[signedIn]);return items.length?<div className="tournament-notices" role="status">{items.slice(0,2).map(t=><button key={t.id} className="social-notice" onClick={()=>onOpen(t.id)}>{t.myRoom?L('enter'):L('liveNotice')} · {t.title}</button>)}</div>:null}
