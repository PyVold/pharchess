'use client';
import {Flame,Trophy,Target,Timer,Gem,Medal} from 'lucide-react';
import {useEffect,useState} from 'react';
import {useI18n} from './i18n';
type Highlight={id:string;pid:string;name:string;votes:number;winner:boolean};

function useHighlights(){
 const [items,setItems]=useState<Highlight[]>([]);
 useEffect(()=>{
  let stopped=false;
  async function load(){
   if(document.hidden)return;
   try{const r=await fetch('/api/arena?highlights=1',{signal:AbortSignal.timeout(12000)});if(r.ok){const d=await r.json() as {items:Highlight[]};if(!stopped)setItems(d.items)}}catch{}
  }
  void load();const timer=setInterval(load,120000);
  return()=>{stopped=true;clearInterval(timer)}
 },[]);
 return items
}
export function DailyLink(){
 const {language}=useI18n(),items=useHighlights();
 const [progress,setProgress]=useState({count:0,streak:0});
 useEffect(()=>{
  function sync(){
   try{
    const book=JSON.parse(localStorage.getItem('pharchess.daily.v1')||'{}');
    const day=Math.floor(Date.now()/86400000);
    function count(n:number){
     const marks=book?.[new Date(n*86400000).toISOString().slice(0,10)]?.marks;
     return typeof marks==='string'&&/^[01]{0,3}$/.test(marks)?marks.length:0;
    }
    const done=count(day);
    let streak=0;
    for(let d=done===3?day:day-1;d>=0&&count(d)===3;d--)streak++;
    setProgress({count:done,streak});
   }catch{}
  }
  sync();
  const timer=setInterval(sync,60000);
  window.addEventListener('pageshow',sync);window.addEventListener('storage',sync);
  return()=>{clearInterval(timer);window.removeEventListener('pageshow',sync);window.removeEventListener('storage',sync)};
 },[]);
 const [index,setIndex]=useState(0);
 const weekly=items.filter(e=>!e.winner);
 useEffect(()=>{const timer=setInterval(()=>setIndex(i=>i+1),6500);return()=>clearInterval(timer)},[]);
 const featured=weekly.length?weekly[index%weekly.length]:undefined;
 const say=(en:string,ar:string,fr:string)=>language==='ar'?ar:language==='fr'?fr:en;
 const label=say('Brilliant of the Week','برليانت الأسبوع','Coup brillant de la semaine');
 return <div className="pc-discover">
  <style>{'.dashboard-section-heading:has(.pc-discover){flex-wrap:wrap;gap:6px}.pc-discover{display:flex;gap:5px;flex-wrap:wrap}.pc-discover a{display:inline-flex;align-items:center;justify-content:center;gap:5px;border-radius:8px;padding:6px 9px;min-height:34px;background:#453620;color:#ffdc95;font:650 13px system-ui;text-decoration:none}.pc-discover a:nth-child(3){color:#a7e8ff;background:#163747}.pc-discover a:last-child{flex-wrap:wrap;background:#15413d;color:#90f4df}.pc-discover bdi{max-width:96px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pc-discover a:hover{filter:brightness(1.25)}@media(max-width:700px){.pc-discover{width:100%}.pc-discover{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}.pc-discover a{flex:auto;font-size:12px;padding:5px;min-height:39px}.pc-discover bdi{max-width:66px}}'}</style>
  <a href="/daily"><Target size={15}/>{say('Daily Mate','تحدّي اليوم','Mat du jour')}{progress.count>0&&<bdi dir="ltr">{progress.count}/3</bdi>}{progress.streak>0&&<span style={{display:'inline-flex',alignItems:'center'}} title={say('Day streak','أيام متتالية','Jours de suite')}><Flame size={14}/>{progress.streak}</span>}</a>
  <a href="/sprint" style={{background:'#392952',color:'#e4caff'}}><Timer size={15}/>{say('Mate Sprint','سباق المات','Sprint mat')}</a>
  <a href="/arena"><Trophy size={15}/>{say('League','الدوري','Ligue')}</a>
  <a href={'/arena?move='+(featured?.id||'')} title={label}><Gem size={15}/>{label}{featured&&<> · <bdi>{featured.name}</bdi> · {featured.votes}</>}</a>
 </div>
}
export function BrilliantMedal({pid}:{pid:string}){
 const items=useHighlights(),{language}=useI18n();
 const wins=items.filter(e=>e.pid===pid&&e.winner);
 if(!wins.length)return null;
 return <a style={{color:'#ffd98b',display:'inline-flex',gap:6,alignItems:'center'}} href={'/arena?move='+wins[0].id}><Medal size={17}/>{language==='ar'?'برليانت الأسبوع':language==='fr'?'Coup brillant de la semaine':'Brilliant of the Week'} × {wins.length}</a>
}
