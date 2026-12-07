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
export function Piece({type,color,royalAppearance}:{type:string;color:string;royalAppearance?:RoyalAppearance}){
 const inheritedRoyalAppearance=useContext(RoyalAppearanceContext),appearance=royalAppearance??inheritedRoyalAppearance;
 const classicRoyals=appearance.preset==='king-queen';
 const choice=classicRoyals?null:type==='k'&&appearance.king==='ramesside'?'k-ramesses':type==='q'&&appearance.queen==='amarna'?'q-fit':null;
 const choiceSrc=choice?'/pieces/royal-choices/'+(color==='b'?'b':'w')+choice+'.webp':null;
 const clipId=useId().replace(/:/g,'');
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
 return <span className={'piece piece-'+type} data-color={color} aria-hidden="true"><ClassicPiece type={type} color={color}/>{(['ramesside','amarna','theban','ottoman'] as const).map(set=><DynasticPiece key={set} set={set} type={type} color={color}/>)}{(type==='r'||type==='p')?<EgyptianRookPawn type={type} color={color}/>:choiceSrc?<svg className="piece-egyptian piece-royal-choice" viewBox="0 0 160 228" aria-hidden="true"><image href={choiceSrc} x="0" y={type==='k'?4:0} width="160" height="220" preserveAspectRatio="xMidYMax meet" transform={type==='k'?'translate(-9.6 0) scale(1.12 1)':undefined}/></svg>:<svg className="piece-egyptian" viewBox={`${royalX} ${royalTop+royalOffset} ${royalWidth} ${royalHeight}`} preserveAspectRatio="xMidYMid meet"><defs><clipPath id={clipId}><path d={royalOutlines[royalDesign]} transform={color==='b'?'translate(0 354)':undefined}/></clipPath></defs><image href="/pieces/egyptian-royals-v2.png" width="1536" height="1024" clipPath={`url(#${clipId})`}/></svg>}<span className="piece-sculpture" style={{backgroundPosition:`${column*20}% ${color==='w'?0:100}%`}}>{type==='p'&&<svg className="sculpted-foot" viewBox="0 0 20 24" fill={color==='w'?'#795a2b':'#d1af6c'} stroke="none"><path data-hieroglyph="D58" d="M4 1h7v13l6 3q3 2 1 5H1v-6h3Z"/></svg>}</span><svg className="piece-engraving" viewBox="0 0 60 68" fill={fill} stroke={stroke} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
 {type==='p'&&<><path d="M22 25v-6c0-12 16-12 16 0v6Z"/><path d="M21 19h18l-2-8-7-5-7 5-2 8Z" fill={inlay}/><path d="M25 25v6h10v-6M24 31h12l4 19H20l4-19Z"/><path data-hieroglyph="D58" d="M26 32h6v9l5 2c2 1 3 2 2 4H24v-5h2V32Z" fill={inlay} stroke="none"/><path d="M25 23h2m7 0h2"/></>}
 {type==='r'&&<><path d="m12 49 5-35h12v35H12Zm19 0V14h12l5 35H31Z"/><path d="M14 14h33v-5H14v5ZM27 26h6v23h-6Z" fill={inlay}/><path d="M17 23h9m-10 7h10m-11 8h11m9-15h8m-8 7h9m-9 8h10" stroke={gold}/><path d="M30 9V3l8 3-8 3Z" fill={gold}/></>}
 {type==='n'&&<><path d="m18 49 1-15 8-7-14-4 6-9 7-5 1-6 6 6c14 1 17 13 14 24l-4 16H18Z"/><path d="M20 30h23l-3 18H22l-2-18Z" fill={inlay}/><path d="M24 35h16m-15 5h14m-13 5h11" stroke={gold}/><path d="m19 20 8 2m8-3h3"/><circle cx="35" cy="18" r="1.5" fill={stroke}/></>}
 {type==='b'&&<><path d="m20 49 3-31 7-15 7 15 3 31H20Z"/><path d="M24 18h12M25 23h10" stroke={gold}/><path d="M27 28h6v15h-6Z" fill="none" stroke={inlay}/><path d="m28 32 2 2 2-2m-4 6 2 2 2-2" fill="none" stroke={inlay}/></>}
 {design==='q'&&<><path d="M24 30 17 6h26l-7 24H24Z" fill={inlay}/><path d="M19 11h22m-20 5h18m-17 5h16" stroke={gold}/><path d="M24 27h12v9l-6 5-6-5v-9ZM24 37l-8 13h29l-9-13-6 5-6-5Z"/><path d="m21 44 9 4 10-4" stroke={gold}/><path d="M29 7v19" stroke={gold}/><path d="m29 3 3 3-3 3-3-3 3-3Z" fill={gold}/></>}
 {design==='k'&&<><path d="m16 49 1-27 6-12h14l7 12 1 27-10-8H25l-9 8Z" fill={inlay}/><path d="M18 23h7m-8 6h8m-8 6h8m-8 6h8m10-18h8m-8 6h9m-9 6h9m-9 6h9" stroke={gold}/><path d="M24 19h12v15l-6 7-6-7V19Z"/><path d="M25 43h10l6 7H19l6-7Z"/><path d="M30 8v12" stroke={gold}/><path d="m29 3 3 3-3 3-3-3 3-3Z" fill={gold}/><path d="M26 27h1m6 0h1m-7 6h5"/><path d="M28 37h4l-1 8h-2l-1-8Z" fill={gold}/></>}
 <path d="M18 50h25l3 7H15l3-7ZM12 57h36v6H12Z"/><path d="M20 54h21M16 60h28" stroke={gold}/>
 </svg></span>
}
export function TempleOrnament(){return <svg className="temple-ornament" viewBox="0 0 220 34" fill="none" aria-hidden="true"><rect x="96" y="5" width="28" height="24" rx="11" stroke="currentColor" strokeWidth="1.3"/><path d="m105 12 5 5-5 5m10-10 5 5-5 5M96 12H10m86 10H10m114-10h86m-86 10h86M22 12l5 5-5 5m14-10 5 5-5 5m14-10 5 5-5 5m14-10 5 5-5 5m14-10 5 5-5 5m120-10-5 5 5 5m-14-10-5 5 5 5m-14-10-5 5 5 5m-14-10-5 5 5 5m-14-10-5 5 5 5" stroke="currentColor" strokeWidth="1.3"/></svg>}
