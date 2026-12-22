import {Chess,type Move} from 'chess.js';
import type {MoveReview,PositionReview} from './game-review';

export function reviewLine(fen:string,uciMoves:readonly string[]){
 const chess=new Chess(fen);
 const line:Move[]=[];
 for(const uci of uciMoves){
  try{
   line.push(chess.move({from:uci.slice(0,2),to:uci.slice(2,4),promotion:uci[4]}));
  }catch{
   break;
  }
 }
 return line;
}

export function reviewScoreText(position:PositionReview){
 if(position.mate!==null){
  const sign=position.mate===0?Math.sign(position.score):Math.sign(position.mate);
  return (sign<0?'−':'+')+'M'+Math.abs(position.mate);
 }
 return (position.score>=0?'+':'')+(position.score/100).toFixed(2);
}

export function reviewMoveExplanation(move:Move,review:MoveReview,reply?:Move){
 const playedMate=move.san.endsWith('#');
 if(playedMate)return {message:'النقلة أنهت المباراة بكش مات.'};
 if(review.grade==='book')return {message:'النقلة جزء من افتتاح معروف.'};

 const sign=move.color==='w'?1:-1;
 const hadMate=(review.before.mate??0)*sign>0;
 const keptMate=(review.after.mate??0)*sign>0;
 const facedMate=(review.before.mate??0)*sign<0;
 const allowsMate=(review.after.mate??0)*sign<0;
 if(allowsMate&&!facedMate){
  return reply?.san.endsWith('#')
   ?{message:'النقلة سمحت للخصم بكش مات فورًا: {move}.',san:reply.san}
   :{message:'بعد النقلة، المحرك وجد كش مات إجباري للخصم.'};
 }
 if(hadMate&&!keptMate)return {message:'كان فيه خط بيؤدي لكش مات إجباري قبل النقلة.'};
 if(keptMate)return {message:'بعد النقلة، المحرك وجد خط بيؤدي لكش مات إجباري لصالحك.'};

 if(review.forcedFork&&reply?.san.endsWith('+'))return {
  message:review.forcedFork==='r'?'بعد {move} فيه شوكة بين الملك والطابية. كل رد على الكش بيسمح بأخذ الطابية.':'بعد {move} فيه شوكة بين الملك والوزير. كل رد على الكش بيسمح بأخذ الوزير.',
  san:reply.san
 };
 if(review.grade==='miss')return {message:'النقلة فوّتت فرصة لتحسين موقفك أو إنقاذه.'};
 if(review.grade==='blunder'||review.grade==='mistake'||review.grade==='inaccuracy'){
  if(reply?.captured)return {message:'في خط المحرك، الخصم يقدر يرد بالأخذ {move}.',san:reply.san};
  if(reply)return {message:'التقييم نزل، والمحرك يقترح للخصم الرد {move}.',san:reply.san};
  return {message:'تقييم وضعك نزل بعد النقلة.'};
 }
 if(review.grade==='brilliant')return {message:'النقلة عرضت قطعة للتضحية وحافظت على قوة وضعك حسب المحرك.'};
 if(review.grade==='great')return {message:'النقلة حافظت على وضع أقوى بوضوح من أفضل بديل لاقاه المحرك.'};
 if(move.promotion)return {message:'النقلة رقّت بيدق.'};
 if(move.isKingsideCastle()||move.isQueensideCastle())return {message:'النقلة حرّكت الملك والقلعة بالتبييت.'};
 if(move.captured)return {message:'النقلة أخذت قطعة من الخصم.'};
 if(move.san.endsWith('+'))return {message:'النقلة أجبرت الخصم يتعامل مع الكش.'};
 if(review.grade==='best')return {message:'المحرك فضّل النقلة دي في الوضع ده.'};
 return {message:'النقلة حافظت على تقييم قريب من أفضل اختيار للمحرك.'};
}
