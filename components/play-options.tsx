'use client';
import {Search,Users,DoorOpen,Trophy,ArrowUpRight} from 'lucide-react';
import type {ReactNode} from 'react';
import {useI18n} from './i18n';
export function PlayOptions({onSearch,onFriend,onRoom,onTournament,joinRoom}:{joinRoom:ReactNode;onSearch:()=>void;onFriend:()=>void;onRoom:()=>void;onTournament:()=>void}){
 const {t}=useI18n();
 return <section className="platform-panel play-options"><span className="eyebrow">PharChess</span><h1>{t('اختار طريقة اللعب')}</h1><p className="panel-lede">{t('دور على منافس بوقتك المفضل، أو العب مع صاحبك')}</p><div className="play-options-grid">{([
  [Search,'ابحث عن ماتش','اختار الوقت والزيادة، ونلاقي لك منافس',onSearch],
  [Users,'العب مع صديق','اختار صديق وابعت له تحدّي',onFriend],
  [DoorOpen,'افتح غرفة','اختار اللون والوقت وشارك رابط الغرفة',onRoom],
  [Trophy,'البطولات','شوف البطولات المفتوحة وانضمّ',onTournament]
 ] as const).map(([Icon,title,detail,action])=><button className="play-option" onClick={action} key={title}><span className="play-option-icon"><Icon size={26}/></span><span><strong>{t(title)}</strong><small>{t(detail)}</small></span><ArrowUpRight size={20}/></button>)}</div>{joinRoom}</section>
}
