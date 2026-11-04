export const pieceSets=[{id:'classic',label:'قطع كلاسيكية'},{id:'sculpted',label:'مجسّمات فرعونية 3D'},{id:'engraved',label:'نقوش كلاسيكية'},{id:'egyptian',label:'ملوك مصر'},{id:'ramesside',label:'رمسيس ونفرتاري'},{id:'amarna',label:'عصر إخناتون'},{id:'theban',label:'ملوك طيبة'}] as const;
export type SetId=typeof pieceSets[number]['id'];
export type Tier={id:string;name:string;daily:number};
export type SetRule={mode:'all'|'members'|'reward'|'disabled';tiers:string[]};
export type BenefitPolicy={tiers:Tier[];sets:Record<SetId,SetRule>};
export const defaultPolicy:BenefitPolicy={tiers:[{id:'free',name:'مجاني',daily:3},{id:'silver',name:'فضي',daily:10},{id:'gold',name:'ذهبي',daily:30}],sets:Object.fromEntries(pieceSets.map(s=>[s.id,{mode:['ramesside','amarna','theban'].includes(s.id)?'reward':'all',tiers:[]}])) as unknown as BenefitPolicy['sets']};
export const isSet=(v:unknown):v is SetId=>pieceSets.some(s=>s.id===v);
export const canonicalSet=(id:string)=>({gold:'ramesside',lapis:'amarna',bronze:'theban'} as Record<string,string>)[id]||id;
export const baseStyle=(id:string)=>isSet(canonicalSet(id))?canonicalSet(id) as SetId:'egyptian';
export function migratePolicy(v:BenefitPolicy):BenefitPolicy{const old=v.sets as Record<string,SetRule>;return {...v,sets:Object.fromEntries(pieceSets.map(s=>[s.id,old[s.id]||old[({ramesside:'gold',amarna:'lapis',theban:'bronze'} as Record<string,string>)[s.id]]||defaultPolicy.sets[s.id]])) as BenefitPolicy['sets']}}
export function validatePolicy(v:BenefitPolicy):BenefitPolicy{
 if(!v||!Array.isArray(v.tiers)||v.tiers.length<1||v.tiers.length>12||!v.tiers.some(t=>t.id==='free')||new Set(v.tiers.map(t=>t.id)).size!==v.tiers.length)throw Error('Invalid membership plans');
 const tiers=v.tiers.map(t=>{if(!/^[a-z][a-z0-9_-]{0,23}$/.test(t.id)||typeof t.name!=='string'||!t.name.trim()||t.name.length>60||!Number.isInteger(t.daily)||t.daily<0||t.daily>100000)throw Error('Invalid plan or daily limit');return {id:t.id,name:t.name.trim(),daily:t.daily}});
 const sets=Object.fromEntries(pieceSets.map(s=>{const r=v.sets?.[s.id];if(!r||!['all','members','reward','disabled'].includes(r.mode)||!Array.isArray(r.tiers)||r.tiers.some(t=>!tiers.some(p=>p.id===t)))throw Error('Invalid piece access');return [s.id,{mode:r.mode,tiers:[...new Set(r.tiers)]}]})) as BenefitPolicy['sets'];
 // A universally usable fallback is required when memberships or grants expire.
 if(!Object.values(sets).some(s=>s.mode==='all'))throw Error('Keep at least one piece set available to everyone');return {tiers,sets};
}
export type BenefitGrant={id:string;kind:'pieces'|'analysis'|'badge'|'title';set_id:string;amount:number;expires:number;reason:string;revoked:number;used?:number};
export type BenefitView={policy:BenefitPolicy;tier:Tier;membership:{tier:string;expires:number}|null;grants:BenefitGrant[];available:SetId[];activeSet:string;bonus:number};
