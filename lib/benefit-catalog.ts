import {boardThemes} from './preferences';
import {reviewThemes,type ReviewThemeId} from './review-appearance';

export const pieceSets=[{id:'classic',label:'قطع كلاسيكية'},{id:'glacier',label:'الجليد القطبي'},{id:'kyoto',label:'كيوتو'},{id:'regent',label:'التاج الملكي'},{id:'sculpted',label:'مجسّمات فرعونية 3D'},{id:'engraved',label:'نقوش كلاسيكية'},{id:'egyptian',label:'ملوك مصر'},{id:'ramesside',label:'رمسيس ونفرتاري'},{id:'amarna',label:'عصر إخناتون'},{id:'theban',label:'ملوك طيبة'},{id:'ottoman',label:'السراي العثماني'}] as const;
export type SetId=typeof pieceSets[number]['id'];
export type Tier={id:string;name:string;daily:number};
export type AccessRule={mode:'all'|'members'|'disabled';tiers:string[];visitors?:boolean};
export type SetRule=Omit<AccessRule,'mode'>&{mode:AccessRule['mode']|'reward'};
export const allowsAudience=(rule:SetRule,tier:string|null)=>rule.mode==='all'
 ||rule.mode==='members'&&(tier===null?rule.visitors===true:rule.tiers.includes(tier));
const boardAccess=Object.fromEntries<AccessRule>(reviewThemes.map(theme=>[theme.id,{mode:'all',tiers:[]}])) as Record<ReviewThemeId,AccessRule>;
export type BenefitPolicy={tiers:Tier[];sets:Record<SetId,SetRule>;boards:Record<ReviewThemeId,AccessRule>;appearance:{visitor:SetId|null;signup:SetId|null}};
export const defaultPolicy:BenefitPolicy={tiers:[{id:'free',name:'مجاني',daily:3},{id:'silver',name:'فضي',daily:10},{id:'gold',name:'ذهبي',daily:30}],sets:Object.fromEntries(pieceSets.map(s=>[s.id,{mode:['ramesside','amarna','theban'].includes(s.id)?'reward':'all',tiers:[]}])) as unknown as BenefitPolicy['sets'],boards:boardAccess,appearance:{visitor:null,signup:null}};
export const isSet=(v:unknown):v is SetId=>pieceSets.some(s=>s.id===v);
export const canonicalSet=(id:string)=>({gold:'ramesside',lapis:'amarna',bronze:'theban'} as Record<string,string>)[id]||id;
export const baseStyle=(id:string)=>isSet(canonicalSet(id))?canonicalSet(id) as SetId:'egyptian';
export function migratePolicy(v:BenefitPolicy):BenefitPolicy{const old=v.sets as Record<string,SetRule>;return {...v,boards:v.boards??boardAccess,appearance:v.appearance??defaultPolicy.appearance,sets:Object.fromEntries(pieceSets.map(s=>[s.id,old[s.id]||old[({ramesside:'gold',amarna:'lapis',theban:'bronze'} as Record<string,string>)[s.id]]||defaultPolicy.sets[s.id]])) as BenefitPolicy['sets']}}
export function validatePolicy(v:BenefitPolicy):BenefitPolicy{
 if(!v||!Array.isArray(v.tiers)||v.tiers.length<1||v.tiers.length>12||!v.tiers.some(t=>t.id==='free')||new Set(v.tiers.map(t=>t.id)).size!==v.tiers.length)throw Error('Invalid membership plans');
 const tiers=v.tiers.map(t=>{if(!/^[a-z][a-z0-9_-]{0,23}$/.test(t.id)||typeof t.name!=='string'||!t.name.trim()||t.name.length>60||!Number.isInteger(t.daily)||t.daily<0||t.daily>100000)throw Error('Invalid plan or daily limit');return {id:t.id,name:t.name.trim(),daily:t.daily}});
 const rule=(r:SetRule|undefined,modes:readonly string[],error:string)=>{
  if(!r||!modes.includes(r.mode)||!Array.isArray(r.tiers)||r.tiers.some(t=>!tiers.some(p=>p.id===t))||
   r.visitors!==undefined&&typeof r.visitors!=='boolean')throw Error(error);
  return {mode:r.mode,tiers:[...new Set(r.tiers)],...(r.mode==='members'&&r.visitors?{visitors:true}:{})};
 };
 const sets=Object.fromEntries(pieceSets.map(s=>[s.id,rule(v.sets?.[s.id],['all','members','reward','disabled'],'Invalid piece access')])) as BenefitPolicy['sets'];
 const boards=Object.fromEntries(reviewThemes.map(b=>[b.id,rule(v.boards?.[b.id]??boardAccess[b.id],['all','members','disabled'],'إتاحة الرقعة غير صالحة')])) as BenefitPolicy['boards'];
 const appearance=v.appearance??defaultPolicy.appearance;
 if(appearance.visitor!==null&&(!isSet(appearance.visitor)||!allowsAudience(sets[appearance.visitor],null)))throw Error('اختار طقم افتراضي متاح للزوار');
 if(appearance.signup!==null&&(!isSet(appearance.signup)||!allowsAudience(sets[appearance.signup],'free')))throw Error('اختار طقم افتراضي متاح للحسابات المجانية');
 // Every audience needs playable fallback options after access changes.
 for(const audience of [null,...tiers.map(t=>t.id)]){
  if(!Object.values(sets).some(rule=>allowsAudience(rule,audience)))throw Error('خلي طقم واحد على الأقل متاح لكل نوع عضوية وللزوار');
  if(!boardThemes.some(theme=>allowsAudience(boards[theme.id],audience)))throw Error('خلي رقعة واحدة على الأقل متاحة لكل نوع عضوية وللزوار');
 }
 return {tiers,sets,boards,appearance:{visitor:appearance.visitor,signup:appearance.signup}};
}
export type BenefitGrant={id:string;kind:'pieces'|'analysis'|'badge'|'title';set_id:string;amount:number;expires:number;reason:string;revoked:number;used?:number};
export type BenefitView={policy:BenefitPolicy;tier:Tier;membership:{tier:string;expires:number}|null;grants:BenefitGrant[];available:SetId[];availableBoards:ReviewThemeId[];defaultSet:SetId|null;activeSet:string;bonus:number};
