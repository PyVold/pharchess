// Flat Staunton silhouettes: engine k is the king, engine q is the queen.
export function ClassicPiece({type,color}:{type:string;color:string}){
 const white=color==='w';
 const face=white?'#fcfcf9':'#5d646c';
 const shade=white?'#dce0e2':'#424951';
 const light=white?'#fff':'#7a828b';
 const outline=white?'#25272b':'#202328';

 return <svg className="piece-classic" viewBox="0 0 64 72" fill={face} stroke={outline} strokeWidth="2.1" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
  {type==='p'&&<>
   <circle cx="32" cy="25" r="8.5"/>
   <path d="M33 18.6a6.5 6.5 0 0 1-6.4 10.8 7 7 0 0 0 11.8-4.3c0-3-2-5.6-5.4-6.5Z" fill={shade} stroke="none"/>
   <path d="M21 55c3-3 5-8 5-14 0-3 2.5-5 6-5s6 2 6 5c0 6 2 11 5 14Z"/>
   <path d="M34 39c.5 8 2 12 5 15h-9c3-5 3-10 4-15Z" fill={shade} stroke="none"/>
  </>}
  {type==='r'&&<>
   <path d="m21 28 1 8-3 21h26l-3-21 1-8Z"/>
   <path d="m37 32 4 1 3 22h-8c2-7 2-15 1-23Z" fill={shade} stroke="none"/>
   <path d="M15 17h8v7h5v-7h8v7h5v-7h8l-2 12-5 5H22l-5-5Z"/>
   <path d="M19 27h27l-4 5H22Z" fill={shade} stroke="none"/>
   <path d="M22 39h20" fill="none"/>
  </>}
  {type==='b'&&<>
   <path d="m27 46-2 7-5 4h24l-5-4-2-7Z"/>
   <path d="M32 15c5 8 15 14 15 24 0 7-6 11-15 11s-15-4-15-11c0-10 10-16 15-24Z"/>
   <path d="M37 26c7 7 10 14 5 20-3 2-7 2-11 2 8-4 10-12 6-22Z" fill={shade} stroke="none"/>
   <path d="m38 25-10 13" fill="none" strokeWidth="2.7"/>
   <circle cx="32" cy="13" r="4.2"/>
  </>}
  {type==='n'&&<>
   <path d="M20 56c1-9 7-13 13-22l-8 5-7-1-4 4-6-5 10-15 9-5 3-8 7 7c15 3 20 14 16 26l-5 14Z"/>
   <path d="M36 18c10 4 15 12 13 21l-5 15H33c11-9 15-23 3-36Z" fill={shade} stroke="none"/>
   <path d="m24 25 3-1m-13 11 2 1m4-13 9-5" fill="none"/>
  </>}
  {type==='q'&&<>
   <path d="M10 27 21 37l-1-18 12 15 12-15-1 18 11-10-8 23-2 8H20l-2-8Z"/>
   <path d="M50 33c-5 9-14 13-30 13l2 10h20l2-8Z" fill={shade} stroke="none"/>
   <path d="M19 49c9-2 17-2 26 0" fill="none"/>
   <circle cx="10" cy="25" r="3.8"/><circle cx="20" cy="17" r="3.8"/>
   <circle cx="44" cy="17" r="3.8"/><circle cx="54" cy="25" r="3.8"/>
  </>}
  {type==='k'&&<>
   <path data-symbol="diamond" d="m32 6 6 7-6 7-6-7Z"/>
   <path d="M20 57c0-6-3-11-8-16C3 29 16 19 26 25l6 4 6-4c10-6 23 4 14 16-5 5-8 10-8 16Z"/>
   <path d="M51 29c3 8-4 13-8 20H22l1 6h19c1-5 4-11 9-16 3-4 3-8 0-10Z" fill={shade} stroke="none"/>
   <path d="M23 47c5-3 13-3 18 0" fill="none"/>
   <path d="m19 32 6 5m20-5-6 5" fill="none" stroke={light} strokeWidth="3"/>
  </>}
  <path d={type==='p'?'M12 64c0-6 4-10 13-10h14c9 0 13 4 13 10v2H12Z':'M9 64c0-6 5-9 11-9h24c6 0 11 3 11 9v2H9Z'}/>
  <path d="M16 63h32" fill="none" stroke={shade} strokeWidth="2.6"/>
 </svg>
}
