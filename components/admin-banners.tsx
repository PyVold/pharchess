'use client';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {ImagePlus} from 'lucide-react';
import {activeBanners,bannerImage,bannerImageFields,bannerImageMax,bannerLanguages,configuredBannerArtwork,type BannerArtwork,type BannerConfig,type BannerStats,type HomeBanner} from '../lib/home-banners';
import {useI18n} from './i18n';

type Report=BannerConfig&{stats:BannerStats[];from:string;to:string};
type Draft=BannerArtwork&{id:string;title:string;href:string;weight:string;enabled:boolean;start:string;end:string};
const blank:Draft={id:'',title:'',image:'',href:'',weight:'100',enabled:true,start:'',end:''};
type ImageField=(typeof bannerImageFields)[number];
type ImageEdits=Partial<Record<ImageField,File|null>>;
function BannerImageInput({field,asset,edit,onEdit,onError}:{
 field:ImageField;asset?:string|null;edit?:File|null;
 onEdit:(field:ImageField,file:File|null|undefined)=>void;onError:(error:string)=>void;
}){
 const {t}=useI18n(),[preview,setPreview]=useState('');
 const mobile=field.startsWith('mobileImage'),required=field==='image';
 useEffect(()=>{
  if (!edit) {setPreview('');return;}
  const url=URL.createObjectURL(edit);
  setPreview(url);
  return ()=>URL.revokeObjectURL(url);
 },[edit]);
 const shown=preview||(asset&&edit!==null?bannerImage(asset):'');
 return <div className="banner-image-input">
  {shown&&<img className={'banner-preview'+(mobile?' banner-preview-mobile':'')} src={shown} alt=""/>}
  <label>{t(mobile?'صورة الموبايل (اختياري)':'صورة الكمبيوتر')}
   <input type="file" accept="image/png,image/jpeg,image/webp" required={required&&!asset&&!edit} onChange={event=>{
    const file=event.target.files?.[0];
    if (file&&file.size>bannerImageMax) {event.target.value='';onEdit(field,undefined);onError('اختار صورة حتى 2 ميجابايت');return;}
    onEdit(field,file);
    onError('');
   }}/>
  </label>
  {asset&&!required&&!edit&&<label className="banner-enabled"><input type="checkbox" checked={edit===null} onChange={event=>onEdit(field,event.target.checked?null:undefined)}/>
   {t('احذف الصورة المخصصة')}
  </label>}
 </div>;
}
const localTime=(time:number|null)=>{
 if (time===null) return '';
 const date=new Date(time);
 return new Date(time-date.getTimezoneOffset()*60000).toISOString().slice(0,16);
};

export function AdminBanners({refreshKey}:{refreshKey:number}){
 const {t,language}=useI18n(),[report,setReport]=useState<Report|null>(null),[draft,setDraft]=useState<Draft|null>(null);
 const [imageEdits,setImageEdits]=useState<ImageEdits>({});
 const [from,setFrom]=useState(''),[to,setTo]=useState(''),[busy,setBusy]=useState(false);
 const [error,setError]=useState(''),[message,setMessage]=useState(''),[archiving,setArchiving]=useState<HomeBanner|null>(null);
 const [query,setQuery]=useState({from:'',to:'',refresh:0});
 const editor=useRef<HTMLDivElement>(null);
 const [now,setNow]=useState(()=>Date.now());
 useEffect(()=>{
  const timer=setInterval(()=>setNow(Date.now()),15000);
  return ()=>clearInterval(timer);
 },[]);
 useEffect(()=>{
  const controller=new AbortController(),params=new URLSearchParams({admin:'1'});
  if (query.from) params.set('from',query.from);
  if (query.to) params.set('to',query.to);
  fetch('/api/banners?'+params,{cache:'no-store',signal:controller.signal}).then(async reply=>{
   const data=await reply.json() as Report&{error?:string};
   if (!reply.ok) throw Error(data.error);
   if (controller.signal.aborted) return;
   setReport(data);
   setFrom(data.from);setTo(data.to);
  }).catch((failure:Error)=>{if(!controller.signal.aborted)setError(failure.message||'تعذر تحميل البانرات');});
  return ()=>controller.abort();
 },[query,refreshKey]);
 const number=new Intl.NumberFormat(language),percent=new Intl.NumberFormat(language,{style:'percent',maximumFractionDigits:1});
 const timeFormat=new Intl.DateTimeFormat(language,{dateStyle:'medium',timeStyle:'short'});
 const live=activeBanners(report?.items||[],now),totalWeight=live.reduce((sum,item)=>sum+item.weight,0);
 const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;
 function open(item?:HomeBanner) {
  setError('');setMessage('');setImageEdits({});setArchiving(null);
  setDraft(item?{...item,...configuredBannerArtwork(item),start:localTime(item.start),end:localTime(item.end),weight:String(item.weight)}:blank);
  requestAnimationFrame(()=>editor.current?.scrollIntoView({block:'nearest'}));
 }
 function edit<K extends keyof Draft>(key:K,value:Draft[K]){
  setDraft(current=>current?{...current,[key]:value}:current);
 }
 async function save(form:FormData){
  if (busy||!report) return;
  setBusy(true);setError('');setMessage('');
  form.set('revision',report.revision);
  try {
   const reply=await fetch('/api/banners',{method:'POST',body:form});
   const result=await reply.json() as BannerConfig&{error?:string};
   if (!reply.ok) throw Error(result.error);
   setReport(current=>current?{...current,items:result.items,revision:result.revision}:current);
   setDraft(null);setImageEdits({});setArchiving(null);
   setMessage('تم حفظ البانر');
   window.dispatchEvent(new Event('pharaoh-banners-changed'));
  } catch (failure) {setError(failure instanceof Error?failure.message:'تعذر حفظ البانر');}
  finally {setBusy(false);}
 }
 function submit(event:FormEvent){
  event.preventDefault();
  if (!draft) return;
  const form=new FormData();
  for (const key of ['id','title','href','weight','enabled'] as const) form.set(key,String(draft[key]));
  for (const key of ['start','end'] as const) form.set(key,draft[key]?String(new Date(draft[key]).getTime()):'');
  for (const field of bannerImageFields) {
   const edit=imageEdits[field];
   if (edit) form.set(field,edit);
   else if (edit===null) form.set('remove-'+field,'true');
  }
  form.set('action','save');
  void save(form);
 }
 function imageInput(field:ImageField,asset?:string|null) {
  return <BannerImageInput key={field} field={field} asset={asset} edit={imageEdits[field]}
   onEdit={(key,file)=>setImageEdits(current=>({...current,[key]:file}))} onError={setError}/>;
 }
 function archive(item:HomeBanner){
  const form=new FormData();
  form.set('action','archive');form.set('id',item.id);
  void save(form);
 }

 return <section className="banner-admin">
  <div className="panel-heading"><h2>{t('بانرات الصفحة الرئيسية')}</h2><button type="button" className="gold-btn" disabled={!report||busy} onClick={()=>open()}><ImagePlus size={17}/>{t('بانر جديد')}</button></div>
  <p className="small">{t('يظهر بانر واحد في كل مرة. لو فيه أكتر من بانر شغال، الظهور بيتوزع حسب الأوزان. مثال: ٧٠ و٣٠ تعني حوالي ٧٠٪ و٣٠٪.')}</p>
  {error&&<p className="error" role="alert">{t(error)}</p>}
  {message&&<p role="status">{t(message)}</p>}
  {report&&<form className="banner-report-filter" onSubmit={event=>{event.preventDefault();setError('');setQuery({from,to,refresh:query.refresh+1});}}>
   <label>{t('من تاريخ')}<input type="date" required value={from} onChange={event=>setFrom(event.target.value)}/></label>
   <label>{t('إلى تاريخ')}<input type="date" required value={to} onChange={event=>setTo(event.target.value)}/></label>
   <button className="ghost-btn">{t('تحديث الإحصائيات')}</button>
   <small dir="ltr">Europe/Brussels</small>
  </form>}
  <div ref={editor}>
   {draft&&<form key={draft.id} className="banner-editor" onSubmit={submit}>
    <h3>{t(draft.id?'تعديل البانر':'بانر جديد')}</h3>
    <fieldset className="banner-artwork-group">
     <legend>{t('التصميم الافتراضي')}</legend>
     {(['image','mobileImage'] as const).map(field=>imageInput(field,draft[field]))}
    </fieldset>
    <p className="small">{t('الموقع بيختار التصميم حسب اللغة والجهاز. لو مفيش تصميم للغة، بيظهر التصميم الافتراضي.')}</p>
    {bannerLanguages.map(code=><details key={code} className="banner-artwork-group">
     <summary lang={code}>{code==='ar'?t('العربية'):code==='en'?'English':'Français'}</summary>
     {(['image','mobileImage'] as const).map(device=>{
      const field=`${device}-${code}` as const;
      return imageInput(field,draft.localizedImages?.[field]);
     })}
    </details>)}
    <small>{t('المقاس المقترح ٦٫٢:١ للكمبيوتر و٥:٢ للموبايل · PNG أو JPG أو WebP · حتى 2 ميجابايت للصورة')}</small>
    <label>{t('اسم البانر')}<input required maxLength={120} value={draft.title} onChange={event=>edit('title',event.target.value)}/></label>
    <label>{t('رابط البانر')}<input required dir="ltr" maxLength={500} placeholder="/?section=play" value={draft.href} onChange={event=>edit('href',event.target.value)}/></label>
    <label>{t('وزن الظهور')}<input type="number" required min={1} max={100} value={draft.weight} onChange={event=>edit('weight',event.target.value)}/></label>
    <label>{t('بداية الظهور')}<input type="datetime-local" value={draft.start} onChange={event=>edit('start',event.target.value)}/></label>
    <label>{t('نهاية الظهور')}<input type="datetime-local" value={draft.end} onChange={event=>edit('end',event.target.value)}/></label>
    <small>{t('الجدولة بتوقيت جهازك')} · <bdi>{zone}</bdi>. {t('سيب الموعد فاضي لو عايز البانر يبدأ فورًا أو يستمر بدون نهاية.')}</small>
    <label className="banner-enabled"><input type="checkbox" checked={draft.enabled} onChange={event=>edit('enabled',event.target.checked)}/>{t('البانر مفعّل')}</label>
    <div className="side-buttons"><button className="gold-btn" disabled={busy}>{t('احفظ')}</button><button type="button" className="ghost-btn" disabled={busy} onClick={()=>{setDraft(null);setImageEdits({});setError('');}}>{t('إلغاء')}</button></div>
   </form>}
  </div>
  {report?<div className="banner-campaign-grid">
   {report.items.map(item=>{
    const stats=report.stats.find(s=>s.id===item.id);
    const views=stats?.views||0,clicks=stats?.clicks||0;
    const active=live.some(b=>b.id===item.id);
    const status=item.archived?'مؤرشف':!item.enabled?'متوقف':item.start!==null&&item.start>now?'مجدول':item.end!==null&&item.end<=now?'انتهى':'ظاهر الآن';
    return <article className="banner-campaign" key={item.id}>
     <img className="banner-preview" src={bannerImage(item.image)} alt={item.title}/>
     <div className="panel-heading"><h3>{t(item.title)}</h3><span className="subtle-chip">{t(status)}</span></div>
     <dl className="banner-metrics">
      <div><dt>{t('مرات الظهور')}</dt><dd>{number.format(views)}</dd></div>
      <div><dt>{t('الضغطات')}</dt><dd>{number.format(clicks)}</dd></div>
      <div><dt>{t('نسبة الضغط (CTR)')}</dt><dd>{views?percent.format(clicks/views):'—'}</dd></div>
      <div><dt>{t('حصة الظهور الآن')}</dt><dd>{active?percent.format(item.weight/totalWeight):'—'}</dd></div>
     </dl>
     <p className="small">{t('وزن الظهور')} {number.format(item.weight)} · {item.start===null?t('بدون بداية محددة'):timeFormat.format(item.start)} ← {item.end===null?t('بدون نهاية محددة'):timeFormat.format(item.end)}</p>
     {archiving?.id===item.id?<div className="side-buttons"><button className="ghost-btn" disabled={busy} onClick={()=>archive(item)}>{t('أكد الأرشفة')}</button><button className="text-action" disabled={busy} onClick={()=>setArchiving(null)}>{t('إلغاء')}</button></div>
      :<div className="side-buttons"><button className="ghost-btn" disabled={busy} onClick={()=>open(item)}>{t(item.archived?'استرجع البانر':'تعديل')}</button>{!item.archived&&<button className="text-action" disabled={busy} onClick={()=>setArchiving(item)}>{t('أرشفة')}</button>}</div>}
    </article>;
   })}
  </div>:!error&&<p role="status">{t('جاري التحميل…')}</p>}
 </section>;
}
