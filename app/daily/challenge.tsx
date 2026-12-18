'use client';
import {useBoardSound} from '../../components/board-sound';
import {shareCard} from '../../components/share-card';
import {useEffect,useMemo,useState} from 'react';
import {Chess} from 'chess.js';
import {Flame,Share2,Lightbulb,Check,Home,Target} from 'lucide-react';
import {Board} from '../../components/chess-board';
import {PieceStyleContext} from '../../components/chess-pieces';
import {position} from '../../components/training';
import {useI18n} from '../../components/i18n';

import sets from './positions.json';
import './daily.css';

const dayMs=86400000;
const dayKey=(day:number)=>new Date(day*dayMs).toISOString().slice(0,10);
const storageKey='pharchess.daily.v1';
type Run={marks:string;used:boolean};
type RecordBook=Record<string,Run>;
function readBook():RecordBook{
 try{
  const raw=JSON.parse(localStorage.getItem(storageKey)||'{}');
  return Object.fromEntries(Object.entries(raw).filter(([key,value])=>/^\d{4}-\d\d-\d\d$/.test(key)&&typeof (value as Run)?.marks==='string'&&/^[01]{0,3}$/.test((value as Run).marks))) as RecordBook;
 }catch{return {}}
}
export default function Challenge(){
 const [date,setDate]=useState<{day:number;today:number}|null>(null);
 useEffect(()=>{
  const today=Math.floor(Date.now()/dayMs);
  const key=new URLSearchParams(location.search).get('day')||'';
  const day=Date.parse(key+'T00:00:00Z')/dayMs;
  setDate({today,day:Number.isInteger(day)&&day<=today&&day>=0&&dayKey(day)===key?day:today});
 },[]);
 return date?<RunView {...date}/>:<main className="daily">PharChess</main>;
}

function RunView({day,today}:{day:number;today:number}){
 const {language}=useI18n();
 const playMove=useBoardSound();
 const say=(en:string,ar:string,fr:string)=>language==='ar'?ar:language==='fr'?fr:en;
 const key=dayKey(day),daily=day===today;
 const [book,setBook]=useState(readBook);
 const [practice,setPractice]=useState(!daily);
 const [retry,setRetry]=useState<string[]|null>(null);
 // Only completed days. Practice never writes scores or reveals unfinished daily positions.
 const missed=useMemo(()=>{
  const pool=new Set<string>();
  for(let n=today;n>today-7;n--){
   const marks=book[dayKey(n)]?.marks;
   if(marks?.length===3)for(let i=0;i<3;i++)if(marks[i]==='0')pool.add(sets[n%sets.length][i]);
  }
  return [...pool];
 },[book,today]);
 const puzzles=retry??sets[day%sets.length];
 const total=puzzles.length;
 const [trial,setTrial]=useState<Run>({marks:'',used:false});
 const [saved,setSaved]=useState(true);
 const run=practice?trial:book[key]??{marks:'',used:false};
 const [last,setLast]=useState<number|null>(run.marks.length===3?2:null);
 const [selected,select]=useState<string|null>(null);
 const [notice,setNotice]=useState('');
 const [copy,setCopy]=useState('');
 const [hint,setHint]=useState(false);
 const index=last??Math.min(total-1,run.marks.length);
 const fen=puzzles[index];
 const start=useMemo(()=>new Chess(fen),[fen]);
 const answer=useMemo(()=>start.moves({verbose:true}).find(m=>m.san.endsWith('#'))!,[start]);
 const game=useMemo(()=>{
  const c=new Chess(fen);
  if(last!==null)c.move(answer.san);
  return position(c);
 },[fen,last,answer]);
 const done=run.marks.length===total;
 const score=run.marks.split('1').length-1;
 const title=say('Daily Mate','تحدّي اليوم','Mat du jour');
 const points=say('First try, no hints','من أول محاولة من غير تلميح','Du premier coup, sans indice');
 let streak=0;
 const anchor=book[dayKey(today)]?.marks.length===3?today:today-1;
 while(book[dayKey(anchor-streak)]?.marks.length===3)streak++;
 function record(next:Run){
  if(practice){setTrial(next);return}
  const updated={...book,...readBook(),[key]:next};
  setBook(updated);
  try{localStorage.setItem(storageKey,JSON.stringify(updated))}catch{setSaved(false)}
 }
 function solve(reveal=false){
  if(last!==null||done)return;
  playMove(answer.san);setLast(index);select(null);
  record({marks:run.marks+(run.used||reveal?'0':'1'),used:false});
  setNotice(reveal?say('Solution','الحل','Solution'):say('Checkmate!','كش مات!','Échec et mat !'));
 }
 function move(from:string,to:string){
  if(done||last!==null)return;
  const legal=game.legal.some(m=>m.from===from&&m.to===to);
  if(!legal)return;
  if(from===answer.from&&to===answer.to){solve();return}
  const attempt=new Chess(fen).move({from,to});
  record({...run,used:true});select(null);
  setNotice(attempt.san+' · '+(attempt.san.includes('+')?say('Check, but the king has a reply.','كش، لكن فيه رد. جرّب تاني.','Échec, mais il reste une défense.'):say('That move does not give check. Try again.','النقلة دي مش كش. جرّب تاني.','Pas d’échec. Réessaie.')));
 }
 function pick(sq:string){
  if(done||last!==null)return;
  if(selected&&game.legal.some(m=>m.from===selected&&m.to===sq))return move(selected,sq);
  select(selected!==sq&&game.board.some(p=>p.square===sq&&p.color===start.turn())?sq:null);
 }
 function reset(){setLast(null);select(null);setHint(false);setNotice('');setCopy('')}
 async function share(){
  const url='https://pharchess.com/daily?day='+key;
  const text='PharChess · '+(practice?say('Practice','تدريب','Entraînement'):title)+' · '+key+'\n'+(done?score+'/3 · '+points+'\n':'')+say('Can you find all three mates?','تقدر تجيب التلاتة؟','Tu peux trouver les trois mats ?');
  const data={title:'PharChess · '+title,text,url};
  try{
   if(await shareCard({...data,title,subtitle:key+'   •   '+(done?score+'/3':say('Mate in one','مات في نقلة','Mat en un coup')),fen:sets[day%sets.length][0],flip:sets[day%sets.length][0].includes(' b ')}))return;
  }catch(e){if((e as Error).name==='AbortError')return}
  try{await navigator.clipboard.writeText(text+'\n'+url);setCopy(say('Copied','اتنسخ','Copié'))}catch{setCopy(text+'\n'+url)}
 }
 const retryTitle=say('Retry missed puzzles','راجع الألغاز الصعبة','Revoir les problèmes difficiles');
 function drill(){
  const pool=missed.slice();
  for(let i=pool.length-1;i>0;i--){
   const j=Math.floor(Math.random()*(i+1));
   [pool[i],pool[j]]=[pool[j],pool[i]];
  }
  setRetry(pool.slice(0,3));setPractice(true);setTrial({marks:'',used:false});reset();
  window.scrollTo({top:0,behavior:'instant'});
 }
 const back=say('Home','الرئيسية','Accueil');
 return <main className="daily" data-piece-style="classic" dir={language==='ar'?'rtl':'ltr'}>
  <header><a href="/"><Home size={18}/>PharChess</a><a href="/sprint">{say('Mate Sprint','سباق المات','Sprint mat')}</a><a href="/">{back}</a></header>
  <div className="daily-layout">
   <div className="daily-play">
    <div className="daily-label"><strong>{start.turn()==='w'?say('White to move','الأبيض يلعب','Trait aux blancs'):say('Black to move','الأسود يلعب','Trait aux noirs')}</strong><bdi>{index+1} / {total}</bdi></div>
    <PieceStyleContext.Provider value="classic"><Board key={fen} game={game} color={start.turn()} selected={selected} onSquare={pick} onSelect={select} onDrop={move} flipped={start.turn()==='b'} locked={last!==null||done} coordinates hints/></PieceStyleContext.Provider>
   </div>
   <section>
    <div className="daily-label"><time dir="ltr">{key} UTC</time><span><Flame size={17}/>{streak} {say('day streak','يوم متواصل','jours de suite')}</span></div>
    <h1>{retry?retryTitle:practice?say('Practice','تدريب','Entraînement'):title}</h1>
    <div className="daily-progress">{puzzles.map((_,n)=><span key={n} data-mark={run.marks[n]}>{run.marks[n]==='1'?<Check size={18}/>:run.marks[n]==='0'?<Lightbulb size={16}/>:n+1}</span>)}</div>
    <h2>{done?<><bdi>{score} / {total}</bdi> · {points}</>:say('Checkmate in one','مات في نقلة واحدة','Mat en un coup')}</h2>
    {!done&&<p>{say('One point for each mate found on your first try without help.','نقطة لكل مات من أول محاولة ومن غير مساعدة.','Un point par mat trouvé du premier coup, sans aide.')}</p>}
    <div role="status" className="daily-note">{notice} {last!==null&&<bdi dir="ltr">{answer.san} ({answer.from} → {answer.to})</bdi>}</div>
    {!done&&last===null&&<div className="daily-tools">
     <button onClick={()=>{record({...run,used:true});setHint(true);select(answer.from);setNotice(say('Move the piece on','حرّك القطعة من','Déplace la pièce en')+' '+answer.from)}}><Lightbulb size={17}/>{say('Hint','تلميح','Indice')}</button>
     {(hint||run.used)&&<button onClick={()=>solve(true)}>{say('Show solution','اعرض الحل','Voir la solution')}</button>}
    </div>}
    {!done&&last!==null&&<button className="primary" onClick={reset}>{say('Next puzzle','اللغز التالي','Problème suivant')}</button>}
    {!retry&&<button className={done?'primary':''} onClick={share}><Share2 size={17}/>{done?say('Share score','شارك نتيجتك','Partager le score'):say('Challenge a friend','اتحدّى صاحبك','Défier un ami')}</button>}
    {copy&&<p role="status" dir="auto">{copy}</p>}
    {done&&<button onClick={()=>{setPractice(true);setTrial({marks:'',used:false});reset()}}><Target size={17}/>{say('Play again for practice','العب تاني للتدريب','Rejouer pour s’entraîner')}</button>}
    {missed.length>0&&(!retry||done)&&<div className="daily-retry">
     <button onClick={drill}><Target size={17}/>{retryTitle} · {Math.min(missed.length,3)}</button>
     <small>{say('From the last 7 days, including puzzles solved with hints. Your score stays the same.','من آخر ٧ أيام، بما فيها الألغاز اللي استخدمت فيها تلميح. نتيجتك مش هتتغير.','Sur 7 jours, indices compris. Ton score reste inchangé.')}</small>
    </div>}
    <div className="daily-week">
     <strong>{say('Last 7 days','آخر ٧ أيام','Les 7 derniers jours')}</strong>
     <nav aria-label={say('Puzzle archive','أرشيف الألغاز','Archives des problèmes')}>
      {Array.from({length:7},(_,i)=>{
       const n=today-6+i,d=dayKey(n),result=book[d]?.marks;
       const name=new Intl.DateTimeFormat(language,{dateStyle:'long',timeZone:'UTC'}).format(n*dayMs);
       const label=result?.length===3?result.split('1').length-1+'/3':'';
       return <a key={d} aria-current={day===n?'date':undefined} title={name+' '+label} aria-label={name+' '+label} href={n===today?'/daily':'/daily?day='+d}>
        {new Intl.DateTimeFormat(language,{day:'numeric',timeZone:'UTC'}).format(n*dayMs)}
        {label&&<bdi dir="ltr">{label}</bdi>}
       </a>
      })}
     </nav>
    </div>
    {(!daily||retry)&&<a className="daily-extra" href="/daily">{title}</a>}
    <small>{!saved?say('Storage unavailable','الحفظ مش متاح','Stockage indisponible'):practice?say('Practice does not change your daily score.','التدريب مش بيغيّر نتيجة اليوم.','Le mode entraînement ne modifie pas le score du jour.'):say('Progress saved on this device. New puzzles at 00:00 UTC.','التقدّم محفوظ على الجهاز ده. ألغاز جديدة الساعة 00:00 UTC.','Progression sur cet appareil. Nouveaux problèmes à 00:00 UTC.')}</small>
   </section>
  </div>
 </main>
}
