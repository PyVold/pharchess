'use client';
import {useRef,useState} from 'react';
import {Clock3,SlidersHorizontal,X} from 'lucide-react';
import {useI18n} from './i18n';
import {ratingCategory} from '../lib/rating';
import './clock-picker.css';

const presets=[
 [1,0],[1,1],[2,0],[2,1],[3,0],[3,2],[5,0],[5,3],[5,5],
 [10,0],[10,5],[15,0],[15,10],[20,0],[30,0],[30,20],[45,45],[60,0]
];
type Props={seconds:number;increment:number;max:number;disabled?:boolean;onPick:(seconds:number,increment:number)=>void};

export function QuickClock({seconds,increment,onPick,max,disabled}:Props){
 const {language}=useI18n(),dialog=useRef<HTMLDialogElement>(null);
 const say=(en:string,ar:string,fr:string)=>language==='ar'?ar:language==='fr'?fr:en;
 const [minutes,setMinutes]=useState(''),[bonus,setBonus]=useState('');
 const label=say('Time control','وقت اللعب','Cadence');
 const valid=minutes!==''&&bonus!==''&&Number.isInteger(+minutes)&&Number.isInteger(+bonus)&&+minutes>=1&&+minutes<=max&&+bonus>=0&&+bonus<=60;
 const category=(m:number,b:number)=>ratingCategory({initialMs:m*60000,incrementMs:b*1000});
 const groups={bullet:say('Bullet','بوليت','Bullet'),blitz:say('Blitz','بليتز','Blitz'),rapid:say('Rapid','رابيد','Rapide')};
 function choose(m:number,b:number){
  if(disabled)return;
  onPick(m*60,b);dialog.current?.close();
 }
 const shortcuts=[[1,0],[3,2],[5,0],[10,0]];
 if(!shortcuts.some(([m,b])=>seconds===m*60&&b===increment))shortcuts[2]=[seconds/60,increment];
 return <div className="pc-time" role="group" aria-label={label} dir="ltr">
  {shortcuts.map(([m,b])=><button type="button" key={m+'+'+b} disabled={disabled} aria-pressed={seconds===m*60&&increment===b} onClick={()=>choose(m,b)}>{m}+{b}</button>)}
  <button type="button" className="pc-time-more" disabled={disabled} aria-label={label} title={label} onClick={()=>{
   setMinutes(String(seconds/60));setBonus(String(increment));dialog.current?.showModal();
  }}><SlidersHorizontal size={18}/></button>
  <dialog ref={dialog} className="pc-clock" dir={language==='ar'?'rtl':'ltr'} aria-label={label} onKeyDown={e=>e.stopPropagation()}>
   <header><Clock3 size={21}/><strong>{label}</strong><button type="button" aria-label={say('Close','إغلاق','Fermer')} onClick={()=>dialog.current?.close()}><X size={20}/></button></header>
   <p>{say('3+2 means 3 minutes per player and 2 seconds added after each move.','٣+٢ يعني ٣ دقايق لكل لاعب وزيادة ثانيتين بعد كل نقلة.','3+2 signifie 3 minutes par joueur et 2 secondes ajoutées après chaque coup.')}</p>
   {Object.entries(groups).map(([id,name])=><section key={id}><strong>{name}</strong><div dir="ltr">
    {presets.filter(([m,b])=>m<=max&&category(m,b)===id).map(([m,b])=><button type="button" key={m+'+'+b} aria-pressed={seconds===m*60&&increment===b} disabled={disabled} onClick={()=>choose(m,b)}>{m}+{b}</button>)}
   </div></section>)}
   <div className="pc-clock-custom">
    <label>{say('Minutes','الدقايق','Minutes')} (1–{max})<input type="number" inputMode="numeric" min={1} max={max} step={1} value={minutes} onChange={e=>setMinutes(e.target.value)}/></label>
    <label>{say('Seconds per move','ثواني الزيادة','Incrément (s)')} (0–60)<input type="number" inputMode="numeric" min={0} max={60} step={1} value={bonus} onChange={e=>setBonus(e.target.value)}/></label>
   </div>
   <button className="pc-clock-apply" type="button" disabled={!valid||disabled} onClick={()=>choose(+minutes,+bonus)}>{say('Use custom time','اختار الوقت المخصص','Choisir cette cadence')} {valid&&<bdi dir="ltr">{+minutes}+{+bonus}</bdi>}</button>
  </dialog>
 </div>
}
