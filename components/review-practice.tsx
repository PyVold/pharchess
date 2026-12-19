'use client';
import {useEffect,useRef,useState} from 'react';
import {Chess,type Move} from 'chess.js';
import {X,RotateCcw,Lightbulb,Target} from 'lucide-react';
import {Board} from './chess-board';
import {position} from './training';
import {useBoardSound} from './board-sound';
import {useI18n} from './i18n';
import {reviewLine} from '../lib/review-explanation';
import {type MoveReview,practiceMoves} from '../lib/game-review';
import './review-practice.css';

type Side='w'|'b';
type Props={items:MoveReview[];moves:Move[];headers:Record<string,string>;back:()=>void;open:(ply:number)=>void};
function useWords(){
 const {language}=useI18n();
 return (en:string,ar:string,fr:string)=>language==='ar'?ar:language==='fr'?fr:en;
}

export function PracticeButton({items,begin}:{items:MoveReview[];begin:()=>void}){
 const say=useWords();
 const count=practiceMoves(items).length;
 return count?<button className="pc-train" onClick={begin}><Target size={17}/>{say('Practice mistakes','اتدرّب على الأخطاء','Revoir les erreurs')} · {count}</button>:null;
}
export function ReviewPractice({items,moves,headers,back,open}:Props){
 const {language}=useI18n(),say=useWords();
 const dialog=useRef<HTMLDialogElement>(null);
 const [round,setRound]=useState<MoveReview[]>([]);
 const [index,setIndex]=useState(0),[missed,setMissed]=useState<MoveReview[]>([]);
 useEffect(()=>{
  const el=dialog.current!,old=document.body.style.overflow;
  el.showModal();document.body.style.overflow='hidden';
  return()=>{el.close();document.body.style.overflow=old};
 },[]);
 function begin(next:MoveReview[]){setRound(next);setIndex(0);setMissed([])}
 function finish(first:boolean){
  if(!first)setMissed(list=>[...list,round[index]]);
  setIndex(i=>i+1);
 }
 const title=say('Practice mistakes','اتدرّب على الأخطاء','Revoir les erreurs');
 const item=round[index];
 return <dialog ref={dialog} className="pc-drill" dir={language==='ar'?'rtl':'ltr'} aria-label={title} onCancel={e=>{e.preventDefault();back()}}>
  <header><strong>{title}</strong>{!!item&&<bdi>{index+1} / {round.length}</bdi>}<button aria-label={say('Back to report','ارجع للتقرير','Retour au bilan')} onClick={back}><X size={20}/></button></header>
  {!round.length?<div className="drill-menu">
   <Target size={39}/>
   <h2>{say('Whose moves?','تحب تلعب مكان مين؟','Quel camp jouer ?')}</h2>
   <p>{say('Find the engine’s first choice before seeing the move played. Only unaided first tries count.','حاول تلاقي اختيار المحرك الأول قبل ما تشوف النقلة الأصلية. النقطة من أول محاولة ومن غير تلميح.','Trouve le premier choix du moteur. Seul le premier essai sans aide rapporte un point.')}</p>
   {(['w','b'] as const).map(c=>{
    const list=practiceMoves(items,c),side=c==='w'?say('White','الأبيض','Blancs'):say('Black','الأسود','Noirs');
    return <button disabled={!list.length} key={c} onClick={()=>begin(list)}><span className={'disc '+c}/>{side}<bdi>{headers[c==='w'?'White':'Black']}</bdi><strong>{list.length}</strong></button>
   })}
   <button className="drill-primary" onClick={()=>begin(practiceMoves(items))}>{say('Both sides','الطرفين','Les deux camps')}</button>
  </div>:item?<Exercise key={item.ply} item={item} move={moves[item.ply-1]} next={finish} open={()=>open(item.ply)}/>:
  <div className="drill-menu" role="status">
   <Target size={40}/><h2><bdi>{round.length-missed.length} / {round.length}</bdi></h2>
   <p>{say('Solved on the first try without help','صح من أول مرة من غير مساعدة','Réussis du premier coup sans aide')}</p>
   {missed.length>0&&<button className="drill-primary" onClick={()=>begin(missed)}><RotateCcw size={17}/>{say('Retry missed','جرّب اللي فاتك تاني','Reprendre les erreurs')} · {missed.length}</button>}
   <button onClick={()=>begin([])}>{say('Choose side','اختار الطرف','Choisir le camp')}</button>
   <button onClick={back}>{say('Back to report','ارجع للتقرير','Retour au bilan')}</button>
  </div>}
 </dialog>
}

function Exercise({item,move,next,open}:{item:MoveReview;move:Move;next:(first:boolean)=>void;open:()=>void}){
 const say=useWords(),play=useBoardSound();
 const [chosen,select]=useState<string|null>(null),[used,setUsed]=useState(false);
 const [message,setMessage]=useState(''),[solved,solve]=useState(false);
 const [promotion,promote]=useState<[string,string]|null>(null);
 const chess=new Chess(move.before),color=move.color;
 if(solved)chess.move(item.bestSan!);
 const game=position(chess);
 const answer=item.best!;
 function submit(from:string,to:string,piece=''){
  if(solved||!game.legal.some(m=>m.from===from&&m.to===to))return;
  if(!piece&&game.legal.some(m=>m.from===from&&m.to===to&&m.promotion)){promote([from,to]);return}
  promote(null);select(null);
  if(from+to+piece===answer){
   play(item.bestSan!);solve(true);setMessage(say('Correct','صح','Bien joué'));return;
  }
  setUsed(true);setMessage(say('Try the engine’s top move.','جرّب تاني عشان تلاقي اختيار المحرك الأول.','Cherche le premier choix du moteur.'));
 }
 function pick(sq:string){
  if(solved||promotion)return;
  if(chosen&&game.legal.some(m=>m.from===chosen&&m.to===sq))return submit(chosen,sq);
  select(chosen!==sq&&game.board.some(p=>p.square===sq&&p.color===color)?sq:null);
 }
 const line=solved?reviewLine(move.before,item.before.pv.slice(0,4)):[];
 return <div className="drill-puzzle">
  <div className="drill-turn"><strong>{color==='w'?say('White to move','الأبيض يلعب','Trait aux blancs'):say('Black to move','الأسود يلعب','Trait aux noirs')}</strong><bdi dir="ltr">{move.before.split(' ')[5]}{color==='w'?'.':'…'}</bdi></div>
  <div className="drill-board"><Board game={game} color={color} selected={chosen} onSquare={pick} onSelect={select} onDrop={submit} flipped={color==='b'} locked={solved||!!promotion} coordinates hints/></div>
  <div className="drill-note" role="status">{solved?<><span>{message} · {say('Played','النقلة الأصلية','Joué')} <bdi>{item.san}</bdi></span><span>{say('Engine','المحرك','Moteur')} <bdi dir="ltr">{line.map(m=>m.san).join(' ')||item.bestSan}</bdi></span></>:message||say('Find the best move','دور على أفضل نقلة','Trouve le meilleur coup')}</div>
  <div className="drill-actions">
   {promotion?<>{['q','r','b','n'].map(p=><button key={p} onClick={()=>submit(...promotion,p)}>{p.toUpperCase()}</button>)}<button aria-label={say('Cancel','إلغاء','Annuler')} onClick={()=>promote(null)}>×</button></>:solved?<><button onClick={open}>{say('Full review','الشرح','Analyse')}</button><button className="drill-primary" onClick={()=>next(!used)}>{say('Continue','كمّل','Continuer')}</button></>:<>
    <button onClick={()=>{setUsed(true);select(answer.slice(0,2));setMessage(say('Move the selected piece','حرّك القطعة المحددة','Joue la pièce sélectionnée'))}}><Lightbulb size={17}/>{say('Hint','تلميح','Indice')}</button>
    <button onClick={()=>{setUsed(true);solve(true);select(null);play(item.bestSan!);setMessage(say('Solution','الحل','Solution'))}}>{say('Show move','ورّيني الحل','Solution')}</button>
   </>}
  </div>
 </div>
}
