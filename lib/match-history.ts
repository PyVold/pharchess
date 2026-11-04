import {ratedScore} from './rating';
export type HistoryOutcome='win'|'loss'|'draw'|'active'|'cancelled'|'unknown';
export function historyOutcome(result:string|null,color?:'w'|'b'|null):HistoryOutcome{
 if(!result)return 'active';
 if(result==='cancelled')return 'cancelled';
 const score=ratedScore(result);
 if(score===null)return 'unknown';
 if(score===0.5)return 'draw';
 if(color!=='w'&&color!=='b')return 'unknown';
 return (color==='w'?score===1:score===0)?'win':'loss';
}
export function ratingDeltaLabel(delta:number){return delta>0?'+'+delta:delta<0?'−'+Math.abs(delta):'0'}
