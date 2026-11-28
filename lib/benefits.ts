import {titleCatalog,tournamentTitle} from './title-catalog';
import {rewardEmblem} from './winner-emblems';
import type {Database} from './community';
import {defaultPolicy,validatePolicy,migratePolicy,canonicalSet,isSet,pieceSets,allowsAudience,type BenefitPolicy,type BenefitGrant,type BenefitView} from './benefit-catalog';
import {reviewThemes} from './review-appearance';
import {tournamentRewards} from './rewards';
import type {Tournament} from './tournament-engine';
export type SignupAnalysisOffer={enabled:boolean;daily:number;startsOn:string;endsOn:string|null};
const defaultSignupOffer:SignupAnalysisOffer={enabled:true,daily:10,startsOn:'2026-11-16',endsOn:null};
export const signupOfferKey='signup_analysis_offer';

export function validateSignupAnalysisOffer(input:SignupAnalysisOffer):SignupAnalysisOffer{
 const validDay=(day:string)=>/^\d{4}-\d{2}-\d{2}$/.test(day)
  &&Number.isFinite(Date.parse(day))&&new Date(day).toISOString().startsWith(day+'T');
 if(!input||typeof input.enabled!=='boolean'||!Number.isInteger(input.daily)||input.daily<1||input.daily>100000
  ||typeof input.startsOn!=='string'||!validDay(input.startsOn)
  ||input.endsOn!==null&&(typeof input.endsOn!=='string'||!validDay(input.endsOn)||input.endsOn<input.startsOn)){
  throw Error('راجع عدد تحليلات العرض وتواريخ البداية والنهاية.');
 }
 return {enabled:input.enabled,daily:input.daily,startsOn:input.startsOn,endsOn:input.endsOn};
}

const brusselsDay=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Brussels',year:'numeric',month:'2-digit',day:'2-digit'});
function offerActive(offer:SignupAnalysisOffer,day:string){
 return offer.enabled&&offer.startsOn<=day&&(!offer.endsOn||day<=offer.endsOn);
}
export async function signupAnalysisOffer(db:Database):Promise<SignupAnalysisOffer>{
 const row=await db.prepare('SELECT value FROM platform_settings WHERE key=?').bind(signupOfferKey).first<{value:string}>();
 return row?validateSignupAnalysisOffer(JSON.parse(row.value)):structuredClone(defaultSignupOffer);
}
export async function publicSignupDaily(db:Database,now=Date.now()){
 const offer=await signupAnalysisOffer(db);
 if(!offerActive(offer,brusselsDay.format(now)))return null;
 const plan=await benefitPolicy(db);
 return Math.max(offer.daily,plan.tiers.find(t=>t.id==='free')!.daily);
}
export const signupPieceHistoryPrefix='signup_piece_default:';
export const reviewLeaseMs=15*60000;
export async function benefitPolicy(db:Database):Promise<BenefitPolicy>{const row=await db.prepare("SELECT value FROM platform_settings WHERE key='benefit_policy'").first<{value:string}>();return row?validatePolicy(migratePolicy(JSON.parse(row.value))):structuredClone(defaultPolicy)}
export async function benefits(db:Database,uid:string|null,now=Date.now()):Promise<BenefitView>{
 const catalog=await titleCatalog(db),policy=await benefitPolicy(db),membership=uid?await db.prepare('SELECT tier,expires FROM player_memberships WHERE user_id=?').bind(uid).first<{tier:string;expires:number}>():null;
 const tier=policy.tiers.find(t=>t.id===(membership&&(!membership.expires||membership.expires>now)?membership.tier:'free'))||policy.tiers.find(t=>t.id==='free')!;
 const profile=uid?await db.prepare('SELECT created FROM player_profiles WHERE user_id=?').bind(uid).first<{created:number}>():null;
 let effectiveTier=tier;
 if(uid&&tier.id==='free'){
  const offer=await signupAnalysisOffer(db);
  if(offer.daily>tier.daily&&offerActive(offer,brusselsDay.format(now))){
   if(profile&&profile.created<=now&&brusselsDay.format(profile.created)>=offer.startsOn){
    effectiveTier={...tier,daily:offer.daily};
   }
  }
 }
 const grants:BenefitGrant[]=uid?(await db.prepare('SELECT id,kind,set_id,amount,expires,reason,revoked FROM benefit_grants WHERE user_id=? ORDER BY created DESC').bind(uid).all<BenefitGrant>()).results:[];
 if(uid){const rows=await db.prepare("SELECT state FROM tournaments WHERE json_extract(state,'$.status')='finished' AND EXISTS(SELECT 1 FROM json_each(state,'$.entries') e WHERE json_extract(e.value,'$.uid')=?)").bind(uid).all<{state:string}>();for(const row of rows.results)for(const reward of tournamentRewards(JSON.parse(row.state) as Tournament).filter(r=>r.uid===uid)){
  const title=tournamentTitle(reward,catalog.items,now);if(title&&!grants.some(g=>g.id===reward.id+':title'))grants.push({id:reward.id+':title',kind:'title',set_id:title.titleId,amount:0,expires:title.expires,reason:reward.name,revoked:0});
  const emblem=rewardEmblem(reward,now);if(emblem&&!grants.some(g=>g.id===reward.id+':badge'))grants.push({id:reward.id+':badge',kind:'badge',set_id:emblem.style+':'+emblem.metal,amount:0,expires:emblem.expires,reason:reward.name,revoked:0});
  if(isSet(reward.skin)&&!grants.some(g=>g.id===reward.id+':pieces'))grants.push({id:reward.id+':pieces',kind:'pieces',set_id:reward.skin,amount:0,expires:reward.finished+(reward.skinDays??30)*86400000,reason:reward.name,revoked:0});
  if(reward.analysisCredits&&!grants.some(g=>g.id===reward.id+':analysis'))grants.push({id:reward.id+':analysis',kind:'analysis',set_id:'',amount:reward.analysisCredits,expires:0,reason:reward.name,revoked:0});
 }}
 const live=grants.filter(g=>!g.revoked&&(!g.expires||g.expires>now));
 let bonus=0;for(const g of grants.filter(g=>g.kind==='analysis')){const used=await db.prepare('SELECT COUNT(*) n FROM game_reviews WHERE user_id=? AND source=? AND (result IS NOT NULL OR created>?)').bind(uid,'grant:'+g.id,now-reviewLeaseMs).first<{n:number}>();g.used=used?.n||0;if(live.includes(g))bonus+=Math.max(0,g.amount-g.used)}
 const audience=uid?tier.id:null;
 const available=pieceSets.filter(s=>{const rule=policy.sets[s.id];return allowsAudience(rule,audience)||
  rule.mode!=='disabled'&&live.some(g=>g.kind==='pieces'&&canonicalSet(g.set_id)===s.id)}).map(s=>s.id);
 const availableBoards=reviewThemes.filter(b=>allowsAudience(policy.boards[b.id],audience)).map(b=>b.id);
 const selected=uid?await db.prepare('SELECT skin FROM player_rewards WHERE user_id=?').bind(uid).first<{skin:string}>():null;
 const activeSet=canonicalSet(selected?.skin||'');
 let defaultSet=policy.appearance.visitor;
 if(uid){
  const snapshot=profile&&await db.prepare("SELECT value FROM platform_settings WHERE key GLOB ? AND updated<=? ORDER BY updated DESC,rowid DESC LIMIT 1")
   .bind(signupPieceHistoryPrefix+'*',profile.created).first<{value:string}>();
  defaultSet=snapshot?JSON.parse(snapshot.value):null;
 }
 return {policy,tier:effectiveTier,membership,grants,available,availableBoards,defaultSet:defaultSet&&available.includes(defaultSet)?defaultSet:null,
  activeSet:isSet(activeSet)&&available.includes(activeSet)?activeSet:'',bonus};
}
