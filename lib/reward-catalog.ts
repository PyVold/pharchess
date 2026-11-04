import {validEmblem,type EmblemStyle,type WinnerEmblem} from './winner-emblems';
import type {TitleAward,RewardTitle} from './title-catalog';
import {isSet,canonicalSet} from './benefit-catalog';
export const rewardTitles=[{id:'pharaoh',label:'فرعون الرقعة'},{id:'guardian',label:'حارس التاج'},{id:'warrior',label:'محارب الأقصر'}] as const;
export const rewardSkins=[{id:'ramesside',label:'رمسيس ونفرتاري'},{id:'amarna',label:'عصر إخناتون'},{id:'theban',label:'ملوك طيبة'}] as const;
export type RewardRule={rank:number;title:string;skin:string;analysisCredits?:number;titleDays?:number;skinDays?:number;emblem?:EmblemStyle|'none';emblemDays?:number};
export const defaultRewards:RewardRule[]=[{rank:1,title:'pharaoh',skin:'ramesside',emblem:'tut',emblemDays:30},{rank:2,title:'guardian',skin:'amarna',emblem:'tut',emblemDays:30},{rank:3,title:'warrior',skin:'theban',emblem:'tut',emblemDays:30}];
export function validateRewards(value:unknown):RewardRule[]{
 if(value===undefined)return [];
 if(!Array.isArray(value)||value.length>3)throw Error('Invalid rewards');
 const ranks=new Set<number>();return value.map(v=>{if(!v||typeof v!=='object'||![1,2,3].includes(v.rank)||ranks.has(v.rank)||typeof v.title!=='string'||v.title!==''&&!/^[a-z][a-z0-9_-]{0,39}$/.test(v.title)||v.skin!==''&&!isSet(canonicalSet(v.skin)))throw Error('Invalid rewards');if(v.analysisCredits!==undefined&&(!Number.isInteger(v.analysisCredits)||v.analysisCredits<0||v.analysisCredits>100000))throw Error('Invalid analysis reward');if(v.emblem!==undefined&&v.emblem!=='none'&&!validEmblem(v.emblem)||v.emblemDays!==undefined&&(!Number.isInteger(v.emblemDays)||v.emblemDays<1||v.emblemDays>365))throw Error('Invalid winner emblem');if([v.titleDays,v.skinDays].some(days=>days!==undefined&&(!Number.isInteger(days)||days<1||days>3650)))throw Error('Invalid reward duration');ranks.add(v.rank);return {rank:v.rank,title:v.title,skin:canonicalSet(v.skin),...(v.titleDays!==undefined?{titleDays:v.titleDays}:{}),...(v.skinDays!==undefined?{skinDays:v.skinDays}:{}),...(v.emblem!==undefined?{emblem:v.emblem}:{}),...(v.emblemDays!==undefined?{emblemDays:v.emblemDays}:{}),...(v.analysisCredits?{analysisCredits:v.analysisCredits}:{})}}).sort((a,b)=>a.rank-b.rank);
}
export type EarnedReward={id:string;tournament:string;name:string;rank:number;title:string;skin:string;analysisCredits?:number;titleDays?:number;skinDays?:number;emblem?:EmblemStyle|'none';emblemDays?:number;finished:number};
export type RewardInventory={earned:EarnedReward[];activeTitle:string;activeSkin:string;badges?:WinnerEmblem[];activeBadge?:WinnerEmblem|null;badgeChoice?:string;titles?:TitleAward[];activeTitleAward?:TitleAward|null;titleChoice?:string;titleCatalog?:RewardTitle[]};
