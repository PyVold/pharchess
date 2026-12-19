import {Chess,type Move} from 'chess.js';
import {reviewLine,reviewScoreText} from '../lib/review-explanation';
import {gradeLabels,gradeSymbols,gamePerformance,type GameReview,type MoveReview,type MoveGrade} from '../lib/game-review';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {Check,BookOpen,ThumbsUp,X,Settings,Star,Search,ChevronUp,ChevronDown} from 'lucide-react';
import {useI18n,type Language} from './i18n';
import './review-summary.css';

const words=(l:Language)=>(en:string,ar:string,fr:string)=>l==='ar'?ar:l==='fr'?fr:en;
export const summaryTitle=(l:Language)=>words(l)('Game Review','مراجعة المباراة','Analyse de la partie');
export const order:MoveGrade[]=['brilliant','great','tricky','best','excellent','good','book','inaccuracy','mistake','miss','blunder'];
const colors=['#20c6ac','#82afd6','#9378ff','#8dc34c','#8fc457','#a2c281','#dfac80','#ffd044','#ffa259','#ff8276','#ff5143'];
export function gradeText(g:MoveGrade,l:Language){
 const i=order.indexOf(g);
 return words(l)(gradeLabels[g],['عبقرية','حاسمة','خادعة','الأفضل','ممتازة','جيدة','افتتاحية','غير دقيقة','خطأ','فرصة ضايعة','بلاندر'][i],['Brillant','Remarquable','Piégeur','Meilleur','Excellent','Bon','Théorique','Imprécision','Erreur','Occasion ratée','Gaffe'][i]);
}
const value={k:0,q:9,r:5,b:3,n:3,p:1};
function targets(m:Move){
 const board=new Chess(m.after);
 return board.board().flat().filter(p=>p&&p.color!==m.color&&board.attackers(p.square,m.color).includes(m.to))
 .map(p=>p!).sort((a,b)=>value[b.type]-value[a.type]).slice(0,3);
}
export function Coach({move,item}:{move:Move;item:MoveReview}){
 const {language}=useI18n(),say=words(language);
 const alt=reviewLine(move.before,item.before.pv.slice(0,5));
 const replies=reviewLine(move.after,item.after.pv.slice(0,4));
 const played=[move,...replies],best=alt[0];
 const differs=best&&best.san!==move.san;
 const piece=(type:string)=>say('pawn knight bishop rook queen king','بيدق حصان فيل رخ وزير ملك','pion cavalier fou tour dame roi').split(' ')['pnbrqk'.indexOf(type)];
 function idea(m:Move){
  const hits=targets(m);
  const attack=hits.map(p=>piece(p.type)+' '+p.square).join(' + ');
  const info=[];
  if(m.captured)info.push(say('takes','بياخد','prend')+' '+piece(m.captured)+' '+(m.isEnPassant()?m.to[0]+m.from[1]:m.to));
  if(m.promotion)info.push(say('promotes to','بيرقّي إلى','promotion en')+' '+piece(m.promotion));
  if(m.san.endsWith('#'))info.push(say('checkmate','كش مات','échec et mat'));
  else if(attack)info.push(say('attacks','بيهاجم','attaque')+' '+attack);
  else if(m.san.endsWith('+'))info.push(say('check','كش','échec'));
  else if(!info.length&&m.piece==='p')info.push(say('controls','بيسيطر على','contrôle')+' '+[-1,1].map(d=>String.fromCharCode(m.to.charCodeAt(0)+d)+(+m.to[1]+(m.color==='w'?1:-1))).filter(s=>/^[a-h][1-8]$/.test(s)).join(' + '));
  return info.join(' · ');
 }
 function line(title:string,moves:Move[]){
  const first=moves[0],why=idea(first),response=moves[1],follow=moves[2];
  const opensFile=first.from[0]!==first.to[0]&&follow?.piece==='r'&&follow.from[0]===first.from[0]&&follow.to[0]===first.from[0]
   &&(+follow.from[1]- +first.from[1])*(+follow.to[1]- +first.from[1])<0;
  const takesBack=response?.captured&&response.to===first.to;
  const replyIdea=response&&idea(response);
  return <div className="pc-line"><b>{title}</b> <bdi dir="ltr">{moves.map(m=>m.san).join(' ')}</bdi>
   {why&&<div><bdi dir="ltr">{first.san}</bdi> {why}</div>}
   {opensFile?<div>{say('Clears the file for the rook','بيفتح العمود للرخ','Libère la colonne pour la tour')} <bdi dir="ltr">{follow.san}</bdi></div>
    :response&&replyIdea&&<div>{takesBack?say('Capture on the same square','أخذ على نفس المربع','Prise sur la même case'):say('Possible reply','رد محتمل','Réponse possible')} <bdi dir="ltr">{response.san}</bdi> · {replyIdea}</div>}
  </div>
 }
 if(item.grade==='book'||move.san.endsWith('#'))return null;
 const label=item.trick==='mate'?say('Threatens mate in one','بيهدد بمات في نقلة','Menace de mat en un'):item.trick==='fork'?say('Fork','شوكة','Fourchette'):item.trick==='sacrifice'?say('Material offered','عرض تضحية','Sacrifice proposé'):null;
 return <div className="pc-coach">
  {label&&<strong>{label}</strong>}
  {line(say('Played + possible line','النقلة وتكملة محتملة','Coup et suite possible'),played)}
  {differs&&<>{line(say('Better line','خط المحرك المفضّل','Ligne préférée'),alt)}</>}
  {!differs&&item.before.alternativeScore!==undefined&&item.grade==='great'&&<small>{say('Best alternative, White’s view','تقييم أفضل بديل من ناحية الأبيض','Meilleure alternative, côté blanc')} <bdi dir="ltr">{reviewScoreText({...item.before,score:item.before.alternativeScore,mate:Math.abs(item.before.alternativeScore)>90000?Math.sign(item.before.alternativeScore)*Math.round((100000-Math.abs(item.before.alternativeScore))/100):null})}</bdi></small>}
 </div>
}
function Badge({g}:{g:MoveGrade}){
 const Icon=g==='best'?Star:g==='good'?Check:g==='excellent'?ThumbsUp:g==='book'?BookOpen:g==='miss'?X:null;
 return <span aria-hidden dir="ltr" style={{background:colors[order.indexOf(g)]}}>{Icon?<Icon size={18} strokeWidth={3}/>:gradeSymbols[g]}</span>
}
type Props={practice?:ReactNode;analysis:GameReview;headers:Record<string,string>;settings:ReactNode;dismiss:()=>void;start:(ply:number,grade?:MoveGrade)=>void};
export function ReviewSummary({practice,analysis,headers,settings,dismiss,start}:Props){
 const {language}=useI18n(),say=words(language);
 const [expanded,expand]=useState(true),[options,toggle]=useState(false);
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{
  const dialog=ref.current!,old=document.body.style.overflow;
  dialog.showModal();document.body.style.overflow='hidden';
  return()=>{dialog.close();document.body.style.overflow=old};
 },[]);
 const title=summaryTitle(language),sides=['w','b'] as const;
 const player=(c:'w'|'b')=>c==='w'?say('White','الأبيض','Blancs'):say('Black','الأسود','Noirs');
 const key=analysis.moves.find(m=>['miss','mistake','blunder'].includes(m.grade));
 return <dialog ref={ref} dir={language==='ar'?'rtl':'ltr'} className="pc-report" aria-label={title} onCancel={e=>{e.preventDefault();dismiss()}}>
 <header><button aria-label={say('Close','إغلاق','Fermer')} onClick={dismiss}><X/></button><h2>{title}</h2>
 <button aria-label={say('Key move','نقلة مهمة','Coup clé')} onClick={()=>start(key?.ply??1)}><Search/></button>
 <button aria-expanded={options} aria-label={say('Settings','الإعدادات','Réglages')} onClick={()=>toggle(!options)}><Settings/></button></header>
 <div className="pc-body">
 {options&&<div className="pc-options">{settings}</div>}
 <div className="pc-row pc-players"><b>{say('Accuracy','الدقة','Précision')}</b>
 {sides.map(c=><div key={c} className={'pc-'+c}><small>{player(c)}</small><bdi>{headers[c==='w'?'White':'Black']}</bdi><strong dir="ltr">{analysis.accuracy[c]}%</strong></div>)}</div>
 {order.map((g,i)=>{
  const moves=analysis.moves.filter(m=>m.grade===g);
  if(!expanded&&!moves.length)return null;
  return <div key={g} className="pc-row pc-move-row" style={{color:colors[i]}}>
   <button disabled={!moves.length} onClick={()=>start(moves[0].ply,g)}>{gradeText(g,language)}</button>
   {sides.map(c=>{
    const list=moves.filter(m=>m.color===c);
    return <button key={c} className={'pc-count pc-'+c} disabled={!list.length} onClick={()=>start(list[0].ply,g)} aria-label={player(c)+' · '+gradeText(g,language)+' · '+list.length}>{list.length}</button>
   })}
   <Badge g={g}/>
  </div>
 })}
 <button className="pc-fold" aria-expanded={expanded} aria-label={say('Toggle empty rows','عرض أو إخفاء الصفوف الفاضية','Afficher ou masquer les lignes vides')} onClick={()=>expand(!expanded)}>{expanded?<ChevronUp/>:<ChevronDown/>}</button>
 <div className="pc-row pc-rating"><strong>{say('Game Rating','تقييم المباراة','Niveau de jeu')}</strong>
 {sides.map(c=><b key={c} dir="ltr" className={'pc-'+c}>{gamePerformance(analysis,c,headers[c==='w'?'WhiteElo':'BlackElo'])??'—'}</b>)}</div>
 <small>{say('Estimated performance for this game only.','تقدير للأداء في الماتش ده بس، مش بيغيّر تصنيفك.','Estimation pour cette partie uniquement.')}</small></div>
 <footer>{practice}<button onClick={()=>start(1)}>{say('Start Review','ابدأ المراجعة','Commencer l’analyse')}</button></footer>
 </dialog>
}
