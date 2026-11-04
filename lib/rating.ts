/** Elo update for a completed game between two distinct registered players. */
export function elo(white:number,black:number,score:0|0.5|1,k=32){
 if(!Number.isFinite(white)||!Number.isFinite(black)||!Number.isFinite(k)||k<=0||![0,0.5,1].includes(score))throw new Error('Invalid rating input');
 const expected=1/(1+10**((black-white)/400));
 const change=Math.round(k*(score-expected));
 return {white:white+change,black:black-change,change};
}
export function ratedScore(result:string|null):0|0.5|1|null{
 if(!result||result==='cancelled')return null;
 if(['white-win','white-win-time','white-win-resign','white-win-disconnect'].includes(result))return 1;
 if(['black-win','black-win-time','black-win-resign','black-win-disconnect'].includes(result))return 0;
 return ['agreement','stalemate','repetition','material','fifty','timeout-material'].includes(result)?0.5:null;
}
export type RatingCategory='bullet'|'blitz'|'rapid';
export function ratingCategory(clock?:{initialMs:number;incrementMs?:number}):RatingCategory|null{
 if(!clock||clock.initialMs<=0||clock.initialMs>=86400000)return null;
 const seconds=(clock.initialMs+40*(clock.incrementMs||0))/1000;
 return seconds<180?'bullet':seconds<600?'blitz':'rapid';
}
