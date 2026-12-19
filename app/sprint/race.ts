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
