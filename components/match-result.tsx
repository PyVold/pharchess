'use client';
import {PlayerRating,type PlayerRatingValue} from './player-rating';
import {BotBadge} from './bot-badge';
import type {MatchSearch} from '../lib/match-search';
import {useEffect,useState} from 'react';
import {DialogFrame} from './action-dialog';
import {useI18n} from './i18n';
import {ReviewEngine} from '../lib/stockfish-review';
import {Piece} from './chess-pieces';
import {RoyalAppearanceNudge} from './royal-appearance';
import {colorName,type Game,type Seat,type Color} from './chess-types';
export function MatchResult({game,seat,ratings,detail,busy,error,signedIn,onAction,onSignIn,onClose,reviewPgn,onReview,onRoyalAppearance,search:matchSearch}:{ratings?:Partial<Record<Color,PlayerRatingValue>>;search:MatchSearch;game:Game;seat:Seat;detail:string;busy:boolean;error:string;signedIn:boolean;onAction:(action:string)=>Promise<void>;onSignIn:()=>void;onClose:()=>void;reviewPgn:string;onReview:()=>void;onRoyalAppearance?:()=>void}){
 const {t}=useI18n(),[localBusy,setSearchBusy]=useState(false),[localError,setSearchError]=useState('');
 const [summary,setSummary]=useState<Partial<Record<Color,number>>|null>(null);
 const [summaryFailed,setSummaryFailed]=useState(false);
 useEffect(()=>{
  if(!reviewPgn)return;
  let active=true,engine:ReviewEngine|undefined;
  async function run(){
   try{
    engine=new ReviewEngine('quick');
    await engine.ready();
    const result=await engine.summarize(reviewPgn);
    if(active)setSummary(result);
   }catch{if(active)setSummaryFailed(true)}
   finally{engine?.terminate();engine=undefined}
  }
  void run();
  return()=>{active=false;engine?.terminate()};
 },[reviewPgn]);
 const waiting=matchSearch.waiting,searchBusy=localBusy||matchSearch.busy,searchError=localError||matchSearch.error;
 const winner=game.result?.startsWith('white-win')?'w':game.result?.startsWith('black-win')?'b':null;
 const ownRequest=game.rematch.includes(seat.color),incoming=game.rematch.some(c=>c!==seat.color);
 async function cancel(){setSearchError('');await matchSearch.cancel()}
 async function search(){if(busy||searchBusy||waiting)return;setSearchBusy(true);setSearchError('');try{if(game.rematch.length)await onCancelRematch();await matchSearch.start((game.clock?.initialMs||0)/1000,(game.clock?.incrementMs||0)/1000)}catch(e){setSearchError((e as Error).message)}finally{setSearchBusy(false)}}
 async function onCancelRematch(){const r=await fetch('/api/game',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:ownRequest?'cancel-rematch':'decline-rematch',room:game.id,token:seat.token,version:game.version,presence:true})});if(!r.ok){const d=await r.json() as {error?:string};throw Error(d.error||t('تعذر الاتصال'))}}
 const disabled=busy||searchBusy||waiting;
 if(matchSearch.offer)return null;
 return <DialogFrame title={t('نتيجة المباراة')} description={detail} onCancel={()=>{if(!busy&&!searchBusy)onClose()}}>
 <div className="match-result-summary">{game.result==='cancelled'?<strong>{t('المباراة اتلغت بدون تغيير النقط')}</strong>:winner?<><span className={'result-color '+winner}><Piece type="k" color={winner}/></span><strong>{game.names[winner]}</strong><span>{t('الفائز')} · {t(colorName(winner))}</span></>:<><strong>{t('انتهت المباراة بالتعادل')}</strong><span>{game.names.w} · {game.names.b}</span></>}</div>
 {onRoyalAppearance&&game.result!=='cancelled'&&game.history.length>0&&<RoyalAppearanceNudge onTry={onRoyalAppearance}/>}
 {game.clock&&game.clock.initialMs>0&&game.clock.initialMs<86400000&&<div className="result-ratings">{(['w','b'] as const).map(c=><div key={c}><span>{game.names[c]} <BotBadge computer={game.computers?.[c]}/></span>{ratings?.[c]?<PlayerRating value={ratings[c]!} finished/>:game.rated?<span role="status">{t('جاري تحديث التقييم')}</span>:<span>{t('غير مصنّفة · بدون تغيير تقييم')}</span>}</div>)}</div>}
 {game.seriesScore&&<p className='match-series-score' dir='ltr'><bdi>{game.names.w}</bdi><strong>{game.seriesScore.w} – {game.seriesScore.b}</strong><bdi>{game.names.b}</bdi></p>}
 {reviewPgn&&<div className="match-quick-review">
  <strong>{t('تحليل مبدئي')}</strong>
  <div role="status">{summary?<>
   <small>{t('دقة تقديرية من عينة نقلات')}</small>
   <div className="result-ratings">{(['w','b'] as const).map(color=><div key={color}>
    <span>{t(colorName(color))}</span><b dir="ltr">{summary[color]===undefined?'—':summary[color]+'%'}</b>
   </div>)}</div>
  </>:<small>{t(summaryFailed?'تعذر عرض التحليل المبدئي':'بنحسب التحليل المبدئي…')}</small>}</div>
  <button className="ghost-btn wide" onClick={onReview}>{t('راجع وحلّل المباراة')}</button>
 </div>}
 {!signedIn&&<button className="ghost-btn" onClick={onSignIn}>{t('سجّل عشان تلعب مباريات مصنفة وتحلل لعبك')}</button>}
 <p className="result-time">{t('وقت كل لاعب')}: <span dir="ltr">{game.clock?`${game.clock.initialMs/60000} + ${(game.clock.incrementMs||0)/1000}`:t('بدون وقت')}</span></p>
 {game.tournamentId?<button className="gold-btn wide" onClick={onClose}>{t('رجوع للرقعة')}</button>:<div className="result-actions">
 {waiting?<><p role="status">{t('بندور على منافس…')}</p><button className="ghost-btn" disabled={searchBusy} onClick={()=>void cancel()}>{t('إلغاء البحث')}</button></>:<>
 {ownRequest?<><p role="status">{t('طلب الجولة الجديدة اتبعت. مستني موافقة خصمك.')}</p><button className="ghost-btn" disabled={disabled} onClick={()=>onAction('cancel-rematch')}>{t('إلغاء الطلب')}</button></>:<button className="gold-btn" disabled={disabled} onClick={()=>onAction('rematch')}>{t(incoming?'وافق على جولة تانية':'ريماتش')}</button>}
 {incoming&&!ownRequest&&<button className="ghost-btn" disabled={disabled} onClick={()=>onAction('decline-rematch')}>{t('مش دلوقتي')}</button>}
 <button className="ghost-btn" disabled={disabled} onClick={()=>void search()}>{t('ابحث عن ماتش بنفس المواصفات')}</button></>}
 <button className="text-action" disabled={busy||searchBusy} onClick={onClose}>{t('رجوع للرقعة')}</button></div>}
 {(error||searchError)&&<p role="alert" className="error">{t(searchError||error)}</p>}
 </DialogFrame>
}
