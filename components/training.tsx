'use client';
import {ActionDialog} from './action-dialog';
import {PromotionDialog} from './promotion-dialog';
import {Captures,type Preferences} from './platform-panels';
import {soundForMove,soundForGameEnd,type MoveSound} from '../lib/move-audio';
import engineWorkerUrl from '../lib/chess-engine-worker.ts?worker&url';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Chess} from 'chess.js';
import {PieceStyleContext} from './chess-pieces';
import {useContext} from 'react';
import {Board} from './chess-board';
import {type Game,type Man,type Color} from './chess-types';
import {useI18n} from './i18n';
import type {EngineResult} from '../lib/chess-engine';
export function position(c:Chess):Game{const last=c.history({verbose:true}).at(-1);return {id:'training',names:{w:'White',b:'Black'},joined:true,history:c.history(),version:c.history().length,fen:c.fen(),board:c.board().flat().filter(Boolean) as Man[],turn:c.turn(),check:c.isCheck(),result:c.isCheckmate()?(c.turn()==='w'?'black-win':'white-win'):c.isDraw()?'draw':null,draw:null,rematch:[],legal:c.moves({verbose:true}).map(m=>({from:m.from,to:m.to,promotion:m.promotion||null})),pgn:c.pgn(),last:last?{from:last.from,to:last.to,captured:last.captured||null,color:last.color}:null,serverNow:Date.now(),sceneUntil:0,clock:null}}
export function useEngine(fen:string,depth:number,enabled:boolean){const [answer,setAnswer]=useState<(EngineResult&{fen:string})|null>(null),[error,setError]=useState(false);useEffect(()=>{if(!enabled)return;setAnswer(null);setError(false);let worker:Worker;try{worker=new Worker(engineWorkerUrl,{type:'module'});worker.onmessage=e=>{if(e.data.error)setError(true);else setAnswer({...e.data,fen})};worker.onerror=()=>setError(true);worker.postMessage({fen,depth,id:1})}catch{setError(true)}return()=>worker?.terminate()},[fen,depth,enabled]);return {answer:answer?.fen===fen?answer:null,error}}
export function practicePgn(history:string[],human:Color){
 const replay=new Chess();
 for(const move of history)replay.move(move);
 const result=replay.isCheckmate()?(replay.turn()==='w'?'0-1':'1-0'):replay.isDraw()?'1/2-1/2':'*';
 replay.header('Event','PharChess Practice','Site','https://pharchess.com','White',human==='w'?'Player':'PharChess CPU','Black',human==='b'?'Player':'PharChess CPU','Result',result);
 return replay.pgn({maxWidth:80});
}
export function Training({onSound,onMove,preferences}:{onMove?:()=>void;onSound?:(kind:MoveSound)=>void;preferences?:Pick<Preferences,'coordinates'|'hints'>}={}){const {t}=useI18n(),[history,setHistory]=useState<string[]>([]),[human,setHuman]=useState<Color>('w'),[depth,setDepth]=useState(2),[selected,setSelected]=useState<string|null>(null),[promotion,setPromotion]=useState<{from:string;to:string}|null>(null),[ready,setReady]=useState(false),[storageError,setStorageError]=useState(false);
 const inheritedSet=useContext(PieceStyleContext);
 const [classic,setClassic]=useState(false);
 const [reviewPly,setReviewPly]=useState<number|null>(null);
 const practiceFrame=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(typeof window==='undefined'||!practiceFrame.current)return;const frame=practiceFrame.current;const resize=()=>{const top=frame.getBoundingClientRect().top+window.scrollY;frame.style.setProperty('--practice-board-size',Math.max(220,Math.floor(window.innerHeight-top-100))+'px')};resize();const observer=new ResizeObserver(resize);observer.observe(frame.closest('.platform-workspace')||frame.parentElement!);window.addEventListener('resize',resize);return()=>{observer.disconnect();window.removeEventListener('resize',resize)}},[]);
 useEffect(()=>{try{const saved=JSON.parse(localStorage.getItem('pharaoh-training')||'null');if(saved){const c=new Chess();for(const m of saved.history)c.move(m);setHistory(c.history());if(saved.human==='b')setHuman('b')}}catch{setStorageError(true)}setReady(true)},[]);
 useEffect(()=>{if(ready)try{localStorage.setItem('pharaoh-training',JSON.stringify({history,human}))}catch{setStorageError(true)}},[history,human,ready]);
 const [confirmation,setConfirmation]=useState<'restart'|'color'|null>(null);
 function restart(changeColor=false){onSound?.('start');setHistory([]);setReviewPly(null);if(changeColor)setHuman(human==='w'?'b':'w');setSelected(null);setPromotion(null);setConfirmation(null)}
 function requestRestart(changeColor=false){if(history.length&&!game.result){setConfirmation(changeColor?'color':'restart');return}restart(changeColor)}
 const chess=useMemo(()=>{const c=new Chess();for(const m of history)c.move(m);return c},[history]),game=useMemo(()=>position(chess),[chess]),thinking=ready&&!game.result&&game.turn!==human,{answer,error}=useEngine(game.fen,depth,thinking);
 const ply=reviewPly??history.length;
 function seek(index:number){
  setSelected(null);
  setReviewPly(index>=history.length?null:Math.max(0,index));
 }
 function downloadGame(){
  const data=practicePgn(history,human);
  const url=URL.createObjectURL(new Blob([data],{type:'application/x-chess-pgn'}));
  const link=document.createElement('a');
  link.href=url;
  link.download='PharChess-Practice-'+new Date().toISOString().slice(0,10)+'.pgn';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 const reviewing=reviewPly!==null&&reviewPly<history.length;
 const visibleGame=useMemo(()=>{if(reviewPly===null||reviewPly>=history.length)return game;const c=new Chess();for(const move of history.slice(0,reviewPly))c.move(move);return position(c)},[history,reviewPly,game]);
 useEffect(()=>{if(thinking&&answer?.move&&!error){const c=new Chess();for(const m of history)c.move(m);try{c.move(answer.move);onMove?.();onSound?.(soundForGameEnd(position(c).result,human)||soundForMove(position(c)));setHistory(c.history());setSelected(null)}catch{}}},[answer,thinking,error]);
 function move(from:string,to:string,promote?:string){if(reviewing||thinking||game.result||game.turn!==human||!ready)return;const options=game.legal.filter(m=>m.from===from&&m.to===to);if(!options.length){onSound?.('invalid');return;}if(options.some(m=>m.promotion)&&!promote){setPromotion({from,to});return}const c=new Chess();for(const m of history)c.move(m);try{c.move({from,to,promotion:promote});onMove?.();onSound?.(soundForGameEnd(position(c).result,human)||soundForMove(position(c)));setHistory(c.history());setSelected(null);setPromotion(null)}catch{}}
 function pick(square:string){if(selected===square){setSelected(null);return}if(reviewing||thinking||game.result||!ready)return;if(selected&&game.legal.some(m=>m.from===selected&&m.to===square)){move(selected,square);return}if(selected&&!game.board.some(p=>p.square===square&&p.color===human))onSound?.('invalid');setSelected(game.board.some(p=>p.square===square&&p.color===human)?square:null)}
 return <PieceStyleContext.Provider value={classic?'classic':inheritedSet}><section className="platform-panel practice-panel" data-piece-style={classic?'classic':undefined}><span className="eyebrow">{t('تدريب')}</span><h1>{t('العب ضد الكمبيوتر')}</h1><p className="panel-lede">{t('تدريب بدون ريتنج. محرك محلي بثلاثة مستويات، ومباراتك بتتحفظ على الجهاز.')}</p><div className="practice-toolbar"><button type="button" className="ghost-btn practice-classic-toggle" aria-pressed={classic} onClick={()=>setClassic(v=>!v)}>{t('قطع كلاسيكية')}</button><label>{t('المستوى')}<select value={depth} onChange={e=>setDepth(Number(e.target.value))}><option value={1}>{t('مبتدئ')}</option><option value={2}>{t('متوسط')}</option><option value={3}>{t('أصعب')}</option></select></label><p role="status">{reviewing?t('مراجعة النقلات')+' · '+ply+' / '+history.length:game.result?t(game.result==='draw'?'تعادل':game.result.startsWith(human==='w'?'white':'black')?'أنت كسبت':'الكمبيوتر كسب'):thinking?t('الكمبيوتر بيفكر…'):t('دورك تلعب')}</p></div><div className="training-layout"><div className="temple" ref={practiceFrame}><div className="practice-player"><span>{t('الكمبيوتر')} · {t(human==='w'?'الأسود':'الأبيض')}</span><Captures game={visibleGame} by={human==='w'?'b':'w'}/></div><div className="board-viewport"><Board onInvalidMove={()=>onSound?.('invalid')} onPieceTouch={()=>onSound?.('select')} game={visibleGame} color={human} selected={reviewing?null:selected} animateLastMove={!reviewing} standardRoyalNames={classic||['classic','glacier','kyoto','regent','egyptian'].includes(inheritedSet||'')} onSquare={pick} onSelect={setSelected} onDrop={move} flipped={human==='b'} locked={reviewing||thinking||!!game.result||!ready} coordinates={preferences?.coordinates??true} hints={preferences?.hints??true}/></div><div className='practice-player'><span>{t('إنت')} · {t(human==='w'?'الأبيض':'الأسود')}</span><Captures game={visibleGame} by={human}/></div></div><div className="training-tools">
 {history.length>0&&<div className="practice-steps" role="group" aria-label={t('مراجعة النقلات')}>
  <button type="button" className="ghost-btn" disabled={!ply} onClick={()=>seek(ply-1)}>{t('النقلة السابقة')}</button>
  <button type="button" className="ghost-btn" disabled={!reviewing} onClick={()=>seek(ply+1)}>{t('النقلة التالية')}</button>
  {reviewing&&<button type="button" className="gold-btn" onClick={()=>seek(history.length)}>{t('رجوع للرقعة')}</button>}
 </div>}
 {error&&<p role="alert">{t('تعذر تشغيل المحرك. جرّب تغيير المستوى.')}</p>}{storageError&&<p role="status">{t('الحفظ المحلي غير متاح في المتصفح ده.')}</p>}<button className="ghost-btn" disabled={history.length<=(human==='b'?1:0)||reviewing} onClick={()=>{setHistory(history.slice(0,Math.max(0,history.length-(chess.turn()===human?2:1))));setSelected(null)}}>{t('تراجع عن النقلة')}</button><button className="gold-btn" onClick={()=>requestRestart()}>{t('مباراة جديدة')}</button><button className="ghost-btn" onClick={()=>requestRestart(true)}>{t('بدّل اللون وابدأ من جديد')}</button><button type="button" className="ghost-btn" disabled={!history.length} onClick={downloadGame}>{t('حفظ المباراة بصيغة PGN')}</button>
 {history.length>0&&<div className="training-moves practice-history"  aria-label={t('سجل النقلات')}><div className="practice-history-list" dir="ltr">{history.map((m,i)=><button type="button" key={i} aria-pressed={reviewPly===i+1||(i===history.length-1&&!reviewing)} onClick={()=>seek(i+1)}>{i%2===0?`${i/2+1}. `:''}{m}</button>)}</div></div>}</div></div>{confirmation&&<ActionDialog title={t('تبدأ تدريب جديد؟')} description={t('ده هيستبدل التدريب الحالي المحفوظ على الجهاز.')} confirmLabel={t('ابدأ من جديد')} onCancel={()=>setConfirmation(null)} onConfirm={()=>restart(confirmation==='color')}/>} {promotion&&<PromotionDialog color={human} onChoose={p=>move(promotion.from,promotion.to,p)} onCancel={()=>setPromotion(null)}/>}</section></PieceStyleContext.Provider>
}
