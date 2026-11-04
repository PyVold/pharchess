'use client';
import {useState} from 'react';
import {useI18n} from './i18n';
import {DialogFrame} from './action-dialog';
import {newsImageUrl,type NewsImage} from '../lib/news';
export function NewsContent({text,images}:{text:string;images:NewsImage[]}){const {t}=useI18n(),[open,setOpen]=useState<NewsImage|null>(null);return <>{text&&<p className="dashboard-news">{text}</p>}{images.length>0&&<div className={'news-gallery'+(images.length===1?' single':'')}>{images.map((image,i)=><button key={image.id} type="button" aria-label={t('افتح صورة الخبر')+' '+(i+1)} onClick={()=>setOpen(image)}><img src={newsImageUrl(image.id)} alt={image.alt} loading="lazy"/></button>)}</div>}{!text&&!images.length&&<p>{t('مفيش أخبار جديدة دلوقتي')}</p>}{open&&<DialogFrame title={t('صورة الخبر')} onCancel={()=>setOpen(null)}><img className="news-lightbox" src={newsImageUrl(open.id)} alt={open.alt}/>{open.alt&&<p>{open.alt}</p>}<button className="ghost-btn" onClick={()=>setOpen(null)}>{t('إغلاق')}</button></DialogFrame>}</>}
