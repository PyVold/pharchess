import {titleCatalog,tournamentTitle,type TitleAward} from './title-catalog';
import {canonicalSet} from './benefit-catalog';
import {rewardEmblem,validEmblem,validMetal,type WinnerEmblem} from './winner-emblems';
import type {Database} from './community';
import {standings,teamStandings,type Tournament} from './tournament-engine';
import type {EarnedReward,RewardInventory} from './reward-catalog';
export function tournamentRewards(t:Tournament):Array<EarnedReward&{uid:string}>{
 if(t.status!=='finished'||!t.rewards?.length)return [];
 const teams=t.mode==='teams'?teamStandings(t):[];
 return standings(t).flatMap(s=>{if(s.played<1||t.entries.find(e=>e.uid===s.uid)?.status==='disqualified')return [];const rank=t.mode==='teams'?teams.find(e=>e.name===s.team)?.rank:s.rank,rule=t.rewards!.find(r=>r.rank===rank);return rule?[{...rule,skin:canonicalSet(rule.skin),id:t.id+':'+s.uid,tournament:t.id,name:t.title,finished:t.finishedAt,uid:s.uid}]:[]});
}
export async function inventory(db:Database,uid:string,publicOnly=false,now=Date.now()):Promise<RewardInventory>{
 const rows=await db.prepare("SELECT state FROM tournaments WHERE json_extract(state,'$.status')='finished' AND EXISTS(SELECT 1 FROM json_each(state,'$.entries') e WHERE json_extract(e.value,'$.uid')=?) ORDER BY created DESC").bind(uid).all<{state:string}>();
 const earned=rows.results.flatMap(row=>{const t:Tournament=JSON.parse(row.state);return publicOnly&&t.visibility!=='public'?[]:tournamentRewards(t).filter(r=>r.uid===uid).map(({uid:_,...r})=>({...r,id:r.tournament}))});
 const selected=await db.prepare('SELECT title,skin,badge FROM player_rewards WHERE user_id=?').bind(uid).first<{title:string;skin:string;badge:string}>();
 const grants=await db.prepare("SELECT id,kind,set_id,expires,created,revoked FROM benefit_grants WHERE user_id=? AND kind IN ('badge','title')").bind(uid).all<{id:string;kind:string;set_id:string;expires:number;created:number;revoked:number}>();
 const badges:WinnerEmblem[]=earned.flatMap(r=>{if(grants.results.some(g=>g.id===r.tournament+':'+uid+':badge'&&g.revoked))return [];const b=rewardEmblem(r,now);return b?[b]:[]});
 for(const g of grants.results){if(g.kind!=='badge'||g.revoked||g.expires<=now||g.id.includes(':'))continue;const [style,metal]=g.set_id.split(':');if(validEmblem(style)&&validMetal(metal))badges.push({id:'grant:'+g.id,style,metal,expires:g.expires,earnedAt:g.created,name:'هدية من الأدمن'})}
 badges.sort((a,b)=>b.earnedAt-a.earnedAt||a.id.localeCompare(b.id));const badgeChoice=selected?.badge||'auto';
 const activeBadge=badgeChoice==='hidden'?null:badgeChoice==='auto'?badges[0]||null:badges.find(b=>b.id===badgeChoice)||null;
 const catalog=await titleCatalog(db),titles:TitleAward[]=earned.flatMap(r=>{if(grants.results.some(g=>g.id===r.tournament+':'+uid+':title'&&g.revoked))return [];const title=tournamentTitle(r,catalog.items,now);return title?[title]:[]});
 for(const g of grants.results){if(g.kind!=='title'||g.revoked||g.expires<=now||g.id.includes(':'))continue;const def=catalog.items.find(t=>t.id===g.set_id&&!t.deleted);if(def)titles.push({id:'grant:'+g.id,titleId:def.id,label:def.label,labelEn:def.labelEn,labelFr:def.labelFr,expires:g.expires,earnedAt:g.created,source:'هدية من الأدمن'})}
 titles.sort((a,b)=>b.earnedAt-a.earnedAt||a.id.localeCompare(b.id));const titleChoice=selected?.title||'auto',activeTitleAward=titleChoice==='hidden'?null:titleChoice==='auto'?titles[0]||null:titles.find(t=>t.id===titleChoice)||null;
 return {earned,titles,activeTitleAward,titleChoice,titleCatalog:catalog.items,badges,activeBadge,badgeChoice,activeTitle:earned.some(e=>e.tournament===selected?.title)?selected!.title:'',activeSkin:earned.some(e=>e.skin===canonicalSet(selected?.skin||''))?canonicalSet(selected!.skin):''};
}
