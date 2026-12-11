import {parseReviewGame} from './game-review';

export const importPgnByteLimit=512*1024;
const maxGames=50;
const completedResults=new Set(['1-0','0-1','1/2-1/2']);
const chessVariants=new Set(['standard','chess','classical','from position']);

function splitGames(source:string) {
 const games:string[]=[];
 let start=0,depth=0;
 // Skip comments, escape lines and complete tags before looking for main-line results.
 const tokens=/\{[^}]*\}|;[^\r\n]*|^%[^\r\n]*|\[[A-Za-z0-9_]+\s+"(?:\\.|[^"\\])*"\s*\]|[()]|(?<![^\s])(?:1\/2-1\/2|1-0|0-1|\*)(?=$|[\s;{\[])/gm;
 for (const token of source.matchAll(tokens)) {
  const value=token[0];
  if (value==='(') depth++;
  else if (value===')') depth=Math.max(0,depth-1);
  else if (!depth&&(completedResults.has(value)||value==='*')) {
   const end=token.index+value.length;
   games.push(source.slice(start,end).trim());
   if (games.length>maxGames) throw Error('الـPGN فيه أكتر من ٥٠ مباراة');
   start=end;
  }
 }
 const rest=source.slice(start).replace(/\{[^}]*\}|;[^\r\n]*|^%[^\r\n]*/gm,'').trim();
 if (rest) games.push(source.slice(start).trim());
 if (games.length>maxGames) throw Error('الـPGN فيه أكتر من ٥٠ مباراة');
 return games;
}

export function importPgnGames(input:string) {
 const source=input.replace(/^\uFEFF/,'').replace(/^%[^\r\n]*/gm,'');
 const games=splitGames(source);
 return games.map((pgn,index)=>{
  try {
   if (pgn.length>60000) return null;
   const parsed=parseReviewGame(pgn);
   const {Result,Variant,White,Black}=parsed.headers;
   if (!completedResults.has(Result)||Variant&&!chessVariants.has(Variant.trim().toLowerCase())) return null;
   return {pgn,white:White?.slice(0,80),black:Black?.slice(0,80),result:Result,moves:parsed.moves.length,index};
  } catch {return null;}
 });
}
