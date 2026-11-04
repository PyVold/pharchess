export type NewsImage={id:string;alt:string};
export type News={text:string;images:NewsImage[];revision:string};
export const newsKey='news_content';
export const newsImageUrl=(id:string)=>'/api/news/image?id='+id;
export function newsImages(value:unknown):NewsImage[]{return Array.isArray(value)?value.filter((v):v is NewsImage=>!!v&&typeof v==='object'&&/^[a-f0-9]{32}$/.test(v.id)&&typeof v.alt==='string'&&v.alt.length<=160).slice(0,4):[]}
export function readNews(raw:string|null|undefined,fallback=''):News{try{const data=JSON.parse(raw||'null');if(data&&typeof data.text==='string'&&typeof data.revision==='string')return {text:data.text,images:newsImages(data.images),revision:data.revision}}catch{}return {text:fallback,images:[],revision:''}}
export function imageMime(bytes:Uint8Array){if(bytes.length<12)return '';if([137,80,78,71,13,10,26,10].every((b,i)=>bytes[i]===b))return 'image/png';if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';if(new TextDecoder().decode(bytes.slice(0,4))==='RIFF'&&new TextDecoder().decode(bytes.slice(8,12))==='WEBP')return 'image/webp';return ''}

type PlatformNews={announcement?:string;newsText?:string;newsImages?:unknown};
let pendingPlatformNews:Promise<PlatformNews>|null=null;
export function loadPlatformNews(){
 return pendingPlatformNews??=fetch('/api/platform',{cache:'no-store'}).then(response=>{
  if(!response.ok)throw Error('Unable to load platform news');
  return response.json() as Promise<PlatformNews>;
 }).finally(()=>{pendingPlatformNews=null});
}
