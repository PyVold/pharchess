'use client';
import {useI18n} from './i18n';
import {useEffect,useState,type CSSProperties} from 'react';
import type {Preferences} from '../lib/preferences';
export type Scene={key:string;kind:'queen'|'vizier'|'victory'|'resign';color?:'w'|'b';attacker?:string;duration:number};
export function Cinematic({scene,onEnd,pieceStyle='sculpted',rewardSkin=''}:{scene:Scene;onEnd:()=>void;pieceStyle?:Preferences['pieceStyle'];rewardSkin?:string}){
 const {t}=useI18n(),[reduced,setReduced]=useState(false),[videoFailed,setVideoFailed]=useState(false),color=scene.color||'w';
 const movieKind=scene.kind==='queen'?'defeat':scene.kind==='vizier'?'capture':scene.kind;
 const movie='/cinematics/royal-'+movieKind+'-'+color+'-v4.mp4',atlas='/cinematics/'+(movieKind==='victory'?'egyptian-victory-v1':'royal-'+movieKind+'-v4')+'.png';
 useEffect(()=>{setVideoFailed(false);setReduced(matchMedia('(prefers-reduced-motion: reduce)').matches);const end=setTimeout(onEnd,Math.max(600,scene.duration));return()=>clearTimeout(end)},[scene.key,scene.duration,onEnd]);
 const title=scene.kind==='victory'?t('انتصار ملكي'):scene.kind==='resign'?t('استسلام الملكة'):scene.kind==='queen'?t('هزيمة ملكية'):t('سقط الملك');
 const description=scene.kind==='victory'?t('توت عنخ آمون ونفرتيتي يحتفلان بالنصر'):scene.kind==='resign'?t('نفرتيتي تنحني وترفع راية الاستسلام'):scene.kind==='queen'?t('توت عنخ آمون ونفرتيتي ينحنيان بعد الهزيمة'):t('توت عنخ آمون يسقط بعد أخذه من الرقعة');
 return <div className={'cinematic cinematic-'+scene.kind+' cinematic-set-'+pieceStyle+' full-body-cinematic'} data-piece-style={pieceStyle} data-reward-skin={rewardSkin||undefined} data-scene-color={color} role="status" aria-label={description}>
  <div key={scene.key+'-'+color} className={'royal-movie-stage'+(reduced?' reduced':'')} aria-hidden="true" style={{'--scene-duration':Math.max(600,scene.duration)+'ms'} as CSSProperties}>
   <div className="royal-atlas-fallback" style={{backgroundImage:`url(${atlas})`,backgroundPositionY:color==='w'?'0%':'100%'}}/>
   {!reduced&&!videoFailed&&<video className="royal-movie" key={movie} src={movie} autoPlay muted playsInline preload="auto" disablePictureInPicture onCanPlay={e=>{const video=e.currentTarget;video.playbackRate=Math.min(8,5.208333/Math.max(.6,scene.duration/1000));void video.play().catch(()=>setVideoFailed(true))}} onError={()=>setVideoFailed(true)}/>}
  </div>
  <div className="cinematic-shade"/><div className="cinematic-caption"><span>{title} · {t(color==='w'?'الأبيض':'الأسود')}</span><strong>{description}</strong><small>{t('الرقعة هترجع تلقائيًا')}</small></div>
  <button className="cinematic-close" onClick={onEnd} type="button">{t('الرجوع للرقعة')}</button>
 </div>
}
