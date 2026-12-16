'use client';
import {useI18n} from './i18n';
import {useEffect,useRef,useState} from 'react';
import type {Preferences} from '../lib/preferences';
export type Scene={key:string;kind:'queen'|'vizier'|'victory'|'resign';color?:'w'|'b';attacker?:string;duration:number};
export const CINEMATIC_CLIP_SECONDS=5.03125;
export function cinematicMedia(pieceStyle:Preferences['pieceStyle'],kind:Scene['kind'],color:'w'|'b'){
 if(['glacier','kyoto','regent'].includes(pieceStyle))pieceStyle='classic';
 const outcome=kind==='queen'?'defeat':kind==='vizier'?'capture':kind;
 const stem=`/cinematics/sets-v5/${pieceStyle}/${outcome}-${color}`;
 return {movie:stem+'.mp4',poster:stem+'.jpg'};
}
export function Cinematic({scene,onEnd,pieceStyle='sculpted',rewardSkin=''}:{scene:Scene;onEnd:()=>void;pieceStyle?:Preferences['pieceStyle'];rewardSkin?:string}){
 const {t}=useI18n(),[reduced,setReduced]=useState(false),[videoFailed,setVideoFailed]=useState(false),color=scene.color||'w';
 const {movie,poster}=cinematicMedia(pieceStyle,scene.kind,color),duration=Math.max(600,scene.duration);
 const onEndRef=useRef(onEnd),deadline=useRef<number|null>(null);onEndRef.current=onEnd;
 useEffect(()=>{setVideoFailed(false);setReduced(matchMedia('(prefers-reduced-motion: reduce)').matches)},[scene.key,movie]);
 // Only the authoritative scene changes its deadline; a new callback or a
 // failed/slow video must never prolong the server's paused-clock interval.
 useEffect(()=>{deadline.current=Date.now()+duration;const end=setTimeout(()=>onEndRef.current(),duration);return()=>clearTimeout(end)},[scene.key,duration]);
 const title=scene.kind==='victory'?t('انتصار ملكي'):scene.kind==='resign'?t('استسلام ملكي'):scene.kind==='queen'?t('هزيمة ملكية'):t(['classic','regent','glacier','kyoto'].includes(pieceStyle)?'أُخذت الملكة':'أُخذ الملك');
 const description=scene.kind==='victory'?t('الملك والملكة يحتفلان بالنصر'):scene.kind==='resign'?t('انحناءة وراية استسلام'):scene.kind==='queen'?t('انحناءة بعد الهزيمة'):t('أخذ القطعة من الرقعة');
 return <div className={'cinematic cinematic-'+scene.kind+' cinematic-set-'+pieceStyle+' full-body-cinematic'} data-piece-style={pieceStyle} data-reward-skin={rewardSkin||undefined} data-scene-color={color} role="status" aria-label={description}>
  <div key={scene.key+'-'+movie} className={'royal-movie-stage'+(reduced?' reduced':'')} aria-hidden="true">
   <img className="royal-scene-poster" src={poster} alt=""/>
   {!reduced&&!videoFailed&&<video className="royal-movie" key={movie} src={movie} poster={poster} autoPlay muted playsInline preload="auto" disablePictureInPicture onCanPlay={e=>{const video=e.currentTarget,remaining=Math.max(.6,((deadline.current??Date.now()+duration)-Date.now())/1000);video.playbackRate=Math.min(8,Math.max(.25,(CINEMATIC_CLIP_SECONDS-video.currentTime)/remaining));void video.play().catch(()=>setVideoFailed(true))}} onError={()=>setVideoFailed(true)}/>}
  </div>
  <div className="cinematic-shade"/><div className="cinematic-caption"><span>{title} · {t(color==='w'?'الأبيض':'الأسود')}</span><strong>{description}</strong><small>{t('الرقعة هترجع تلقائيًا')}</small></div>
  <button className="cinematic-close" onClick={onEnd} type="button">{t('الرجوع للرقعة')}</button>
 </div>
}
