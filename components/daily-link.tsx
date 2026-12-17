'use client';
import {Trophy} from 'lucide-react';
import {useI18n} from './i18n';
export function DailyLink(){
 const {language}=useI18n();
 return <a href="/daily" style={{display:'inline-flex',alignItems:'center',gap:6,borderRadius:8,padding:'6px 10px',background:'#453620',color:'#ffdc95',fontSize:14,fontWeight:700,textDecoration:'none',whiteSpace:'nowrap'}}><Trophy size={16}/>{language==='ar'?'تحدّي اليوم':language==='fr'?'Mat du jour':'Daily Mate'}</a>
}
