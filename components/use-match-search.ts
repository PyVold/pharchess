'use client';
import {useEffect,useRef,useState} from 'react';
import {MatchSearchController,type MatchSearch,type SearchReply} from '../lib/match-search';
export function useMatchSearch(signedIn:boolean,onOpen:(id:string)=>void):MatchSearch{
 const open=useRef(onOpen);open.current=onOpen;
 const controller=useRef<MatchSearchController|null>(null);
 if(!controller.current)controller.current=new MatchSearchController(async(action,extra={})=>{
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),action==='poll'?10000:20000);
  try{
   const r=await fetch('/api/matchmaking',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...extra}),signal:controller.signal});
   const data=await r.json() as SearchReply&{error?:string};
   if(!r.ok)throw Object.assign(Error(data.error||'تعذر الاتصال'),{retryable:r.status>=500});
   return data;
  }catch(e){
   if(controller.signal.aborted||e instanceof TypeError||e instanceof SyntaxError)throw Object.assign(Error('تعذر الاتصال. حاول تاني'),{retryable:true});
   throw e;
  }finally{clearTimeout(timer)}
 },room=>open.current(room));
 const active=controller.current,[state,setState]=useState(active.state),[elapsed,setElapsed]=useState(0);
 useEffect(()=>{const unsubscribe=active.subscribe(()=>setState(active.state));active.resume();const focus=()=>{if(!document.hidden)void active.poll()};window.addEventListener('focus',focus);window.addEventListener('online',focus);document.addEventListener('visibilitychange',focus);const close=()=>{if(active.state.waiting)void fetch('/api/matchmaking',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'cancel'}),keepalive:true}).catch(()=>{})};window.addEventListener('pagehide',close);return()=>{unsubscribe();active.pause();window.removeEventListener('focus',focus);window.removeEventListener('online',focus);document.removeEventListener('visibilitychange',focus);window.removeEventListener('pagehide',close)}},[active]);
 useEffect(()=>{active.reset()},[signedIn,active]);
 useEffect(()=>{if(!state.waiting)return;const tick=()=>setElapsed(Math.max(0,Math.floor((Date.now()-state.started)/1000)));tick();const timer=setInterval(tick,1000);return()=>clearInterval(timer)},[state.waiting,state.started]);
 return {...state,elapsed,start:(seconds,increment=0)=>active.start(seconds,increment),setFlexible:value=>active.setFlexible(value),answerOffer:accept=>active.answerOffer(accept),cancel:()=>active.cancel()};
}
