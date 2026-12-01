import type {ScheduledMode} from './scheduled-match-types';
import type {Language} from '../components/i18n';

export const bannerLanguages=['ar','en','fr'] as const satisfies readonly Language[];
export const bannerImageFields=['image','mobileImage',...bannerLanguages.flatMap(language=>
 [`image-${language}`,`mobileImage-${language}`] as const)] as const;
type BannerImageField=(typeof bannerImageFields)[number];
type LocalizedImages=Partial<Record<Exclude<BannerImageField,'image'|'mobileImage'>,string|null>>;
export type BannerArtwork={image:string;mobileImage?:string|null;localizedImages?:LocalizedImages};

export type ScheduledBanner = {mode: ScheduledMode; startAt: number; players: string[]};
export type HomeBanner = BannerArtwork & {
 scheduled?: ScheduledBanner;
 id:string; title:string; href:string; enabled:boolean; weight:number;
 start:number|null; end:number|null; archived?:boolean;
};
export type BannerConfig = {revision:string; items:HomeBanner[]};
export type BannerStats = {id:string; views:number; clicks:number};
export const bannerKey = 'home_banner_campaigns';
export const bannerImageMax = 2 * 1024 * 1024;
export const bannerId = (value:unknown):value is string => typeof value==='string' && /^[a-z0-9-]{1,48}$/.test(value);
export const bannerMobileMedia='(max-width: 720px)';
export function bannerImage(value:string) {
 if (!value) return '';
 if (value==='secret-king') return '/banners/secret-king-desktop.webp';
 if (value==='secret-king-mobile') return '/banners/secret-king-mobile.webp';
 if (/^analysis-(?:signup|unlimited)-(ar|en|fr)-(desktop|mobile)$/.test(value)) return '/banners/'+value+'.webp';
 if (/^whatsapp-community-(ar|en|fr)-(desktop|mobile)$/.test(value)) return '/banners/'+value+'.webp';
 if (/^secret-king-(en|fr)-(desktop|mobile)$/.test(value)) return '/banners/'+value+'.webp';
 return '/api/banners/image?id='+value;
}
export function mobileBannerImage(banner:BannerArtwork) {
 return banner.mobileImage ?? (banner.mobileImage===undefined&&banner.image==='secret-king'?'secret-king-mobile':null);
}
export function configuredBannerArtwork(banner:BannerArtwork):BannerArtwork {
 const localizedImages:LocalizedImages=banner.image==='secret-king'?{
  'image-en':'secret-king-en-desktop','mobileImage-en':'secret-king-en-mobile',
  'image-fr':'secret-king-fr-desktop','mobileImage-fr':'secret-king-fr-mobile',
 }:{};
 return {image:banner.image,mobileImage:mobileBannerImage(banner),localizedImages:{...localizedImages,...banner.localizedImages}};
}
export function selectBannerArtwork(banner:BannerArtwork,language:Language) {
 const desktop=banner.localizedImages?.[`image-${language}`];
 const mobile=banner.localizedImages?.[`mobileImage-${language}`];
 return {image:desktop||banner.image,mobileImage:mobile||(desktop?null:banner.mobileImage)};
}
export const defaultBanner:HomeBanner = {
 id:'secret-king', title:'الملك السري', image:'secret-king', href:'/?section=team-room&mode=secret-king',
 enabled:true, weight:100, start:null, end:null,
};
const retiredAnalysisBannerId='analysis-signup';
const analysisBanner:HomeBanner = {
 id:'analysis-unlimited',title:'التحليل مجاني وبلا حدود لكل الأعضاء المسجّلين.',
 image:'analysis-unlimited-ar-desktop',mobileImage:'analysis-unlimited-ar-mobile',
 localizedImages:{
  'image-en':'analysis-unlimited-en-desktop','mobileImage-en':'analysis-unlimited-en-mobile',
  'image-fr':'analysis-unlimited-fr-desktop','mobileImage-fr':'analysis-unlimited-fr-mobile',
 },
 href:'/?section=import-game',enabled:true,weight:100,start:null,end:null,
};
const whatsAppBanner:HomeBanner = {
 id:'whatsapp-community',
 title:'انضم لمجتمع شطرنج الفراعنة على واتساب',
 image:'whatsapp-community-ar-desktop',
 mobileImage:'whatsapp-community-ar-mobile',
 localizedImages:{
  'image-en':'whatsapp-community-en-desktop','mobileImage-en':'whatsapp-community-en-mobile',
  'image-fr':'whatsapp-community-fr-desktop','mobileImage-fr':'whatsapp-community-fr-mobile',
 },
 href:'https://chat.whatsapp.com/FkZPAk4daOmBeoVT3LWXOu',
 enabled:true,weight:100,start:null,end:null,
};
export function readBannerConfig(raw?:string):BannerConfig {
 const config:BannerConfig=raw?JSON.parse(raw):{revision:'',items:[defaultBanner]};
 // Seed new campaigns without replacing settings saved by an admin.
 const newCampaigns=[analysisBanner,whatsAppBanner].filter(campaign=>!config.items.some(item=>item.id===campaign.id));
 const items=config.items.map(item=>item.id===retiredAnalysisBannerId?{...item,enabled:false,archived:true}:item);
 return {...config,items:[...items,...newCampaigns]};
}
export function activeBanners(items:HomeBanner[], now:number) {
 return items.filter(b=>b.enabled&&!b.archived&&(b.start===null||b.start<=now)&&(b.end===null||b.end>now));
}
export function pickBanner(items:HomeBanner[], random:number) {
 let position=random*items.reduce((sum,item)=>sum+item.weight,0);
 return items.find(item=>(position-=item.weight)<0)??null;
}
export function validBannerLink(value:string) {
 if (!value || value.length>500 || /[\\\s\u0000-\u001f\u007f]/.test(value)) return false;
 try {
  const base='https://pharchess.com';
  if (value.startsWith('/')&&!value.startsWith('//')) return new URL(value,base).origin===base;
  const url=new URL(value);
  return url.protocol==='https:'&&!url.username&&!url.password;
 } catch {return false;}
}
