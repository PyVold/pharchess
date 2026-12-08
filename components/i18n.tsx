'use client';
import {createContext,useContext,useEffect,useState,useCallback,type ReactNode} from 'react';
import messages from './translations.json';
export type Language='ar'|'en'|'fr';
export const defaultLanguage: Language='en';
type Translator=(text:string)=>string;
const dictionary:Record<string,{en:string;fr:string}>=messages;
// The installed web app's service worker can read this preference while the UI is closed.
let languageWrite=Promise.resolve();
function storeNotificationLanguage(language:Language){
 languageWrite=languageWrite.then(async()=>{
  if (!window.caches)return;
  const cache=await window.caches.open('pharchess-preferences-v1');
  await cache.put('/notification-language',new Response(language));
 }).catch(()=>{});
}
const LanguageContext=createContext<{language:Language;setLanguage:(l:Language)=>void;t:Translator}>({language:defaultLanguage,setLanguage:()=>{},t:s=>dictionary[s]?.en??s});
export function LanguageProvider({children}:{children:ReactNode}){
 const [language,setLanguage]=useState<Language>(defaultLanguage);
 useEffect(()=>{let chosen=defaultLanguage;try{const saved=localStorage.getItem('pharaoh-language');if(saved==='ar'||saved==='en'||saved==='fr'){chosen=saved;setLanguage(saved)}}catch{}storeNotificationLanguage(chosen)},[]);
 useEffect(()=>{document.documentElement.lang=language;document.documentElement.dir=language==='ar'?'rtl':'ltr';document.title=language==='ar'?'شطرنج الفراعنة':language==='en'?'Pharaoh Chess':'Échecs des Pharaons'},[language]);
 function change(l:Language){setLanguage(l);try{localStorage.setItem('pharaoh-language',l)}catch{}storeNotificationLanguage(l)}
 const t:Translator=useCallback(text=>{
  if(language==='ar')return text.replaceAll(/ديب\s*و\s*دمير/g,'دمب و دمبر');
  return dictionary[text]?.[language]??text;
 },[language]);
 return <LanguageContext.Provider value={{language,setLanguage:change,t}}>{children}</LanguageContext.Provider>
}
export const useI18n=()=>useContext(LanguageContext);
const languageOptions=[{code:'en',label:'EN',name:'English'},{code:'fr',label:'FR',name:'Français'},{code:'ar',label:'ع',name:'العربية'}] as const;
export function LanguagePicker({compact=false}:{compact?:boolean}={}){
 const {language,setLanguage}=useI18n();
 return <div className={'language-picker language-options'+(compact?' language-picker-compact':'')} role="group" aria-label="Language / Langue / اللغة" dir="ltr">{languageOptions.map(({code,label,name})=><button key={code} type="button" lang={code} aria-label={name} title={name} aria-pressed={language===code} onClick={()=>setLanguage(code)}>{label}</button>)}</div>
}
