export const winnerEmblems=[{id:'tut',label:'تمثال توت عنخ آمون'},{id:'nefertiti',label:'تمثال نفرتيتي'},{id:'horus',label:'تمثال حورس'},{id:'anubis',label:'تمثال أنوبيس'},{id:'crown',label:'تاج الملوك'}] as const;
export const winnerMetals=[{id:'gold',label:'ذهبي'},{id:'silver',label:'فضي'},{id:'bronze',label:'برونزي'}] as const;
export type EmblemStyle=typeof winnerEmblems[number]['id'];
export type EmblemMetal=typeof winnerMetals[number]['id'];
export type WinnerEmblem={id:string;style:EmblemStyle;metal:EmblemMetal;expires:number;earnedAt:number;name:string};
export const emblemDays=30;
export const validEmblem=(v:unknown):v is EmblemStyle=>winnerEmblems.some(s=>s.id===v);
export const validMetal=(v:unknown):v is EmblemMetal=>winnerMetals.some(s=>s.id===v);
export const podiumMetal=(rank:number):EmblemMetal=>rank===1?'gold':rank===2?'silver':'bronze';
export function rewardEmblem(reward:{id:string;rank:number;name:string;finished:number;emblem?:string;emblemDays?:number},now=Date.now()):WinnerEmblem|null{
 const style=reward.emblem??'tut',days=reward.emblemDays??emblemDays;
 if(!validEmblem(style)||![1,2,3].includes(reward.rank)||!Number.isFinite(reward.finished)||reward.finished<=0||!Number.isInteger(days)||days<1||days>365)return null;
 const expires=reward.finished+days*86400000;return expires>now?{id:reward.id,style,metal:podiumMetal(reward.rank),expires,earnedAt:reward.finished,name:reward.name}:null;
}
