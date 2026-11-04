// Flat Staunton silhouettes: engine k is the king, engine q is the queen.
export function ClassicPiece({type,color}:{type:string;color:string}){
 const white=color==='w';
 return <svg className="piece-classic" viewBox="0 0 64 72" fill={white?'#fff9eb':'#252b32'} stroke={white?'#343b44':'#e4e1d7'} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
 {type==='p'&&<><circle cx="32" cy="20" r="9"/><path d="M25 30h14l-3 8 6 17H22l6-17Z"/></>}
 {type==='r'&&<><path d="M15 12h8v8h5v-8h8v8h5v-8h8v18l-7 5 2 20H20l2-20-7-5Z"/><path d="M22 30h20M24 38h16" fill="none"/></>}
 {type==='b'&&<><path d="M32 7c-4 7-15 13-15 23 0 7 7 11 15 11s15-4 15-11C47 20 36 14 32 7Z"/><path d="m35 16-9 14" fill="none"/><path d="M25 41h14l-3 5 7 9H21l7-9Z"/><circle cx="32" cy="7" r="3"/></>}
 {type==='n'&&<><path d="M18 54c0-11 8-16 16-25l-12 6-9-5 7-12 9-5 1-7 7 7c15 2 17 16 14 27l-4 14Z"/><path d="m38 22 2 1M20 27l4 1M40 32c-5 9-11 12-12 17" fill="none"/></>}
 {type==='q'&&<><path d="m13 22 8 29h22l8-29-13 13-6-17-6 17Z"/><circle cx="13" cy="20" r="4"/><circle cx="32" cy="16" r="4"/><circle cx="51" cy="20" r="4"/><path d="M22 44h20M23 51l-3 5h24l-3-5"/></>}
 {type==='k'&&<><g data-symbol="ankh"><ellipse cx="32" cy="9" rx="5" ry="6" fill="none" strokeWidth="3"/><path d="M32 15v11M24 19h16" fill="none" strokeWidth="3"/></g><path d="M24 49c2-9-10-14-9-21 1-8 12-10 17-2 5-8 16-6 17 2 1 7-11 12-9 21Z"/><path d="M24 43h16M24 49l-4 7h24l-4-7"/></>}
 <path d="M20 55h24l4 7H16Zm-5 7h34v5H15Z"/>
 </svg>
}
