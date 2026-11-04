'use client';
import {PlayerRating,type PlayerRatingValue} from './player-rating';
import {BotBadge} from './bot-badge';
import type {MatchSearch} from '../lib/match-search';
import {useState} from 'react';
import {DialogFrame} from './action-dialog';
import {useI18n} from './i18n';
import {Piece} from './chess-pieces';
import {colorName,type Game,type Seat,type Color} from './chess-types';
export function MatchResult({game,seat,ratings,detail,busy,error,signedIn,onAction,onOpen,onGuestMatch,onClose,search:matchSearch}:{ratings?:Partial<Record<Color,PlayerRatingValue>>;search:MatchSearch;game:Game;seat:Seat;detail:string;busy:boolean;error:string;signedIn:boolean;onAction:(action:string)=>Promise<void>;onOpen:(id:string)=>void;onGuestMatch:()=>Promise<void>;onClose:()=>void}){
 const {t}=useI18n(),[localBusy,setSearchBusy]=useState(false),[localError,setSearchError]=useState('');
 const waiting=matchSearch.waiting,searchBusy=localBusy||matchSearch.busy,searchError=localError||matchSearch.error;
 const winner=game.result?.startsWith('white-win')?'w':game.result?.startsWith('black-win')?'b':null;
 const ownRequest=game.rematch.includes(seat.color),incoming=game.rematch.some(c=>c!==seat.color);
 async function cancel(){setSearchError('');await matchSearch.cancel()}
 async function search(){if(busy||searchBusy||waiting)return;setSearchBusy(true);setSearchError('');try{if(game.rematch.length)await onCancelRematch();if(signedIn)await matchSearch.start((game.clock?.initialMs||0)/1000,(game.clock?.incrementMs||0)/1000);else await onGuestMatch()}catch(e){setSearchError((e as Error).message)}finally{setSearchBusy(false)}}
 async function onCancelRematch(){const r=await fetch('/api/game',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:ownRequest?'cancel-rematch':'decline-rematch',room:game.id,token:seat.token,version:game.version,presence:true})});if(!r.ok){const d=await r.json() as {error?:string};throw Error(d.error||t('تعذر الاتصال'))}}
 const disabled=busy||searchBusy||waiting;
 if(matchSearch.offer)return null;
 return <DialogFrame title={t('نتيجة المباراة')} description={detail} onCancel={()=>{if(!busy&&!searchBusy)onClose()}}>
 <div className="match-result-summary">{game.result==='cancelled'?<strong>{t('المباراة اتلغت بدون تغيير النقط')}</strong>:winner?<><span className={'result-color '+winner}><Piece type="k" color={winner}/></span><strong>{game.names[winner]}</strong><span>{t('الفائز')} · {t(colorName(winner))}</span></>:<><strong>{t('انتهت المباراة بالتعادل')}</strong><span>{game.names.w} · {game.names.b}</span></>}</div>
 {game.clock&&game.clock.initialMs>0&&game.clock.initialMs<86400000&&<div className="result-ratings">{(['w','b'] as const).map(c=><div key={c}><span>{game.names[c]} <BotBadge computer={game.computers?.[c]}/></span>{ratings?.[c]?<PlayerRating value={ratings[c]!} finished/>:game.rated?<span role="status">{t('جاري تحديث التقييم')}</span>:<span>{t('غير مصنّفة · بدون تغيير تقييم')}</span>}</div>)}</div>}
 {game.seriesScore&&<p className='match-series-score' dir='ltr'><bdi>{game.names.w}</bdi><strong>{game.seriesScore.w} – {game.seriesScore.b}</strong><bdi>{game.names.b}</bdi></p>}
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
