import {boardThemes} from './preferences';
export const reviewThemes=[
 {id:'antique',label:'خشب عتيق',light:'#d9c49d',dark:'#65432f',material:'wood'},
 {id:'ivory',label:'عاج وأبنوس',light:'#e4d8b9',dark:'#292825',material:'ivory'},
 {id:'temple',label:'حجر المعبد',light:'#ddcfac',dark:'#7b6d50',material:'stone'},
 ...boardThemes.map(t=>({...t,material:'flat'})),
] as const;
export type ReviewThemeId=typeof reviewThemes[number]['id'];
export const reviewPalette=(v:unknown)=>reviewThemes.find(t=>t.id===v)||reviewThemes[0];
export function readReviewTheme(historical:boolean){try{return reviewPalette(localStorage.getItem(historical?'pharchess-classic-board':'pharchess-review-board')||(historical?'antique':'royal')).id}catch{return historical?'antique':'royal'}}
