'use client';
import {useEffect} from 'react';
/** Own one screen lock while this playing surface is visible. */
export function useMatchAttention({active,yourTurn,keepAwake,title,turnTitle}:{active:boolean;yourTurn:boolean;keepAwake:boolean;title:string;turnTitle:string}){
 useEffect(()=>{document.title=active?(yourTurn?turnTitle+' · ': '')+title:title;return()=>{document.title=title}},[active,yourTurn,title,turnTitle]);
 useEffect(()=>{
  if(!active||!keepAwake||!('wakeLock' in navigator))return;
  let stopped=false,pending=false,lock:WakeLockSentinel|null=null;
  const acquire=async()=>{if(stopped||pending||document.hidden||(lock&&!lock.released))return;pending=true;try{const next=await navigator.wakeLock.request('screen');if(stopped||document.hidden){await next.release();return}lock=next;next.addEventListener('release',()=>{if(lock===next)lock=null},{once:true})}catch{/* Unsupported or battery-saving mode: playing remains available. */}finally{pending=false}};
  const visibility=()=>{if(!document.hidden)void acquire()};
  void acquire();document.addEventListener('visibilitychange',visibility);
  return()=>{stopped=true;document.removeEventListener('visibilitychange',visibility);void lock?.release().catch(()=>{});lock=null};
 },[active,keepAwake]);
}
