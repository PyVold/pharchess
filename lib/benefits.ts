import {titleCatalog,tournamentTitle} from './title-catalog';
import {rewardEmblem} from './winner-emblems';
import type {Database} from './community';
import {defaultPolicy,validatePolicy,migratePolicy,canonicalSet,isSet,pieceSets,type BenefitPolicy,type BenefitGrant,type BenefitView} from './benefit-catalog';
import {tournamentRewards} from './rewards';
import type {Tournament} from './tournament-engine';
export const reviewLeaseMs=15*60000;
export async function benefitPolicy(db:Database):Promise<BenefitPolicy>{const row=await db.prepare("SELECT value FROM platform_settings WHERE key='benefit_policy'").first<{value:string}>();return row?validatePolicy(migratePolicy(JSON.parse(row.value))):structuredClone(defaultPolicy)}
export async function benefits(db:Database,uid:string|null,now=Date.now()):Promise<BenefitView>{
 const catalog=await titleCatalog(db),policy=await benefitPolicy(db),membership=uid?await db.prepare('SELECT tier,expires FROM player_memberships WHERE user_id=?').bind(uid).first<{tier:string;expires:number}>():null;
 const tier=policy.tiers.find(t=>t.id===(membership&&(!membership.expires||membership.expires>now)?membership.tier:'free'))||policy.tiers.find(t=>t.id==='free')!;
 const grants:BenefitGrant[]=uid?(await db.prepare('SELECT id,kind,set_id,amount,expires,reason,revoked FROM benefit_grants WHERE user_id=? ORDER BY created DESC').bind(uid).all<BenefitGrant>()).results:[];
 if(uid){const rows=await db.prepare("SELECT state FROM tournaments WHERE json_extract(state,'$.status')='finished' AND EXISTS(SELECT 1 FROM json_each(state,'$.entries') e WHERE json_extract(e.value,'$.uid')=?)").bind(uid).all<{state:string}>();for(const row of rows.results)for(const reward of tournamentRewards(JSON.parse(row.state) as Tournament).filter(r=>r.uid===uid)){
  const title=tournamentTitle(reward,catalog.items,now);if(title&&!grants.some(g=>g.id===reward.id+':title'))grants.push({id:reward.id+':title',kind:'title',set_id:title.titleId,amount:0,expires:title.expires,reason:reward.name,revoked:0});
  const emblem=rewardEmblem(reward,now);if(emblem&&!grants.some(g=>g.id===reward.id+':badge'))grants.push({id:reward.id+':badge',kind:'badge',set_id:emblem.style+':'+emblem.metal,amount:0,expires:emblem.expires,reason:reward.name,revoked:0});
  if(isSet(reward.skin)&&!grants.some(g=>g.id===reward.id+':pieces'))grants.push({id:reward.id+':pieces',kind:'pieces',set_id:reward.skin,amount:0,expires:reward.finished+(reward.skinDays??30)*86400000,reason:reward.name,revoked:0});
  if(reward.analysisCredits&&!grants.some(g=>g.id===reward.id+':analysis'))grants.push({id:reward.id+':analysis',kind:'analysis',set_id:'',amount:reward.analysisCredits,expires:0,reason:reward.name,revoked:0});
 }}
 const live=grants.filter(g=>!g.revoked&&(!g.expires||g.expires>now));
 let bonus=0;for(const g of grants.filter(g=>g.kind==='analysis')){const used=await db.prepare('SELECT COUNT(*) n FROM game_reviews WHERE user_id=? AND source=? AND (result IS NOT NULL OR created>?)').bind(uid,'grant:'+g.id,now-reviewLeaseMs).first<{n:number}>();g.used=used?.n||0;if(live.includes(g))bonus+=Math.max(0,g.amount-g.used)}
 const available=pieceSets.filter(s=>{const rule=policy.sets[s.id];return rule.mode==='all'||rule.mode!=='disabled'&&(rule.mode==='members'&&rule.tiers.includes(tier.id)||live.some(g=>g.kind==='pieces'&&canonicalSet(g.set_id)===s.id))}).map(s=>s.id);
 const selected=uid?await db.prepare('SELECT skin FROM player_rewards WHERE user_id=?').bind(uid).first<{skin:string}>():null;
 return {policy,tier,membership,grants,available,activeSet:selected?.skin&&available.includes(canonicalSet(selected.skin) as never)?canonicalSet(selected.skin):'',bonus};
}
