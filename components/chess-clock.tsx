'use client';
import {useI18n} from './i18n';
import {useEffect,useRef,useState} from 'react';
import type {LiveClock,Color} from './chess-types';
export function ChessClock({clock,color,syncedAt,onExpire}:{clock:LiveClock|null;color:Color;syncedAt:number;onExpire:()=>void}){
 const {t,language}=useI18n();

 const [now,setNow]=useState(0),reported=useRef(false);
 useEffect(()=>{reported.current=false;const tick=()=>setNow(performance.now());tick();const t=setInterval(tick,100);return()=>clearInterval(t)},[syncedAt]);
 const active=clock?.running&&clock.active===color,elapsed=Math.max(0,Math.max(now,performance.now())-syncedAt-(clock?.delayMs||0));
 const ms=clock?Math.max(0,clock.remaining[color]-(active?elapsed:0)):0;
 useEffect(()=>{if(active&&ms<=0&&!reported.current){reported.current=true;onExpire()}},[active,ms,onExpire]);
 if(!clock)return <span className="chess-clock untimed" aria-label={t("بدون وقت")}>∞</span>;
 const seconds=Math.ceil(ms/1000),mins=Math.floor(seconds/60),secs=String(seconds%60).padStart(2,'0');
 return <span className={'chess-clock'+(active?' active-clock':'')+(ms<30000?' low-clock':'')} role="timer" aria-label={(color==='w'?t("وقت الأبيض"):t("وقت الأسود"))+' '+mins+t(" دقيقة ")+secs+t(" ثانية")} dir="ltr">{clock.perMove?<>{Math.floor(seconds/86400)} {t('يوم')} {String(Math.floor(seconds/3600)%24).padStart(2,'0')}:{String(mins%60).padStart(2,'0')}</>:<>{mins}:{secs}</>}{active&&clock.delayMs>0&&Math.max(now,performance.now())-syncedAt<clock.delayMs&&<small>{t("المشهد")}</small>}</span>
}
