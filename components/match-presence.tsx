'use client';
import {createPortal} from 'react-dom';
import {useEffect,useState} from 'react';
import {useI18n} from './i18n';
import type {Color} from './chess-types';
type Presence={enabled:boolean;players:{color:Color;seen:number}[];started:number;grace:number;serverNow:number;result:string|null};
export function MatchPresence({room,round,color,token,active,onEnded}:{room:string;round:number;color:Color;token:string;active:boolean;onEnded:()=>void}){
 const {t}=useI18n(),[data,setData]=useState<Presence|null>(null),[elapsed,setElapsed]=useState(0);
 useEffect(()=>{setData(null);if(!active)return;let stopped=false,inFlight=false,timer:ReturnType<typeof setTimeout>,received=0,lastResult:string|null=null,aborted:AbortController|null=null;
 async function beat(){if(stopped||inFlight)return;inFlight=true;aborted=new AbortController();const timeout=setTimeout(()=>aborted?.abort(),8000);try{const r=await fetch('/api/game',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'heartbeat',room,token}),signal:aborted.signal});if(r.ok){const next=await r.json() as Presence;if(!stopped){setData(next);received=performance.now();setElapsed(0);if(next.result&&next.result!==lastResult){lastResult=next.result;onEnded()}}}}catch{}finally{inFlight=false;clearTimeout(timeout);if(!stopped)timer=setTimeout(beat,10000)}}
 const leave=()=>{void fetch('/api/game',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'series-leave',room,round}),keepalive:true}).catch(()=>{})};window.addEventListener('pagehide',leave);
 const tick=setInterval(()=>{if(received)setElapsed(performance.now()-received)},1000);beat();const online=()=>{if(inFlight)return;clearTimeout(timer);void beat()};const visible=()=>{if(!document.hidden)online()};window.addEventListener('online',online);document.addEventListener('visibilitychange',visible);
 return()=>{leave();window.removeEventListener('pagehide',leave);stopped=true;clearTimeout(timer);clearInterval(tick);aborted?.abort();window.removeEventListener('online',online);document.removeEventListener('visibilitychange',visible)};
 },[room,round,color,token,active,onEnded]);
 if(!active||!data?.enabled||data.result||elapsed>25000)return null;
 const opponent=color==='w'?'b':'w',seen=Math.max(data.started,data.players.find(p=>p.color===opponent)?.seen||data.started),age=data.serverNow+elapsed-seen;
 if(age<20000)return null;
 const target=document.querySelector('[data-presence-color="'+opponent+'"]');if(!target)return null;
 return createPortal(<span className="player-disconnect-countdown" role="status" aria-label={t('اتصال الخصم مقطوع. استسلام تلقائي خلال')}><span aria-hidden="true">·</span> {t('انقطع الاتصال')} <b>{Math.max(0,Math.ceil((data.grace-age)/1000))}</b> {t('ثانية')}</span>,target);
}
