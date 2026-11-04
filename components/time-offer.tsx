'use client';
import {useEffect,useState} from 'react';
import type {MatchSearch} from '../lib/match-search';
import {DialogFrame} from './action-dialog';
import {useI18n} from './i18n';
export function TimeOfferDialog({search}:{search:MatchSearch}){
 const {t}=useI18n(),[now,setNow]=useState(Date.now());
 useEffect(()=>{if(!search.offer)return;setNow(Date.now());const timer=setInterval(()=>setNow(Date.now()),250);return()=>clearInterval(timer)},[search.offer?.id]);
 const offer=search.offer;if(!offer)return null;
 const remaining=Math.max(0,Math.ceil((offer.expires-now)/1000));
 return <div className="time-offer-layer"><DialogFrame title={t('منافس متاح بوقت مختلف')} description={t('تبدأ المباراة لما توافقوا أنتم الاتنين. لو الاقتراح انتهى، ترجع لإعدادات بحثك الأصلية.')} onCancel={()=>void search.answerOffer(false)}><p className="time-offer-value" dir="ltr">{offer.seconds/60} {t('دقيقة')}{offer.increment>0?' + '+offer.increment:''}</p><p>{t('الوقت اللي اخترته')}: {search.seconds/60} {t('دقيقة')}</p><p role="status">{offer.accepted?t('وافقت. مستني موافقة المنافس.'):t('موافق تلعب بالوقت المقترح؟')}</p><p>{t('ينتهي الاقتراح خلال')} {remaining} {t('ثانية')}</p><div className="side-buttons"><button className="gold-btn" disabled={search.busy||offer.accepted||remaining===0} onClick={()=>void search.answerOffer(true)}>{t('موافق')}</button><button className="ghost-btn" disabled={search.busy} onClick={()=>void search.answerOffer(false)}>{t('رفض الاقتراح')}</button></div>{search.error&&<p role="alert">{t(search.error)}</p>}</DialogFrame></div>
}
