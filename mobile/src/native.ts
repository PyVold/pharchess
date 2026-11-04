import {Capacitor,CapacitorHttp} from '@capacitor/core';
import {App} from '@capacitor/app';
import {Share} from '@capacitor/share';
import {Haptics,ImpactStyle} from '@capacitor/haptics';
import {Filesystem,Directory,Encoding} from '@capacitor/filesystem';
import {DEFAULT_ORIGIN,apiDestination,invitationRoom} from './transport';
export async function initializeNative(){
 if(!Capacitor.isNativePlatform())return;
 const origin=new URL(import.meta.env.VITE_BACKEND_ORIGIN||DEFAULT_ORIGIN).origin;
 const browserFetch=window.fetch.bind(window);
 window.fetch=async(input,init)=>{
  const raw=input instanceof Request?input.url:String(input),target=apiDestination(raw,location.href,origin);
  if(!target)return browserFetch(input,init);
  const method=(init?.method||(input instanceof Request?input.method:'GET')).toUpperCase();
  const signal=init?.signal||(input instanceof Request?input.signal:undefined);if(signal?.aborted)throw new DOMException('Aborted','AbortError');
  const merged=new Headers(input instanceof Request?input.headers:undefined);new Headers(init?.headers).forEach((value,key)=>merged.set(key,value));const headers=Object.fromEntries(merged.entries());
  // Requests originate in native networking, not a browser cookie session.
  headers.Origin=origin;
  const body=init?.body??(input instanceof Request&&method!=='GET'&&method!=='HEAD'?await input.clone().text():undefined);if(body!==undefined&&typeof body!=='string')throw Error('Native API requires a JSON body');
  const result=await CapacitorHttp.request({url:target,method,headers,data:body?JSON.parse(body):undefined,responseType:'text',connectTimeout:10000,readTimeout:15000});
  if(signal?.aborted)throw new DOMException('Aborted','AbortError');
  const responseHeaders=new Headers(result.headers);responseHeaders.set('Cache-Control','no-store');if(!responseHeaders.has('Content-Type'))responseHeaders.set('Content-Type',typeof result.data==='string'?'text/plain':'application/json');return new Response([204,205,304].includes(result.status)?null:typeof result.data==='string'?result.data:JSON.stringify(result.data),{status:result.status,headers:responseHeaders});
 };
 // Native HTTP is used for polling. Streaming browser EventSource is not patched.
 Object.defineProperty(window,'EventSource',{value:undefined,configurable:true});
 window.__PHARAOH_NATIVE__={siteOrigin:origin,async share(data){await Share.share({...data,dialogTitle:data.title})},async sharePgn(pgn,id){const file=await Filesystem.writeFile({path:'pharaoh-'+id.replace(/[^a-z0-9-]/gi,'')+'.pgn',data:pgn,directory:Directory.Cache,encoding:Encoding.UTF8});await Share.share({title:'Pharaoh Chess · '+id,files:[file.uri]})},async shareFile(contents,name){const file=await Filesystem.writeFile({path:name.replace(/[^a-z0-9.-]/gi,'-'),data:contents,directory:Directory.Cache,encoding:Encoding.UTF8});await Share.share({title:'Pharaoh Chess',files:[file.uri]})},haptic(){Haptics.impact({style:ImpactStyle.Light}).catch(()=>{})}};
 document.documentElement.classList.add('native-app');
 await App.addListener('appStateChange',({isActive})=>{if(isActive){document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new Event('focus'))}});
 const navigate=(url:string)=>{const room=invitationRoom(url);if(room){window.dispatchEvent(new CustomEvent('native-room',{detail:room}))}};
 await App.addListener('appUrlOpen',({url})=>navigate(url));
 const launch=await App.getLaunchUrl();if(launch){const room=invitationRoom(launch.url);if(room)history.replaceState(null,'','/?room='+room+'&join=1')}
}
