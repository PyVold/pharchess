import {EgyptianRookPawn} from './egyptian-rook-pawn';
import {DynasticPiece} from './dynastic-piece';
import {ClassicPiece} from './classic-piece';
import {createContext,useContext,useId} from 'react';
import {defaultRoyalAppearance,type RoyalAppearance} from '../lib/preferences';
export const RoyalAppearanceContext=createContext<RoyalAppearance>(defaultRoyalAppearance);

// Render the approved 3D sculptures with individual silhouette clips.
const royalOutlines:Record<string,string>={
 k:'M35 469 L42 422 L45 415 L40 374 Q42 362 58 348 L31 313 L54 237 Q66 192 94 177 L130 164 Q132 151 146 152 Q158 153 163 165 L200 177 Q227 188 237 231 L262 312 L230 348 Q246 361 249 375 L246 416 L253 426 L257 469 Q147 482 35 469Z',
 q:'M310 469 L316 423 L327 415 L324 400 Q326 382 353 371 L363 354 L363 324 Q346 307 342 280 L334 247 L317 188 Q309 172 329 163 Q396 134 469 156 Q493 161 489 178 L476 220 L464 258 L465 292 Q461 320 442 338 L437 361 Q444 372 463 378 Q479 385 475 413 L482 424 L489 469 Q403 480 310 469Z',
 n:'M545 469 L552 421 L560 413 L555 385 L547 378 L569 299 L589 266 L605 248 Q594 223 608 190 L631 151 Q639 145 638 168 L647 225 L658 177 Q664 147 671 151 L680 243 L701 257 L722 281 L754 303 Q765 309 753 325 L740 333 L692 339 Q693 358 707 378 Q726 384 728 412 L738 427 L742 469 Q646 481 545 469Z',
 r:'M787 470 L793 430 L804 426 L806 353 L799 346 L816 281 L837 217 L840 211 L839 187 L857 185 L858 191 L878 189 L878 177 L897 175 L917 178 L917 190 L937 192 L939 180 L961 181 L979 183 L980 205 L963 213 Q993 228 1001 248 Q1007 266 998 284 Q990 263 975 266 L962 276 L977 333 L984 341 L983 354 L990 425 L1000 433 L1007 470 Q898 483 787 470Z',
 b:'M1051 470 L1055 423 L1064 417 L1050 377 Q1052 363 1082 351 L1109 337 L1099 336 L1103 276 Q1101 259 1105 239 Q1118 190 1145 153 Q1154 142 1163 150 Q1185 179 1198 224 Q1208 249 1202 277 L1204 309 L1210 334 L1195 341 L1234 359 L1246 372 L1236 417 L1247 426 L1251 470 Q1155 483 1051 470Z',
 p:'M1308 470 L1314 424 L1328 416 Q1317 395 1330 376 L1344 350 Q1310 354 1298 325 Q1285 290 1299 259 Q1310 223 1341 222 Q1371 220 1391 242 Q1406 237 1422 244 Q1445 216 1470 223 Q1495 233 1497 264 Q1504 306 1490 334 Q1476 352 1454 346 L1468 374 Q1477 392 1470 415 L1482 424 L1489 470 Q1401 482 1308 470Z',
};
export function Pyramid(){return <svg viewBox="0 0 48 48" fill="none" aria-hidden="true"><path d="M4 39 24 6l20 33H4Z M24 6l-5 33 M13 24h22 M9 32h30" stroke="currentColor" strokeWidth="1.6"/><circle cx="37" cy="10" r="3" stroke="currentColor"/></svg>}
export function Piece({type,color,royalAppearance,styleId}:{type:string;color:string;styleId?:string;royalAppearance?:RoyalAppearance}){
 const inheritedRoyalAppearance=useContext(RoyalAppearanceContext),appearance=royalAppearance??inheritedRoyalAppearance;
 const classicRoyals=appearance.preset==='king-queen';
 const choice=classicRoyals?null:type==='k'&&appearance.king==='ramesside'?'k-ramesses':type==='q'&&appearance.queen==='amarna'?'q-fit':null;
 const choiceSrc=choice?'/pieces/royal-choices/'+(color==='b'?'b':'w')+choice+'.webp':null;
 const clipId=useId().replace(/:/g,'');
 const inheritedStyle=useContext(PieceStyleContext);
 const active=styleId??inheritedStyle;
 if(active&&['glacier','kyoto','regent'].includes(active))return <span className={'piece studio-piece piece-'+type} data-color={color} aria-hidden="true"><StudioPiece type={type} color={color} styleId={active} id={'paint'+clipId}/></span>;
 const fill=color==='w'?'#fff4df':'#17242c',stroke=color==='w'?'#263b3d':'#e1e9df',gold=color==='w'?'#a87831':'#cfaa60',inlay=color==='w'?'#305c64':'#caa15c';
 const design=type==='k'?'q':type==='q'?'k':type;
 // Preserve the original atlas mapping for players who keep the default appearance.
 const royalDesign=classicRoyals?type:design;
 const royalColumn=['k','q','n','r','b','p'].indexOf(royalDesign);
 const royalX=[25,302,538,780,1042,1283][royalColumn]??25;
 const royalTop=[145,140,143,167,140,213][royalColumn]??145;
 const royalOffset=color==='b'?354:0;
 const royalHeight=480-royalTop;
 const royalWidth=[244,195,230,235,217,225][royalColumn]??244;
 const column=['p','n','b','r','q','k'].indexOf(design);
 return <span className={'piece piece-'+type} data-color={color} aria-hidden="true">{(!active||active==="classic")&&<ClassicPiece type={type} color={color}/>}{(['ramesside','amarna','theban','ottoman'] as const).filter(set=>!active||active===set).map(set=><DynasticPiece key={set} set={set} type={type} color={color}/>)}{(!active||active==='egyptian')&&((type==='r'||type==='p')?<EgyptianRookPawn type={type} color={color}/>:choiceSrc?<svg className="piece-egyptian piece-royal-choice" viewBox="0 0 160 228" aria-hidden="true"><image href={choiceSrc} x="0" y={type==='k'?4:0} width="160" height="220" preserveAspectRatio="xMidYMax meet" transform={type==='k'?'translate(-9.6 0) scale(1.12 1)':undefined}/></svg>:<svg className="piece-egyptian" viewBox={`${royalX} ${royalTop+royalOffset} ${royalWidth} ${royalHeight}`} preserveAspectRatio="xMidYMid meet"><defs><clipPath id={clipId}><path d={royalOutlines[royalDesign]} transform={color==='b'?'translate(0 354)':undefined}/></clipPath></defs><image href="/pieces/egyptian-royals-v2.png" width="1536" height="1024" clipPath={`url(#${clipId})`}/></svg>)}{(!active||active==='sculpted')&&<span className="piece-sculpture" style={{backgroundPosition:`${column*20}% ${color==='w'?0:100}%`}}>{type==='p'&&<svg className="sculpted-foot" viewBox="0 0 20 24" fill={color==='w'?'#795a2b':'#d1af6c'} stroke="none"><path data-hieroglyph="D58" d="M4 1h7v13l6 3q3 2 1 5H1v-6h3Z"/></svg>}</span>}{(!active||active==='engraved')&&<svg className="piece-engraving" viewBox="0 0 60 68" fill={fill} stroke={stroke} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
 {type==='p'&&<><path d="M22 25v-6c0-12 16-12 16 0v6Z"/><path d="M21 19h18l-2-8-7-5-7 5-2 8Z" fill={inlay}/><path d="M25 25v6h10v-6M24 31h12l4 19H20l4-19Z"/><path data-hieroglyph="D58" d="M26 32h6v9l5 2c2 1 3 2 2 4H24v-5h2V32Z" fill={inlay} stroke="none"/><path d="M25 23h2m7 0h2"/></>}
 {type==='r'&&<><path d="m12 49 5-35h12v35H12Zm19 0V14h12l5 35H31Z"/><path d="M14 14h33v-5H14v5ZM27 26h6v23h-6Z" fill={inlay}/><path d="M17 23h9m-10 7h10m-11 8h11m9-15h8m-8 7h9m-9 8h10" stroke={gold}/><path d="M30 9V3l8 3-8 3Z" fill={gold}/></>}
 {type==='n'&&<><path d="m18 49 1-15 8-7-14-4 6-9 7-5 1-6 6 6c14 1 17 13 14 24l-4 16H18Z"/><path d="M20 30h23l-3 18H22l-2-18Z" fill={inlay}/><path d="M24 35h16m-15 5h14m-13 5h11" stroke={gold}/><path d="m19 20 8 2m8-3h3"/><circle cx="35" cy="18" r="1.5" fill={stroke}/></>}
 {type==='b'&&<><path d="m20 49 3-31 7-15 7 15 3 31H20Z"/><path d="M24 18h12M25 23h10" stroke={gold}/><path d="M27 28h6v15h-6Z" fill="none" stroke={inlay}/><path d="m28 32 2 2 2-2m-4 6 2 2 2-2" fill="none" stroke={inlay}/></>}
 {design==='q'&&<><path d="M24 30 17 6h26l-7 24H24Z" fill={inlay}/><path d="M19 11h22m-20 5h18m-17 5h16" stroke={gold}/><path d="M24 27h12v9l-6 5-6-5v-9ZM24 37l-8 13h29l-9-13-6 5-6-5Z"/><path d="m21 44 9 4 10-4" stroke={gold}/><path d="M29 7v19" stroke={gold}/><path d="m29 3 3 3-3 3-3-3 3-3Z" fill={gold}/></>}
 {design==='k'&&<><path d="m16 49 1-27 6-12h14l7 12 1 27-10-8H25l-9 8Z" fill={inlay}/><path d="M18 23h7m-8 6h8m-8 6h8m-8 6h8m10-18h8m-8 6h9m-9 6h9m-9 6h9" stroke={gold}/><path d="M24 19h12v15l-6 7-6-7V19Z"/><path d="M25 43h10l6 7H19l6-7Z"/><path d="M30 8v12" stroke={gold}/><path d="m29 3 3 3-3 3-3-3 3-3Z" fill={gold}/><path d="M26 27h1m6 0h1m-7 6h5"/><path d="M28 37h4l-1 8h-2l-1-8Z" fill={gold}/></>}
 <path d="M18 50h25l3 7H15l3-7ZM12 57h36v6H12Z"/><path d="M20 54h21M16 60h28" stroke={gold}/>
 </svg>}</span>
}
export function TempleOrnament(){return <svg className="temple-ornament" viewBox="0 0 220 34" fill="none" aria-hidden="true"><rect x="96" y="5" width="28" height="24" rx="11" stroke="currentColor" strokeWidth="1.3"/><path d="m105 12 5 5-5 5m10-10 5 5-5 5M96 12H10m86 10H10m114-10h86m-86 10h86M22 12l5 5-5 5m14-10 5 5-5 5m14-10 5 5-5 5m14-10 5 5-5 5m14-10 5 5-5 5m120-10-5 5 5 5m-14-10-5 5 5 5m-14-10-5 5 5 5m-14-10-5 5 5 5m-14-10-5 5 5 5" stroke="currentColor" strokeWidth="1.3"/></svg>}

export const PieceStyleContext=createContext<string|undefined>(undefined);

// All three collections share a baseline at 58 and an inset for the outline.
function StudioPiece({type,color,styleId,id}:{type:string;color:string;styleId:string;id:string}){
 const ice=styleId==='glacier',red=styleId==='kyoto',white=color==='w';
 const [light,mid,shade,trim]=ice
  ?white?['#ffffff','#d8f6ff','#80bddd','#137999']:['#364b87','#192b58','#090f29','#67e3ff']
  :red?white?['#fffdf3','#ffefd7','#edbf91','#ac3929']:['#733043','#47152a','#260d1b','#ffaf79']
  :white?['#fffefa','#ffedb9','#d6a454','#87561b']:['#394941','#152923','#081612','#f7c564'];
 const ink=white?'#1a2433':'#fff4d9',paint='url(#'+id+')';
 const heads:Record<string,string>=ice?{
  k:'M32 3 42 13 36 21 51 15 56 24 44 38H20L8 24 13 15 28 21 22 13Z',
  q:'M10 15 22 26 24 12 32 22 40 12 42 26 54 15 45 38H19Z',
  r:'M10 13H21V20H27V13H37V20H43V13H54V29L45 36H19L10 29Z',
  b:'M32 7 39 15 29 28 33 31 43 20 49 29 41 39H23L15 29Z',
  n:'M15 49 31 32 17 37 8 29 23 14 23 6 35 12 44 11 54 29 50 49Z',
  p:'M32 18 45 27 42 38 32 43 22 38 19 27Z'
 }:red?{
  k:'M32 4 41 14 38 21 54 16 50 28 44 38H20L14 28 10 16 26 21 23 14Z',
  q:'M9 17 21 24 22 14 28 23 32 8 36 23 42 14 43 24 55 17 44 38H20Z',
  r:'M11 13H21V20H27V13H37V20H43V13H53V26L58 29Q54 33 45 33L44 38H20L19 33Q10 33 6 29L11 26Z',
  b:'M32 7Q37 11 40 16L29 29 33 32 44 21Q54 31 41 39H23Q6 29 32 7Z',
  n:'M14 49Q17 40 31 31L17 36 8 29 23 16 22 7 33 13Q45 9 54 18L47 20Q56 28 51 49Z',
  p:'M32 17C48 17 50 38 36 41H28C14 38 16 17 32 17Z'
 }:{
  k:'M26 17 32 3 38 17 35 21Q44 13 51 19Q60 28 43 38H21Q4 28 13 19Q20 13 29 21Z',
  q:'M10 18 21 26 20 13 28 24 32 9 36 24 44 13 43 26 54 18 44 38H20Z',
  r:'M11 14H21V21H27V14H37V21H43V14H53V29L44 35H20L11 29Z',
  b:'M32 7Q38 12 40 16L29 28 33 31 44 21Q55 32 40 39H24Q5 29 32 7Z',
  n:'M14 49Q16 40 31 30L18 36Q10 36 9 28L22 15 23 7 32 13C48 10 57 29 50 49Z',
  p:'M26 40A12 12 0 1 1 38 40Z'
 };
 return <svg viewBox="0 0 64 64" stroke={ink} strokeWidth="2.7" strokeLinejoin="round" strokeLinecap="round" fill={paint} aria-hidden="true">
  <defs><linearGradient id={id} x2="100%" y2="20%"><stop stopColor={shade}/><stop offset=".32" stopColor={light}/><stop offset=".68" stopColor={mid}/><stop offset="1" stopColor={shade}/></linearGradient></defs>
  <g transform={type==='p'?'translate(6.4 0) scale(.8 1)':undefined}>
   {type!=='n'&&<path d={ice?'M19 32H45L42 42 51 52H13L22 42Z':red?'M18 32H46Q39 43 52 51H12Q25 43 18 32Z':'M20 31H44Q39 44 51 51H13Q25 44 20 31Z'}/>}
   <path d={heads[type]}/>
   {type==='n'?<><circle cx="25" cy="22" r="2.5" fill={ink} stroke="none"/><path d={ice?'M36 17 46 27 45 41':'M36 18Q47 22 45 41'} stroke={trim} fill="none" strokeWidth="4"/></>:<>
    {type==='q'&&!ice&&!red&&[[10,18],[20,13],[32,9],[44,13],[54,18]].map(([x,y])=><circle key={x} cx={x} cy={y} r="3" fill={trim} strokeWidth="1.6"/>)}
    {type==='k'&&<path d={red?'M26 29A6 6 0 1 0 38 29A6 6 0 1 0 26 29':'M32 20 38 28 32 35 26 28Z'} fill={trim} stroke="none"/>}
    {type==='r'&&<path d="M17 27H47" stroke={trim}/>}
    {type==='q'&&<path d="M23 32H41" stroke={trim}/>}
    {type==='p'&&ice&&<path d="M21 27H43L32 39Z" fill={trim} stroke="none"/>}
    <path d={type==='p'?'M22 41H42':'M19 38H45'} stroke={trim} strokeWidth="4"/>
   </>}
   <path d={ice?'M15 48H49L56 58H8Z':red?'M14 48H50L56 54 51 58H13L8 54Z':'M15 48H49Q55 49 55 58H9Q9 49 15 48Z'}/>
   <path d="M17 53H47" stroke={trim}/>
  </g>
 </svg>
}
