import type {SetId} from './benefit-catalog';

export const boardThemes=[
 {id:'royal',label:'أبيض وأسود',light:'#eeeef0',dark:'#25262a'},
 {id:'pharaoh-gold',label:'ذهبي فرعوني',light:'#f1dba4',dark:'#795732'},
 {id:'opera',label:'رقعة الأوبرا',light:'#d8bb7e',dark:'#1f4168'},
 {id:'green',label:'أخضر كلاسيكي',light:'#eeeed2',dark:'#769656'},
 {id:'walnut',label:'خشب بني',light:'#f0d9b5',dark:'#956c48'},
 {id:'blue',label:'أزرق',light:'#dee3e6',dark:'#6085a3'},
 {id:'slate',label:'رمادي',light:'#dededc',dark:'#707782'},
 {id:'purple',label:'بنفسجي',light:'#eee2f3',dark:'#8c6ca8'},
 {id:'sand',label:'رملي',light:'#f3e5c8',dark:'#b39a70'},
 {id:'terracotta',label:'طوبي وحجر',light:'#d1ccc4',dark:'#a86743'},
] as const;
export type BoardTheme=typeof boardThemes[number]['id'];
export type Preferences={pieceStyle:SetId;theme:BoardTheme;coordinates:boolean;hints:boolean;sound:boolean;haptics:boolean;soundChoiceVersion:1;cinematics:boolean;contrast:boolean;keepAwake:boolean};
export const defaults:Preferences={pieceStyle:'sculpted',theme:'royal',coordinates:true,hints:true,sound:true,haptics:true,soundChoiceVersion:1,cinematics:true,contrast:true,keepAwake:true};
export const boardPalette=(id:unknown)=>boardThemes.find(t=>t.id===id)||boardThemes[0];
export function normalizePreferences(value:unknown):Preferences{
 const p=value&&typeof value==='object'?value as Record<string,unknown>:{};
 return {...defaults,pieceStyle:p.pieceStyle==='ottoman'?'ottoman':p.pieceStyle==='ramesside'?'ramesside':p.pieceStyle==='amarna'?'amarna':p.pieceStyle==='theban'?'theban':p.pieceStyle==='classic'?'classic':p.pieceStyle==='egyptian'?'egyptian':p.pieceStyle==='engraved'?'engraved':p.pieceStyle==='sculpted'?'sculpted':defaults.pieceStyle,theme:boardPalette(p.theme).id,coordinates:typeof p.coordinates==='boolean'?p.coordinates:defaults.coordinates,hints:typeof p.hints==='boolean'?p.hints:defaults.hints,cinematics:typeof p.cinematics==='boolean'?p.cinematics:defaults.cinematics,contrast:typeof p.contrast==='boolean'?p.contrast:defaults.contrast,keepAwake:typeof p.keepAwake==='boolean'?p.keepAwake:defaults.keepAwake,
 haptics:typeof p.haptics==='boolean'?p.haptics:defaults.haptics,
 // Older versions saved sound:false even when the player never chose to mute.
 sound:p.soundChoiceVersion===1&&typeof p.sound==='boolean'?p.sound:true};
}
export function readPreferences():Preferences{try{return normalizePreferences(JSON.parse(localStorage.getItem('pharaoh-preferences')||'null'))}catch{return {...defaults}}}
