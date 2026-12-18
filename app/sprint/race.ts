import sets from '../daily/positions.json';

export function course(seed:number){
 // The seed identifies the course, including which daily set to leave out.
 const pool=sets.filter((_,i)=>i!==seed%sets.length).flat();
 let state=seed;
 for(let i=pool.length-1;i>0;i--){
  state=(Math.imul(state,1664525)+1013904223)>>>0;
  const j=Math.floor(state/4294967296*(i+1));
  [pool[i],pool[j]]=[pool[j],pool[i]];
 }
 return pool.slice(0,63);
}
export function freshSeed(){
 const n=crypto.getRandomValues(new Uint32Array(1))[0]%10000000;
 return n*sets.length+Math.floor(Date.now()/86400000)%sets.length;
}
export function decode(value:string|null){
 if(!value||value.length>200||!/^\d{1,10}(-[0-9a-z]{1,2})*$/.test(value))return null;
 const [id,...times]=value.split('-'),seed=Number(id),splits=times.map(t=>parseInt(t,36));
 if(seed>4294967295||times.length>60||splits.some((t,i)=>t>=600||(i>0&&t<splits[i-1])))return null;
 return {seed,splits};
}
export function encode(seed:number,splits:number[]){
 return [String(seed),...splits.map(t=>t.toString(36))].join('-');
}
