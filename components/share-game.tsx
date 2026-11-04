'use client';
import {useEffect,useState} from 'react';
import {Share2,Copy} from 'lucide-react';
import {DialogFrame} from './action-dialog';
import {useI18n} from './i18n';
import {nativeRuntime,siteOrigin} from '../lib/client-runtime';
export function ShareGameButton({pgn,url,title,className='ghost-btn'}:{pgn?:string;url?:string;title?:string;className?:string}){
 const {t}=useI18n(),[link,setLink]=useState(''),[cached,setCached]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[copied,setCopied]=useState(false);
 useEffect(()=>{setCached('');setLink('');setCopied(false)},[pgn,url]);
 async function prepare(){setBusy(true);setError('');setCopied(false);try{if(url){setLink(url);return}if(cached){setLink(cached);return}const r=await fetch('/api/shared-game',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pgn}),signal:AbortSignal.timeout(20000)}),d=await r.json() as {id:string;error?:string};if(!r.ok)throw Error(d.error);const value=siteOrigin()+'/?section=shared&share='+d.id;setCached(value);setLink(value)}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 async function copy(){try{await navigator.clipboard.writeText(link);setCopied(true)}catch{setError(t('انسخ الرابط من الخانة'))}}
 async function share(){try{const data={title:title||'PharChess',text:t('شاهد المباراة نقلة بنقلة على PharChess'),url:link};if(nativeRuntime())await nativeRuntime()!.share(data);else if(navigator.share)await navigator.share(data);else await copy()}catch(e){if((e as Error).name!=='AbortError')setError(t('انسخ الرابط من الخانة'))}}
 return <><button className={className+' share-game-button'} disabled={busy} onClick={prepare}><Share2 size={16}/>{t(busy?'بنجهّز رابط المباراة…':'مشاركة المباراة')}</button>{error&&!link&&<span role="alert" className="error">{t(error)}</span>}{link&&<DialogFrame title={t('مشاركة المباراة')} description={t('أي حد معاه الرابط يقدر يشاهد المباراة ويتنقل بين النقلات.')} onCancel={()=>setLink('')}><input aria-label={t('رابط المباراة')} className="share-input" dir="ltr" readOnly value={link} onFocus={e=>e.target.select()}/><div className="side-buttons"><button className="gold-btn" onClick={copy}><Copy size={16}/>{t(copied?'اتنسخ رابط المباراة':'انسخ الرابط')}</button><button className="ghost-btn" onClick={share}><Share2 size={16}/>{t('مشاركة')}</button></div>{copied&&<p role="status">{t('اتنسخ رابط المباراة')}</p>}{error&&<p role="alert" className="error">{t(error)}</p>}</DialogFrame>}</>;
}
