'use client';
import {useEffect,useState} from 'react';
import {useI18n} from './i18n';
import {GameReviewBoard} from './game-review';
import {siteOrigin} from '../lib/client-runtime';
import {validShare} from '../lib/shared-game';
export function SharedGame(){const {t}=useI18n(),[id,setId]=useState(''),[pgn,setPgn]=useState(''),[error,setError]=useState('');useEffect(()=>{const sync=()=>setId(new URLSearchParams(location.search).get('share')||'');sync();window.addEventListener('popstate',sync);return()=>window.removeEventListener('popstate',sync)},[]);useEffect(()=>{if(!id)return;if(!validShare(id)){setError(t('رابط المباراة غير صالح'));return}let stop=false;setPgn('');setError('');fetch('/api/shared-game?id='+id,{cache:'no-store'}).then(async r=>{const data=await r.json() as {pgn:string;error?:string};if(!r.ok)throw Error(data.error);if(!stop)setPgn(data.pgn)}).catch(e=>{if(!stop)setError((e as Error).message)});return()=>{stop=true}},[id]);return error?<section className="platform-panel"><p role="alert">{t(error)}</p></section>:pgn?<GameReviewBoard key={id} historical pgn={pgn} shareUrl={siteOrigin()+'/?section=shared&share='+id} onClose={()=>{location.href='/?section=classics'}}/>:<p role="status">{t('جاري تحميل المباراة…')}</p>}
