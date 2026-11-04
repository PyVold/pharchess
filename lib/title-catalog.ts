import type {Database} from './community';
export type RewardTitle={id:string;label:string;labelEn?:string;labelFr?:string;days:number;deleted?:boolean};
export type TitleCatalog={revision:string;items:RewardTitle[]};
export type TitleAward={id:string;titleId:string;label:string;labelEn?:string;labelFr?:string;expires:number;earnedAt:number;source:string};
export const defaultTitles:RewardTitle[]=[{id:'pharaoh',label:'فرعون الرقعة',days:30},{id:'guardian',label:'حارس التاج',days:30},{id:'warrior',label:'محارب الأقصر',days:30}];
export function titleLabel(title:Pick<RewardTitle,'label'|'labelEn'|'labelFr'>,language:string){return language==='en'?title.labelEn||title.label:language==='fr'?title.labelFr||title.label:title.label}
export async function titleCatalog(db:Database):Promise<TitleCatalog>{const row=await db.prepare("SELECT value FROM platform_settings WHERE key='reward_title_catalog'").first<{value:string}>();return row?JSON.parse(row.value):{revision:'seed',items:structuredClone(defaultTitles)}}
export function validTitle(input:Record<string,unknown>,id:string):RewardTitle{
 const text=(v:unknown)=>typeof v==='string'?v.trim().replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,''):'';
 const label=text(input.label),labelEn=text(input.labelEn),labelFr=text(input.labelFr),days=Number(input.days);
 if(!/^[a-z][a-z0-9_-]{0,39}$/.test(id)||label.length<2||label.length>60||labelEn.length>60||labelFr.length>60||!Number.isInteger(days)||days<1||days>3650)throw Error('اكتب اسم اللقب ومدة صحيحة');
 return {id,label,labelEn,labelFr,days};
}
export async function assertTitleChoices(db:Database,rules:{title:string}[]){const catalog=await titleCatalog(db);if(rules.some(r=>r.title&&!catalog.items.some(t=>t.id===r.title&&!t.deleted)))throw Error('اختار لقب متاح من إدارة الألقاب')}
export function tournamentTitle(reward:{id:string;title:string;finished:number;name:string;titleDays?:number},items:RewardTitle[],now=Date.now()):TitleAward|null{
 const title=items.find(t=>t.id===reward.title&&!t.deleted);if(!title||!reward.finished)return null;const expires=reward.finished+(reward.titleDays??title.days)*86400000;
 return expires>now?{id:reward.id,titleId:title.id,label:title.label,labelEn:title.labelEn,labelFr:title.labelFr,expires,earnedAt:reward.finished,source:reward.name}:null;
}
