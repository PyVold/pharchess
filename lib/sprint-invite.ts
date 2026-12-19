export function decode(value:string|null){
 if(!value||value.length>200||!/^\d{1,10}(-[0-9a-z]{1,2})*$/.test(value))return null;
 const [id,...times]=value.split('-'),seed=Number(id),splits=times.map(t=>parseInt(t,36));
 if(seed>4294967295||times.length>60||splits.some((t,i)=>t>=600||(i>0&&t<splits[i-1])))return null;
 return {seed,splits};
}
export function encode(seed:number,splits:number[]){
 return [String(seed),...splits.map(t=>t.toString(36))].join('-');
}
export const sprintPrefix='https://pharchess.com/sprint?race=';
export const sprintTitle='PharChess · Mate Sprint\n';
export function sprintLink(body:string){
 const url=body.startsWith(sprintTitle)?body.slice(sprintTitle.length):body;
 if(!url.startsWith(sprintPrefix))return null;
 const token=url.slice(sprintPrefix.length),race=decode(token);
 return race&&encode(race.seed,race.splits)===token?'/sprint?race='+token:null;
}
