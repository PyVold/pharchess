'use client';
import {PracticeButton,ReviewPractice} from './review-practice';
import {useBoardSound} from './board-sound';
import {BotBadge} from './bot-badge';
import {useContext,useEffect,useMemo,useRef,useState,type CSSProperties,type ReactNode} from 'react';
import {Chess,type Move} from 'chess.js';
import {reviewPalette,reviewThemes} from '../lib/review-appearance';
import {ShareGameButton} from './share-game';
import {Board} from './chess-board';
import {BoardAccess} from './benefit-settings';
import {Piece,PieceStyleContext} from './chess-pieces';
import {pieceSets} from '../lib/benefit-catalog';
import {labels} from './chess-types';
import {position} from './training';
import {useI18n} from './i18n';
import {ReviewSummary,Coach,order as grades,gradeText,summaryTitle} from './review-summary';
import {defaultReviewSettings,refreshGrades,gradeSymbols,maxReviewDepth,parseReviewGame,reviewDepths,reviewEngines,type GameReview,type MoveReview,type MoveGrade,type ReviewDepth,type ReviewEngineMode,type ReviewSettings} from '../lib/game-review';
import {reviewColumnSize} from '../lib/review-layout';
import {reviewLine,reviewMoveExplanation,reviewScoreText} from '../lib/review-explanation';
import {ReviewEngine} from '../lib/stockfish-review';
import {center} from '../lib/annotations';
type Api={review?:GameReview|null;id?:string;lease?:string;error?:string};
async function api(body:unknown){const r=await fetch('/api/game-review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(25000)});const d=await r.json() as Api;if(!r.ok)throw new ReviewRequestError(d.error||'تعذر تحليل المباراة',r.status);return d}
class ReviewRequestError extends Error{constructor(message:string,public status:number){super(message)}}
// Completing the same lease again returns the stored review if the first response was lost.
async function saveReview(body:unknown,active:()=>boolean){
 for(let attempt=0;;attempt++){
  try{return await api(body)}
  catch(e){
   if(!active()||attempt>=2||e instanceof ReviewRequestError&&e.status<500)throw e;
   await new Promise<void>(resolve=>{
    function resume(){clearTimeout(timer);window.removeEventListener('online',resume);resolve()}
    const timer=setTimeout(resume,navigator.onLine?1000*(attempt+1):15000);
    window.addEventListener('online',resume,{once:true});
   });
   if(!active())throw e;
  }
 }
}
export function ReviewOptions({settings,onChange,disabled=false}:{settings:ReviewSettings;onChange:(settings:ReviewSettings)=>void;disabled?:boolean}){
 const {t}=useI18n();
 return <div className="review-options">
  <label>{t('محرك التحليل')}
   <select dir="ltr" value={settings.mode} disabled={disabled} onChange={event=>onChange({...settings,mode:event.target.value as ReviewEngineMode})}>
    {Object.entries(reviewEngines).map(([mode,name])=><option key={mode} value={mode}>{name}</option>)}
   </select>
  </label>
  <label>{t('عمق البحث')}
   <select value={settings.depth} disabled={disabled} onChange={event=>onChange({...settings,depth:Number(event.target.value) as ReviewDepth})}>
    {reviewDepths.map(depth=><option key={depth} value={depth}>{depth===maxReviewDepth?`${depth} · ${t('أقصى عمق')}`:depth}</option>)}
   </select>
  </label>
 </div>;
}
export function GameReviewBoard({pgn,onClose,historical=false,shareUrl,canShare=true,details,embedded=false,startOnOpen=false,initialSettings=defaultReviewSettings}:{initialSettings?:ReviewSettings;startOnOpen?:boolean;embedded?:boolean;pgn:string;onClose:()=>void;historical?:boolean;shareUrl?:string;canShare?:boolean;details?:ReactNode}){
 const {t,language}=useI18n(),parsed=useMemo(()=>{try{return parseReviewGame(pgn)}catch{return null}},[pgn,historical]);
 const playMove=useBoardSound();
 const [ply,setPly]=useState(0),[flipped,setFlipped]=useState(false),[review,setReview]=useState<GameReview|null>(null),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(''),[progress,setProgress]=useState(0),[showBest,setShowBest]=useState(false),[alternative,setAlternative]=useState<string[]>([]);
 const [analysisVisible,setAnalysisVisible]=useState(!historical),[requiresSignIn,setRequiresSignIn]=useState(false),[accountTick,setAccountTick]=useState(0);
 const [settings,setSettings]=useState(initialSettings);
 const [animatedFen,setAnimatedFen]=useState<string>();
 const [trialBase,setTrialBase]=useState<number|null>(null),[trialSquare,setTrialSquare]=useState<string|null>(null);
 const [trialEvaluation,setTrialEvaluation]=useState<{move:Move;settings:ReviewSettings;result:MoveReview|null}|null>(null);
 const [trialPromotion,setTrialPromotion]=useState<{from:string;to:string}|null>(null);
 const {theme,boards,sets}=useContext(BoardAccess);
 const playingSet=useContext(PieceStyleContext);
 const [override,setOverride]=useState<{game:string;board?:string;pieces?:string}>({game:pgn});
 const choice=override.game===pgn?override:{game:pgn};
 const themes=reviewThemes.filter(item=>boards?boards.includes(item.id):item.id===theme);
 const palette=themes.find(item=>item.id===choice.board)??themes.find(item=>item.id===theme)??themes[0]??reviewPalette(theme);
 const options=pieceSets.filter(item=>sets?sets.includes(item.id):item.id===playingSet);
 const pieces=options.find(item=>item.id===choice.pieces)?.id??playingSet;
 const analysis=useMemo(()=>analysisVisible&&review&&parsed?refreshGrades(review,parsed):null,[analysisVisible,review,parsed]);
 const [practice,setPractice]=useState(false);
 const [dismissed,setDismissed]=useState<GameReview|null>(null);
 function startReview(next:number){setDismissed(review);jump(next)}
 useEffect(()=>{const refresh=()=>setAccountTick(n=>n+1);window.addEventListener('pharaoh-account-changed',refresh);return()=>window.removeEventListener('pharaoh-account-changed',refresh)},[]);
 const frame=useRef<HTMLDivElement>(null),engine=useRef<ReviewEngine|null>(null),reservation=useRef<{id:string;lease:string}|null>(null),mounted=useRef(true),moveList=useRef<HTMLDivElement>(null);
 const autoStarted=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;engine.current?.terminate();const held=reservation.current;if(held)void fetch('/api/game-review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'release',...held}),keepalive:true}).catch(()=>{})}},[]);
 useEffect(()=>{let cancelled=false;setLoading(true);setError('');async function lookup(){try{const d=await api({action:'lookup',pgn,settings});if(cancelled)return;setRequiresSignIn(false);setReview(d.review||null);
 if(startOnOpen&&!autoStarted.current&&!d.review){
  autoStarted.current=true;
  void analyze();
 }
 }catch(e){if(!cancelled){if(e instanceof ReviewRequestError&&e.status===401){setRequiresSignIn(true);setReview(null)}else setError((e as Error).message)}}finally{if(!cancelled)setLoading(false)}}void lookup();return()=>{cancelled=true}},[pgn,accountTick,startOnOpen,settings]);
 useEffect(()=>{
  const el=frame.current,layout=el?.closest<HTMLElement>('.review-layout'),panel=el?.closest<HTMLElement>('.game-review-panel');if(!el||!layout||!panel)return;
  window.scrollTo({top:0,behavior:'instant'});let raf=0;
  const fit=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>{
   const columns=getComputedStyle(layout).gridTemplateColumns.split(' ').map(Number.parseFloat);
   const view=window.visualViewport,height=view?.height||window.innerHeight,offset=view?.offsetTop||0;
   const top=el.getBoundingClientRect().top+window.scrollY-offset;
   const row=el.querySelector<HTMLElement>('.review-board-row');
   const fixed=el.querySelector<HTMLElement>('.review-board-fixed');
   if(!row||!fixed)return;
   const chrome=Math.max(0,fixed.getBoundingClientRect().height-row.getBoundingClientRect().height);
   const nav=document.querySelector<HTMLElement>('.mobile-bottom-nav'),navRect=nav?.getBoundingClientRect();
   const bottom=navRect?.height?Math.max(0,height+offset-navRect.top):0;
   if(columns.length===1){
    // Use the stable viewport on mobile so browser chrome hiding on scroll cannot resize the board.
    const buttons=layout.querySelector<HTMLElement>('.replay-controls');
    const overhead=Math.ceil(Math.max(0,top)+bottom+chrome+(buttons?.offsetHeight||50)+6);
    el.style.setProperty('--review-column-size','max(240px, calc(100svh - '+overhead+'px))');
    panel.style.removeProperty('--review-available-height');
    return;
   }
   const temple=row.querySelector<HTMLElement>('.review-temple');if(!temple)return;
   const rail=Math.max(0,row.getBoundingClientRect().width-temple.getBoundingClientRect().width);
   const size=reviewColumnSize({width:columns[0]||layout.clientWidth,height,top,chrome,rail,bottom,minWidth:embedded?240:1});
   el.style.setProperty('--review-column-size',size.width+'px');panel.style.setProperty('--review-available-height',Math.max(embedded?240:1,size.height)+'px');
  })};
  const observer=new ResizeObserver(fit);observer.observe(layout);const importAction=panel.querySelector('.pgn-review-actions');if(importAction)observer.observe(importAction);layout.querySelectorAll('.review-player,.review-replay').forEach(node=>observer.observe(node));document.querySelectorAll('.top,.mobile-bottom-nav').forEach(node=>observer.observe(node));
  window.addEventListener('resize',fit);window.visualViewport?.addEventListener('resize',fit);fit();
  return()=>{cancelAnimationFrame(raf);observer.disconnect();window.removeEventListener('resize',fit);window.visualViewport?.removeEventListener('resize',fit)};
 },[!!parsed,language,embedded,startOnOpen]);
 useEffect(()=>{const list=moveList.current,item=list?.querySelector<HTMLElement>('[aria-current="step"]');if(list&&item){const top=item.offsetTop-list.offsetTop;if(top<list.scrollTop)list.scrollTop=top;else if(top+item.offsetHeight>list.scrollTop+list.clientHeight)list.scrollTop=top+item.offsetHeight-list.clientHeight}},[ply]);
 function clearTrial(){setAnimatedFen(undefined);setTrialBase(null);setTrialSquare(null);setTrialPromotion(null);setAlternative([])}
 // Grade shortcuts only choose the current position. Replay always follows the game.
 const firstPly=0,lastPly=parsed?.moves.length??0;
 const previousPly=Math.max(firstPly,ply-1);
 const nextPly=Math.min(lastPly,ply+1);
 function jumpToGrade(grade:MoveGrade){
  const moves=analysis?.moves.filter(m=>m.grade===grade);
  const target=moves?.find(m=>m.ply>ply)??moves?.[0];
  if(target)jump(target.ply);
 }
 function jump(next:number){
  if(parsed&&next!==ply&&next>=0&&next<=parsed.moves.length)playMove(parsed.moves[next-1]?.san??'');
  setPly(next);clearTrial();setShowBest(false);
  if(next===ply+1&&!trialActive&&!showBest)setAnimatedFen(parsed?.fens[next]);
 }
 async function analyze(){if(!parsed||engine.current)return;setBusy(true);setError('');setProgress(0);let renewal:ReturnType<typeof setInterval>|undefined;let worker:ReviewEngine|null=null;try{worker=new ReviewEngine(settings.mode);engine.current=worker;await worker.ready();if(!mounted.current)return;const claim=await api({action:'start',pgn,settings});if(!mounted.current){if(claim.id&&claim.lease)await api({action:'release',id:claim.id,lease:claim.lease});return}setRequiresSignIn(false);if(claim.review){setReview(claim.review);setAnalysisVisible(true);return}reservation.current={id:claim.id!,lease:claim.lease!};setProgress(1);renewal=setInterval(()=>{
  const held=reservation.current;
  if(held&&mounted.current)void api({action:'renew',...held}).catch(()=>{});
 },240000);
 const result=await worker.analyze(pgn,(done,total)=>{if(mounted.current)setProgress(done===total?100:Math.max(1,Math.floor(done/total*100)))},settings.depth);const saved=await saveReview({action:'complete',pgn,settings,lease:claim.lease,review:result},()=>mounted.current&&reservation.current?.lease===claim.lease);reservation.current=null;if(mounted.current){setReview(saved.review||result);setAnalysisVisible(true)}}catch(e){const held=reservation.current;reservation.current=null;if(held)try{await api({action:'release',...held})}catch{}if(mounted.current){if(e instanceof ReviewRequestError&&e.status===401){setRequiresSignIn(true);window.dispatchEvent(new Event('pharaoh-login-required'))}else setError((e as Error).message)}}finally{clearInterval(renewal);worker?.terminate();engine.current=null;if(mounted.current)setBusy(false)}}
 useEffect(()=>{
  const key=(event:KeyboardEvent)=>{
   if(!parsed||event.defaultPrevented||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey)return;
   const target=event.target as HTMLElement|null;
   if(target?.isContentEditable||target?.closest?.('input,textarea,select,[role="slider"],[role="tablist"],[role="menu"]')||document.querySelector('[aria-modal="true"],dialog[open]'))return;
   if(target?.closest?.('button')&&!target.closest('.game-review-panel'))return;
   if(event.key==='Home'){event.preventDefault();jump(firstPly);return}
   if(event.key==='End'){event.preventDefault();jump(lastPly);return}
   if(event.key==='ArrowRight'){event.preventDefault();jump(nextPly);}
   if(event.key==='ArrowLeft'){event.preventDefault();jump(previousPly);}
  };
  window.addEventListener('keydown',key);
  return()=>window.removeEventListener('keydown',key);
 },[parsed,ply,trialBase,showBest,analysis]);
 const chess=useMemo(()=>{if(!parsed)return new Chess();const c=new Chess(parsed.fens[trialBase??ply]);for(const san of alternative)try{c.move(san)}catch{}return c},[parsed,ply,trialBase,alternative]),game=position(chess);
 const trialActive=trialBase!==null;
 const variationMove=useMemo(()=>chess.history({verbose:true}).at(-1),[chess]);
 const trialMove=trialActive?variationMove:undefined;
 const canAnalyzeTrial=!!analysis&&!busy&&!loading;
 useEffect(()=>{
  if(!trialMove||!canAnalyzeTrial)return;
  let cancelled=false;
  let worker:ReviewEngine|undefined;
  const timer=window.setTimeout(async()=>{
   try{
    worker=new ReviewEngine(settings.mode);
    await worker.ready();
    if(cancelled)return;
    const result=await worker.analyzeTrial(trialMove,settings.depth);
    if(!cancelled)setTrialEvaluation({move:trialMove,settings,result});
   }catch{
    if(!cancelled)setTrialEvaluation({move:trialMove,settings,result:null});
   }finally{
    worker?.terminate();
    worker=undefined;
   }
  },180);
  return()=>{cancelled=true;window.clearTimeout(timer);worker?.terminate();worker=undefined};
 },[trialMove,canAnalyzeTrial,settings]);

 // position() starts from a FEN, so restore the reviewed move for board highlights.
 const last=variationMove??parsed?.moves[(trialBase??ply)-1];
 if(last)game.last={from:last.from,to:last.to,captured:last.captured||null,color:last.color};
 const selected=analysis?.moves[ply-1];
 const completedTrial=trialEvaluation?.move===trialMove&&trialEvaluation?.settings===settings?trialEvaluation:null;
 const moveReview=trialActive?completedTrial?.result:selected;
 const score=trialActive?moveReview?.after:ply?selected?.after:analysis?.initial;
 const grade=alternative.length&&!trialActive?null:moveReview?.grade;
 const marker=grade&&last?center(last.to,flipped):null;
 const priorFen=parsed?.fens[Math.max(0,ply-1)],best=selected?.best,arrow=showBest&&best?{from:best.slice(0,2),to:best.slice(2,4)}:null;
 const boardGame=showBest&&priorFen?position(new Chess(priorFen)):game;
 const finalOutcome=!trialActive&&!showBest&&ply===parsed?.moves.length?parsed.outcome:null;
 function playTrial(from:string,to:string,promotion?:string){
  if(boardGame.result)return;
  const choices=boardGame.legal.filter(move=>move.from===from&&move.to===to);
  if(!choices.length)return;
  if(!promotion&&choices.some(move=>move.promotion)){setTrialPromotion({from,to});return}
  const move=new Chess(boardGame.fen).move({from,to,promotion});
  if(!trialActive)setTrialBase(showBest?Math.max(0,ply-1):ply);
  playMove(move.san);
  setAnimatedFen(move.after);
  setAlternative(line=>showBest?[move.san]:[...line,move.san]);
  setShowBest(false);setTrialSquare(null);setTrialPromotion(null);
 }
 function selectTrialSquare(square:string){
  if(trialPromotion)return;
  if(trialSquare&&boardGame.legal.some(move=>move.from===trialSquare&&move.to===square)){
   playTrial(trialSquare,square);return;
  }
  setTrialSquare(square!==trialSquare&&boardGame.board.some(piece=>piece.square===square&&piece.color===boardGame.turn)?square:null);
 }
 const playedMove=trialActive?trialMove:parsed?.moves[ply-1];
 const linePly=showBest?Math.max(0,ply-1):ply;
 const lineFen=trialActive?playedMove?.after:parsed?.fens[linePly];
 const lineScore=showBest?selected?.before:score;
 const variation=lineFen&&lineScore
  ?reviewLine(lineFen,lineScore.pv?.length?lineScore.pv:lineScore.best?[lineScore.best]:[])
  :[];
 const reply=playedMove&&moveReview&&reviewLine(playedMove.after,moveReview.after.pv?.slice(0,1)??[])[0];
 const explanation=playedMove&&moveReview?reviewMoveExplanation(playedMove,moveReview,reply||undefined):null;
 const [explanationStart,explanationEnd]=explanation?t(explanation.message).split('{move}'):[];
 const scoreText=score?reviewScoreText(score):'—';
 const whitePercent=score?Math.max(3,Math.min(97,50+50*Math.tanh(score.score/600))):50;
 const gradeName=(g:MoveGrade)=>gradeText(g,language);
 const toggleAnalysis=()=>{setAnalysisVisible(v=>!v);setShowBest(false);clearTrial()};
 const controls=<><div className="panel-heading"><h1>{t(historical?'استعراض المباراة':'تحليل المباراة')}</h1><div className="review-heading-actions">{canShare&&<ShareGameButton pgn={pgn} url={shareUrl}/>}{(!startOnOpen||!parsed)&&<button className="ghost-btn" onClick={onClose}>{t('رجوع')}</button>}</div></div><div className='review-appearance'><label>{t('شكل الرقعة')}<select value={palette.id} onChange={e=>setOverride({...choice,board:e.target.value})}>{themes.map(s=><option key={s.id} value={s.id}>{t(s.label)}</option>)}</select></label>
 {options.length>0&&<label>{t('شكل القطع')}<select value={pieces} onChange={e=>setOverride({...choice,pieces:e.target.value})}>
 {options.map(item=><option key={item.id} value={item.id}>{t(item.label)}</option>)}
 </select></label>}
 {(palette.id!==theme||pieces!==playingSet)&&<button type="button" className="ghost-btn" onClick={()=>setOverride({game:pgn})}>{t('المظهر الافتراضي')}</button>}
 {analysis&&<button className='ghost-btn' onClick={toggleAnalysis}>{t('إخفاء تحليل النقلات')}</button>}</div></>;
 function changeSettings(next:ReviewSettings){
  autoStarted.current=true;
  setReview(null);
  setLoading(true);
  setShowBest(false);
  setSettings(next);
 }
 const reviewAction=<>
  {analysis&&<button className="ghost-btn pc-open-report" onClick={()=>setDismissed(null)}>{summaryTitle(language)}</button>}
  {!requiresSignIn&&<ReviewOptions settings={settings} disabled={busy||loading} onChange={changeSettings}/>}
  {!review&&<button className="gold-btn wide" onClick={requiresSignIn?()=>window.dispatchEvent(new Event('pharaoh-login-required')):analyze} disabled={busy||loading}>
   {t(busy?'جاري تحليل المباراة…':requiresSignIn?'سجّل الدخول لتحليل المباراة':'ابدأ التحليل')}
  </button>}
  {busy&&<div role="status"><progress max={100} value={progress}/><span>{progress}%</span>{progress>0&&progress<100&&<button type="button" className="ghost-btn" onClick={()=>engine.current?.terminate()}>{t('إلغاء')}</button>}</div>}
  {error&&<p className="error" role="alert">{t(error)}</p>}
 </>;
 const outcome=parsed?.outcome;
 const winner=outcome?.winner;
 const playerName=winner==='w'?parsed?.headers.White:winner==='b'?parsed?.headers.Black:null;
 const winnerName=playerName?.trim()&&!/^[?-]$/.test(playerName.trim())?playerName:null;
 const loserWhite=winner==='b';
 const resultLabel=winner==='w'?'اللاعب الأبيض انتصر':winner==='b'?'اللاعب الأسود انتصر':'انتهت المباراة بالتعادل';
 const reasons={
  mate:'كش مات',resign:loserWhite?'الأبيض انسحب':'الأسود انسحب',
  time:winner?(loserWhite?'وقت الأبيض خلص':'وقت الأسود خلص'):'انتهى الوقت',
  'timeout-material':'الوقت خلص، والخصم لا يملك قطعًا تكفي للمات',
  disconnect:'انقطع اتصال أحد اللاعبين',stalemate:'تعادل بالخنق',repetition:'تكرار الوضع ٣ مرات',
  material:'قطع غير كافية للكش مات',fifty:'قاعدة الـ٥٠ نقلة',agreement:'تعادل باتفاق اللاعبين',
  abandoned:'أحد اللاعبين غادر المباراة',rules:'مخالفة القواعد',adjudication:'النتيجة بقرار الحكم',
 };
 const outcomeSummary=outcome&&<div className="review-outcome">
  <strong>{winnerName?<><bdi>{winnerName}</bdi> {t('فاز بالمباراة')} <small>· {t(winner==='w'?'الأبيض':'الأسود')}</small></>:t(resultLabel)}</strong>
  <bdi className="review-result-score" dir="ltr">{outcome.result}</bdi>
  <span>{outcome.reason?t(reasons[outcome.reason]):outcome.detail?<bdi>{outcome.detail}</bdi>:t('سبب النهاية مش مذكور في ملف PGN')}</span>
 </div>;
 const direction=language==='ar'?'rtl':'ltr';
 return <PieceStyleContext.Provider value={pieces}><section data-piece-style={pieces} className="platform-panel game-review-panel" data-review-material={palette.material} data-board-theme={palette.id} style={{'--light-square':palette.light,'--dark-square':palette.dark} as CSSProperties}>
 {analysis&&parsed&&review!==dismissed&&!busy&&!loading&&(practice?
  <ReviewPractice items={analysis.moves} moves={parsed.moves} headers={parsed.headers} back={()=>setPractice(false)} open={ply=>{setPractice(false);startReview(ply)}}/>:
  <ReviewSummary practice={<PracticeButton items={analysis.moves} begin={()=>setPractice(true)}/>} analysis={analysis} headers={parsed.headers} settings={<ReviewOptions settings={settings} disabled={busy||loading} onChange={changeSettings}/>} dismiss={()=>setDismissed(review)} start={startReview}/>)}
 {!parsed?<>{controls}<p role="alert">{t('ملف المباراة غير صالح')}</p>{embedded&&details}</>:<div className="review-layout"><div className="review-board-column" dir={direction} ref={frame}><div className="review-board-fixed"><div className="review-player"><strong>{flipped?parsed.headers.White||t('الأبيض'):parsed.headers.Black||t('الأسود')} <BotBadge computer={(flipped?parsed.headers.WhiteType:parsed.headers.BlackType)==='program'}/> {/^\d{3,4}$/.test((flipped?parsed.headers.WhiteElo:parsed.headers.BlackElo)||'')&&<small dir='ltr'>({flipped?parsed.headers.WhiteElo:parsed.headers.BlackElo})</small>}</strong>{analysis&&<span>{t('الدقة')} {analysis!.accuracy[flipped?'w':'b']}%</span>}</div><div className="review-board-row"><div className="review-eval" aria-label={t('تقييم الوضع')}><div style={{'--review-white':whitePercent+'%'} as CSSProperties}/><span dir="ltr">{scoreText}</span></div><div className="temple review-temple"><div className="board-viewport"><Board game={boardGame} resultWinner={finalOutcome?finalOutcome.winner??'draw':null} animateLastMove={animatedFen===boardGame.fen} color={boardGame.turn} selected={trialSquare} onSquare={selectTrialSquare} onSelect={setTrialSquare} onDrop={trialPromotion?undefined:playTrial} flipped={flipped} locked={!!trialPromotion} coordinates/><svg className="review-overlay" viewBox="0 0 800 800" aria-hidden="true">{arrow&&<><defs><marker id="review-best-arrow" markerWidth="3" markerHeight="3" refX="2.4" refY="1.5" orient="auto"><path d="M0 0 3 1.5 0 3Z" fill="#8acb65"/></marker></defs><line x1={center(arrow.from,flipped).x} y1={center(arrow.from,flipped).y} x2={center(arrow.to,flipped).x} y2={center(arrow.to,flipped).y} stroke="#8acb65" strokeWidth="17" strokeLinecap="round" markerEnd="url(#review-best-arrow)"/></>}{marker&&!showBest&&grade&&<g className={'review-marker grade-'+grade} transform={`translate(${Math.min(773,marker.x+32)},${Math.max(27,marker.y-32)})`}><circle r="25"/><text textAnchor="middle" dominantBaseline="central">{gradeSymbols[grade]}</text></g>}</svg></div></div></div><div className="review-player"><strong>{flipped?parsed.headers.Black||t('الأسود'):parsed.headers.White||t('الأبيض')} <BotBadge computer={(flipped?parsed.headers.BlackType:parsed.headers.WhiteType)==='program'}/> {/^\d{3,4}$/.test((flipped?parsed.headers.BlackElo:parsed.headers.WhiteElo)||'')&&<small dir='ltr'>({flipped?parsed.headers.BlackElo:parsed.headers.WhiteElo})</small>}</strong><span>{parsed.headers.Result}</span></div></div></div><aside className="review-sidebar" dir={direction}>{startOnOpen&&<div className="pgn-review-actions">
  <div className="pgn-import-actions">
   <button type="button" className="ghost-btn" onClick={onClose}>{t('رجوع')}</button>
   {loading?<span role="status">{t('جاري تحميل التحليل…')}</span>:review?<span role="status">{t('التحليل جاهز')}</span>:null}
  </div>
  {reviewAction}
 </div>}<div className="review-tools">{outcomeSummary}<div className="review-replay"><div className="replay-controls" dir="ltr">{[[firstPly,'|‹'],[previousPly,'‹'],[nextPly,'›'],[lastPly,'›|']].map(([n,label],i)=><button key={i} aria-label={[t('أول وضع'),t('النقلة السابقة'),t('النقلة التالية'),t('آخر وضع')][i]} onClick={()=>jump(Number(n))}>{label}</button>)}<button aria-label={t('اقلب الرقعة')} onClick={()=>setFlipped(v=>!v)}>⇅</button></div><input className="review-slider" aria-label={t('النقلة')} type="range" min={0} max={parsed.moves.length} value={ply} onChange={e=>jump(Number(e.target.value))}/></div><div className="review-near-board">
   {(trialActive||trialPromotion)&&<div className="review-trial-controls">
    {trialActive&&<>
     <strong>{t('وضع تجربة النقلات')}</strong>
     <button className="ghost-btn" disabled={!alternative.length} onClick={()=>{setAnimatedFen(undefined);setAlternative(line=>line.slice(0,-1));setTrialSquare(null);setTrialPromotion(null)}}>{t('تراجع نقلة')}</button>
     <button className="ghost-btn" onClick={clearTrial}>{t('ارجع للمباراة')}</button>
    </>}
     {trialPromotion&&<div className="promotion" role="group" aria-label={t('ترقية البيدق')}>
      {['q','r','b','n'].map(piece=><button key={piece} className="ghost-btn" aria-label={t('ترقية إلى ')+t(labels[piece])} onClick={()=>playTrial(trialPromotion.from,trialPromotion.to,piece)}><Piece type={piece} color={boardGame.turn}/></button>)}
      <button className="ghost-btn" onClick={()=>{setTrialPromotion(null);setTrialSquare(null)}}>{t('إلغاء')}</button>
     </div>}
   </div>}
   {review&&!analysisVisible&&<button className="ghost-btn" onClick={toggleAnalysis}>{t('اعرض التحليل المحفوظ')}</button>}
   {!startOnOpen&&reviewAction}
   {analysis&&ply===0&&!trialActive&&<p className="review-explanation">{t('اختار نقلة عشان تشوف شرحها.')}</p>}
   {trialMove&&canAnalyzeTrial&&!completedTrial&&<p role="status">{t('جاري تحليل النقلة التجريبية…')}</p>}
   {trialMove&&canAnalyzeTrial&&completedTrial&&!moveReview&&<p role="alert">{t('تعذر تحليل النقلة التجريبية.')}</p>}
   {moveReview&&explanation&&<div className={'review-explanation grade-'+moveReview.grade} aria-live="polite">
    <div className="review-move-summary">
     <strong><bdi dir="ltr">{moveReview.san}</bdi> · {gradeName(moveReview.grade)}</strong>
     {moveReview.bestSan&&moveReview.bestSan!==moveReview.san&&(trialActive
      ?<small>{t('أفضل نقلة')} <bdi dir="ltr">{moveReview.bestSan}</bdi></small>
      :<button className="ghost-btn" aria-pressed={showBest} onClick={()=>{clearTrial();setShowBest(v=>!v)}}>
       {t(showBest?'ارجع للنقلة الملعوبة':'شوف أفضل بديل')} <bdi dir="ltr">{moveReview.bestSan}</bdi>
      </button>)}
     <small>{t('عمق البحث')} {moveReview.before.depth}</small>
    </div>
    <p>{explanationStart}{explanation.san&&<bdi dir="ltr">{explanation.san}</bdi>}{explanationEnd}</p>
    {playedMove&&<Coach move={playedMove} item={moveReview}/>}
    <small>{t('تقييم الأبيض قبل وبعد النقلة')} <bdi dir="ltr">{reviewScoreText(moveReview.before)} → {reviewScoreText(moveReview.after)}</bdi></small>
   </div>}
   {variation.length>0&&<div className="review-line">
    <span>{t(showBest?'خط أفضل بديل':ply||trialActive?'رد الخصم':'الخط المقترح')}</span>
    <div dir="ltr">{variation.map((move,i)=><button key={i} className="text-action" onClick={()=>{
     playMove(move.san);
     const steps=variation.slice(0,i+1).map(step=>step.san);
     if(trialActive){
      setAnimatedFen(undefined);setTrialSquare(null);setTrialPromotion(null);
      setAlternative(line=>[...line,...steps]);
      return;
     }
     clearTrial();
     if(showBest)setTrialBase(linePly);
     setShowBest(false);
     setAlternative(steps);
    }}>{move.san}</button>)}</div>
    {!trialActive&&alternative.length>0&&<button className="ghost-btn" onClick={clearTrial}>{t('ارجع للمباراة')}</button>}
   </div>}
  </div></div><div className="review-details">{embedded?<>{controls}{details}</>:<>{details}{controls}</>}{analysis&&<><div className="review-accuracy"><div>{t('الأبيض')}<strong>{analysis!.accuracy.w}%</strong></div><div>{t('الأسود')}<strong>{analysis!.accuracy.b}%</strong></div></div><div className="review-grade-counts">{grades.map(g=><button key={g} disabled={!analysis.moves.some(m=>m.grade===g)} className={'grade-count grade-'+g} onClick={()=>jumpToGrade(g)}><span className="review-grade-icon">{gradeSymbols[g]}</span><span>{gradeName(g)}</span><b>{analysis!.moves.filter(m=>m.grade===g&&m.color==='w').length} / {analysis!.moves.filter(m=>m.grade===g&&m.color==='b').length}</b></button>)}</div></>}<div className="review-moves" ref={moveList} dir="ltr">{parsed.moves.map((m,i)=>{const r=analysis?.moves[i];return <button key={i} className={r?'grade-'+r.grade:''} aria-current={ply===i+1?'step':undefined} onClick={()=>jump(i+1)}><small>{i%2===0?`${i/2+1}.`:`${Math.floor(i/2)+1}…`}</small><b>{m.san}</b>{r&&<span className="review-grade-icon" title={gradeName(r.grade)}>{gradeSymbols[r.grade]}</span>}</button>})}</div>{<small className="review-engine">{review?.engine||reviewEngines[settings.mode]} · {t('تصنيفات PharChess حسب تقييم المحرك')} · <a href="/engines/README.txt" target="_blank" rel="noreferrer">{t('عن المحرك')}</a></small>}</div></aside></div>}</section></PieceStyleContext.Provider>
}
