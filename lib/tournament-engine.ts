import {validateRewards,type RewardRule} from './reward-catalog';
export const tournamentAttendanceGrace = 15 * 60 * 1000;
export type TournamentMode='arena'|'swiss'|'roundrobin'|'knockout'|'groups'|'teams';
export type TourSettings={seconds:number;increment:number;rounds:number;durationMinutes:number;minPlayers:number;maxPlayers:number;minRating:number;maxRating:number;rated:boolean;approval:boolean;checkinMinutes:number;breakSeconds:number;arrivalSeconds:number;manualRounds:boolean;streaks:boolean;repeatDays:number;groupSize:number;spectatorDelay:number};
export type TourEntry={uid:string;pid:string;name:string;country:string;rating:number;joined:number;checked:boolean;status:'pending'|'registered'|'waitlist'|'active'|'withdrawn'|'disqualified';team:string;ready:boolean;seed:number;group:number;muted?:boolean;statusBeforeDisqualification?:Exclude<TourEntry['status'],'disqualified'>};
export type TourFixture={id:string;round:number;stage:'main'|'groups'|'finals';group:number;w:string;b:string|null;room:string|null;rooms:string[];score:number|null;reason:string;started:number;finished:number;noPoints?:boolean};
export type Tournament={hasAttendance?:boolean;cancelReason?:'no-attendance';archivedAt?:number;rewards?:RewardRule[];cover?:string;id:string;owner:string;roles:Record<string,'organizer'|'arbiter'>;title:string;description:string;rules:string;mode:TournamentMode;status:'draft'|'open'|'running'|'finished'|'cancelled';visibility:'public'|'private';code:string;created:number;updated:number;startAt:number;startedAt:number;finishedAt:number;settings:TourSettings;entries:TourEntry[];fixtures:TourFixture[];round:number;stage:'main'|'groups'|'finals';nextAt:number;paused:boolean;announcements:{id:string;body:string;created:number}[];events:{id:string;actor:string;action:string;reason:string;created:number}[];appeals:{id:string;uid:string;body:string;status:string;created:number}[];series:string;reminded?:string[];nextId?:string};
export function tournamentRegistrationOpen(t:Pick<Tournament,'status'|'startAt'|'archivedAt'>,now:number){
 return t.status==='open'&&!t.archivedAt&&now<t.startAt+tournamentAttendanceGrace;
}
export function canChangeTournamentRoster(t:Pick<Tournament,'status'|'archivedAt'>){
 return !t.archivedAt&&(t.status==='open'||t.status==='running');
}
export function tournamentHasOpenSeat(t:Pick<Tournament,'entries'|'settings'>){
 return t.entries.filter(e=>e.status==='registered'||e.status==='active'||e.status==='pending').length<t.settings.maxPlayers;
}
export type Standing={uid:string;pid:string;name:string;country:string;rating:number;team:string;seed:number;points:number;wins:number;draws:number;losses:number;played:number;buchholz:number;sonneborn:number;byes:number;rank:number};
export const modeNames:Record<TournamentMode,string>={arena:'Arena',swiss:'Swiss',roundrobin:'دوري كامل',knockout:'خروج المغلوب',groups:'مجموعات ونهائيات',teams:'فرق'};
export const defaultTourSettings:TourSettings={seconds:300,increment:0,rounds:5,durationMinutes:60,minPlayers:2,maxPlayers:32,minRating:0,maxRating:4000,rated:true,approval:false,checkinMinutes:15,breakSeconds:30,arrivalSeconds:90,manualRounds:false,streaks:false,repeatDays:0,groupSize:4,spectatorDelay:0};
export function validateTour(input:Record<string,unknown>,now=Date.now()){
 const title=String(input.title||'').trim(),description=String(input.description||'').trim(),rules=String(input.rules||'').trim();
 if(title.length<3||title.length>80||description.length>1200||rules.length>2000)throw Error('راجع اسم البطولة والوصف والقواعد');
 const mode=String(input.mode) as TournamentMode;if(!Object.keys(modeNames).includes(mode))throw Error('نوع البطولة غير صحيح');
 const supplied=(input.settings||{}) as Record<string,unknown>,settings={...defaultTourSettings} as TourSettings;
 const limits:Record<string,[number,number]>={seconds:[60,3600],increment:[0,60],rounds:[1,12],durationMinutes:[10,240],minPlayers:[2,64],maxPlayers:[2,64],minRating:[0,4000],maxRating:[0,4000],checkinMinutes:[0,60],breakSeconds:[5,600],arrivalSeconds:[60,300],repeatDays:[0,30],groupSize:[3,8],spectatorDelay:[0,600]};
 for(const [key,[min,max]] of Object.entries(limits)){const value=Number(supplied[key]??settings[key as keyof TourSettings]);if(!Number.isInteger(value)||value<min||value>max)throw Error('إعدادات البطولة خارج الحدود المسموحة');(settings as unknown as Record<string,unknown>)[key]=value}
 for(const key of ['rated','approval','manualRounds','streaks'] as const)settings[key]=supplied[key]===undefined?settings[key]:supplied[key]===true;
 if(settings.minPlayers>settings.maxPlayers||settings.minRating>settings.maxRating||!([0,7,30].includes(settings.repeatDays)))throw Error('راجع حدود اللاعبين والتقييم والتكرار');
 if(['roundrobin','groups'].includes(mode)&&settings.maxPlayers>32)throw Error('الدوري والمجموعات بحد أقصى 32 لاعب');
 const startAt=Number(input.startAt);if(!Number.isFinite(startAt)||startAt<now-60000||startAt>now+366*86400000)throw Error('موعد البطولة غير صحيح');
 const cover=String(input.cover||'');if(cover&&!/^\/api\/tournament-cover\?id=[a-f0-9]{32}$/.test(cover))throw Error('صورة الغلاف غير صحيحة');
 return {rewards:validateRewards(input.rewards),cover,title,description,rules,mode,settings,startAt,visibility:input.visibility==='private'?'private' as const:'public' as const};
}
export function standings(t:Tournament,group?:number):Standing[]{
 const entries=t.entries.filter(e=>e.status!=='pending'&&e.status!=='waitlist'&&(e.seed>0||e.status==='registered'||e.status==='active')&&(!group||e.group===group));
 const map=new Map(entries.map(e=>[e.uid,{uid:e.uid,pid:e.pid,name:e.name,country:e.country,rating:e.rating,team:e.team,seed:e.seed,points:0,wins:0,draws:0,losses:0,played:0,buchholz:0,sonneborn:0,byes:0,rank:0}]));
 const streak=new Map<string,number>();
 for(const f of [...t.fixtures].sort((a,b)=>a.finished-b.finished||a.id.localeCompare(b.id))){if(f.score===null||(!f.b&&f.reason!=='bye')||(group&&f.group!==group)||(t.mode==='groups'&&group&&f.stage!=='groups'))continue;
  const white=map.get(f.w),black=f.b?map.get(f.b):undefined;
  if(!f.b){if(white){white.byes++;if(!f.noPoints)white.points+=1}continue}
  if(!white||!black)continue;
  for(const [p,score] of [[white,f.score],[black,1-f.score]] as [Standing,number][]){if(f.noPoints){p.losses++;continue}p.played++;if(score===1)p.wins++;else if(score===0.5)p.draws++;else p.losses++;const s=score===1?(streak.get(p.uid)||0)+1:0;streak.set(p.uid,s);if(!f.noPoints)p.points+=t.mode==='arena'?(score===1?(t.settings.streaks&&s>=3?4:2):score===0.5?1:0):score}
 }
 for(const f of t.fixtures){if(f.score===null||!f.b||(group&&f.group!==group))continue;const a=map.get(f.w),b=map.get(f.b);if(a&&b){a.buchholz+=b.points;b.buchholz+=a.points;a.sonneborn+=b.points*f.score;b.sonneborn+=a.points*(1-f.score)}}
 const placement=(uid:string)=>{if(!['knockout','groups'].includes(t.mode))return 0;const final=t.fixtures.filter(f=>f.stage===(t.mode==='groups'?'finals':'main')&&f.score!==null&&(f.w===uid||f.b===uid));return Math.max(0,...final.map(f=>f.round*2+((f.w===uid&&f.score===1)||(f.b===uid&&f.score===0)?1:0)))};
 return [...map.values()].sort((a,b)=>Number(t.entries.find(e=>e.uid===a.uid)?.status==='disqualified')-Number(t.entries.find(e=>e.uid===b.uid)?.status==='disqualified')||placement(b.uid)-placement(a.uid)||b.points-a.points||b.buchholz-a.buchholz||b.sonneborn-a.sonneborn||b.wins-a.wins||a.seed-b.seed||a.pid.localeCompare(b.pid)).map((e,i)=>({...e,rank:i+1}));
}
export function teamStandings(t:Tournament){const teams=new Map<string,{name:string;points:number;wins:number;members:number;rank:number}>();for(const e of standings(t)){if(!e.team||t.entries.find(p=>p.uid===e.uid)?.status==='disqualified')continue;const team=teams.get(e.team)||{name:e.team,points:0,wins:0,members:0,rank:0};team.points+=e.points;team.wins+=e.wins;team.members++;teams.set(e.team,team)}return [...teams.values()].sort((a,b)=>b.points-a.points||b.wins-a.wins||a.name.localeCompare(b.name)).map((a,i)=>({...a,rank:i+1}))}
export function circlePairs(ids:string[],round:number):[string,string|null][]{const ring:(string|null)[]=[...ids];if(ring.length%2)ring.push(null);if(ring.length<2||round>ring.length-1)return [];for(let r=1;r<round;r++)ring.splice(1,0,ring.pop()!);const pairs:[string,string|null][]=[];for(let i=0;i<ring.length/2;i++){let a=ring[i],b=ring[ring.length-1-i];if(!a&&!b)continue;if(!a){a=b;b=null}if((round+i)%2===0&&b)[a,b]=[b,a];pairs.push([a!,b])}return pairs}
function orient(t:Tournament,a:string,b:string):[string,string]{const balance=(uid:string)=>t.fixtures.filter(f=>f.b&&(f.w===uid||f.b===uid)).reduce((n,f)=>n+(f.w===uid?1:-1),0);return balance(a)>balance(b)?[b,a]:[a,b]}
export function swissPairs(t:Tournament,ids:string[]):[string,string|null][]{const scores=standings(t),ranked=ids.map(id=>scores.find(e=>e.uid===id)!).filter(Boolean).sort((a,b)=>b.points-a.points||b.rating-a.rating||a.seed-b.seed);const pairs:[string,string|null][]=[];
 if(ranked.length%2){const bye=[...ranked].reverse().find(e=>!e.byes)||ranked.at(-1)!;ranked.splice(ranked.findIndex(e=>e.uid===bye.uid),1);pairs.push([bye.uid,null])}
 const previous=(a:string,b:string)=>t.fixtures.some(f=>(f.w===a&&f.b===b)||(f.w===b&&f.b===a));let visits=0;
 function solve(remaining:Standing[]):[string,string][]|null{if(!remaining.length)return [];if(++visits>30000)return null;const [a,...rest]=remaining;const ordered=rest.map((b,i)=>({b,i})).filter(({b})=>!previous(a.uid,b.uid)&&(t.mode!=='teams'||!a.team||a.team!==b.team)).sort((x,y)=>Math.abs(x.b.points-a.points)-Math.abs(y.b.points-a.points)||Math.abs(x.b.rating-a.rating)-Math.abs(y.b.rating-a.rating));for(const {b,i} of ordered){const permitted=(uid:string,color:string)=>{const colours=t.fixtures.filter(f=>f.b&&(f.w===uid||f.b===uid)).map(f=>f.w===uid?'w':'b');const balance=colours.reduce((n,c)=>n+(c==='w'?1:-1),0)+(color==='w'?1:-1);return Math.abs(balance)<=2&&!(colours.at(-1)===color&&colours.at(-2)===color)};const candidates:[string,string][]=[orient(t,a.uid,b.uid),orient(t,a.uid,b.uid).slice().reverse() as [string,string]];const direction=candidates.find(([w,b])=>permitted(w,'w')&&permitted(b,'b'));if(!direction)continue;const tail=solve(rest.filter((_,j)=>j!==i));if(tail)return [direction,...tail]}return null}
 const found=solve(ranked);if(!found)throw Error('لا توجد قرعة عادلة بدون تكرار. أنهي البطولة أو راجع عدد الجولات');return [...pairs,...found];
}
export function roundPairs(t:Tournament):{pairs:[string,string|null][];stage:TourFixture['stage'];groups:Record<string,number>}{
 const active=t.entries.filter(e=>e.status==='active').sort((a,b)=>a.seed-b.seed),ids=active.map(e=>e.uid),next=t.round+1,groups:Record<string,number>={};
 if(t.mode==='roundrobin')return {pairs:circlePairs(t.entries.filter(e=>e.seed>0).sort((a,b)=>a.seed-b.seed).map(e=>e.uid),next),stage:'main',groups};
 if(t.mode==='groups'&&t.stage==='groups'){const seeded=t.entries.filter(e=>e.seed>0);const numbers=[...new Set(seeded.map(e=>e.group))];const pairs:[string,string|null][]=[];for(const number of numbers){const members=seeded.filter(e=>e.group===number).map(e=>e.uid);for(const pair of circlePairs(members,next)){groups[pair[0]]=number;pairs.push(pair)}}return {pairs,stage:'groups',groups}}
 if(t.mode==='knockout'||(t.mode==='groups'&&t.stage==='finals')){let survivors:string[];
  const previous=t.fixtures.filter(f=>f.stage===t.stage&&f.round===t.round);
  if(!previous.length){survivors=t.mode==='groups'?[...new Set(active.map(e=>e.group))].flatMap(g=>standings(t,g).filter(e=>active.some(a=>a.uid===e.uid)).slice(0,2).map(e=>e.uid)):ids}
  else survivors=previous.filter(f=>f.score!==null&&!f.noPoints).map(f=>f.score===1?f.w:f.b!).filter(Boolean).filter(uid=>ids.includes(uid));
  survivors.sort((a,b)=>active.find(e=>e.uid===a)!.seed-active.find(e=>e.uid===b)!.seed);if(survivors.length<2)return {pairs:[],stage:t.stage,groups};
  const pairs:[string,string|null][]=[];if(survivors.length%2)pairs.push([survivors.shift()!,null]);while(survivors.length){const a=survivors.shift()!;let index=survivors.length-1;if(t.mode==='groups'&&!previous.length){const cross=survivors.findLastIndex(uid=>active.find(e=>e.uid===uid)?.group!==active.find(e=>e.uid===a)?.group);if(cross>=0)index=cross}pairs.push(orient(t,a,survivors.splice(index,1)[0]))};return {pairs,stage:t.stage,groups};
 }
 return {pairs:swissPairs(t,ids),stage:'main',groups};
}
export function arenaPairs(t:Tournament):[string,string|null][]{const busy=new Set(t.fixtures.filter(f=>f.score===null).flatMap(f=>[f.w,f.b]));const waiting=standings(t).filter(s=>t.entries.some(e=>e.uid===s.uid&&e.status==='active'&&e.ready)&&!busy.has(s.uid));const pairs:[string,string|null][]=[];while(waiting.length>1){const a=waiting.shift()!;const recent=[...t.fixtures].reverse().find(f=>f.w===a.uid||f.b===a.uid);let i=waiting.findIndex(b=>!recent||!(recent.w===b.uid||recent.b===b.uid));if(i<0)i=0;const b=waiting.splice(i,1)[0];pairs.push(orient(t,a.uid,b.uid))}return pairs}
export function canManage(t:Tournament,uid:string|undefined,admin=false){return admin||!!uid&&(t.owner===uid||t.roles[uid]==='organizer')}
export function canArbitrate(t:Tournament,uid:string|undefined,admin=false){return canManage(t,uid,admin)||!!uid&&t.roles[uid]==='arbiter'}
