'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Chess} from 'chess.js';
import {Heart,Timer,Share2,Home,Trophy,Zap} from 'lucide-react';
import {Board} from '../../components/chess-board';
import {PieceStyleContext} from '../../components/chess-pieces';
import {position} from '../../components/training';
import {useI18n} from '../../components/i18n';
import {useBoardSound} from '../../components/board-sound';
import {shareCard} from '../../components/share-card';
import {course,freshSeed} from './race';
import {decode,encode,sprintPrefix} from '../../lib/sprint-invite';
import {Invite,Ranking} from './invite';
import './sprint.css';

const bestKey='pharchess.sprint.best.v1';
export default function Sprint(){
 const [race,setRace]=useState<ReturnType<typeof decode>>(null);
 const [seed,setSeed]=useState<number|null>(null);
 useEffect(()=>{
  const target=decode(new URLSearchParams(location.search).get('race'));
  setRace(target);setSeed(target?.seed??freshSeed());
 },[]);
 return seed===null?null:<Round key={seed} seed={seed} rival={race?.splits} fresh={()=>{
  history.replaceState(null,'','/sprint');setRace(null);setSeed(freshSeed());
 }}/>;
}
function Round({seed,rival,fresh}:{seed:number;rival?:number[];fresh:()=>void}){
 const {language}=useI18n(),play=useBoardSound();
 const say=(en:string,ar:string,fr:string)=>language==='ar'?ar:language==='fr'?fr:en;
 const title=say('Mate Sprint','سباق المات','Sprint mat');
 const deck=useMemo(()=>course(seed),[seed]);
 const [phase,setPhase]=useState<'ready'|'live'|'done'>('ready');
 const live=phase==='live',done=phase==='done';
 const [splits,setSplits]=useState<number[]>([]);
 const [misses,setMisses]=useState<number[]>([]);
 const [review,setReview]=useState(0),[show,setShow]=useState(false);
 const [elapsed,setElapsed]=useState(0),[best,setBest]=useState(0);
 const [combo,setCombo]=useState(0),[peak,setPeak]=useState(0);
 const [selected,select]=useState<string|null>(null);
 const [message,setMessage]=useState('');
 const moves=useRef<string[]>([]),target=useRef(rival);
 const start=useRef(0),attempt=useRef(-1);
 const score=splits.length,index=score+misses.length;
 const errors=done&&elapsed>=600&&index<deck.length?[...misses,index]:misses;
 const fen=deck[done?(errors[review]??Math.max(0,index-1)):index];
 const puzzle=useMemo(()=>{
  const c=new Chess(fen),side=c.turn();
  const answers=c.moves({verbose:true}).filter(m=>m.san.endsWith('#'));
  if(done&&show)c.move(answers[0].san);
  return {game:position(c),side,answers};
 },[fen,done,show]);
 useEffect(()=>{try{setBest(Number(localStorage.getItem(bestKey))||0)}catch{}},[]);
 useEffect(()=>{
  if(!live)return;
  function tick(){
   const t=Math.floor((performance.now()-start.current)/100);
   setElapsed(Math.min(600,t));
   if(t>=600){setPhase('done');select(null)}
  }
  const id=setInterval(tick,80);
  return()=>clearInterval(id);
 },[live]);
 useEffect(()=>{
  if(!done)return;
  try{localStorage.setItem(bestKey,String(Math.max(score,Number(localStorage.getItem(bestKey))||0)))}catch{}
 },[done,score]);
 function begin(){
  setElapsed(0);setSplits([]);setMisses([]);setCombo(0);setPeak(0);select(null);
  setReview(0);setShow(false);setMessage('');setBest(Math.max(best,score));
  moves.current=[];attempt.current=-1;start.current=performance.now();setPhase('live');
 }
 function move(from:string,to:string){
  if(!live||attempt.current===index||!puzzle.game.legal.some(m=>m.from===from&&m.to===to))return;
  const t=Math.floor((performance.now()-start.current)/100);
  if(t>=600){setElapsed(600);setPhase('done');select(null);return}
  attempt.current=index;select(null);setElapsed(t);
  const win=puzzle.answers.find(m=>m.from===from&&m.to===to);
  moves.current.push(from+to+(win?.promotion||""));
  if(win){
   play(win.san);setSplits([...splits,t]);setCombo(combo+1);setPeak(Math.max(peak,combo+1));
   if(score===59)setPhase('done');
  }else{
   setMisses([...misses,index]);setCombo(0);
   if(misses.length===2)setPhase('done');
  }
 }
 function pick(sq:string){
  if(!live)return;
  if(selected&&puzzle.game.legal.some(m=>m.from===selected&&m.to===sq))return move(selected,sq);
  select(selected!==sq&&puzzle.game.board.some(p=>p.square===sq&&p.color===puzzle.side)?sq:null);
 }
 const token=encode(seed,target.current??splits),url=sprintPrefix+token;
 useEffect(()=>{
  if(!done)return;
  target.current??=splits;
  history.replaceState(history.state,'','/sprint?race='+token);
  try{localStorage.setItem('pharchess.lastSprint',token)}catch{}
 },[done,splits,token]);
 async function share(){
  const text=say('I scored '+score+' in Mate Sprint. Race me!','جبت '+score+' في سباق المات. تقدر تسبقني؟','Mon score au sprint mat est de '+score+'. À toi de jouer !');
  try{if(await shareCard({title,text,url,subtitle:score+'  •  60s   |   '+peak+'×',fen:deck[0],flip:deck[0].includes(' b ')}))return}
  catch(e){if((e as Error).name==='AbortError')return}
  try{await navigator.clipboard.writeText(text+'\n'+url);setMessage(say('Challenge link copied','اتنسخ لينك التحدي','Lien copié'))}catch{setMessage(url)}
 }
 const ghost=rival?.filter(t=>t<=elapsed).length;
 const side=puzzle.side==='w'?say('White to move','الأبيض يلعب','Trait aux blancs'):say('Black to move','الأسود يلعب','Trait aux noirs');
 const result=rival?score>rival.length?say('You won','كسبت التحدي','Victoire'):score===rival.length?say('Draw','تعادل','Égalité'):say('Your friend won','صاحبك كسب','Défaite'):score>best?say('New best','رقم قياسي جديد','Nouveau record'):say('Round over','خلصت الجولة','Fin de manche');
 return <main className="ms" dir={language==='ar'?'rtl':'ltr'} data-piece-style="classic">
  <header><a href="/"><Home size={17}/> PharChess</a><a href="/daily">{say('Daily Mate','تحدّي اليوم','Mat du jour')}</a></header>
  <div className="ms-wrap">
   <div className="ms-play">
    <div className="ms-hud">
     <b dir="ltr" className={live&&elapsed>=500?'ms-red':''}><Timer size={20}/>{Math.ceil((600-elapsed)/10)}s</b>
     <b><Trophy size={18}/>{score}</b>
     <span>{[0,1,2].map(n=><Heart key={n} size={19} fill={n<3-misses.length?'currentColor':'none'}/>)}</span>
    </div>
    <div className="ms-track"><div style={{width:(600-elapsed)/6+'%'}}/></div>
    <div className="ms-line"><strong>{done&&show?puzzle.answers[0].san:live||done?side:title}</strong>
     {rival?<b>{say('Friend','صاحبك','Ami')} · {live?ghost:rival.length}</b>:<b><Zap size={14}/>{live?combo:done?peak:best} {live||done?say('in a row','ورا بعض','de suite'):say('Best','أفضل نتيجة','Record')}</b>}</div>
    <div className="ms-board">
     <PieceStyleContext.Provider value="classic"><Board key={fen+phase} game={puzzle.game} color={puzzle.side} selected={selected} onSquare={pick} onSelect={select} onDrop={move} flipped={puzzle.side==='b'} locked={!live} coordinates hints/></PieceStyleContext.Provider>
     {phase==='ready'&&<div className="ms-cover"><Timer size={48}/><strong dir="ltr">60s</strong><span>{say('Mate in one','مات في نقلة','Mat en un coup')}</span><button onClick={begin}>{say('Start sprint','ابدأ السباق','Démarrer')}</button></div>}
    </div>
   </div>
   <section>
    <h1>{done?result:title}</h1>
    {done?<><p>{say('Score','النقاط','Score')} <b>{score}</b> · {say('Best on device','أفضل نتيجة على الجهاز','Record sur cet appareil')} <b>{Math.max(score,best)}</b></p>
     {errors.length>0&&<div className="ms-review">
      {errors.map((n,i)=><button key={n} aria-pressed={i===review} onClick={()=>{setReview(i);setShow(false)}}>{n+1}</button>)}
      <button onClick={()=>setShow(!show)}>{show?say('Reset board','رجّع الوضع','Revoir'):say('Show mate','شوف المات','Voir le mat')}</button>
     </div>}
     <Invite url={url}/>
     <button onClick={share}><Share2 size={17}/>{say('Share result image','شارك صورة النتيجة','Partager en image')}</button>
     {message&&<p role="status">{message}</p>}
     <div className="ms-actions"><button onClick={begin}>{say('Same puzzles','نفس الألغاز','Rejouer')}</button><button onClick={fresh}>{say('New round','جولة جديدة','Nouvelle manche')}</button></div>
    </>:<>
     {live&&index>0&&<strong role="status" className={combo?'ms-green':'ms-red'}>{combo?say('Mate! +1','مات! نقطة','Mat ! +1'):say('Miss · −1 life','فاتتك · خسرت فرصة','Raté · −1 vie')}</strong>}
     <p>{say('Find as many mates in one as you can in 60 seconds. Three wrong moves end the round.','اعمل أكبر عدد من المات في نقلة واحدة خلال ٦٠ ثانية. الجولة بتخلص بعد ٣ غلطات.','Enchaîne les mats en un coup en 60 secondes. Trois erreurs et la manche est finie.')}</p>
     <p>{rival?say('Same puzzles, same order. Your friend’s score updates as you race.','نفس ألغاز صاحبك بنفس الترتيب. هتشوف نقاطه وقت ما جابها في السباق.','Même série. Le score de ton ami évolue au fil de la course.'):say('Share your result to let friends race your score on the same puzzles.','شارك نتيجتك بعد الجولة عشان أصحابك ينافسوك في نفس الألغاز.','Partage ton résultat pour défier tes amis sur la même série.')}</p>
    </>}
    {!live&&<Ranking race={token} invited={!!rival} result={done?{moves:moves.current,elapsed}:null}/>}
   </section>
  </div>
 </main>
}
