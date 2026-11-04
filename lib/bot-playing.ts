import type {Chess,Move} from 'chess.js';
import {search} from './chess-engine';

export type PlayingStyle='attacking'|'positional'|'solid'|'creative';
export function seedNumber(value:string){let hash=2166136261;for(const ch of value)hash=Math.imul(hash^ch.charCodeAt(0),16777619);return hash>>>0}
function randomSource(seed:number){return ()=>{seed=(seed+0x6d2b79f5)|0;let n=Math.imul(seed^(seed>>>15),1|seed);n^=n+Math.imul(n^(n>>>7),61|n);return ((n^(n>>>14))>>>0)/4294967296}}
export function playingProfile(strength:number,identity:string){
 const level=Number.isFinite(strength)?Math.max(400,Math.min(3000,strength)):1000;
 const tier=level<800?0:level<1100?1:level<1400?2:level<1700?3:level<2000?4:5;
 return {tier,style:(['attacking','positional','solid','creative'] as const)[seedNumber(identity)%4],
  depth:[2,3,3,4,5,6][tier],budget:[35,60,90,140,200,280][tier],maxNodes:[1000,1800,2600,4000,6000,8500][tier],
  mistakeRate:[.18,.12,.06,.025,.008,0][tier],tolerance:[110,85,55,32,16,0][tier],
  openingPlies:[2,4,6,8,10,12][tier]};
}

// All lines are checked for legality in the regression test. A book move is
// used only while the actual game still matches the line and the move is legal.
export const openingRepertoire:{style:PlayingStyle;line:string[]}[]=[
 ['attacking','e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4'],
 ['solid','e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7'],
 ['attacking','e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6'],
 ['positional','e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5'],
 ['solid','e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7'],
 ['creative','e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6'],
 ['attacking','e4 e5 f4 exf4 Nf3 g5 Bc4 Bg7'],
 ['creative','e4 Nf6 e5 Nd5 d4 d6 Nf3 Bg4'],
 ['positional','d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O'],
 ['solid','d4 d5 c4 c6 Nf3 Nf6 Nc3 e6'],
 ['attacking','d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O'],
 ['positional','d4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5'],
 ['creative','d4 f5 c4 Nf6 Nc3 e6 Nf3 Be7'],
 ['positional','c4 e5 Nc3 Nf6 g3 d5 cxd5 Nxd5 Bg2'],
 ['solid','c4 c5 Nf3 Nf6 Nc3 Nc6 g3 g6'],
 ['positional','Nf3 d5 g3 Nf6 Bg2 e6 O-O Be7'],
 ['creative','b3 d5 Bb2 Nf6 e3 e6 Nf3 Be7'],
 ['solid','g3 d5 Bg2 e5 d3 Nf6 Nf3 Nc6'],
].map(([style,line])=>({style:style as PlayingStyle,line:line.split(' ')}));
function weighted<T>(items:{value:T;weight:number}[],random:()=>number):T{
 let threshold=random()*items.reduce((sum,item)=>sum+item.weight,0);
 for(const item of items){threshold-=item.weight;if(threshold<=0)return item.value}
 return items[items.length-1].value;
}
export function openingMove(c:Chess,history:string[],identity:string,strength:number,gameKey:string):string|null{
 const profile=playingProfile(strength,identity);if(history.length>=profile.openingPlies||c.inCheck())return null;
 const legal=new Set(c.moves()),candidates=new Map<string,number>();
 for(const entry of openingRepertoire){if(entry.line.length<=history.length||!history.every((san,i)=>san===entry.line[i]))continue;
  const san=entry.line[history.length];if(legal.has(san))candidates.set(san,(candidates.get(san)||0)+(entry.style===profile.style?4:1));
 }
 if(!candidates.size)return null;
 return weighted([...candidates].map(([value,weight])=>({value,weight})),randomSource(seedNumber(identity+':'+gameKey+':book:'+history.join(' '))));
}
function styleWeight(move:Move|undefined,style:PlayingStyle){
 if(!move)return 1;
 if(style==='attacking')return move.captured||move.san.includes('+')?2.5:1;
 if(style==='positional')return ['d4','e4','d5','e5','c4','c5'].includes(move.to)||move.piece==='n'?2:1;
 if(style==='solid')return move.isKingsideCastle()||move.isQueensideCastle()?3:move.piece==='k'&&!move.captured?0.6:1;
 return ['b','g'].includes(move.to[0])?1.8:1;
}
export function chooseComputerMove(c:Chess,history:string[],identity:string,strength:number,gameKey:string):string|null{
 const moves=c.moves({verbose:true});if(!moves.length)return null;
 const book=openingMove(c,history,identity,strength,gameKey);if(book)return book;
 const profile=playingProfile(strength,identity),random=randomSource(seedNumber(identity+':'+gameKey+':'+c.fen()));
 const strong=strength>=1600;
 const matingEndgame=strong&&c.board().flat().filter(Boolean).length===3;
 const tolerance=matingEndgame?0:strong?Math.min(profile.tolerance,12):profile.tolerance;
 const analysis=search(c,profile.depth,profile.budget,{
  minimumDepth:2,candidateMargin:tolerance+1,maxNodes:strong?profile.maxNodes*2:profile.maxNodes,tacticalDepth:strong?3:0,
 }),sign=c.turn()==='w'?1:-1;
 const ranked=analysis.candidates.map(candidate=>({...candidate,loss:Math.max(0,sign*(analysis.score-candidate.score))}));
 if(!ranked.length)return analysis.move;
 if(Math.abs(analysis.score)>=90000||tolerance===0)return analysis.move;
 const mistake=random()<profile.mistakeRate;
 const pool=mistake?ranked.filter(m=>m.loss>=tolerance/2&&m.loss<=tolerance):[];
 const choices=pool.length?pool:ranked.filter(m=>m.loss<=tolerance);
 return weighted(choices.map(candidate=>({value:candidate.move,weight:styleWeight(moves.find(m=>m.san===candidate.move),profile.style)/(1+candidate.loss/Math.max(12,tolerance))})),random);
}
