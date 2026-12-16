'use client';
import {useId} from 'react';
import {Piece} from './chess-pieces';
import {winnerEmblems,winnerMetals,type EmblemStyle,type EmblemMetal} from '../lib/winner-emblems';
import {useI18n} from './i18n';
export function RoyalEmblem({style='tut',metal='gold',large=false}:{style?:EmblemStyle;metal?:EmblemMetal;large?:boolean}){
 const {t}=useI18n(),id=useId().replace(/:/g,''),piece={tut:'q',nefertiti:'k',horus:'r',anubis:'n'};
 return <span className={'royal-emblem'+(large?' emblem-large':'')} data-emblem-metal={metal} role="img" aria-label={t(winnerEmblems.find(s=>s.id===style)?.label||'')+' · '+t(winnerMetals.find(s=>s.id===metal)?.label||'')}>
 <span className="emblem-art" data-piece-style="egyptian">{style!=='crown'?<Piece styleId={'egyptian'} type={piece[style]} color="w"/>:<svg className="emblem-crown" viewBox="0 0 80 88" aria-hidden="true"><defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fff0ab"/><stop offset=".25" stopColor="#b47d26"/><stop offset=".5" stopColor="#ffdd81"/><stop offset=".75" stopColor="#8f5b18"/><stop offset="1" stopColor="#edc264"/></linearGradient></defs><g fill={`url(#${id})`} stroke="#754c17" strokeWidth="1.3" strokeLinejoin="round"><path d="M12 30 23 42 28 20 40 38 52 20 57 42 68 30 60 66H20Z"/><path d="M19 61h42v9H19ZM16 71h48v7H16Z"/><path d="m40 17 5 8-5 8-5-8Z"/><circle cx="12" cy="27" r="5"/><circle cx="28" cy="16" r="5"/><circle cx="52" cy="16" r="5"/><circle cx="68" cy="27" r="5"/></g><path d="m24 51 5 5-4 4-4-5Zm16-8 5 7-5 7-5-7Zm16 8 4 4-4 5-5-4Z" fill="#24556c" stroke="#ffe3a0"/><path d="M22 65h36M20 75h40" stroke="#fff0b1" fill="none"/></svg>}</span>
 </span>
}
