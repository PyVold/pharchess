// Glicko-1: https://www.glicko.net/glicko/glicko.pdf
// PharChess parameters: RD 350 for new humans, floor 53 (~8 points for
// equally rated established opponents), uncertainty grows by 25 RD²/day.
// These are our calibration choices, not Chess.com's private parameters.
export const minRatingDeviation=53,maxRatingDeviation=350;
const q=Math.log(10)/400;
export type RatingState={rating:number;rd:number};
export function ratingState(row:{rating:number;games:number;rd?:number|null;last_rated_at?:number;user_id?:string},at:number):RatingState{
 const bot=!!row.user_id&&(row.user_id.startsWith('pharchess-bot:')||row.user_id.startsWith('b07b0000-0000-4000-8000-'));
 const inferred=bot?minRatingDeviation:1/Math.sqrt(1/maxRatingDeviation**2+Math.max(0,row.games)*q*q/4);
 const prior=Math.max(minRatingDeviation,Math.min(maxRatingDeviation,row.rd??inferred));
 const days=!bot&&row.last_rated_at?Math.max(0,at-row.last_rated_at)/86400000:0;
 return {rating:row.rating,rd:Math.min(maxRatingDeviation,Math.sqrt(prior*prior+25*days))};
}
export function glickoUpdate(player:RatingState,opponents:(RatingState&{score:number})[]):RatingState{
 if(!Number.isFinite(player.rating)||!Number.isFinite(player.rd)||player.rd<=0||opponents.some(p=>!Number.isFinite(p.rating)||!Number.isFinite(p.rd)||p.rd<=0||![0,0.5,1].includes(p.score)))throw Error('Invalid rating input');
 if(!opponents.length)return {...player};
 let information=0,performance=0;
 for(const opponent of opponents){
  const g=1/Math.sqrt(1+3*q*q*opponent.rd**2/Math.PI**2),expected=1/(1+10**(-g*(player.rating-opponent.rating)/400));
  information+=q*q*g*g*expected*(1-expected);performance+=g*(opponent.score-expected);
 }
 const variance=1/(1/player.rd**2+information);
 return {rating:player.rating+q*variance*performance,rd:Math.max(minRatingDeviation,Math.min(maxRatingDeviation,Math.sqrt(variance)))};
}
export function ratedScore(result:string|null):0|0.5|1|null{
 if(!result||result==='cancelled')return null;
 if(['white-win','white-win-time','white-win-resign','white-win-disconnect','white-win-no-show'].includes(result))return 1;
 if(['black-win','black-win-time','black-win-resign','black-win-disconnect','black-win-no-show'].includes(result))return 0;
 return ['agreement','stalemate','repetition','material','fifty','timeout-material'].includes(result)?0.5:null;
}
export type RatingCategory='bullet'|'blitz'|'rapid';
export function ratingCategory(clock?:{initialMs:number;incrementMs?:number}):RatingCategory|null{
 if(!clock||clock.initialMs<=0||clock.initialMs>=86400000)return null;
 const seconds=(clock.initialMs+40*(clock.incrementMs||0))/1000;
 return seconds<180?'bullet':seconds<600?'blitz':'rapid';
}
