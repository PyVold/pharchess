'use client';
import {useEffect,useRef,useState} from 'react';
import {withRequestTimeout} from '../lib/request-timeout';
import {bannerMobileMedia,selectBannerArtwork,type BannerArtwork} from '../lib/home-banners';
import {useI18n} from './i18n';

type Creative=BannerArtwork&{id:string;title:string;href:string};
type Display={banner:Creative;view:string};
const eventPath='/api/banners?event=1';

export function HomeBannerSlot(){
 const [display,setDisplay]=useState<Display|null>(null);
 const {t,language}=useI18n();
 const slot=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  let stopped=false,timer:ReturnType<typeof setTimeout>,request:AbortController|undefined;
  async function load(){
   clearTimeout(timer);
   if (document.hidden||request) return;
   if (slot.current?.matches(':focus-within,:hover')&&!matchMedia('(hover: none)').matches) {
    timer=setTimeout(()=>void load(),3000);
    return;
   }
   request=new AbortController();
   let refresh=60000;
   try {
    const result=await withRequestTimeout(8000,async signal=>{
     const response=await fetch('/api/banners',{cache:'no-store',signal});
     if (!response.ok) throw Error();
     return await response.json() as {banner:Creative|null;refresh:number;rotate:boolean};
    },request.signal);
    if (stopped) return;
    const banner=result.banner;
    refresh=result.refresh;
    setDisplay(previous=>!banner?null:previous?.banner.id===banner.id&&
      !result.rotate
      ? {...previous,banner} : {banner,view:crypto.randomUUID()});
   } catch {} finally {
    request=undefined;
    if (!stopped&&!document.hidden) timer=setTimeout(()=>void load(),refresh);
   }
  }
  const resume=()=>{if(!document.hidden)void load();else clearTimeout(timer);};
  void load();
  document.addEventListener('visibilitychange',resume);
  window.addEventListener('pharaoh-banners-changed',resume);
  return ()=>{
   stopped=true;clearTimeout(timer);request?.abort();
   document.removeEventListener('visibilitychange',resume);
   window.removeEventListener('pharaoh-banners-changed',resume);
  };
 },[]);
 if (!display) return null;
 const artwork=selectBannerArtwork(display.banner,language);
 return <div ref={slot}><CreativeLink key={display.view} display={display} artwork={artwork} alt={t(display.banner.title)}/></div>;
}

function CreativeLink({display,artwork,alt}:{display:Display;artwork:BannerArtwork;alt:string}){
 const {banner,view}=display;
 const image=useRef<HTMLImageElement>(null),seen=useRef(false);
 const [failedSource,setFailedSource]=useState('');
 const mobileFailed=!!artwork.mobileImage&&failedSource===artwork.mobileImage;
 const failed=failedSource===artwork.image;
 const track=(kind:'view'|'click')=>{
  const body=JSON.stringify({id:banner.id,view,kind});
  if (kind==='click'&&navigator.sendBeacon?.(eventPath,new Blob([body],{type:'application/json'}))) return;
  void fetch(eventPath,{method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:true}).catch(()=>{});
 };
 useEffect(()=>{
  const target=image.current;
  if (!target||failed) return;
  let visible=false;
  const count=()=>{
   if (seen.current||!visible||document.hidden||!target.complete||!target.naturalWidth) return;
   seen.current=true;track('view');
  };
  const observer=new IntersectionObserver(([entry])=>{visible=!!entry?.isIntersecting&&entry.intersectionRatio>=0.5;count();},{threshold:0.5});
  observer.observe(target);
  target.addEventListener('load',count);
  document.addEventListener('visibilitychange',count);
  return ()=>{
   observer.disconnect();
   target.removeEventListener('load',count);
   document.removeEventListener('visibilitychange',count);
  };
 },[failed]);
 if (failed) return null;
 return <a className="home-campaign-banner" data-mobile-image={!!artwork.mobileImage&&!mobileFailed} href={banner.href} onClick={()=>track('click')} onAuxClick={event=>{if(event.button===1)track('click');}}>
  <picture>
   {artwork.mobileImage&&!mobileFailed&&<source media={bannerMobileMedia} srcSet={artwork.mobileImage}/>}
   <img ref={image} src={artwork.image} alt={alt} onError={()=>{
    setFailedSource(artwork.mobileImage&&!mobileFailed&&matchMedia(bannerMobileMedia).matches?artwork.mobileImage:artwork.image);
   }} decoding="async" />
  </picture>
 </a>;
}
