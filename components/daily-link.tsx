'use client';
import {Trophy,Target,Gem,Medal} from 'lucide-react';
import {useEffect,useState} from 'react';
import {useI18n} from './i18n';
import type {Entry} from '../lib/arena';

function useHighlights(){
 const [items,setItems]=useState<Entry[]>([]);
 useEffect(()=>{
  let stopped=false;
  async function load(){
   if(document.hidden)return;
   try{const r=await fetch('/api/arena?highlights=1',{signal:AbortSignal.timeout(12000)});if(r.ok){const d=await r.json() as {items:Entry[]};if(!stopped)setItems(d.items)}}catch{}
  }
  void load();const timer=setInterval(load,120000);
  return()=>{stopped=true;clearInterval(timer)}
 },[]);
 return items
}
export function DailyLink(){
 const {language}=useI18n(),items=useHighlights();
 const [index,setIndex]=useState(0);
 const today=items.filter(e=>e.day===Math.floor(Date.now()/86400000)*86400000);
 useEffect(()=>{const timer=setInterval(()=>setIndex(i=>i+1),6500);return()=>clearInterval(timer)},[]);
 const featured=today.length?today[index%today.length]:undefined;
 const say=(en:string,ar:string,fr:string)=>language==='ar'?ar:language==='fr'?fr:en;
 const label=say('Brilliant of the Day','برليانت اليوم','Coup du jour');
 return <div className="pc-discover">
  <style>{'.dashboard-section-heading:has(.pc-discover){flex-wrap:wrap;gap:6px}.pc-discover{display:flex;gap:5px;flex-wrap:wrap}.pc-discover a{display:inline-flex;align-items:center;justify-content:center;gap:5px;border-radius:8px;padding:6px 9px;min-height:34px;background:#453620;color:#ffdc95;font:650 13px system-ui;text-decoration:none}.pc-discover a:nth-child(2){color:#a7e8ff;background:#163747}.pc-discover a:last-child{background:#15413d;color:#90f4df}.pc-discover bdi{max-width:96px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pc-discover a:hover{filter:brightness(1.25)}@media(max-width:700px){.pc-discover{width:100%}.pc-discover a{flex:auto;font-size:12px;padding:5px;min-height:39px}.pc-discover bdi{max-width:66px}}'}</style>
  <a href="/daily"><Target size={15}/>{say('Daily Mate','تحدّي اليوم','Mat du jour')}</a>
  <a href="/arena"><Trophy size={15}/>{say('League','الدوري','Ligue')}</a>
  <a href={'/arena?move='+(featured?.id||'')} title={label}><Gem size={15}/>{featured?<><bdi>{featured.name}</bdi> !! · {featured.votes}</>:label}</a>
 </div>
}
export function BrilliantMedal({pid}:{pid:string}){
 const items=useHighlights(),{language}=useI18n();
 const wins=items.filter(e=>e.pid===pid&&e.day<Math.floor(Date.now()/86400000)*86400000);
 if(!wins.length)return null;
 return <a style={{color:'#ffd98b',display:'inline-flex',gap:6,alignItems:'center'}} href={'/arena?move='+wins[0].id}><Medal size={17}/>{language==='ar'?'برليانت اليوم':language==='fr'?'Coup du jour':'Brilliant of the Day'} × {wins.length}</a>
}
