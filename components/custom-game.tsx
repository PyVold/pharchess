'use client';
import {useUsageView,trackUsage} from '../lib/usage-client';
import {useEffect,useMemo,useState} from 'react';
import {Chess} from 'chess.js';
import {Board} from './chess-board';
import {Piece} from './chess-pieces';
import {DialogFrame} from './action-dialog';
import {useI18n} from './i18n';
import {position,useEngine} from './training';
import {labels,colorName,type Color,type Game} from './chess-types';
import type {Preferences} from './platform-panels';
import {soundForMove,soundForGameEnd,type MoveSound} from '../lib/move-audio';
import {customFen,initialCustomPieces,placeCustomPiece,validateCustomPosition} from '../lib/custom-position';

// Custom positions remain ephemeral. Usage telemetry records only open/start and opponent mode.
export function CustomGame({onExit,onMove,onSound,preferences}:{onExit:()=>void;onMove:()=>void;onSound:(sound:MoveSound)=>void;preferences:Pick<Preferences,'coordinates'|'hints'>}){
 const {t}=useI18n();useUsageView('custom_open');
 const [pieces,setPieces]=useState(initialCustomPieces),[turn,setTurn]=useState<Color>('w'),[brush,setBrush]=useState<{type:string;color:Color}|null>({type:'p',color:'w'}),[chess,setChess]=useState<Chess|null>(null),[selected,setSelected]=useState<string|null>(null),[flipped,setFlipped]=useState(false),[opponent,setOpponent]=useState<'local'|'computer'>('local'),[human,setHuman]=useState<Color>('w'),[depth,setDepth]=useState(2),[promotion,setPromotion]=useState<{from:string;to:string}|null>(null);
 const error=useMemo(()=>validateCustomPosition(pieces,turn),[pieces,turn]);
 const game:Game=chess?position(chess):{...position(new Chess()),id:'custom-editor',board:pieces,legal:[],turn,check:false};
 const thinking=!!chess&&!game.result&&opponent==='computer'&&game.turn!==human;
 const {answer,error:engineError}=useEngine(game.fen,depth,thinking);
 // Also clear on full navigation/closing, including a page retained in back-forward cache.
 useEffect(()=>{const clear=()=>{setChess(null);setPieces(initialCustomPieces());setSelected(null);setPromotion(null);setTurn('w')};window.addEventListener('pagehide',clear);return()=>window.removeEventListener('pagehide',clear)},[]);
 function play(from:string,to:string,promote?:string){
  if(!chess||thinking||game.result)return;
  const legal=game.legal.filter(m=>m.from===from&&m.to===to);
  if(!legal.length){onSound('invalid');return}
  if(legal.some(m=>m.promotion)&&!promote){setPromotion({from,to});return}
  const next=clone(chess);try{next.move({from,to,promotion:promote});commit(next);setPromotion(null)}catch{onSound('invalid')}
 }
 function commit(next:Chess){onMove();onSound(soundForGameEnd(position(next).result,opponent==='computer'?human:next.turn()==='w'?'b':'w')||soundForMove(position(next)));setChess(next);setSelected(null)}
 useEffect(()=>{if(!thinking||!answer?.move||engineError||!chess)return;const next=clone(chess);try{next.move(answer.move);commit(next)}catch{}},[answer,thinking,engineError]);
 function pick(square:string){if(!chess){setPieces(p=>placeCustomPiece(p,square,brush));return}if(thinking||game.result)return;if(selected&&game.legal.some(m=>m.from===selected&&m.to===square)){play(selected,square);return}setSelected(game.board.some(p=>p.square===square&&p.color===game.turn)?square:null)}
 function start(){if(error)return;setChess(new Chess(customFen(pieces,turn)));trackUsage({kind:'custom_start',mode:opponent,session:crypto.randomUUID()});setSelected(null);setPromotion(null);onSound('start')}
 function edit(){if(chess)setPieces(game.board.map(p=>({...p})));setTurn(game.turn);setChess(null);setSelected(null);setPromotion(null)}
 const status=!chess?'اختار قطعة واضغط على المربع لوضعها. اختار المسح لإزالة قطعة.':game.result==='draw'?'تعادل':game.result?game.result==='white-win'?'الأبيض كسب':'الأسود كسب':thinking?'الكمبيوتر بيفكر…':game.turn==='w'?'دور الأبيض':'دور الأسود';
 return <section className="platform-panel custom-panel"><div className="panel-heading"><h1>{t('Custom · تشكيلة خاصة')}</h1><button className="ghost-btn" onClick={onExit}>{t('خروج ومسح الجلسة')}</button></div><p className="panel-lede">{t('جلسة مؤقتة بدون ريتنج أو سجل مباريات. بتتمسح لما تخرج من القسم أو تقفل الصفحة.')}</p><div className="custom-layout"><div className="temple"><div className="practice-player"><span>{t(chess?'لعب من التشكيلة':'محرر الرقعة')}</span><span>{t('بدون وقت')}</span></div><div className="board-viewport"><Board game={game} color={chess?game.turn:null} selected={selected} onSquare={pick} onSelect={setSelected} onDrop={play} flipped={flipped} locked={thinking||!!chess&&!!game.result} coordinates={preferences.coordinates} hints={!!chess&&preferences.hints} onPieceTouch={()=>chess&&onSound('select')} onInvalidMove={()=>onSound('invalid')}/></div></div><div className="custom-tools"><p role="status" aria-live="polite">{t(status)}</p>{!chess?<><div className="custom-palette" role="group" aria-label={t('اختار قطعة')}>{(['w','b'] as const).map(color=><div className="custom-piece-row" key={color}>{['k','q','r','b','n','p'].map(type=><button key={type} type="button" aria-label={t(labels[type])+' '+t(colorName(color))} aria-pressed={brush?.type===type&&brush.color===color} onClick={()=>setBrush({type,color})}><Piece type={type} color={color}/></button>)}</div>)}</div><button className="ghost-btn" aria-pressed={!brush} onClick={()=>setBrush(null)}>{t('مسح قطعة')}</button><div className="side-buttons"><button className="ghost-btn" onClick={()=>setPieces([])}>{t('فضّي الرقعة')}</button><button className="ghost-btn" onClick={()=>{setPieces(initialCustomPieces());setTurn('w')}}>{t('وضع البداية')}</button></div><fieldset><legend>{t('مين يبدأ؟')}</legend><div className="side-buttons">{(['w','b'] as const).map(c=><button className="ghost-btn" aria-pressed={turn===c} key={c} onClick={()=>setTurn(c)}>{t(colorName(c))}</button>)}</div></fieldset><label>{t('طريقة اللعب')}<select value={opponent} onChange={e=>setOpponent(e.target.value as typeof opponent)}><option value="local">{t('العب بالنحيتين')}</option><option value="computer">{t('ضد الكمبيوتر')}</option></select></label>{opponent==='computer'&&<><label>{t('لونك')}<select value={human} onChange={e=>setHuman(e.target.value as Color)}><option value="w">{t('الأبيض')}</option><option value="b">{t('الأسود')}</option></select></label><label>{t('المستوى')}<select value={depth} onChange={e=>setDepth(Number(e.target.value))}><option value={1}>{t('مبتدئ')}</option><option value={2}>{t('متوسط')}</option><option value={3}>{t('أصعب')}</option></select></label></>}{error&&<p className="custom-validation" role="status">{t(error)}</p>}<button className="gold-btn" disabled={!!error} onClick={start}>{t('ابدأ من التشكيلة')}</button></>:<>{engineError&&<p role="alert">{t('تعذر تشغيل المحرك. جرّب تغيير المستوى.')}</p>}<button className="ghost-btn" onClick={()=>{if(!chess)return;const next=clone(chess);next.undo();if(opponent==='computer'&&next.turn()!==human)next.undo();setChess(next);setSelected(null);setPromotion(null)}} disabled={!game.history.length}>{t('تراجع عن النقلة')}</button><button className="gold-btn" onClick={edit}>{t('عدّل التشكيلة')}</button><button className="ghost-btn" onClick={start}>{t('ابدأ من نفس التشكيلة')}</button><div className="training-moves" dir="ltr">{game.history.map((m,i)=><span key={i}>{m} </span>)}</div></>}<button className="ghost-btn" onClick={()=>setFlipped(v=>!v)}>{t('اقلب الرقعة')}</button></div></div>{promotion&&<DialogFrame title={t('ترقية البيدق')} onCancel={()=>setPromotion(null)}><div className="promotion">{['q','r','b','n'].map(p=><button key={p} aria-label={t(labels[p])} onClick={()=>play(promotion.from,promotion.to,p)}><Piece type={p} color={game.turn}/></button>)}</div></DialogFrame>}</section>
}
function clone(chess:Chess){const next=new Chess();next.loadPgn(chess.pgn());return next}
