'use client';
import {useCallback,useEffect,useState} from 'react';
import {Cinematic,type Scene} from '../../components/cinematic';
import {useI18n,LanguagePicker} from '../../components/i18n';
import {pieceSets,isSet} from '../../lib/benefit-catalog';
import type {Preferences} from '../../lib/preferences';
function Preview({kind,label,pieceStyle,color}:{kind:Scene['kind'];label:string;pieceStyle:Preferences['pieceStyle'];color:'w'|'b'}){
 const {t}=useI18n();const [run,setRun]=useState(1),[playing,setPlaying]=useState(true);
 const end=useCallback(()=>setPlaying(false),[]);
 const scene:Scene={key:kind+run+pieceStyle+color,kind,color,duration:5200};
 return <section className="animation-preview-card"><h2>{t(label)}</h2><div className="board-viewport animation-preview-stage" data-piece-style={pieceStyle}>{playing?<Cinematic scene={scene} pieceStyle={pieceStyle} onEnd={end}/>:<button className="gold-btn" onClick={()=>{setRun(n=>n+1);setPlaying(true)}}>{t('شغّل المشهد تاني')}</button>}</div><button className="ghost-btn" onClick={()=>{setRun(n=>n+1);setPlaying(true)}}>{t('شغّل المشهد تاني')}</button></section>
}
export default function Animations(){const {t,language}=useI18n();const [style,setStyle]=useState<Preferences['pieceStyle']>('egyptian'),[color,setColor]=useState<'w'|'b'>('w');useEffect(()=>{const selected=new URLSearchParams(location.search).get('style');if(isSet(selected))setStyle(selected)},[]);return <main className="shell animation-previews" lang={language} dir={language==='ar'?'rtl':'ltr'}><header className="top"><a className="ghost-btn" href="/">{t('الصفحة الرئيسية')}</a><LanguagePicker/></header><h1>{t('معاينة أنيميشن نهاية المباراة')}</h1><div className="piece-style-options">{pieceSets.map(({id,label})=><button key={id} aria-pressed={style===id} onClick={()=>setStyle(id)}>{t(label)}</button>)}</div><div className="piece-style-options"><button aria-pressed={color==='w'} onClick={()=>setColor('w')}>{t('الأبيض')}</button><button aria-pressed={color==='b'} onClick={()=>setColor('b')}>{t('الأسود')}</button></div><div className="animation-preview-grid" key={style+color}><Preview kind="victory" label="مشهد الاحتفال" pieceStyle={style} color={color}/><Preview kind="queen" label="مشهد الخسارة" pieceStyle={style} color={color}/><Preview kind="resign" label="مشهد الانسحاب" pieceStyle={style} color={color}/><Preview kind="vizier" label="مشهد أخذ القطعة" pieceStyle={style} color={color}/></div></main>}
