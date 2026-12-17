'use client';
import {useEffect,useState,useMemo} from 'react';
import {Chess} from 'chess.js';
import {Home,Medal,Trophy,Share2,Video,ThumbsUp,RotateCcw} from 'lucide-react';
import type {ArenaData,Entry,Standing} from '../../lib/arena';
import {useI18n} from '../../components/i18n';
import {Board} from '../../components/chess-board';
import {position} from '../../components/training';
import {PieceStyleContext} from '../../components/chess-pieces';
import {shareCard,shareClip} from '../../components/share-card';
import './arena.css';

function useWords(){
 const {language}=useI18n();
 const say=(en:string,ar:string,fr:string)=>language==='ar'?ar:language==='fr'?fr:en;
 return {language,say,tiers:language==='ar'?['البردي','البرونز','الفضة','الذهب','أنوبيس','حورس','الفرعون']:language==='fr'?['Papyrus','Bronze','Argent','Or','Anubis','Horus','Pharaon']:['Papyrus','Bronze','Silver','Gold','Anubis','Horus','Pharaoh'],
 date:(n:number)=>new Intl.DateTimeFormat(language,{timeZone:'UTC',month:'short',day:'numeric'}).format(n)};
}
const profile=(pid:string)=>'/?section=profile&player='+encodeURIComponent(pid);
const week=604800000;
export default function Arena(){
 const {language,say}=useWords();
 const [data,setData]=useState<ArenaData|null>(null),[error,setError]=useState(false),[reload,refresh]=useState(0);
 const [moves,show]=useState(false),[id,setId]=useState('');
 useEffect(()=>{
  const p=new URLSearchParams(location.search);
  show(p.has('move'));setId(p.get('move')||'');
 },[]);
 useEffect(()=>{
  const c=new AbortController();
  let timer:ReturnType<typeof setTimeout>;
  async function load(){
   try{
    const r=await fetch('/api/arena',{cache:'no-store',signal:AbortSignal.any([c.signal,AbortSignal.timeout(20000)])});
    if(!r.ok)throw Error();
    const d=await r.json() as ArenaData;
    if(!c.signal.aborted){setData(d);setError(false)}
   }catch{if(!c.signal.aborted)setError(true)}
   finally{if(!c.signal.aborted)timer=setTimeout(load,90000)}
  }
  void load();return ()=>{c.abort();clearTimeout(timer)};
 },[reload]);
 const league=say('Weekly League','الدوري الأسبوعي','Ligue hebdomadaire');
 const title=say('Brilliant of the Day','برليانت اليوم','Coup brillant du jour');
 return <main className="pc-arena" dir={language==='ar'?'rtl':'ltr'} data-piece-style="classic">
  <header><a href="/"><Home size={18}/> PharChess</a><a href="/daily">{say('Daily Mate','تحدّي اليوم','Mat du jour')}</a></header>
  <h1>{moves?title:league}</h1>
  <nav>{[league,title].map((label,i)=><button key={i} aria-pressed={moves===!!i} onClick={()=>{show(!!i);history.replaceState(null,'',i?'/arena?move=':'/arena')}}>{i?<Medal size={18}/>:<Trophy size={18}/>}{label}</button>)}</nav>
  {error&&<button onClick={()=>refresh(n=>n+1)}>{say('Could not load. Retry','تعذّر التحميل. حاول تاني','Réessayer')}</button>}
  {!data&&!error&&<p role="status">{say('Loading…','جاري التحميل…','Chargement…')}</p>}
  {data&&(moves?<Gallery data={data} id={id} choose={setId} refresh={()=>refresh(n=>n+1)}/>:<League data={data}/>)}
 </main>
}
function League({data}:{data:ArenaData}){
 const {say,date,tiers}=useWords();
 const [past,setPast]=useState(false),[filter,setFilter]=useState<number|null>(null),[group,setGroup]=useState<number|null>(null);
 const rows=past?data.previous:data.rows,me=rows.find(p=>p.pid===data.me),start=data.week-(past?week:0);
 const tier=filter??me?.tier??0,pool=rows.filter(p=>p.tier===tier),number=group??(me?.tier===tier?me.group:1);
 const players=pool.filter(p=>p.group===number).sort((a,b)=>a.rank-b.rank);
 const [note,setNote]=useState('');
 async function share(p:Standing){
  const title=tiers[p.tier]+' · '+date(start)+' · #'+p.rank,subtitle=p.name+' · '+p.points+' '+say('points','نقطة','points');
  try{const sent=await shareCard({title,subtitle,text:subtitle+' · '+title,url:'https://pharchess.com/arena'});
   if(!sent)setNote('https://pharchess.com/arena')}catch{setNote(say('Try again','حاول تاني','Réessaie'))}
 }
 return <>
  <div className="pa-line"><strong>{date(start)} – {date(start+week-1)} UTC</strong><button onClick={()=>{setPast(!past);setFilter(null);setGroup(null);setNote('')}}>{past?say('This week','الأسبوع الحالي','Cette semaine'):say('Last week','الأسبوع الماضي','Semaine passée')}</button></div>
  {me&&<div className="pa-panel pa-line"><b><bdi>{me.name}</bdi> · {tiers[me.tier]} · #{me.rank} · {me.points} {say('points','نقطة','points')}</b><button onClick={()=>share(me)}><Share2 size={16}/>{say('Share rank','شارك ترتيبك','Partager')}</button>{note}</div>}
  <div className="pa-tiers">{tiers.map((t,i)=><button key={t} aria-pressed={tier===i} onClick={()=>{setFilter(i);setGroup(null)}}>{t} <small>{rows.filter(p=>p.tier===i).length}</small></button>)}</div>
  {pool.length>30&&<select value={number} aria-label={say('Group','المجموعة','Groupe')} onChange={e=>setGroup(+e.target.value)}>{Array.from(new Set(pool.map(p=>p.group))).map(g=><option key={g} value={g}>{say('Group','المجموعة','Groupe')} {g}</option>)}</select>}
  <div className="pa-panel">
   {players.length?<table><thead><tr>{['#',say('Player','اللاعب','Joueur'),say('Games','لعب','Parties'),say('Wins','فوز','Victoires'),say('Points','نقاط','Points')].map(t=><th key={t}>{t}</th>)}</tr></thead>
   <tbody>{players.map(p=><tr key={p.pid} data-me={p.pid===data.me}><td>{p.rank} <b className={p.change>0?'pa-up':'pa-down'}>{p.change>0?'↑':p.change<0?'↓':''}</b></td><td><a href={profile(p.pid)}><bdi>{p.name}</bdi></a></td><td>{p.games}</td><td>{p.wins}</td><td><b>{p.points}</b></td></tr>)}</tbody></table>:
   <p>{say('No ranked players here yet.','لسه مفيش لاعبين في المستوى ده.','Aucun joueur classé ici.')}</p>}
   {!past&&<a className="pa-action" href="/?section=matchmaking">{say('Find an opponent','ابحث عن منافس','Trouver un adversaire')}</a>}
  </div>
  <p>{say('Your best 20 rated games against people count. Win 3, draw 1, loss 0. Ties use wins, fewer games, then earliest entry.','بنحسب أفضل ٢٠ مباراة مصنّفة ضد لاعبين حقيقيين. الفوز ٣، التعادل ١، الخسارة صفر. التعادل في النقاط بيتحسم بعدد مرات الفوز، ثم الأقل لعبًا، ثم الأسبق مشاركة.','Les 20 meilleures parties classées contre des humains comptent. Victoire 3, nulle 1, défaite 0. Départage par victoires, moins de parties puis première participation.')}</p>
  <p>{say('Groups of up to 30. From 10 players, the top five move up and bottom five move down on Monday at 00:00 UTC, within the seven tiers. Arrows show projected changes.','كل مجموعة لحد ٣٠ لاعب. من ١٠ لاعبين، أول ٥ بيصعدوا وآخر ٥ بيهبطوا في حدود المستويات السبعة، الاثنين 00:00 UTC. الأسهم بتوضّح التغيير المتوقع.','Groupes de 30 maximum. Dès 10 joueurs, les cinq premiers montent et les cinq derniers descendent entre les sept niveaux le lundi à 00:00 UTC. Les flèches indiquent la projection.')}</p>
 </>
}
function Gallery({data,id,choose,refresh}:{data:ArenaData;id:string;choose:(id:string)=>void;refresh:()=>void}){
 const {say,date,tiers}=useWords();
 const pool=[...data.entries,...data.winners,...data.finalists,...(data.champion?[data.champion]:[])];
 const entry=pool.find(e=>e.id===id)??pool[0];
 function list(label:string,items:Entry[]){
  if(!items.length)return null;
  return <section><h3>{label}</h3>{items.map(e=><button key={e.id} aria-pressed={entry?.id===e.id} onClick={()=>{choose(e.id);history.replaceState(null,'','/arena?move='+e.id)}}><bdi>{e.name}</bdi> · {tiers[e.tier]} · {date(e.day)} <ThumbsUp size={14}/>{e.votes}</button>)}</section>
 }
 return <>
 <p>{say('Analyse a public rated game against another player on the day it ends. The first five players with a qualifying Brilliant each get one spot. One vote per rated account per UTC day.','حلّل مباراتك العامة المصنّفة ضد لاعب حقيقي في نفس يوم نهايتها. أول ٥ لاعبين عندهم برليانت مؤهلة لكل واحد فيهم ترشيح واحد. صوت واحد يوميًا لكل حساب له مباراة مصنّفة بتوقيت UTC.','Analyse une partie publique classée contre un humain le jour même. Une place pour chacun des cinq premiers joueurs avec un coup brillant admissible. Un vote par compte classé et par jour UTC.')}</p>
 {id&&!pool.some(e=>e.id===id)&&<p>{say('This nomination has expired.','الترشيح ده انتهى.','Cette candidature a expiré.')}</p>}
 <div className="pa-gallery">
 {entry?<TryMove key={entry.id} entry={entry} data={data} refresh={refresh}/>:<div className="pa-panel"><h2>{say('Waiting for the first brilliant move','مستنيين أول نقلة برليانت','En attente du premier coup brillant')}</h2><a href="/?section=history">{say('Review your games','حلّل مبارياتك','Analyser tes parties')}</a></div>}
 <aside className="pa-panel">
 {list(say('Today','النهارده',"Aujourd’hui"),data.entries)}
 {list(say('League leaders this week','أفضل نقلة في كل دوري الأسبوع ده','En tête de chaque ligue'),data.finalists)}
 {list(say('Brilliant of the Week','برليانت الأسبوع','Coup de la semaine'),data.champion?[data.champion]:[])}
 {list(say('Daily winners','الفائزون يوميًا','Gagnants du jour'),data.winners)}
 <p>{say('Most votes wins. Ties favour the earlier entry. Each league’s leading move competes for the weekly title using the same votes.','الأكثر أصواتًا بيفوز، ولو اتعادلوا الأسبق يكسب. أفضل نقلة في كل دوري بتنافس على لقب الأسبوع بنفس الأصوات.','Le plus de voix gagne. En cas d’égalité, priorité au premier inscrit. Les meilleurs coups de chaque ligue concourent avec ces mêmes votes.')}</p>
 </aside></div></>
}
function TryMove({entry:e,data,refresh}:{entry:Entry;data:ArenaData;refresh:()=>void}){
 const {say}=useWords();
 const [selected,select]=useState<string|null>(null),[shown,show]=useState(false),[note,setNote]=useState(''),[busy,setBusy]=useState(false);
 const {game,move}=useMemo(()=>{const c=new Chess(e.fen),move=c.move(e.san);if(!shown)c.undo();return {game:position(c),move}},[e.fen,e.san,shown]);
 function play(from:string,to:string){
  if(shown||!game.legal.some(m=>m.from===from&&m.to===to))return;
  select(null);
  if(from===move.from&&to===move.to){show(true);setNote(say('You found it!','جبتها!','Trouvé !'))}
  else setNote(say('Try a different move.','جرّب نقلة تانية.','Essaie un autre coup.'))
 }
 function pick(sq:string){
  if(selected&&game.legal.some(m=>m.from===selected&&m.to===sq))return play(selected,sq);
  select(selected!==sq&&game.board.some(p=>p.square===sq&&p.color===move.color)?sq:null)
 }
 async function act(action:string){
  setBusy(true);setNote('');
  try{
   if(action==='vote'){
    const r=await fetch('/api/arena',{method:'POST',body:e.id,signal:AbortSignal.timeout(15000)});
    if(!r.ok&&r.status!==409)throw Error();refresh();
    setNote(r.ok?say('Vote recorded','صوتك اتسجّل','Vote enregistré'):say('Already voted','صوّت قبل كده','Déjà voté'));return
   }
   const url='https://pharchess.com/arena?move='+e.id;
   const card={url,title:e.name+'  !!',text:say('Find the brilliant move','اكتشف النقلة البرليانت','Trouve le coup brillant'),subtitle:say('Find the brilliant move','اكتشف النقلة البرليانت','Trouve le coup brillant'),fen:e.fen,flip:move.color==='b'};
   if(action==='video')await shareClip({...card,from:move.from,to:move.to});
   else if(!await shareCard(card)){await navigator.clipboard?.writeText(url).catch(()=>{});setNote(url)}
  }catch{setNote(say('Action unavailable. Please try again.','العملية متاحة لاحقًا، حاول تاني.','Action indisponible. Réessaie.'))}finally{setBusy(false)}
 }
 return <div className="pa-board">
  <div className="pa-line"><a href={profile(e.pid)}>{e.name}</a><b>{shown?e.san+' !!':move.color==='w'?say('White to move','الأبيض يلعب','Trait aux blancs'):say('Black to move','الأسود يلعب','Trait aux noirs')}</b></div>
  <PieceStyleContext.Provider value="classic"><Board game={game} color={move.color} onSquare={pick} onSelect={select} onDrop={play} flipped={move.color==='b'} selected={selected} locked={shown}/></PieceStyleContext.Provider>
  <div className="pa-line"><button onClick={()=>{show(!shown);select(null);setNote('')}}><RotateCcw size={16}/>{shown?say('Retry','جرّب تاني','Rejouer'):say('Reveal','اظهر النقلة','Révéler')}</button>
  {e.day===data.day&&<button disabled={busy||!data.canVote||data.voted||e.pid===data.me} onClick={()=>act('vote')}><ThumbsUp size={16}/>{e.chosen?say('Voted','تم التصويت','Voté'):say('Vote','صوّت','Voter')} · {e.votes}</button>}
  <button disabled={busy} onClick={()=>act('share')}><Share2 size={16}/>{say('Share','شارك','Partager')}</button>
  {typeof MediaRecorder!=='undefined'&&<button disabled={busy} onClick={()=>act('video')}><Video size={16}/>{say('Save clip','حمّل الفيديو','Enregistrer')}</button>}</div>
  <p role="status">{busy?'…':note}</p>
 </div>
}
