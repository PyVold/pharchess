'use client';
import {ratingDeltaLabel} from '../lib/match-history';
import {useI18n} from './i18n';
export type PlayerRatingValue={rating:number;games:number;change?:number|null;status?:'playing'|'pending'|'rated'|'unrated'};
export function PlayerRating({value,finished=false}:{value:PlayerRatingValue;finished?:boolean}){
 const {t}=useI18n(),change=finished?value.change:null;
 return <span className="player-rating" dir="ltr">{value.rating}{value.games<10?' ?':''}{finished&&(change!=null?<span className={'rating-change '+(change>0?'rating-up':change<0?'rating-down':'rating-neutral')} title={t(value.status==='unrated'?'غير مصنّفة · بدون تغيير تقييم':'نقطة تقييم')}>({ratingDeltaLabel(change)})</span>:<span className="rating-change rating-neutral" role="status" title={t('جاري تحديث التقييم')} aria-label={t('جاري تحديث التقييم')}>…</span>)}</span>;
}
