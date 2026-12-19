import {Chess} from 'chess.js';
import {course} from '../app/sprint/race';

export function verifySprint(seed:number,moves:unknown,elapsed:number){
 if(!Array.isArray(moves)||moves.length>62||!Number.isInteger(elapsed)||elapsed<0||elapsed>600)return null;
 const deck=course(seed);
 let errors=0,score=0;
 for(const [i,move] of moves.entries()){
  if(errors>=3||score>=60||typeof move!=='string'||!/^[a-h][1-8][a-h][1-8][qrnb]?$/.test(move))return null;
  try{
   const game=new Chess(deck[i]);
   game.move({from:move.slice(0,2),to:move.slice(2),promotion:move[4]||'q'});
   if(game.isCheckmate())score++;
   else errors++;
  }catch{return null}
 }
 return elapsed===600||errors===3||score===60?score:null;
}
export const recordSprint=`INSERT INTO sprint_results(race,player,user_id,score,finished) VALUES(?,?,?,?,?)
 ON CONFLICT(race,player) DO UPDATE SET score=excluded.score,finished=excluded.finished
 WHERE excluded.score>sprint_results.score`;
export const sprintRanking=`SELECT p.display_name name, CASE WHEN r.user_id IS NULL THEN substr(r.player,1,5) END guest,
 r.score,rank() OVER(ORDER BY r.score DESC) place,count(*) OVER() total
 FROM sprint_results r LEFT JOIN player_profiles p ON p.user_id=r.user_id
 WHERE race=? ORDER BY score DESC,finished,player LIMIT 50 OFFSET ?`;
